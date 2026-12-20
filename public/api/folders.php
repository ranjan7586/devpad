<?php

declare(strict_types=1);
require_once __DIR__ . '/../../src/bootstrap.php';

requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = (string) ($_GET['id'] ?? '');
if ($id !== '' && !validId($id)) {
    jsonResponse(['error' => 'Invalid folder ID.'], 400);
}
if ($method !== 'GET') {
    requireCsrf();
}

$db = database();
try {
    if ($method === 'GET' && $id === '') {
        $query = $db->query('SELECT f.id, f.name, f.pinned, f.created_at, f.updated_at, COUNT(n.id) AS note_count
            FROM folders f LEFT JOIN notes n ON n.folder_id = f.id
            GROUP BY f.id, f.name, f.pinned, f.created_at, f.updated_at ORDER BY f.pinned DESC, f.name ASC');
        jsonResponse(['folders' => $query->fetchAll()]);
    }
    if ($method === 'POST' && $id === '') {
        $body = requestJson();
        if (!isset($body['name']) || !is_string($body['name']) || array_diff(array_keys($body), ['name', 'pinned'])) {
            jsonResponse(['error' => 'Invalid folder fields.'], 422);
        }
        $name = validatedFolderName($body['name']);
        $pinned = $body['pinned'] ?? false;
        if (!is_bool($pinned)) jsonResponse(['error' => 'Pinned must be true or false.'], 422);
        $newId = uuidV4();
        $now = nowUtc();
        $query = $db->prepare('INSERT INTO folders (id, name, pinned, created_at, updated_at) VALUES (:id, :name, :pinned, :created_at, :updated_at)');
        $query->execute(['id' => $newId, 'name' => $name, 'pinned' => $pinned ? 1 : 0, 'created_at' => $now, 'updated_at' => $now]);
        jsonResponse(['folder' => ['id' => $newId, 'name' => $name, 'pinned' => $pinned, 'note_count' => 0]], 201);
    }
    if ($method === 'PATCH' && $id !== '') {
        $body = requestJson();
        $keys = array_keys($body);
        if (count($keys) !== 1 || !in_array($keys[0], ['name', 'pinned'], true)) {
            jsonResponse(['error' => 'Update a folder name or pinned state.'], 422);
        }
        $field = $keys[0];
        if ($field === 'name') {
            if (!is_string($body['name'])) jsonResponse(['error' => 'Folder name must be a string.'], 422);
            $value = validatedFolderName($body['name']);
        } else {
            if (!is_bool($body['pinned'])) jsonResponse(['error' => 'Pinned must be true or false.'], 422);
            $value = $body['pinned'] ? 1 : 0;
        }
        // $field comes from a strict allowlist, not an arbitrary user-supplied SQL identifier.
        $query = $db->prepare("UPDATE folders SET $field = :value, updated_at = :updated_at WHERE id = :id");
        $query->execute(['id' => $id, 'value' => $value, 'updated_at' => nowUtc()]);
        if ($query->rowCount() === 0) {
            $check = $db->prepare('SELECT 1 FROM folders WHERE id = :id');
            $check->execute(['id' => $id]);
            if (!$check->fetchColumn()) jsonResponse(['error' => 'Folder not found.'], 404);
        }
        jsonResponse(['folder' => ['id' => $id, $field => $body[$field]]]);
    }
    if ($method === 'DELETE' && $id !== '') {
        $query = $db->prepare('DELETE FROM folders WHERE id = :id');
        $query->execute(['id' => $id]);
        if ($query->rowCount() === 0) jsonResponse(['error' => 'Folder not found.'], 404);
        jsonResponse(['ok' => true]);
    }
    header('Allow: GET, POST, PATCH, DELETE');
    jsonResponse(['error' => 'Method not allowed.'], 405);
} catch (PDOException $e) {
    if ((int) ($e->errorInfo[1] ?? 0) === 1062) {
        jsonResponse(['error' => 'A folder with that name already exists.'], 409);
    }
    error_log('DevPad folder database error: ' . $e->getMessage());
    jsonResponse(['error' => 'Folder operation failed. Run the v2 database migration if upgrading.'], 503);
}

function validatedFolderName(string $rawName): string
{
    $name = trim($rawName);
    if ($name === '' || mb_strlen($name) > 100) {
        jsonResponse(['error' => 'Folder name must be 1–100 characters.'], 422);
    }
    return $name;
}
