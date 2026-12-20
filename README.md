# DevPad v5 — Pinned folders + All folders

DevPad is a private, self-hosted PHP 8.1+ / MySQL 8+ notes application for Ubuntu. Apache can serve it from `/var/www/html/devpad/public` using an Alias; no Node.js build or external service is required.

## v5 row insertion enhancement (no migration)

Inside a Sheet, hover over a **row number** and click **⋯** to choose **Insert row above** or **Insert row below**. On touch devices, the row options button remains visible. The new empty row is inserted at the selected position, the first cell receives focus, existing row data is preserved, and changes use the existing autosave. The original **+ Row** toolbar button still appends a row, and the existing delete-row action is retained. The 500-row limit still applies.

**Upgrading an existing v5 installation:** back up the database, extract the updated source files over the existing application, keep your existing `.env` untouched, and hard-refresh the browser. **No SQL migration is needed for this enhancement.** The release ZIP intentionally excludes `.env` and personal SQL backups.

## What's new in v5

- **Pinned folders** appear in the normal notes sidebar as shortcuts. Other folders are **not** displayed there, but all existing folders and notes remain in MySQL.
- **All folders manager** opens from the folder icon in the left navigation rail or the **All folders** shortcut below pinned folders. Search folders, open their notes, pin or unpin, rename, delete, or create folders.
- **Unfiled** has its own card in All folders. Deleting a folder leaves its notes intact and moves them to Unfiled.
- **Quick create:** the `+` beside PINNED FOLDERS creates a folder already pinned; New folder in the management screen creates an unpinned folder.
- Folder pinning is **separate from pinning individual notes**. No changes to the notes or sheets table structures in this release.

## IMPORTANT: Upgrade an existing v4 database

**Back up your database first** (MySQL Workbench → Administration → Data Export → your DevPad schema → Export to Self-Contained File → Dump Structure and Data). Verify your `.sql` file exists, and don't delete your original database.

1. Download `devpad-v5-insert-rows.zip`. This ZIP contains the top-level `devpad/` directory; extract it to `/var/www/html/`, overwriting old code files **without removing or changing `.env`**. For instance:

   ```bash
   sudo unzip -o ~/Downloads/devpad-v5-insert-rows.zip -d /var/www/html
   ```

2. In **MySQL Workbench**, connect to your existing DevPad database and select it as **Set as Default Schema**. Select **File → Open SQL Script**, open `/var/www/html/devpad/database/migrate_v5.sql`, and execute it **once**:

   ```sql
   ALTER TABLE folders ADD COLUMN pinned TINYINT(1) NOT NULL DEFAULT 0 AFTER name;
   ```

   The migration adds one column to `folders`; old notes and folders are retained. Existing folders start **unpinned**, so your sidebar may initially show “No pinned folders yet” until you pin favorites from All folders. This is expected.

3. Refresh **http://localhost/devpad/**. Use Ctrl+Shift+R if the old JavaScript/CSS is cached. Your existing Apache Alias to `public/` can remain unchanged.

**Do not import `database/schema.sql` onto an existing database and do not re-run `migrate_v5.sql` after success.** If a migration fails, inspect the database schema before retrying; MySQL DDL may have committed even if a subsequent operation failed. Do not point `.env` to a new empty database if you want to keep existing notes.

If upgrading from DevPad v1, run `database/migrate_v2.sql` **once first** and then `database/migrate_v5.sql`. If upgrading from v2 or v3, apply `migrate_v5.sql` once. Releases v3 and v4 do not require an additional SQL migration.

### Confirm your data survived

Before and after the upgrade, run in Workbench:

```sql
SELECT COUNT(*) AS total_notes FROM notes;
SELECT COUNT(*) AS total_folders FROM folders;
```

For v5, inspect saved folder shortcuts:

```sql
SELECT id, name, pinned FROM folders ORDER BY pinned DESC, name;
```

Keep the SQL backup until all prior notes open normally.

## Fresh installation

Requirements: PHP 8.1+ with `pdo_mysql`, `mbstring`, and sessions; MySQL 8+ or recent compatible MariaDB. Install dependencies using your Ubuntu packages as appropriate (`php`, `php-mysql`, `php-mbstring`, `mysql-server`).

Create the MySQL database/user yourself. Import `database/schema.sql` **only on a fresh empty database**; it includes the `folders.pinned` column and the `notes` table. Fresh installations do **not** need to run `migrate_v2.sql` or `migrate_v5.sql`.

Copy `.env.example` to `.env`, configure `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, and `APP_TIMEZONE=Asia/Kolkata`. Generate the login password hash with PHP:

```bash
php -r 'echo password_hash("CHOOSE_YOUR_PRIVATE_PASSWORD", PASSWORD_DEFAULT), PHP_EOL;'
```

Paste the complete hash into `APP_PASSWORD_HASH="..."` in `.env`. Use your chosen original password to sign in. Do not expose `.env` to Apache; the web document root must point to **`public/`**, not the project root.

For local PHP development (separate from Apache):

```bash
cd /var/www/html/devpad
php -S 127.0.0.1:8000 -t public
```

## Existing features retained

- Notes, code snippets, daily logs, and spreadsheet-style sheets saved in MySQL, with auto-save and server-generated IST titles.
- Note pinning, tags, import, search, duplicate, and custom-file-extension download.
- Sheets with rows, **insert row above/below**, dropdown statuses, CSV/TSV import/export, JSON structural export, drag-to-reorder columns, insert column before/after, width resizing, and automatic saving.
- Compact editing chrome, full-height text/sheet editors, desktop sidebar collapse, and mobile sidebar drawer.
- Dark/light modes, password session, CSRF protection, parameterized SQL, keyboard shortcuts Ctrl/Cmd+N/K/S.

## Files

```text
.env.example
README.md
database/schema.sql        # fresh installs only
database/migrate_v2.sql    # upgrades from v1 only
database/migrate_v5.sql    # upgrades to v5 from v2/v3/v4, run once
src/bootstrap.php
public/index.php
public/api/auth.php
public/api/notes.php
public/api/folders.php
public/assets/app.js
public/assets/style.css
public/assets/favicon.svg
```

**Security:** this is a single-user personal tool, not a production secret vault. Notes are stored as plaintext in MySQL. Don't store private keys, customer secrets, credentials, or regulated data without appropriate protections and organizational authorization. Keep your SQL backups protected, restrict access to your local instance, and don't expose it publicly without HTTPS and access controls.

## API client

Open **API client** in the notes sidebar. Existing installations should run
[the API client migration](database/migrate_api_client.sql) in their DevPad
database to enable saved requests and variables. Fresh installs include it.
Name a request and enter a collection name to group it. Workspace variables
use one key=value per line; reference them as {{baseUrl}} in a URL, parameter,
header, or body. Saved headers, payloads and variables are stored in MySQL.

Requests run from your browser, without ambient cookies. Cross-origin APIs must
allow CORS and expose any custom response headers you want to inspect.
