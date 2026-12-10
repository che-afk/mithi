<?php
declare(strict_types=1);

final class Database
{
    private PDO $pdo;

    public static function connect(bool $emulatePrepares = false): PDO
    {
        $file = dirname(__DIR__, 2) . '/config/settings.php';
        $settings = is_file($file) ? require $file : [];
        $dsnOverride = getenv('DB_DSN');
        $dsn = $dsnOverride ?: ($settings['dsn'] ?? 'mysql:host=127.0.0.1;dbname=mithi_v2;charset=utf8mb4');
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => $emulatePrepares,
        ];

        $sslCa = getenv('DB_SSL_CA');
        if ($sslCa === false && !$dsnOverride) {
            $sslCa = $settings['ssl_ca'] ?? null;
        }
        if ($sslCa) {
            if (!is_readable($sslCa)) {
                throw new RuntimeException('The database TLS CA file is unreadable.');
            }
            if (PHP_VERSION_ID >= 80400) {
                $options[\Pdo\Mysql::ATTR_SSL_CA] = $sslCa;
                $options[\Pdo\Mysql::ATTR_SSL_VERIFY_SERVER_CERT] = true;
            } else {
                $options[PDO::MYSQL_ATTR_SSL_CA] = $sslCa;
                $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true;
            }
        }

        return new PDO(
            $dsn,
            (string)(getenv('DB_USER') !== false ? getenv('DB_USER') : ($settings['user'] ?? '')),
            (string)(getenv('DB_PASSWORD') !== false ? getenv('DB_PASSWORD') : ($settings['password'] ?? '')),
            $options
        );
    }

    public function __construct()
    {
        $this->pdo = self::connect();
    }

    public function query(string $sql, array $args = []): PDOStatement
    {
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($args);
        return $stmt;
    }

    public function id(): int { return (int)$this->pdo->lastInsertId(); }

    public function transaction(callable $work): mixed
    {
        $this->pdo->beginTransaction();
        try {
            $result = $work();
            $this->pdo->commit();
            return $result;
        } catch (Throwable $error) {
            $this->pdo->rollBack();
            throw $error;
        }
    }
}
