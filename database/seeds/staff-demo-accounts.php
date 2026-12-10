<?php
declare(strict_types=1);

return [
    'admin' => [
        'name' => 'Alex Rivera',
        'email' => 'alexadministrator@email.com',
        'password' => 'admin123',
        'role' => 'admin',
        'previous_emails' => ['admin@email.com', 'admin@example.test'],
    ],
    'support' => [
        'name' => 'Rae Flores',
        'email' => 'raecustomersupportstaff@email.com',
        'password' => 'CSmithi123',
        'role' => 'customer',
        'previous_emails' => ['customersupport@email.com', 'support@email.com', 'customersupport@example.test'],
    ],
    'finance' => [
        'name' => 'Nico Reyes',
        'email' => 'nicofinancestaff@email.com',
        'password' => 'Fmithi123',
        'role' => 'customer',
        'previous_emails' => ['finance@email.com', 'finance@example.test'],
    ],
];
