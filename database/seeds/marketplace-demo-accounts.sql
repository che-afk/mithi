-- Mithi marketplace demo accounts.
-- Select your Mithi database before importing. Existing users tables need the split-name columns.
-- Customer: mayacustomer@gmail.com / Pass123
-- Seller:   linaseller@gmail.com / Pass123
-- Existing accounts keep their passwords, roles, and status on re-import.

CREATE TABLE IF NOT EXISTS `users` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `last_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `first_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(190) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password_hash` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('customer','seller','admin') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'customer',
  `status` enum('active','suspended','deleted') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `profile_image_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=5467956;

CREATE TABLE IF NOT EXISTS `stores` (
  `id` bigint unsigned NOT NULL,
  `owner_id` bigint unsigned NOT NULL,
  `name` varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL,
  `slug` varchar(140) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `logo_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `region` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rating` decimal(3,2) NOT NULL DEFAULT '0.00',
  `status` enum('pending','active','suspended') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] NONCLUSTERED */,
  UNIQUE KEY `uq_stores_slug` (`slug`),
  KEY `idx_stores_owner` (`owner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

START TRANSACTION;

INSERT INTO `users` (`last_name`, `first_name`, `email`, `password_hash`, `role`, `status`, `name`)
VALUES
    ('Cruz', 'Maya', 'mayacustomer@gmail.com',
     '$2y$10$fsXEQtdMFoFohbVKUCF8yOAWehRp8oNHILV5jcSBxXmXYgsI6cIMe', 'customer', 'active', 'Maya Cruz'),
    ('Santos', 'Lina', 'linaseller@gmail.com',
     '$2y$10$PRyjZpv.AS/bgkP6elaJounYOSfRUsIZAlGmLDsf3EAgTr/jwXHTC', 'seller', 'active', 'Lina Santos')
ON DUPLICATE KEY UPDATE id = users.id;

INSERT INTO `stores` (`id`, `owner_id`, `name`, `slug`, `status`)
SELECT (SELECT COALESCE(MAX(id), 0) + 1 FROM stores),
       seller.id, 'Sinta Studio', 'm10-demo-sinta', 'active'
FROM users AS seller
WHERE seller.email = 'linaseller@gmail.com'
  AND seller.role = 'seller'
  AND seller.status = 'active'
  AND NOT EXISTS (
      SELECT 1
      FROM stores AS owned_store
      WHERE owned_store.owner_id = seller.id
  )
ON DUPLICATE KEY UPDATE id = stores.id;

COMMIT;
