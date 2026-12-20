CREATE TABLE IF NOT EXISTS api_client_items (
    id CHAR(36) CHARACTER SET ascii PRIMARY KEY,
    kind ENUM('request','variables') NOT NULL,
    content JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
