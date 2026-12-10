<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('CLI only'.PHP_EOL);
}

if ($argc !== 1) {
    fwrite(STDERR, 'Usage: php database/seeds/set-staff-passwords.php'.PHP_EOL);
    exit(1);
}

require dirname(__DIR__, 2).'/back-end/bootstrap.php';

$db = new Database();
$accounts = require __DIR__.'/staff-demo-accounts.php';

$db->transaction(function () use ($db, $accounts): void {
    foreach ($accounts as $role => $account) {
        $duty = $role === 'admin' ? null : $role;
        $existing = null;

        foreach ([$account['email'], ...$account['previous_emails']] as $email) {
            $row = $db->query(
                'SELECT u.id, u.role, s.duty FROM users u LEFT JOIN m10_staff s ON s.user_id = u.id
                 WHERE u.email = ? FOR UPDATE',
                [$email]
            )->fetch();

            if (!$row) {
                continue;
            }
            if ($row['role'] === $account['role'] && $row['duty'] === $duty) {
                $existing = $row;
                break;
            }
            if ($email === $account['email']) {
                throw new RuntimeException('The demo email '.$email.' belongs to an account with a different role.');
            }
        }

        $hash = password_hash($account['password'], PASSWORD_DEFAULT);
        if ($existing) {
            $db->query("UPDATE users SET email = ?, password_hash = ?, status = 'active' WHERE id = ?",
                [$account['email'], $hash, $existing['id']]);
        } else {
            $db->query("INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, ?, 'active')",
                [$account['name'], $account['email'], $hash, $account['role']]);
            if ($duty !== null) {
                $db->query('INSERT INTO m10_staff (user_id, duty) VALUES (?, ?)', [$db->id(), $duty]);
            }
        }
    }
});

echo 'Classroom staff accounts are ready.', PHP_EOL;
foreach ($accounts as $role => $account) {
    echo PortalAccess::ROLES[$role][1], ' | ', $account['email'], ' | ', $account['password'], PHP_EOL;
}
