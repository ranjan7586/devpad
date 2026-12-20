<?php

declare(strict_types=1);
require_once __DIR__ . '/../../src/bootstrap.php';

if (!setupComplete()) {
    jsonResponse(['error' => 'App is not configured. Complete the .env setup first.'], 503);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    jsonResponse(['error' => 'Method not allowed.'], 405);
}

requireCsrf();
$body = requestJson();
$action = $body['action'] ?? '';

if ($action === 'logout') {
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    jsonResponse(['ok' => true]);
}

if ($action !== 'login') {
    jsonResponse(['error' => 'Unknown action.'], 400);
}

$now = time();
$until = (int) ($_SESSION['login_lock_until'] ?? 0);
if ($until > $now) {
    jsonResponse(['error' => 'Too many attempts. Try again in 15 minutes.'], 429);
}

$password = $body['password'] ?? null;
if (!is_string($password) || strlen($password) > 4096) {
    jsonResponse(['error' => 'Incorrect password.'], 401);
}

if (!password_verify($password, config('APP_PASSWORD_HASH'))) {
    $_SESSION['login_failures'] = ((int) ($_SESSION['login_failures'] ?? 0)) + 1;
    if ($_SESSION['login_failures'] >= 8) {
        $_SESSION['login_lock_until'] = $now + 900;
        $_SESSION['login_failures'] = 0;
    }
    jsonResponse(['error' => 'Incorrect password.'], 401);
}

session_regenerate_id(true);
$_SESSION['authenticated'] = true;
$_SESSION['login_failures'] = 0;
$_SESSION['login_lock_until'] = 0;
$_SESSION['csrf'] = bin2hex(random_bytes(32));
jsonResponse(['ok' => true]);
