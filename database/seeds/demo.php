<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require dirname(__DIR__, 2).'/back-end/bootstrap.php';
$db = new Database();
$staff = require __DIR__.'/staff-demo-accounts.php';
$demoPassword = getenv('DEMO_PASSWORD') ?: 'Pass123';
$accounts = [
    'customer' => ['name' => 'Maya Cruz', 'email' => 'mayacustomer@gmail.com', 'password' => $demoPassword, 'role' => 'customer'],
    'seller' => ['name' => 'Lina Santos', 'email' => 'linaseller@gmail.com', 'password' => $demoPassword, 'role' => 'seller'],
] + $staff;
$db->transaction(function () use ($db, $accounts) {
    foreach ($accounts as $role => $account) {
        $db->query('INSERT INTO users(name,email,password_hash,role) VALUES (?,?,?,?)',
            [$account['name'], $account['email'], password_hash($account['password'], PASSWORD_DEFAULT), $account['role']]);
        $ids[$role] = $db->id();
        if ($role !== $account['role']) {
            $db->query('INSERT INTO m10_staff (user_id, duty) VALUES (?, ?)', [$ids[$role], $role]);
        }
    }
    $db->query("INSERT INTO stores(owner_id,name,slug) VALUES (?,'Sinta Studio','m10-demo-sinta')",[$ids['seller']]);
    $store=$db->id();
    $products = [
        ['Canvas market tote', 450, 'canvas-market-tote', 'gcash'],
        ['Handwoven table mat', 320, 'handwoven-table-mat', 'gcash'],
        ['Stoneware cup', 280, 'stoneware-cup', 'gcash'],
        ['Linen pouch', 195, 'linen-pouch', 'gcash'],
        ['Woven basket', 560, 'woven-basket', 'cod'],
        ['Ceramic planter', 390, 'ceramic-planter', 'cod'],
    ];
    $db->query("INSERT INTO categories(name,slug) VALUES ('Ceramics','ceramics') ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)");
    $ceramics = $db->id();
    foreach ($products as $i => [$product, $price, $photo, $paymentMethod]) {
        $db->query('INSERT INTO products(store_id,category_id,name,slug,base_price) VALUES (?,?,?,?,?)',
            [$store,$i === 5 ? $ceramics : null,$product,"m10-demo-$i",$price]);
        $pid=$db->id();
        $db->query(
            'INSERT INTO product_images (product_id, url, alt) VALUES (?, ?, ?)',
            [$pid, "/api/images/seller-products/m10-demo-$photo.jpg", $product]
        );
        // Keep the completed refund as history and let Finance verify the other demo payments.
        $orderPaymentStatus = $i === 3 ? 'refunded' : 'unpaid';
        $paymentStatus = $i === 3 ? 'refunded' : 'pending';
        $db->query("INSERT INTO orders(order_no,user_id,status,subtotal,total,payment_status,ship_name,ship_phone,ship_region,
            ship_province,ship_city,ship_barangay,ship_street) VALUES (?,?,'delivered',?,?,?,'Demo buyer','000','III',
            'Zambales','Olongapo','Demo','Demo')",['M10-DEMO-'.($i+1),$ids['customer'],$price,$price,$orderPaymentStatus]);
        $order=$db->id();
        $db->query("INSERT INTO payments(order_id,method,amount,status,paid_at) VALUES (?,?,?,?,IF(?='refunded',NOW(),NULL))",
            [$order,$paymentMethod,$price,$paymentStatus,$paymentStatus]);
        $db->query('INSERT INTO order_items(order_id,product_id,product_name,unit_price,quantity,subtotal,refund_category_id) VALUES (?,?,?,?,1,?,?)',
            [$order,$pid,$product,$price,$price,$i === 5 ? $ceramics : null]);
        $item=$db->id();
        if ($i>=4) continue;
        $state=['requested','approved','rejected','refunded'][$i];
        $reason=['Wrong item','Item differs from listing','Missing parts','Damaged item'][$i];
        $db->query('INSERT INTO returns(order_id,order_item_id,user_id,reason,status,refund_amount) VALUES (?,?,?,?,?,?)',
            [$order,$item,$ids['customer'],$reason,$state,$price]);
        $case=$db->id();
        $note=['The tote arrived in a different design.','The measurements differ from the listing.',
            'The matching saucer was missing.','The zipper broke on arrival.'][$i];
        $db->query('INSERT INTO m10_details VALUES (?,?,?)',[$case,$i%2?'refund':'return',$note]);
        $event=function ($role,$label,$text) use ($case,$db,$ids) {
            $db->query('INSERT INTO m10_events(return_id,actor_id,event,note) VALUES (?,?,?,?)',[$case,$ids[$role],$label,$text]);
        };
        $event('customer','Request submitted',$note);
        if ($i===1 || $i===3) {
            $event('seller','Seller response','Reviewed the customer request.');
            $event('support','Escalated to administrator','Evidence reviewed and forwarded for a decision.');
            $event('admin','Request approved','Refund approved.');
        }
        if ($i===2) {
            $event('seller','Request rejected','Our packing list shows one cup.');
            $claim='The product listing included a saucer. Please review.';
            $db->query('INSERT INTO m10_disputes(return_id,complaint) VALUES (?,?)',[$case,$claim]);
            $event('customer','Dispute opened',$claim);
        }
        if ($i===3) {
            $db->query('INSERT INTO m10_payouts(return_id,external_reference,recorded_by) VALUES (?,?,?)',[$case,'SIM-PAYOUT-004',$ids['finance']]);
            $event('finance','Refund recorded','Simulated payout confirmed.');
        }
        if ($i>=2) $db->query('UPDATE returns SET resolved_at=NOW() WHERE id=?',[$case]);
    }
});
echo "Demo accounts created.\n";
foreach ($staff as $role => $account) {
    echo PortalAccess::ROLES[$role][1], ' | ', $account['email'], ' | ', $account['password'], PHP_EOL;
}
echo 'Marketplace demo accounts: mayacustomer@gmail.com and linaseller@gmail.com.', PHP_EOL;
