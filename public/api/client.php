<?php
declare(strict_types=1);
require_once __DIR__ . '/../../src/bootstrap.php';
requireAuth();
$method = $_SERVER['REQUEST_METHOD'];
if ($method !== 'GET') requireCsrf();
try {
    $db = database();
    if ($method === 'GET') {
        $items = $db->query('SELECT id, kind, content FROM api_client_items ORDER BY id')->fetchAll();
        jsonResponse(['items' => $items]);
    }
    $body = requestJson();
    $id = $body['id'] ?? '';
    if (!is_string($id) || !validId($id)) jsonResponse(['error'=>'Invalid item ID.'], 422);
    if ($method === 'DELETE') {
        $db->prepare("DELETE FROM api_client_items WHERE id=? AND kind='request'")->execute([$id]);
    } elseif ($method === 'PUT') {
        $kind = $body['kind'] ?? '';
        $data = $body['data'] ?? null;
        if (!in_array($kind, ['request','variables'], true) || !is_array($data)) jsonResponse(['error'=>'Invalid item.'], 422);
        $fields = $kind === 'variables' ? ['variables'] : ['name','collection','method','url','params','headers','body'];
        if ($kind === 'request') {
            foreach (['authMode','username','password','token','keyName','keyValue','placement','bodyType','rowData'] as $field) {
                if (array_key_exists($field, $data)) $fields[] = $field;
            }
        }
        foreach ($fields as $field) {
            if (!is_string($data[$field] ?? null)) jsonResponse(['error'=>'Missing or invalid field: '.$field], 422);
        }
        $content = json_encode(array_intersect_key($data, array_flip($fields)), JSON_THROW_ON_ERROR);
        $db->prepare('INSERT INTO api_client_items (id,kind,content) VALUES (?,?,?) ON DUPLICATE KEY UPDATE content=?')->execute([$id,$kind,$content,$content]);
    } else jsonResponse(['error'=>'Unsupported method.'], 405);
    jsonResponse(['ok'=>true]);
} catch (PDOException $e) {
    error_log($e->getMessage());
    jsonResponse(['error'=>'Library unavailable. Check the database connection and API client migration.'], 503);
}
