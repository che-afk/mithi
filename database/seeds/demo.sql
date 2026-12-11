-- SQL version of demo.php for a fresh demo database with the Mithi migrations applied.
-- Customer: mayacustomer@gmail.com / Pass123
-- Seller: linaseller@gmail.com / Pass123
-- Administrator: alexadministrator@email.com / admin123
-- Customer Support: raecustomersupportstaff@email.com / CSmithi123
-- Finance: nicofinancestaff@email.com / Fmithi123

CREATE TEMPORARY TABLE mithi_demo_items (
    item_no TINYINT UNSIGNED PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    price DECIMAL(12, 2) NOT NULL,
    photo_slug VARCHAR(100) NOT NULL,
    payment_method ENUM('gcash', 'cod', 'card') NOT NULL,
    return_status VARCHAR(9),
    return_reason VARCHAR(500),
    return_note VARCHAR(1000)
);

INSERT INTO mithi_demo_items (item_no, name, price, photo_slug, payment_method, return_status, return_reason, return_note)
VALUES
    (1, 'Canvas market tote', 450, 'canvas-market-tote', 'gcash', 'requested',
     'Wrong item', 'The tote arrived in a different design.'),
    (2, 'Handwoven table mat', 320, 'handwoven-table-mat', 'gcash', 'approved',
     'Item differs from listing', 'The measurements differ from the listing.'),
    (3, 'Stoneware cup', 280, 'stoneware-cup', 'gcash', 'rejected',
     'Missing parts', 'The matching saucer was missing.'),
    (4, 'Linen pouch', 195, 'linen-pouch', 'gcash', 'refunded',
     'Damaged item', 'The zipper broke on arrival.'),
    (5, 'Woven basket', 560, 'woven-basket', 'cod', NULL, NULL, NULL),
    (6, 'Ceramic planter', 390, 'ceramic-planter', 'cod', NULL, NULL, NULL);

START TRANSACTION;

INSERT INTO users (last_name, first_name, email, password_hash, role, name)
VALUES
    ('Cruz', 'Maya', 'mayacustomer@gmail.com',
     '$2y$10$fsXEQtdMFoFohbVKUCF8yOAWehRp8oNHILV5jcSBxXmXYgsI6cIMe', 'customer', 'Maya Cruz'),
    ('Santos', 'Lina', 'linaseller@gmail.com',
     '$2y$10$PRyjZpv.AS/bgkP6elaJounYOSfRUsIZAlGmLDsf3EAgTr/jwXHTC', 'seller', 'Lina Santos'),
    ('Rivera', 'Alex', 'alexadministrator@email.com',
     '$2y$10$Tc/wWowtl49s2hXSF5gIcezVJccFaO014rAvHlIGy6KLEnNDw.9YC', 'admin', 'Alex Rivera'),
    ('Flores', 'Rae', 'raecustomersupportstaff@email.com',
     '$2y$10$snc.erEyS..AixDeWp9EVO0oH498N.GdpTHANzwhY3rOIqep9sPLi', 'customer', 'Rae Flores'),
    ('Reyes', 'Nico', 'nicofinancestaff@email.com',
     '$2y$10$4jerl13FWutqKlJ9hZ3ey.GDJ6o90MmWP/CUXuZHexOeRvzK7c2eq', 'customer', 'Nico Reyes');

SET @mithi_demo_customer = (SELECT id FROM users WHERE email = 'mayacustomer@gmail.com'),
    @mithi_demo_seller = (SELECT id FROM users WHERE email = 'linaseller@gmail.com'),
    @mithi_demo_admin = (SELECT id FROM users WHERE email = 'alexadministrator@email.com'),
    @mithi_demo_support = (SELECT id FROM users WHERE email = 'raecustomersupportstaff@email.com'),
    @mithi_demo_finance = (SELECT id FROM users WHERE email = 'nicofinancestaff@email.com');

INSERT INTO m10_staff (user_id, duty)
VALUES (@mithi_demo_support, 'support'), (@mithi_demo_finance, 'finance');

-- Some Mithi schemas require these IDs to be supplied explicitly.
SET @mithi_demo_store = (SELECT COALESCE(MAX(id), 0) + 1 FROM stores),
    @mithi_demo_product_base = (SELECT COALESCE(MAX(id), 0) FROM products),
    @mithi_demo_image_base = (SELECT COALESCE(MAX(id), 0) FROM product_images),
    @mithi_demo_order_base = (SELECT COALESCE(MAX(id), 0) FROM orders),
    @mithi_demo_payment_base = (SELECT COALESCE(MAX(id), 0) FROM payments),
    @mithi_demo_order_item_base = (SELECT COALESCE(MAX(id), 0) FROM order_items),
    @mithi_demo_return_base = (SELECT COALESCE(MAX(id), 0) FROM returns);

INSERT INTO stores (id, owner_id, name, slug)
VALUES (@mithi_demo_store, @mithi_demo_seller, 'Sinta Studio', 'm10-demo-sinta');

INSERT INTO products (id, store_id, name, slug, base_price)
SELECT @mithi_demo_product_base + item_no, @mithi_demo_store, name,
       CONCAT('m10-demo-', item_no - 1), price
FROM mithi_demo_items;

-- The TiDB reference schema also requires product_images.image_url.
SET @mithi_demo_has_image_url = EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'product_images' AND column_name = 'image_url'
);
SET @mithi_demo_image_sql = CONCAT(
    'INSERT INTO product_images (id, product_id, url, alt',
    IF(@mithi_demo_has_image_url, ', image_url', ''),
    ') SELECT @mithi_demo_image_base + item_no, @mithi_demo_product_base + item_no, url, name',
    IF(@mithi_demo_has_image_url, ', url', ''),
    ' FROM (SELECT item_no, name, CONCAT(''/api/images/seller-products/m10-demo-'', photo_slug, ''.jpg'') AS url',
    ' FROM mithi_demo_items) AS photos'
);
PREPARE mithi_demo_image_insert FROM @mithi_demo_image_sql;
EXECUTE mithi_demo_image_insert;
DEALLOCATE PREPARE mithi_demo_image_insert;

