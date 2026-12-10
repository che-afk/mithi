<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

require dirname(__DIR__, 2).'/back-end/src/Infrastructure/Database.php';

$catalog = [
    'electronics' => [
        'Electronics',
        [
            ['laptop', 'Laptop Computer', 21990, '70c5f85befae34e7e7c406b464d52ee3.jpg'],
            ['graphics-card', 'Triple-Fan Graphics Card', 15990, 'de35259eee59a3cf6707f8bf7e664cec.png'],
        ],
    ],
    'jewelry' => [
        'Jewelry',
        [
            ['navy-bracelet', 'Navy Braided Bracelet', 179, '19e7b18ed4dd73b43d9c15f986bf6d58.jpg'],
            ['sky-blue-bracelet', 'Sky Blue Braided Bracelet', 179, '23ab5e9466ebaa7389571eb13df50867.jpg'],
            ['lavender-bracelet', 'Lavender Braided Bracelet', 179, '2c214f8715b593637702ef13016b6419.jpg'],
            ['green-bracelet', 'Green Braided Bracelet', 179, 'ce51b71d84614f0b3e9a0effba25e085.jpg'],
        ],
    ],
    'art-supplies' => [
        'Art Supplies',
        [
            ['dual-tip-markers', 'Dual-Tip Marker Set', 449, '09c392834bc8d54501ce3e62d5c38ec4.jpg'],
            ['marker-case', 'Assorted Markers with Carry Case', 899, 'e486b025ffce07376b86c42b142e0c20.jpg'],
            ['watercolor-palette', 'Watercolor Palette Set', 349, '7ac2ee38d92e41566bc29e113dff8f87.jpg'],
            ['paint-tubes', 'Color Paint Tube Set', 399, 'a52dae85b1a1bfd0367356eec7f9e647.jpg'],
            ['oil-paints', 'Oil Paint Set', 699, '416b3c90a4a971fc7cec7189fa011bf1.jpg'],
            ['drawing-pencil-kit', 'Drawing Pencil Kit', 549, '5d1bd13280e518abe1414f77ac98fa17.jpg'],
            ['sketch-pencil-set', 'Sketch Pencil Set with Case', 499, 'd3aec9d23fed522ba6bc08699b4a0d2a.jpg'],
        ],
    ],
    'wellness' => [
        'Wellness',
        [
            ['bar-soap', 'Safeguard Pure White Bar Soap', 55, '32fbdd6d181f6e5843d01423ffb5e956.jpg'],
        ],
    ],
    'home' => [
        'Home',
        [
            ['dish-soap', 'Dawn Antibacterial Dish Soap', 249, 'a9449c35abe8cf8dd9606396ce57e310.jpg'],
        ],
    ],
    'food' => [
        'Food',
        [
            ['peanut-butter', 'Peanut Butter', 159, '741a50a7462371c976a6382c5aa9b641.jpg'],
            ['chocolate-spread', 'Chocolate Spread', 149, 'bc0d1491c9ae6f3b84ecdaf4f6526b73.jpg'],
            ['strawberry-spread', 'Strawberry Spread', 149, 'da2c4d295237c88059af08243b3ec941.jpg'],
            ['assorted-spreads', 'Assorted Spreads Bundle', 599, '8ac7d26ba52101819491f51c8473e665.jpg'],
        ],
    ],
    'automotive' => [
        'Automotive',
        [
            ['car-protectant', 'Car Interior Protectant', 299, '0c1dded10bbb120e2159cad03ce2e513.png'],
        ],
    ],
    'books' => [
        'Books',
        [
            ['manga-collection', 'Assorted Manga Volumes', 899, '4dc3fded9885780ff94051e5717f60aa.jpg'],
        ],
    ],
];

$imageDirectory = dirname(__DIR__, 2).'/marketplace/backend-php/images/seller-products';
$db = new Database();

$created = $db->transaction(function () use ($db, $catalog, $imageDirectory): int {
    $email = 'marketplace-catalog@example.test';
    $db->query(
        "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'seller')
         ON DUPLICATE KEY UPDATE id = id",
        ['Mithi Demo Shop', $email, password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT)]
    );
    $owner = $db->query('SELECT id, role FROM users WHERE email = ?', [$email])->fetch();
    if ($owner['role'] !== 'seller') {
        throw new RuntimeException('The demo catalog email belongs to a non-seller account.');
    }

    $storeSlug = 'mithi-demo-catalog';
    $db->query(
        'INSERT INTO stores (owner_id, name, slug, description, region) VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE id = id',
        [$owner['id'], 'Mithi Demo Shop', $storeSlug, 'Sample listings with photos from the Mithi marketplace.', 'Region III (Central Luzon)']
    );
    $store = $db->query('SELECT id, owner_id FROM stores WHERE slug = ?', [$storeSlug])->fetch();
    if ($store['owner_id'] !== $owner['id']) {
        throw new RuntimeException('The demo catalog store belongs to another seller.');
    }

    $created = 0;
    foreach ($catalog as $categorySlug => [$categoryName, $products]) {
        $db->query(
            'INSERT INTO categories (name, slug) VALUES (?, ?) ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)',
            [$categoryName, $categorySlug]
        );
        $categoryId = $db->id();

        foreach ($products as [$slug, $name, $price, $filename]) {
            $productSlug = 'mithi-demo-'.$slug;
            if ($db->query('SELECT 1 FROM products WHERE store_id = ? AND slug = ?', [$store['id'], $productSlug])->fetchColumn()) {
                continue;
            }
            if (!is_readable($imageDirectory.'/'.$filename)) {
                throw new RuntimeException('Missing demo product image: '.$filename);
            }

            $db->query(
                "INSERT INTO products (store_id, category_id, name, slug, base_price, status)
                 VALUES (?, ?, ?, ?, ?, 'active')",
                [$store['id'], $categoryId, $name, $productSlug, $price]
            );
            $productId = $db->id();
            $db->query(
                'INSERT INTO product_images (product_id, url, alt) VALUES (?, ?, ?)',
                [$productId, '/api/images/seller-products/'.$filename, $name]
            );
            $db->query('INSERT INTO inventory (product_id, quantity) VALUES (?, ?)', [$productId, 12]);
            $created++;
        }
    }

    return $created;
});

printf("Marketplace demo products added: %d\n", $created);
