<?php
declare(strict_types=1);

$root = dirname(__DIR__, 2);
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';

if ($path === '/healthz') {
    http_response_code(204);
    return;
}

if (preg_match('~^/(employee|administrator)(/.*)?$~D', $path, $route)) {
    $portal = $route[1];
    $page = $route[2] ?? '/';
    putenv('MITHI_PORTAL='.$portal);

    if ($page === '/' || $page === '/login.html') {
        header('Cache-Control: no-store');
        header('Location: /'.$portal.'/'.$portal.'-login.php');
        return;
    }

    $pages = ['/'.$portal.'-login.php', '/'.$portal.'.php', '/api.php'];
    if (in_array($page, $pages, true)) {
        require $root.'/front-end'.$page;
        return;
    }

    $types = [
        'css' => 'text/css; charset=utf-8',
        'js' => 'text/javascript; charset=utf-8',
        'woff2' => 'font/woff2',
        'png' => 'image/png',
    ];
    if (preg_match('~^/assets/(?:brand|fonts|scripts|styles)/[a-z0-9.-]+$~iD', $page)) {
        $file = $root.'/front-end'.$page;
        $type = $types[pathinfo($page, PATHINFO_EXTENSION)] ?? null;
        if ($type && is_file($file)) {
            header('X-Content-Type-Options: nosniff');
            header('Content-Type: '.$type);
            if ($_SERVER['REQUEST_METHOD'] !== 'HEAD') {
                readfile($file);
            }
            return;
        }
    }

    http_response_code(404);
    return;
}

$seller = preg_match('~^/seller(?:/|$)~iD', $path) === 1;
putenv('MITHI_PORTAL='.($seller ? 'seller' : 'marketplace'));
require $root.'/back-end/marketplace-router.php';
