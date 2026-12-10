param(
    [Alias('Port')]
    [ValidateRange(1, 65535)]
    [int]$EmployeePort = 8080,

    [ValidateRange(1, 65535)]
    [int]$AdministratorPort = 8081,

    [ValidateRange(1, 65535)]
    [int]$MarketplacePort = 8001,

    [ValidateRange(1, 65535)]
    [int]$SellerPort = 8002
)

$ErrorActionPreference = 'Stop'
$portals = [ordered]@{
    employee = $EmployeePort
    administrator = $AdministratorPort
    marketplace = $MarketplacePort
    seller = $SellerPort
}
if (@($portals.Values | Select-Object -Unique).Count -ne $portals.Count) {
    throw 'Choose a different port for each workspace.'
}

$candidates = @((Get-Command php.exe -ErrorAction SilentlyContinue).Source, 'C:\xampp\php\php.exe', 'C:\xampp1\php\php.exe')
$php = $candidates | Where-Object {
    $_ -and (Test-Path -LiteralPath $_) -and ([int](& $_ -r 'echo PHP_VERSION_ID;') -ge 80100)
} | Select-Object -First 1
if (-not $php) {
    throw 'PHP 8.1 or newer was not found. Add your XAMPP PHP folder to PATH.'
}

$marketplaceRoot = Join-Path $PSScriptRoot 'marketplace/dist'
if (-not (Test-Path -LiteralPath (Join-Path $marketplaceRoot 'index.html'))) {
    throw 'Build the marketplace first. In marketplace, run npm ci followed by npm run build.'
}

$documentRoot = Join-Path $PSScriptRoot 'front-end'
if (-not (Test-Path -LiteralPath (Join-Path $documentRoot 'employee-login.php'))) {
    throw 'The front-end directory is missing from this project.'
}

$modules = & $php -m
foreach ($required in @('PDO', 'pdo_mysql', 'fileinfo', 'mbstring')) {
    if ($modules -notcontains $required) {
        throw "PHP extension '$required' is missing. Enable it in php.ini and restart."
    }
}

foreach ($port in $portals.Values) {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $port)
    try {
        $listener.Start()
    } catch [Net.Sockets.SocketException] {
        throw "Could not bind port $port. Stop the server using it or choose another port."
    } finally {
        $listener.Stop()
    }
}

$servers = @{}
$previousPortal = [Environment]::GetEnvironmentVariable('MITHI_PORTAL', 'Process')
$previousSellerPort = [Environment]::GetEnvironmentVariable('MITHI_SELLER_PORT', 'Process')

try {
    $env:MITHI_SELLER_PORT = [string]$SellerPort
    foreach ($portal in $portals.Keys) {
        $env:MITHI_PORTAL = $portal
        $address = "127.0.0.1:$($portals[$portal])"
        $serveRoot = 'front-end'
        $router = 'back-end/local-router.php'
        if ($portal -in @('marketplace', 'seller')) {
            $serveRoot = 'marketplace/dist'
            $router = 'back-end/marketplace-router.php'
        }
        $servers[$portal] = Start-Process -FilePath $php -WorkingDirectory $PSScriptRoot -ArgumentList @(
            '-S', $address, '-t', $serveRoot, $router
        ) -WindowStyle Hidden -PassThru
    }

    Write-Host "Employee Portal sign-in at http://127.0.0.1:$EmployeePort/employee-login.php"
    Write-Host "Administrator Portal sign-in at http://127.0.0.1:$AdministratorPort/administrator-login.php"
    Write-Host "Marketplace at http://127.0.0.1:$MarketplacePort/"
    Write-Host "Seller Center at http://127.0.0.1:$SellerPort/seller/login"
    Write-Host 'Press Ctrl+C to stop the servers.'
    while ($true) {
        foreach ($portal in $servers.Keys) {
            if ($servers[$portal].HasExited) {
                throw "The $portal PHP server stopped on port $($portals[$portal])."
            }
        }
        Start-Sleep -Seconds 1
    }
} finally {
    foreach ($server in $servers.Values) {
        if (-not $server.HasExited) {
            Stop-Process -InputObject $server
        }
    }
    [Environment]::SetEnvironmentVariable('MITHI_PORTAL', $previousPortal, 'Process')
    [Environment]::SetEnvironmentVariable('MITHI_SELLER_PORT', $previousSellerPort, 'Process')
}
