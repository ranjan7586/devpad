-- Run ONCE on an existing DevPad database after backing it up.
-- Existing notes are kept. Folder deletion moves notes to Unfiled.
CREATE TABLE IF NOT EXISTS folders (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    name VARCHAR(100) NOT NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_folder_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE notes MODIFY category ENUM('note','code','log','sheet') NOT NULL DEFAULT 'note';
ALTER TABLE notes ADD COLUMN folder_id CHAR(36) CHARACTER SET ascii COLLATE ascii_general_ci NULL AFTER pinned;
ALTER TABLE notes ADD INDEX idx_folder_updated (folder_id, updated_at);
ALTER TABLE notes ADD CONSTRAINT fk_notes_folder FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL;
