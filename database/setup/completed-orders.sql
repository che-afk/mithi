-- A snapshot of purchase history. Run after orders exists and rerun to refresh.
-- Every delivered order belongs here, including orders that were later refunded.

CREATE TABLE IF NOT EXISTS completed_orders (
    order_id BIGINT UNSIGNED NOT NULL,
    order_no VARCHAR(30) NOT NULL,
    user_id BIGINT UNSIGNED DEFAULT NULL,
    payment_method VARCHAR(16) DEFAULT NULL,
    payment_status VARCHAR(16) NOT NULL,
    total DECIMAL(12, 2) NOT NULL,
    order_created_at DATETIME NOT NULL,
    order_updated_at DATETIME NOT NULL,
    PRIMARY KEY (order_id),
    KEY idx_completed_orders_user_created (user_id, order_created_at),
    CONSTRAINT fk_completed_orders_order
        FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Upgrade snapshots created before payment methods were included.
SET @mithi_completed_orders_upgrade = IF(
    EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = DATABASE() AND table_name = 'completed_orders' AND column_name = 'payment_method'
    ),
    'SELECT 1',
    'ALTER TABLE completed_orders ADD COLUMN payment_method VARCHAR(16) DEFAULT NULL AFTER user_id'
);
PREPARE mithi_completed_orders_upgrade FROM @mithi_completed_orders_upgrade;
EXECUTE mithi_completed_orders_upgrade;
DEALLOCATE PREPARE mithi_completed_orders_upgrade;

START TRANSACTION;

INSERT INTO completed_orders (
    order_id, order_no, user_id, payment_method, payment_status, total, order_created_at, order_updated_at
)
SELECT o.id, o.order_no, o.user_id,
       (SELECT p.method FROM payments p WHERE p.order_id = o.id ORDER BY p.id DESC LIMIT 1),
       o.payment_status, o.total, o.created_at, o.updated_at
FROM orders o
WHERE o.status = 'delivered'
ON DUPLICATE KEY UPDATE
    order_no = VALUES(order_no),
    user_id = VALUES(user_id),
    payment_method = VALUES(payment_method),
    payment_status = VALUES(payment_status),
    total = VALUES(total),
    order_created_at = VALUES(order_created_at),
    order_updated_at = VALUES(order_updated_at);

DELETE FROM completed_orders
WHERE NOT EXISTS (
    SELECT 1
    FROM orders
    WHERE orders.id = completed_orders.order_id
      AND orders.status = 'delivered'
);

COMMIT;
