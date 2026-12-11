<?php
declare(strict_types=1);

require_once __DIR__ . '/database.php';
require_once __DIR__ . '/Auth.php';
require_once dirname(__DIR__, 2) . '/back-end/src/Features/Resolution/RefundRequestWindow.php';

function ordersRespond(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

try {
    (new SessionManager())->start();
    $userId = filter_var($_SESSION['user_id'] ?? null, FILTER_VALIDATE_INT);
    if ($userId === false || $userId === null || $userId <= 0) {
        ordersRespond(401, ['success' => false, 'message' => 'Please log in first.', 'auth_required' => true, 'data' => []]);
    }

    $offset = filter_input(INPUT_GET, 'offset', FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'default' => 0]]);
    $orderNumber = is_string($_GET['order'] ?? null) ? trim($_GET['order']) : '';
    $orderFilter = $orderNumber === '' ? '' : ' AND o.order_no = :order_no';
    $pageSize = 50;
    $pdo = MarketplaceDatabase::connect();
    $deadline = RefundRequestWindow::deadlineSql();
    $stmt = $pdo->prepare("
        WITH order_page AS (
            SELECT o.id, o.order_no, o.status, o.subtotal, o.discount, o.shipping_fee,
                   o.tax, o.total, o.payment_status, o.created_at,
                   $deadline AS refund_request_deadline,
                   (SELECT MAX(p.id) FROM payments p WHERE p.order_id = o.id) AS payment_id,
                   (SELECT MAX(d.id) FROM deliveries d WHERE d.order_id = o.id) AS delivery_id
            FROM orders o
            WHERE o.user_id = :user_id AND o.status = 'delivered'{$orderFilter}
            ORDER BY o.created_at DESC, o.id DESC
            LIMIT :fetch_count OFFSET :offset
        )
        SELECT o.*, p.method, d.status AS delivery_status, d.tracking_no, d.carrier,
               UTC_TIMESTAMP() >= o.refund_request_deadline AS refund_window_expired
        FROM order_page o
        LEFT JOIN payments p ON p.id = o.payment_id
        LEFT JOIN deliveries d ON d.id = o.delivery_id
        ORDER BY o.created_at DESC, o.id DESC
    ");
    $stmt->bindValue(':user_id', (int) $userId, PDO::PARAM_INT);
    if ($orderNumber !== '') $stmt->bindValue(':order_no', $orderNumber, PDO::PARAM_STR);
    $stmt->bindValue(':fetch_count', $pageSize + 1, PDO::PARAM_INT);
    $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $stmt->execute();
    $orders = $stmt->fetchAll();
    $hasMore = count($orders) > $pageSize;
    if ($hasMore) array_pop($orders);

    $itemStmt = $pdo->prepare("
        SELECT
            oi.id,
            oi.product_id,
            oi.variant_id,
            oi.product_name,
            s.name AS store_name,
            oi.size,
            oi.color,
            oi.unit_price,
            oi.quantity,
            oi.subtotal,
            (
                SELECT pi.url FROM product_images pi
                WHERE pi.product_id = oi.product_id
                ORDER BY pi.sort_order ASC, pi.id ASC
                LIMIT 1
            ) AS image
        FROM order_items oi
        LEFT JOIN products p ON p.id = oi.product_id
        LEFT JOIN stores s ON s.id = p.store_id
        WHERE oi.order_id = :order_id
        ORDER BY oi.id ASC
    ");

    $result = [];
    foreach ($orders as $order) {
        $itemStmt->execute(['order_id' => $order['id']]);
        $result[] = [
            'id' => (int) $order['id'],
            'order_no' => $order['order_no'],
            'status' => $order['status'],
            'subtotal' => (float) $order['subtotal'],
            'discount' => (float) $order['discount'],
            'shipping_fee' => (float) $order['shipping_fee'],
            'tax' => (float) $order['tax'],
            'total' => (float) $order['total'],
            'payment_status' => $order['payment_status'],
            'payment_method' => $order['method'],
            'refund_request_deadline' => str_replace(' ', 'T', $order['refund_request_deadline']) . 'Z',
            'refund_window_expired' => (bool) $order['refund_window_expired'],
            'delivery_status' => $order['delivery_status'],
            'tracking_no' => $order['tracking_no'],
            'carrier' => $order['carrier'],
            'created_at' => $order['created_at'],
            'items' => array_map(static fn(array $row): array => [
                'id' => (int) $row['id'],
                'product_id' => $row['product_id'] === null ? null : (int) $row['product_id'],
                'variant_id' => $row['variant_id'] === null ? null : (int) $row['variant_id'],
                'name' => $row['product_name'],
                'store_name' => $row['store_name'],
                'size' => $row['size'],
                'color' => $row['color'],
                'unit_price' => (float) $row['unit_price'],
                'quantity' => (int) $row['quantity'],
                'subtotal' => (float) $row['subtotal'],
                'image' => $row['image'],
            ], $itemStmt->fetchAll()),
        ];
    }

    ordersRespond(200, [
        'success' => true,
        'message' => $result === [] ? 'You have no completed purchases yet.' : 'Orders loaded.',
        'data' => $result,
        'refund_request_window_days' => RefundRequestWindow::DAYS,
        'next_offset' => $hasMore ? $offset + $pageSize : null,
    ]);
} catch (Throwable $error) {
    error_log('Order page error: ' . $error->getMessage());
    ordersRespond(500, [
        'success' => false,
        'message' => 'Orders are temporarily unavailable.',
        'data' => [],
    ]);
}