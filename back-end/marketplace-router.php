<?php
declare(strict_types=1);

$root = dirname(__DIR__);
$requestPath = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
$path = rawurldecode($requestPath);
$backend = $root.'/marketplace/backend-php';
$sellerPortal = getenv('MITHI_PORTAL', true) === 'seller';
$sellerPage = preg_match('~^/seller(?:/|$)~iD', $path) === 1;
$query = $_SERVER['QUERY_STRING'] ?? '';
$querySuffix = $query === '' ? '' : '?'.$query;

if (!$sellerPortal && $sellerPage) {
    $sellerPort = filter_var(getenv('MITHI_SELLER_PORT', true), FILTER_VALIDATE_INT, [
        'options' => ['min_range' => 1, 'max_range' => 65535],
    ]) ?: 8002;
    header('Location: http://127.0.0.1:'.$sellerPort.$requestPath.$querySuffix);
    return true;
}

if ($sellerPortal && in_array($path, ['/', '/login', '/seller', '/seller/'], true)) {
    header('Location: /seller/login'.$querySuffix);
    return true;
}

if ($sellerPortal && (str_starts_with($path, '/seller/api/') || $path === '/seller/resolution/api.php')) {
    $path = substr($path, strlen('/seller'));
}

$api = [
    '/api/login.php' => 'login.php',
    '/api/mithi.php' => 'mithi.php',
    '/api/product_listing.php' => 'product_listing.php',
    '/api/shopping_cart.php' => 'shopping_cart.php',
    '/api/checkout.php' => 'checkout.php',
    '/api/order_page.php' => 'order_page.php',
    '/api/delivery_tracking.php' => 'delivery_tracking.php',
    '/api/notifications.php' => 'notifications.php',
    '/api/Seller/seller_inventory.php' => 'Seller/seller_inventory.php',
    '/api/Seller/seller_dashboard.php' => 'Seller/seller_dashboard.php',
];

if (isset($api[$path]) || $path === '/resolution/api.php') {
    $method = $_SERVER['REQUEST_METHOD'];
    $scheme = empty($_SERVER['HTTPS']) || $_SERVER['HTTPS'] === 'off' ? 'http' : 'https';
    $origin = $_SERVER['HTTP_ORIGIN'] ?? null;
    if (!in_array($method, ['GET', 'HEAD'], true) && $origin !== null &&
        $origin !== $scheme.'://'.($_SERVER['HTTP_HOST'] ?? '')) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => false, 'error' => 'Open this request from the marketplace.']);
        return true;
    }
    if ($path === '/resolution/api.php') {
        require __DIR__.'/bootstrap.php';
        (new Api())->run(marketplace: true);
    } else {
        require $backend.'/'.$api[$path];
    }
    return true;
}

if ($path === '/seller/orders' && in_array($_GET['caseView'] ?? '', ['register', 'disputes'], true)) {
    header('Location: /seller/cases'.$querySuffix);
    return true;
}

if ($path === '/resolution' || $path === '/resolution/') {
    $sellerCases = $sellerPortal || ($_GET['area'] ?? '') === 'seller';
    if (!$sellerCases) {
        header('Location: /profile?tab=return-refund');
        return true;
    }
    $view = ($_GET['view'] ?? '') === 'disputes' ? 'disputes' : 'register';
    $params = ['caseView' => $view];
    $order = $_GET['order'] ?? null;
    if (is_string($order) && $order !== '') {
        $params['order'] = $order;
    }
    header('Location: /seller/cases?'.http_build_query($params, '', '&', PHP_QUERY_RFC3986));
    return true;
}

if (preg_match('~^/(?:api/)?images/(?:seller-products|customer-profile|reviews)/[a-z0-9_-]+\.(?:png|jpe?g|webp|gif)$~iD', $path)) {
    $file = $backend.(str_starts_with($path, '/api/') ? substr($path, 4) : $path);
} else {
    $build = realpath($root.'/marketplace/dist');
    $asset = $build && !str_contains($path, "\0") ? realpath($build.$path) : false;
    if ($asset && str_starts_with($asset, $build.DIRECTORY_SEPARATOR) && is_file($asset)
        && strtolower(pathinfo($asset, PATHINFO_EXTENSION)) !== 'php') {
        return false;
    }
    if (($sellerPortal && !$sellerPage) || preg_match('~^/(?:api|images|resolution)(?:/|$)~', $path)
        || str_contains(basename($path), '.')) {
        http_response_code(404);
        return true;
    }
    $file = $root.'/marketplace/dist/index.html';
}

$types = [
    'html' => 'text/html; charset=utf-8',
    'css' => 'text/css; charset=utf-8',
    'js' => 'text/javascript; charset=utf-8',
    'woff2' => 'font/woff2',
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'gif' => 'image/gif',
    'webp' => 'image/webp',
];
$type = $types[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? null;
if (!$type || !is_file($file)) {
    http_response_code(404);
    return true;
}
header('X-Content-Type-Options: nosniff');
header('Content-Type: '.$type);
if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
    readfile($file);
}
return true;
