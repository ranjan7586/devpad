# DevPad

DevPad is a private, single-user developer notebook. Keep implementation notes, code snippets, daily logs, spreadsheets and saved HTTP requests in one workspace. PHP serves the UI and JSON endpoints directly; no Node.js build is required.

[Notebook](#notebook) · [Sheets](#sheets) · [API client](#api-client) · [Installation](#installation) · [Upgrades](#upgrades) · [Troubleshooting](#troubleshooting)

## Notebook

Choose **New note** or **New sheet** in the sidebar. DevPad supplies a timestamped title that you can replace. Notes and sheets autosave; check the save indicator before closing the page. API requests and workspace variables have separate, explicit Save actions.

- **Library:** Search titles, content and tags. Filter by pinned entries, code snippets, daily logs, sheets or folder. Pinned entries appear first, then recently updated entries. A query returns up to 500 matches.
- **Folders:** Use **+** beside **Pinned folders** for a pinned shortcut, or **All folders → New folder** for an unpinned folder. Search, open, rename, pin, unpin or delete folders in the manager. Deleting a folder moves its entries to **Unfiled**. Pinning an entry is independent of pinning its folder.
- **Entry actions:** Rename, tag, move between folders, pin, duplicate, download or delete an entry.
- **Workspace:** Switch between dark and light themes, collapse the desktop sidebar for focus, or use the mobile navigation drawer. Theme and desktop sidebar preferences are stored in the browser.

### Editors and files

**Type** organizes an entry as a note, code snippet, daily log or sheet. **Format** selects how to edit non-sheet content.

- **Rich text:** Use headings, fonts, sizes, bold, italic, underline, strikethrough, colors, highlights, alignment, indentation, lists, checklists, links, quotes and dividers. Undo, redo or clear formatting. Insert inline code or syntax-highlighted code blocks with a language picker and Copy action. Type three backticks followed by an optional language name and press Enter to start a block.
- **Text and code:** Choose plain text, Markdown, PHP, JavaScript, TypeScript, Python, SQL, JSON, HTML, CSS, Shell or Other code.
- **HTML preview:** Choose HTML and open the live preview. Refresh it manually or switch between full width, tablet (768 px) and phone (375 px). The preview runs in a sandboxed frame.
- **Import:** Use the sidebar **Import** action for text and source files up to 5 MB. CSV and TSV files create new sheets.
- **Download:** Choose the filename and extension. Plain text and code export as written. For rich text, choose `html` or `htm` to preserve formatting as a standalone page; other extensions export plain text.

### Keyboard shortcuts

| Action | Windows / Linux | macOS |
| --- | --- | --- |
| New rich-text note | Ctrl+N | Cmd+N |
| Focus library search | Ctrl+K | Cmd+K |
| Save current notebook entry | Ctrl+S | Cmd+S |

These shortcuts apply when the notebook has focus. In the API client, use **Save** for the current request.

## Sheets

Use text columns for free-form values and status columns for blank, **Yes**, **No**, **In progress** or **Blocked**.

- **Rows:** Use **+ Row** to append. Open **⋯** on a row number to insert above or below it. The first new cell receives focus. The menu appears on hover or stays visible on touch devices. You can also delete rows.
- **Columns:** Add, rename, delete, change type, insert before or after, drag to reorder, or drag an edge to resize.
- **Import into an existing sheet:** Preview the first five data rows, confirm whether the first row contains column names, and choose **Append** or **Replace**. Review warnings about skipped rows, columns or shortened cells before applying. The importer recognizes commas, tabs, semicolons and pipes.
- **Export:** CSV and TSV contain tabular values. JSON preserves the sheet structure. The sheet importer accepts delimited files, not exported sheet JSON.

Each sheet supports **1–30 columns**, **500 rows** and **5,000 characters per cell**. The file import limit is 5 MB.

## API client

Select the paper-plane icon below **Sheets** or choose **API client** in the sidebar. The client opens inside DevPad. Switching back to notes keeps the current request draft and response available until you reload the workspace.

### Send and save a request

1. Choose **+ New**, enter a request name such as **Create activity**, and type or select a collection name. Leave the collection blank for **Unfiled**.
2. Select GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. Enter an HTTP or HTTPS URL, for example `{{baseUrl}}/activities`.
3. Add query parameters and headers as key–value rows. Check a row to send it, uncheck it to keep it for later, or remove it. New requests include disabled `Content-Type` and `Accept` examples.
4. Choose an authorization method. For a payload, open **Body** and select Raw, JSON, Text, XML or URL encoded. Enter the serialized body directly. GET and HEAD do not accept bodies. A non-raw format sets the content type for a nonempty body unless you supply it explicitly.
5. Select **Send** or **Cancel** while a request is running. Inspect the HTTP status, elapsed time, response body and browser-visible headers. JSON responses are formatted when recognized.
6. Select **Save** to store the named request, including its settings and placeholders. Reopen it from Collections to edit, save changes or delete it. Change its collection name and save to move it.

### Authorization

| Mode | What to enter | What is sent |
| --- | --- | --- |
| No Auth | Nothing | No automatic credentials; manual headers still apply |
| Basic Auth | Username and password | HTTP Basic authorization |
| Bearer Token | Access token | `Authorization: Bearer <token>` |
| JWT Bearer | An already signed JWT | The JWT as a bearer token; DevPad does not sign it |
| API Key | Key name, value and placement | A header or query parameter |

Disable a conflicting manual header or remove a duplicate API key query parameter before sending.

### Workspace and dynamic variables

Open **Workspace variables**, enter one `key=value` per line and select **Save variables**. For example:

```text
baseUrl=https://api.example.com
projectId=42
```

Use `{{baseUrl}}/projects/{{projectId}}/activities` as the endpoint. Replace the example domain with your API. Variables also work in params, headers, authorization and the request body. Open **Variable reference** to search names and use cases, see sample values and copy placeholders.

For a POST request, select **JSON** and try this template:

```text
{
  "firstName": "{{randomFirstName}}",
  "email": "{{randomEmail}}",
  "quantity": {{randomInt}},
  "active": {{randomBoolean}},
  "createdAt": "{{isoTimestamp}}"
}
```

Quote strings; leave numbers and booleans unquoted. **Format JSON** indents the template without replacing placeholders. Invalid input stays unchanged. The browser resolves variables at send time, not when saving. Each send generates fresh values; repeated uses of the same name share a value within that request. Workspace names override matching built-ins.

| Built-in names | Use |
| --- | --- |
| `randomFirstName`, `randomLastName`, `randomFullName` | Profile names |
| `randomUsername`, `randomEmail`, `randomPhoneNumber` | Test account and contact fields |
| `randomCity`, `randomCompanyName` | Address and organization fields |
| `randomUUID`, `randomString` | UUID v4 or 12-character alphanumeric label |
| `randomInt`, `randomBoolean` | Integer from 1 to 1,000 or true/false |
| `timestamp`, `isoTimestamp` | Unix seconds or UTC ISO timestamp |

**Browser behavior:** Requests go directly from the browser to the target, not through a PHP proxy. Browser cookies are omitted. Cross-origin servers must allow the DevPad origin, method and headers through CORS and expose any custom response headers you need. HTTPS pages may block HTTP targets.

## Installation

Use PHP 8.1+ with PDO MySQL, mbstring and sessions, plus MySQL 8+, compatible MariaDB or TiDB Cloud. Serve only [public/](public/) as the web root. Keep configuration and database backups outside it.

### Fresh database

1. Create an empty database and an application user, or select a new empty TiDB database.
2. Import [schema.sql](database/schema.sql) into that database. It includes `folders`, `notes` and `api_client_items`. **Do not run upgrade scripts on a fresh installation.**
3. Copy [.env.example](.env.example) to `.env` in the project root. Set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` and `APP_TIMEZONE` (for example `Asia/Kolkata`). Use the database provider's host and port, not your local web address.
4. Generate an application password hash in a PHP CLI terminal:

```sh
php -r "echo password_hash('REPLACE_WITH_YOUR_PRIVATE_PASSWORD', PASSWORD_DEFAULT), PHP_EOL;"
```

Set `APP_PASSWORD_HASH` to the complete hash in double quotes. Sign in with the original password, not the hash or database password.

### Run locally

From the project root on Ubuntu or Windows with PHP on PATH:

```sh
php -S 127.0.0.1:8000 -t public
```

Open [DevPad locally](http://127.0.0.1:8000/). With Apache, map an alias such as `/devpad/` to the project's `public` directory (for example `/var/www/html/devpad/public` or `C:/devpad/public`). Then open [the Apache workspace](http://localhost/devpad/).

### TiDB Cloud and TLS

Use the cluster's connection details, including the full username. DevPad verifies the database server certificate. The CA file is selected from `DB_SSL_CA`, then PHP's `openssl.cafile`, then Ubuntu's `/etc/ssl/certs/ca-certificates.crt`. On XAMPP, an example override is `DB_SSL_CA=C:/xampp/apache/bin/curl-ca-bundle.crt`.

**Windows PowerShell with XAMPP's MariaDB client:**

```powershell
& "C:/xampp/mysql/bin/mysql.exe" -h YOUR_HOST -P 4000 -u YOUR_USER -p --ssl-ca="C:/xampp/apache/bin/curl-ca-bundle.crt" --ssl-verify-server-cert
```

**Ubuntu with the MySQL 8 client:**

```sh
mysql -h YOUR_HOST -P 4000 -u YOUR_USER -p --ssl-mode=VERIFY_IDENTITY --ssl-ca=/etc/ssl/certs/ca-certificates.crt
```

Replace the host, user and example port with your cluster settings. Enter the database password at the prompt. In the SQL client, replace `devpad` with your database name:

```sql
SHOW DATABASES;
USE devpad;
SELECT DATABASE();
SHOW TABLES;
```

End SQL statements with a semicolon. If the prompt shows `->` after an incomplete command, enter `\c` to clear it.

## Upgrades

Back up the existing database and verify the backup before changing its schema. Keep your existing `.env` and database. **Do not import the fresh schema over an existing installation.** Check the current tables and columns first, then apply only missing steps in order.

| Existing installation | Action |
| --- | --- |
| v1 without folders or sheet support | Run [migrate_v2.sql](database/migrate_v2.sql) once, then continue below |
| v2–v4 or upgraded v1 without `folders.pinned` | Run [migrate_v5.sql](database/migrate_v5.sql) once. Existing folders start unpinned. |
| Any existing installation missing `api_client_items` | Run [migrate_api_client.sql](database/migrate_api_client.sql) to enable saved requests and variables |
| All three tables and folder pinning already present | No additional migration for row insertion, authorization, JSON formatting or dynamic variables |

For example, after selecting the correct database, run the API client migration **inside the SQL client** using the local path to your checkout:

```sql
SOURCE C:/devpad/database/migrate_api_client.sql;
DESCRIBE api_client_items;
```

On Ubuntu, substitute the actual path, for example `/var/www/html/devpad/database/migrate_api_client.sql`. MySQL Workbench users can open and execute the same script against the selected schema.

Compare these counts before and after upgrading:

```sql
SELECT COUNT(*) AS total_notes FROM notes;
SELECT COUNT(*) AS total_folders FROM folders;
```

Skip the folder count if upgrading from a version without folders. If a migration stops midway, inspect the schema before retrying; individual DDL statements may already have committed. Refresh cached assets with Ctrl+Shift+R and confirm existing notes and sheets open correctly.

## Troubleshooting

- **Cannot connect to MySQL:** Check the PHP/Apache error log, database host, port, account, database name and readable CA bundle. Apache and CLI PHP may load different configuration files.
- **Library unavailable:** Confirm `api_client_items` exists in the database configured for DevPad and that the application user can read and write it.
- **Request failed:** Check the expanded endpoint, network, browser console, CORS settings and HTTP/HTTPS mismatch. A server response such as 401 or 404 is different from a browser-blocked request.
- **Unknown variable:** Check spelling and case in **Variable reference**. Define custom values in **Workspace variables**.

## Project map

| Path | Responsibility |
| --- | --- |
| [src/bootstrap.php](src/bootstrap.php) | Environment, sessions, CSRF checks, TLS and PDO connection |
| [public/index.php](public/index.php), [app.js](public/assets/app.js), [style.css](public/assets/style.css) | Workspace, navigation, notes, sheets, imports and exports |
| [rich-editor.js](public/assets/rich-editor.js), [preview.php](public/preview.php) | Rich text editor and sandboxed HTML preview |
| [client.php](public/client.php), [client.js](public/assets/client.js), [client.css](public/assets/client.css) | Embedded request builder, variable reference and response viewer |
| [public/api/](public/api/) | Authentication, notes, folders and API client persistence |
| [database/](database/) | Fresh schema and incremental migrations |

**Privacy:** DevPad uses password-based sessions, CSRF checks and parameterized queries. It is not a secret vault. Note content, saved authorization fields, headers, payloads and workspace variables are not encrypted by the application before database storage. Use test credentials, protect backups and use HTTPS for remote access.

