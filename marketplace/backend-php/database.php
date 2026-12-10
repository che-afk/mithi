<?php
declare(strict_types=1);

require_once dirname(__DIR__, 2).'/back-end/src/Infrastructure/Database.php';

final class MarketplaceDatabase
{
    public static function connect(): PDO
    {
        $connection = Database::connect(true);
        $connection->exec("SET time_zone = '+00:00'");
        return $connection;
    }

    public static function ensureAddressDetails(PDO $connection): bool
    {
        static $available = null;
        if ($available !== null) {
            return $available;
        }
        try {
            if ($connection->query("SHOW COLUMNS FROM addresses LIKE 'house_no'")->fetch() === false) {
                $connection->exec(
                    'ALTER TABLE addresses
                     ADD COLUMN house_no VARCHAR(50) NULL AFTER street,
                     ADD COLUMN subdivision VARCHAR(100) NULL AFTER house_no,
                     ADD COLUMN landmark VARCHAR(100) NULL AFTER subdivision'
                );
            }
            $available = true;
        } catch (Throwable $error) {
            $available = false;
            try {
                $available = $connection->query("SHOW COLUMNS FROM addresses LIKE 'house_no'")->fetch() !== false;
            } catch (Throwable $retryError) {
                $available = false;
            }
            if (!$available) {
                error_log('Address detail columns unavailable: ' . $error->getMessage());
            }
        }
        return $available;
    }

    public static function ensureProfileImage(PDO $connection): void
    {
        if ($connection->query("SHOW COLUMNS FROM users LIKE 'profile_image_url'")->fetch() === false) {
            $connection->exec('ALTER TABLE users ADD COLUMN profile_image_url VARCHAR(255) NULL');
        }
    }

}
