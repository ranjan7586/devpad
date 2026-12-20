<?php

declare(strict_types=1);
require_once __DIR__ . '/../../src/bootstrap.php';

requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = (string) ($_GET['id'] ?? '');
if ($id !== '' && !validId($id)) {
    jsonResponse(['error' => 'Invalid note ID.'], 400);
}

if ($method !== 'GET') {
    requireCsrf();
}

$db = database();

try {
    if ($method === 'GET' && $id !== '') {
        $query = $db->prepare('SELECT * FROM notes WHERE id = :id');
        $query->execute(['id' => $id]);
        $note = $query->fetch();
        if (!$note) {
            jsonResponse(['error' => 'Note not found.'], 404);
        }
        jsonResponse(['note' => normalizeNote($note)]);
    }

    if ($method === 'GET') {
        $filter = (string) ($_GET['filter'] ?? 'all');
        $allowed = ['all', 'pinned', 'code', 'log', 'sheet', 'folder', 'unfiled'];
        if (!in_array($filter, $allowed, true)) {
            jsonResponse(['error' => 'Invalid filter.'], 400);
        }
        $search = trim((string) ($_GET['q'] ?? ''));
        if (mb_strlen($search) > 120) {
            jsonResponse(['error' => 'Search is too long.'], 400);
        }

        $clauses = [];
        $params = [];
        if ($filter === 'pinned') {
            $clauses[] = 'pinned = 1';
        } elseif (in_array($filter, ['code', 'log', 'sheet'], true)) {
            $clauses[] = 'category = :category';
            $params['category'] = $filter;
        }
        if ($filter === 'folder') {
            $folderId = (string) ($_GET['folder_id'] ?? '');
            if (!validId($folderId)) jsonResponse(['error' => 'Invalid folder ID.'], 400);
            $clauses[] = 'folder_id = :folder_filter';
            $params['folder_filter'] = $folderId;
        } elseif ($filter === 'unfiled') {
            $clauses[] = 'folder_id IS NULL';
        }
        if ($search !== '') {
            // Prepared parameters protect against SQL injection.
            $clauses[] = '(title LIKE :title OR content LIKE :content OR tags LIKE :tags)';
            $params['title'] = '%' . $search . '%';
            $params['content'] = '%' . $search . '%';
            $params['tags'] = '%' . $search . '%';
        }
        $where = $clauses ? 'WHERE ' . implode(' AND ', $clauses) : '';
        $sql = "SELECT id, title, CASE WHEN category = 'sheet' THEN 'Editable spreadsheet' ELSE LEFT(content, 220) END AS excerpt, category, language, tags, pinned, folder_id, created_at, updated_at FROM notes "
            . $where . ' ORDER BY pinned DESC, updated_at DESC, id DESC LIMIT 500';
        $query = $db->prepare($sql);
        $query->execute($params);
        $notes = array_map('normalizeNote', $query->fetchAll());
        jsonResponse(['notes' => $notes, 'limit' => 500]);
    }

    if ($method === 'POST') {
        $body = requestJson();
        $timezone = new DateTimeZone(config('APP_TIMEZONE', 'Asia/Kolkata'));
        $title = '📅 ' . (new DateTimeImmutable('now', $timezone))->format('d M Y · h:i A') . ' IST';
        $data = validateFields($body, [
            'title' => $title,
            'content' => '',
            'category' => 'note',
            'language' => 'text',
            'tags' => '',
            'pinned' => 0,
            'folder_id' => null,
        ]);
        validateFolderExists($db, $data['folder_id']);
        if ($data['category'] === 'sheet') validateSheetContent($data['content']);
        $id = uuidV4();
        $now = nowUtc();
        $query = $db->prepare('INSERT INTO notes (id, title, content, category, language, tags, pinned, folder_id, created_at, updated_at)
            VALUES (:id, :title, :content, :category, :language, :tags, :pinned, :folder_id, :created_at, :updated_at)');
        $query->execute([...$data, 'id' => $id, 'created_at' => $now, 'updated_at' => $now]);
        $query = $db->prepare('SELECT * FROM notes WHERE id = :id');
        $query->execute(['id' => $id]);
        jsonResponse(['note' => normalizeNote($query->fetch())], 201);
    }

    if ($method === 'PATCH' && $id !== '') {
        $body = requestJson();
        $data = validateFields($body, []);
        if (!$data) {
            jsonResponse(['error' => 'No fields to update.'], 400);
        }
        if (array_key_exists('folder_id', $data)) validateFolderExists($db, $data['folder_id']);
        if (isset($data['content']) || isset($data['category'])) {
            $existing = $db->prepare('SELECT category, content FROM notes WHERE id = :id');
            $existing->execute(['id' => $id]);
            $current = $existing->fetch();
            if (!$current) jsonResponse(['error' => 'Note not found.'], 404);
            if (($data['category'] ?? $current['category']) === 'sheet') {
                validateSheetContent($data['content'] ?? $current['content']);
            }
        }
        $changes = [];
        foreach ($data as $field => $value) {
            $changes[] = $field . ' = :' . $field;
        }
        $changes[] = 'updated_at = :updated_at';
        $data['updated_at'] = nowUtc();
        $data['id'] = $id;
        $query = $db->prepare('UPDATE notes SET ' . implode(', ', $changes) . ' WHERE id = :id');
        $query->execute($data);
        $query = $db->prepare('SELECT * FROM notes WHERE id = :id');
        $query->execute(['id' => $id]);
        $note = $query->fetch();
        if (!$note) {
            jsonResponse(['error' => 'Note not found.'], 404);
        }
        jsonResponse(['note' => normalizeNote($note)]);
    }

    if ($method === 'DELETE' && $id !== '') {
        $query = $db->prepare('DELETE FROM notes WHERE id = :id');
        $query->execute(['id' => $id]);
        if ($query->rowCount() === 0) {
            jsonResponse(['error' => 'Note not found.'], 404);
        }
        jsonResponse(['ok' => true]);
    }

    header('Allow: GET, POST, PATCH, DELETE');
    jsonResponse(['error' => 'Method not allowed.'], 405);
} catch (PDOException $e) {
    error_log('DevPad database error: ' . $e->getMessage());
    jsonResponse(['error' => 'Database operation failed. Please check the schema.'], 503);
} catch (Exception $e) {
    // Invalid application configuration / timezone.
    error_log('DevPad runtime error: ' . $e->getMessage());
    jsonResponse(['error' => 'Application configuration error.'], 503);
}

function validateFields(array $body, array $defaults): array
{
    $data = $defaults;
    foreach ($body as $field => $value) {
        if (!in_array($field, ['title', 'content', 'category', 'language', 'tags', 'pinned', 'folder_id'], true)) {
            jsonResponse(['error' => 'Unexpected field: ' . (string) $field], 400);
        }
        if ($field === 'folder_id') {
            if ($value !== null && (!is_string($value) || !validId($value))) {
                jsonResponse(['error' => 'Invalid folder ID.'], 422);
            }
            $data[$field] = $value;
            continue;
        }
        if ($field === 'pinned') {
            if (!is_bool($value)) {
                jsonResponse(['error' => 'Pinned must be true or false.'], 422);
            }
            $data[$field] = $value ? 1 : 0;
            continue;
        }
        if (!is_string($value)) {
            jsonResponse(['error' => $field . ' must be text.'], 422);
        }
        $limits = ['title' => 180, 'content' => 5 * 1024 * 1024, 'category' => 10, 'language' => 40, 'tags' => 255];
        if (strlen($value) > $limits[$field] * ($field === 'content' ? 1 : 4)) {
            jsonResponse(['error' => ucfirst($field) . ' is too long.'], 422);
        }
        if ($field === 'title') {
            $value = trim($value);
            if ($value === '') {
                $value = 'Untitled note';
            }
            if (mb_strlen($value) > 180) {
                jsonResponse(['error' => 'Title exceeds 180 characters.'], 422);
            }
        }
        if ($field === 'tags' && mb_strlen($value) > 255) {
            jsonResponse(['error' => 'Tags exceed 255 characters.'], 422);
        }
        if ($field === 'language' && mb_strlen($value) > 40) {
            jsonResponse(['error' => 'Language is too long.'], 422);
        }
        if ($field === 'category' && !in_array($value, ['note', 'code', 'log', 'sheet'], true)) {
            jsonResponse(['error' => 'Invalid category.'], 422);
        }
        $data[$field] = $value;
    }
    return $data;
}

function validateFolderExists(PDO $db, ?string $id): void
{
    if ($id === null) return;
    $query = $db->prepare('SELECT 1 FROM folders WHERE id = :id');
    $query->execute(['id' => $id]);
    if (!$query->fetchColumn()) jsonResponse(['error' => 'Folder no longer exists.'], 422);
}

function validateSheetContent(string $content): void
{
    try {
        $sheet = json_decode($content, true, 64, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        jsonResponse(['error' => 'Invalid sheet data.'], 422);
    }
    if (!is_array($sheet) || !isset($sheet['columns'], $sheet['rows']) ||
        !is_array($sheet['columns']) || !array_is_list($sheet['columns']) ||
        !is_array($sheet['rows']) || !array_is_list($sheet['rows']) ||
        count($sheet['columns']) < 1 || count($sheet['columns']) > 30 || count($sheet['rows']) > 500) {
        jsonResponse(['error' => 'Sheets support 1–30 columns and up to 500 rows.'], 422);
    }
    $columnIds = [];
    foreach ($sheet['columns'] as $column) {
        if (!is_array($column) || !isset($column['id'], $column['name'], $column['type']) ||
            !is_string($column['id']) || !preg_match('/^c[a-z0-9]{4,24}$/', $column['id']) ||
            !is_string($column['name']) || trim($column['name']) === '' || mb_strlen($column['name']) > 80 ||
            !in_array($column['type'], ['text', 'status'], true) || in_array($column['id'], $columnIds, true)) {
            jsonResponse(['error' => 'Invalid sheet column.'], 422);
        }
        // Optional per-column pixel widths (v3). Old v2 sheets without widths remain valid.
        if (array_key_exists('width', $column) &&
            (!is_int($column['width']) || $column['width'] < 120 || $column['width'] > 650)) {
            jsonResponse(['error' => 'Sheet column width must be between 120 and 650 pixels.'], 422);
        }
        $columnIds[] = $column['id'];
    }
    $rowIds = [];
    foreach ($sheet['rows'] as $row) {
        if (!is_array($row) || !isset($row['id'], $row['cells']) ||
            !is_string($row['id']) || !preg_match('/^r[a-z0-9]{4,24}$/', $row['id']) ||
            in_array($row['id'], $rowIds, true) || !is_array($row['cells'])) {
            jsonResponse(['error' => 'Invalid sheet row.'], 422);
        }
        $rowIds[] = $row['id'];
        foreach ($row['cells'] as $columnId => $value) {
            if (!in_array($columnId, $columnIds, true) || !is_string($value) || mb_strlen($value) > 5000) {
                jsonResponse(['error' => 'Invalid sheet cell.'], 422);
            }
        }
    }
}