-- M10-DEMO-2 starts pending verification so Finance can verify it before recording its approved refund.
INSERT INTO orders (
    id, order_no, user_id, status, subtotal, total, payment_status, ship_name, ship_phone,
    ship_region, ship_province, ship_city, ship_barangay, ship_street
)
SELECT @mithi_demo_order_base + item_no, CONCAT('M10-DEMO-', item_no), @mithi_demo_customer,
       'delivered', price, price,
       CASE WHEN item_no = 2 THEN 'unpaid' WHEN return_status = 'refunded' THEN 'refunded' ELSE 'paid' END,
       'Demo buyer', '000', 'III', 'Zambales', 'Olongapo', 'Demo', 'Demo'
FROM mithi_demo_items;

INSERT INTO payments (id, order_id, method, amount, status, paid_at)
SELECT @mithi_demo_payment_base + item_no, @mithi_demo_order_base + item_no, payment_method,
       price, CASE WHEN item_no = 2 THEN 'pending' WHEN return_status = 'refunded' THEN 'refunded' ELSE 'paid' END,
       IF(item_no = 2, NULL, NOW())
FROM mithi_demo_items;

INSERT INTO order_items (id, order_id, product_id, product_name, unit_price, quantity, subtotal)
SELECT @mithi_demo_order_item_base + item_no, @mithi_demo_order_base + item_no,
       @mithi_demo_product_base + item_no, name, price, 1, price
FROM mithi_demo_items;

INSERT INTO returns (id, order_id, order_item_id, user_id, reason, status, refund_amount, resolved_at)
SELECT @mithi_demo_return_base + item_no, @mithi_demo_order_base + item_no,
       @mithi_demo_order_item_base + item_no, @mithi_demo_customer, return_reason, return_status,
       price, IF(return_status IN ('rejected', 'refunded'), NOW(), NULL)
FROM mithi_demo_items
WHERE return_status IS NOT NULL;

INSERT INTO m10_details (return_id, kind, description)
SELECT @mithi_demo_return_base + item_no, IF(MOD(item_no, 2) = 1, 'return', 'refund'), return_note
FROM mithi_demo_items
WHERE return_status IS NOT NULL;

INSERT INTO m10_events (return_id, actor_id, event, note)
SELECT @mithi_demo_return_base + item_no, @mithi_demo_customer, 'Request submitted', return_note
FROM mithi_demo_items
WHERE return_status IS NOT NULL;

INSERT INTO m10_events (return_id, actor_id, event, note)
VALUES
    (@mithi_demo_return_base + 2, @mithi_demo_seller, 'Seller response', 'Reviewed the customer request.'),
    (@mithi_demo_return_base + 2, @mithi_demo_support, 'Escalated to administrator', 'Evidence reviewed and forwarded for a decision.'),
    (@mithi_demo_return_base + 2, @mithi_demo_admin, 'Request approved', 'Refund approved.'),
    (@mithi_demo_return_base + 3, @mithi_demo_seller, 'Request rejected', 'Our packing list shows one cup.'),
    (@mithi_demo_return_base + 3, @mithi_demo_customer, 'Dispute opened', 'The product listing included a saucer. Please review.'),
    (@mithi_demo_return_base + 4, @mithi_demo_seller, 'Seller response', 'Reviewed the customer request.'),
    (@mithi_demo_return_base + 4, @mithi_demo_support, 'Escalated to administrator', 'Evidence reviewed and forwarded for a decision.'),
    (@mithi_demo_return_base + 4, @mithi_demo_admin, 'Request approved', 'Refund approved.'),
    (@mithi_demo_return_base + 4, @mithi_demo_finance, 'Refund recorded', 'Simulated payout confirmed.');

INSERT INTO m10_disputes (return_id, complaint)
VALUES (@mithi_demo_return_base + 3, 'The product listing included a saucer. Please review.');

INSERT INTO m10_payouts (return_id, external_reference, recorded_by)
VALUES (@mithi_demo_return_base + 4, 'SIM-PAYOUT-004', @mithi_demo_finance);

-- Populate the completed-orders snapshot when its setup has been applied.
SET @mithi_demo_has_completed_orders = EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name = 'completed_orders'
      AND table_type = 'BASE TABLE'
);
SET @mithi_demo_completed_has_payment_method = EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'completed_orders' AND column_name = 'payment_method'
);
SET @mithi_demo_completed_sql = IF(
    @mithi_demo_has_completed_orders,
    CONCAT(
        'INSERT INTO completed_orders (order_id, order_no, user_id, payment_status, total, order_created_at, order_updated_at',
        IF(@mithi_demo_completed_has_payment_method, ', payment_method', ''),
        ') SELECT o.id, o.order_no, o.user_id, o.payment_status, o.total, o.created_at, o.updated_at',
        IF(@mithi_demo_completed_has_payment_method, ', demo_item.payment_method', ''),
        ' FROM orders AS o
         JOIN mithi_demo_items AS demo_item ON o.id = @mithi_demo_order_base + demo_item.item_no
         WHERE o.status = ''delivered'''
    ),
    'SELECT 1'
);
PREPARE mithi_demo_completed_insert FROM @mithi_demo_completed_sql;
EXECUTE mithi_demo_completed_insert;
DEALLOCATE PREPARE mithi_demo_completed_insert;

COMMIT;

DROP TEMPORARY TABLE mithi_demo_items;
