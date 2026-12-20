<?php

declare(strict_types=1);

// Keep all configuration and PHP internals OUTSIDE public/.
function loadDotEnv(string $file): void
{
    if (!is_file($file)) {
        return;
    }

    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !preg_match('/^([A-Z][A-Z0-9_]*)\s*=\s*(.*)$/', $line, $matches)) {
            continue;
        }
        $value = trim($matches[2]);
        if (strlen($value) >= 2 && (($value[0] === '"' && substr($value, -1) === '"') || ($value[0] === "'" && substr($value, -1) === "'"))) {
            $value = substr($value, 1, -1);
        }
        // Process environment variables take precedence over .env values.
        if (getenv($matches[1]) === false) {
            putenv($matches[1] . '=' . $value);
        }
    }
}

loadDotEnv(dirname(__DIR__) . '/.env');

function config(string $key, string $default = ''): string
{
    $value = getenv($key);
    return $value === false ? $default : $value;
}

function setupComplete(): bool
{
    return config('APP_PASSWORD_HASH') !== '' && config('DB_NAME') !== '' && config('DB_USER') !== '';
}

// Never leak raw PHP errors / stack traces into API responses.
ini_set('display_errors', '0');
ini_set('log_errors', '1');
ini_set('session.use_strict_mode', '1');
ini_set('session.use_only_cookies', '1');

$secureCookie = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
session_name('DEVPAD_SESSION');
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => $secureCookie,
    'httponly' => true,
    'samesite' => 'Strict',
]);
session_start();

if (empty($_SESSION['csrf'])) {
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header('Cache-Control: no-store');

function authenticated(): bool
{
    return setupComplete() && !empty($_SESSION['authenticated']);
}

function requireAuth(): void
{
    if (!authenticated()) {
        jsonResponse(['error' => 'Please sign in again.'], 401);
    }
}

function requireCsrf(): void
{
    $given = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($given) || !hash_equals((string) $_SESSION['csrf'], $given)) {
        jsonResponse(['error' => 'Your session has expired. Refresh the page.'], 419);
    }
}

function jsonResponse(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
    exit;
}

function requestJson(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > 6 * 1024 * 1024) {
        jsonResponse(['error' => 'Request is too large. Maximum note size is 5 MB.'], 413);
    }
    try {
        $decoded = json_decode($raw, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        jsonResponse(['error' => 'Invalid JSON request.'], 400);
    }
    // '{}' must remain a valid empty object for creating a new note.
    if (!is_array($decoded) || !str_starts_with(ltrim($raw), '{')) {
        jsonResponse(['error' => 'Expected a JSON object.'], 400);
    }
    return $decoded;
}

function database(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $host = config('DB_HOST', '127.0.0.1');
    $port = config('DB_PORT', '3306');
    $db = config('DB_NAME');
    if (!ctype_digit($port) || (int)$port < 1 || (int)$port > 65535) {
        jsonResponse(['error' => 'Invalid DB_PORT configuration.'], 503);
    }
    try {
        $caFile = config('DB_SSL_CA') ?: (ini_get('openssl.cafile') ?: '/etc/ssl/certs/ca-certificates.crt');
        if (!is_file($caFile) || !is_readable($caFile)) {
            jsonResponse(['error' => 'Database TLS certificate bundle is unreadable. Configure DB_SSL_CA with a readable CA bundle path.'], 503);
        }
        $pdo = new PDO(
            'mysql:host=' . $host . ';port=' . $port . ';dbname=' . $db . ';charset=utf8mb4',
            config('DB_USER'),
            config('DB_PASS'),
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
                PDO::ATTR_TIMEOUT => 5,
		PDO::MYSQL_ATTR_SSL_CA => $caFile,
		PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT => true,
            ]
        );
    } catch (PDOException $e) {
        error_log('DevPad database connection error: ' . $e->getMessage());
        jsonResponse(['error' => 'Cannot connect to MySQL. Check your .env settings and schema.'], 503);
    }
    try {
        ensureNotesTable($pdo);
    } catch (RuntimeException $e) {
        error_log('DevPad database setup error: ' . $e->getMessage());
        jsonResponse(['error' => 'Cannot initialize notes storage. Check database permissions and schema.'], 503);
    }
    return $pdo;
}

function ensureNotesTable(PDO $db): void
{
    try {
        $db->query('SELECT 1 FROM notes LIMIT 0');
        return;
    } catch (PDOException $e) {
        // Only a missing table should trigger setup, not other database errors.
        if ((int) ($e->errorInfo[1] ?? 0) !== 1146) {
            throw $e;
        }
    }

    $schema = file_get_contents(dirname(__DIR__) . '/database/schema.sql');
    if ($schema === false) {
        throw new RuntimeException('Cannot read database/schema.sql.');
    }
    // Execute each of the two trusted CREATE TABLE statements on fresh installs.
    foreach (preg_split('/;\s*(?:\r?\n|$)/', trim($schema)) ?: [] as $statement) {
        if (trim($statement) !== '') {
            $db->exec($statement);
        }
    }
}

function nowUtc(): string
{
    return gmdate('Y-m-d H:i:s');
}

function uuidV4(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    $hex = bin2hex($bytes);
    return substr($hex, 0, 8) . '-' . substr($hex, 8, 4) . '-' . substr($hex, 12, 4) . '-' . substr($hex, 16, 4) . '-' . substr($hex, 20);
}

function validId(string $id): bool
{
    return (bool) preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $id);
}

function normalizeNote(array $row): array
{
    $row['pinned'] = (bool) $row['pinned'];
    foreach (['created_at', 'updated_at'] as $key) {
        if (isset($row[$key])) {
            $row[$key] = str_replace(' ', 'T', (string) $row[$key]) . 'Z';
        }
    }
    return $row;
}
