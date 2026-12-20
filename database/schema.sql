-- Fresh installation schema, MySQL 8+ or compatible MariaDB.
-- Existing installations: run database/migrate_v2.sql once instead.
CREATE TABLE IF NOT EXISTS folders (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    name VARCHAR(100) NOT NULL,
    pinned TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_folder_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notes (
    id CHAR(36) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL,
    title VARCHAR(180) NOT NULL,
    content LONGTEXT NOT NULL,
    category ENUM('note','code','log','sheet') NOT NULL DEFAULT 'note',
    language VARCHAR(40) NOT NULL DEFAULT 'text',
    tags VARCHAR(255) NOT NULL DEFAULT '',
    pinned TINYINT(1) NOT NULL DEFAULT 0,
    folder_id CHAR(36) CHARACTER SET ascii COLLATE ascii_general_ci NULL,
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    INDEX idx_updated (updated_at),
    INDEX idx_pinned_updated (pinned, updated_at),
    INDEX idx_category_updated (category, updated_at),
    INDEX idx_folder_updated (folder_id, updated_at),
    CONSTRAINT fk_notes_folder FOREIGN KEY (folder_id) REFERENCES folders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_client_items (
    id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
    kind ENUM('request','variables') NOT NULL,
    content JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
