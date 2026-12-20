-- DevPad v5: run ONCE on a v2/v3/v4 database after taking a backup.
-- Keeps all folders and notes; newly introduced pinned flag defaults to 0.
ALTER TABLE folders ADD COLUMN pinned TINYINT(1) NOT NULL DEFAULT 0 AFTER name;
