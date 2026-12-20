<?php

declare(strict_types=1);
require_once __DIR__ . '/../src/bootstrap.php';

$ready = setupComplete();
$loggedIn = authenticated();
$config = [
    'csrf' => $_SESSION['csrf'],
    'authenticated' => $loggedIn,
    'configured' => $ready,
    'timezone' => config('APP_TIMEZONE', 'Asia/Kolkata'),
];
?><!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#101117">
    <meta name="description" content="DevPad — a private, fast workspace for notes, code and daily logs.">
    <title>DevPad — Your developer workspace</title>
    <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="assets/style.css?v=12">
</head>
<body>
<svg xmlns="http://www.w3.org/2000/svg" class="svg-defs" aria-hidden="true">
    <symbol id="i-command" viewBox="0 0 24 24"><path d="M9 7V5a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v14a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V5"/></symbol>
    <symbol id="i-sparkles" viewBox="0 0 24 24"><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3ZM19 18l.6 1.4L21 20l-1.4.6L19 22l-.6-1.4L17 20l1.4-.6L19 18Z"/></symbol>
    <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
    <symbol id="i-file" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></symbol>
    <symbol id="i-code" viewBox="0 0 24 24"><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-10-2 16"/></symbol>
    <symbol id="i-pin" viewBox="0 0 24 24"><path d="m16 3 5 5-2 1-3 5v3l-2 2-5-5-5 6 6-6-5-5 2-2h3l5-3 1-2Z"/></symbol>
    <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
    <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="7"/><path d="m16 16 5 5"/></symbol>
    <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 4v16M4 12h16"/></symbol>
    <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 3v12m-4-4 4 4 4-4M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></symbol>
    <symbol id="i-trash" viewBox="0 0 24 24"><path d="M4 7h16M10 3h4m-8 4 1 14h10l1-14M10 11v6m4-6v6"/></symbol>
    <symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></symbol>
    <symbol id="i-settings" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></symbol>
    <symbol id="i-moon" viewBox="0 0 24 24"><path d="M20.5 14.5A8.8 8.8 0 0 1 9.5 3.5 9 9 0 1 0 20.5 14.5Z"/></symbol>
    <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></symbol>
    <symbol id="i-log" viewBox="0 0 24 24"><path d="M4 5h16v14H4zM8 9h8M8 13h8M8 17h5"/></symbol>
    <symbol id="i-check" viewBox="0 0 24 24"><path d="m4 12 5 5L20 6"/></symbol>
    <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
    <symbol id="i-chevron" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></symbol>
    <symbol id="i-x" viewBox="0 0 24 24"><path d="M5 5l14 14M19 5 5 19"/></symbol>
    <symbol id="i-upload" viewBox="0 0 24 24"><path d="M12 16V3m-4 4 4-4 4 4M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></symbol>
    <symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></symbol>
    <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></symbol>
    <symbol id="i-folder" viewBox="0 0 24 24"><path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></symbol>
    <symbol id="i-table" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></symbol>
    <symbol id="i-more" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></symbol>
    <symbol id="i-eye" viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></symbol>
    <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4m-4 5a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/></symbol>
    <symbol id="i-monitor" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8m-4-4v4"/></symbol>
    <symbol id="i-tablet" viewBox="0 0 24 24"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M11 18h2"/></symbol>
    <symbol id="i-phone" viewBox="0 0 24 24"><rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/></symbol>
    <symbol id="i-keyboard" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M7 16h10"/></symbol>
</svg>
<script type="application/json" id="app-config"><?= json_encode($config, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) ?></script>

<?php if (!$ready): ?>
<div class="auth-shell">
    <div class="auth-glow"></div>
    <div class="auth-box">
        <div class="auth-logo"><span class="brand-mark">&lt;/&gt;</span><span>devpad<span class="brand-dot">.</span></span></div>
        <div class="auth-eyebrow"><span class="eyebrow-dot"></span> SELF-HOSTED WORKSPACE</div>
        <h1>One small setup.<br><span>Every idea, organized.</span></h1>
        <p class="auth-description">Your database isn't connected yet. Copy <code>.env.example</code> to <code>.env</code>, fill in the MySQL settings, and set <code>APP_PASSWORD_HASH</code>. Then refresh this page.</p>
        <div class="auth-notice">Read <strong>README.md</strong> for the exact Ubuntu installation commands.</div>
        <div class="auth-foot">100% self-hosted <span>·</span> Private by design <span>·</span> No cloud account</div>
    </div>
</div>
<?php elseif (!$loggedIn): ?>
<div class="auth-shell">
    <div class="auth-glow"></div>
    <div class="auth-box">
        <div class="auth-logo"><span class="brand-mark">&lt;/&gt;</span><span>devpad<span class="brand-dot">.</span></span></div>
        <div class="auth-eyebrow"><span class="eyebrow-dot"></span> YOUR PRIVATE WORKSPACE</div>
        <h1>Your thoughts.<br><span>One beautiful place.</span></h1>
        <p class="auth-description">Code snippets, daily logs, random ideas — organized and available whenever you need them.</p>
        <form id="login-form" class="login-form">
            <label for="password">Workspace password</label>
            <div class="password-wrap"><svg class="icon"><use href="#i-lock"></use></svg><input type="password" id="password" name="password" placeholder="Enter your password" autocomplete="current-password" required autofocus></div>
            <button type="submit" class="primary-btn login-button">Unlock workspace <svg class="icon"><use href="#i-arrow"></use></svg></button>
            <p id="login-error" class="form-error" role="alert"></p>
        </form>
        <div class="auth-foot">Protected with a session password <span>·</span> Powered by MySQL</div>
    </div>
    <div class="auth-aside"><span class="auth-aside-icon">✦</span><span>Less searching.<br>More building.</span></div>
</div>
<?php else: ?>
<div id="app" class="app">
    <aside class="rail" aria-label="Workspace navigation">
        <div class="rail-brand" title="DevPad">&lt;/&gt;</div>
        <div class="rail-divider"></div>
        <div class="rail-nav">
            <button class="rail-item active" data-filter="all" title="All notes" aria-label="All notes"><svg class="icon"><use href="#i-grid"></use></svg></button>
            <button class="rail-item" data-page="folders" title="Manage folders" aria-label="Manage folders"><svg class="icon"><use href="#i-folder"></use></svg></button>
            <button class="rail-item" data-filter="pinned" title="Pinned notes" aria-label="Pinned notes"><svg class="icon"><use href="#i-pin"></use></svg></button>
            <button class="rail-item" data-filter="code" title="Code snippets" aria-label="Code snippets"><svg class="icon"><use href="#i-code"></use></svg></button>
            <button class="rail-item" data-filter="log" title="Daily logs" aria-label="Daily logs"><svg class="icon"><use href="#i-clock"></use></svg></button>
            <button class="rail-item" data-filter="sheet" title="Sheets" aria-label="Sheets"><svg class="icon"><use href="#i-table"></use></svg></button>
            <a class="rail-item" href="#api-client" data-open-client title="API client" aria-label="API client"><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m21 3-7 18-4-8-8-4 19-6ZM10 13 21 3"/></svg></a>
        </div>
        <div class="rail-bottom">
            <button id="theme-toggle" class="rail-item" title="Switch theme" aria-label="Switch theme"><svg class="icon"><use href="#i-moon"></use></svg></button>
            <button id="logout-btn" class="rail-item" title="Sign out" aria-label="Sign out"><svg class="icon"><use href="#i-lock"></use></svg></button>
            <div class="rail-avatar" title="Your workspace">D</div>
        </div>
    </aside>

    <aside id="sidebar" class="sidebar" aria-label="Notes sidebar">
        <div class="sidebar-header">
            <div class="sidebar-brand">devpad<span>.</span><span class="sidebar-tag">/ workspace</span></div>
            <button id="close-sidebar" class="icon-btn sidebar-close" aria-label="Close sidebar"><svg class="icon"><use href="#i-x"></use></svg></button>
        </div>
        <div class="sidebar-body">
            <div class="sidebar-overline">YOUR LIBRARY</div>
            <div class="sidebar-title-row"><h2 id="filter-title">All notes</h2><span id="note-count" class="count-pill">0</span></div>
            <div class="search-wrap"><svg class="icon"><use href="#i-search"></use></svg><input id="search-input" type="search" placeholder="Search everything..." aria-label="Search notes"><kbd>⌘ K</kbd></div>
            <div class="create-actions">
                <button class="primary-btn new-note" id="new-note"><svg class="icon"><use href="#i-plus"></use></svg><span>New note</span><kbd>⌘ N</kbd></button>
                <button class="new-sheet-btn" id="new-sheet" title="Create a new spreadsheet note"><svg class="icon"><use href="#i-table"></use></svg><span>New sheet</span></button>
            </div>
            <a class="browse-folders-btn" href="#api-client" data-open-client>API client</a>
            <div class="folders-heading"><span>PINNED FOLDERS</span><button id="new-folder" class="icon-btn" title="Create and pin a folder" aria-label="Create and pin a folder"><svg class="icon"><use href="#i-plus"></use></svg></button></div>
            <div class="folders-list" id="folders-list" aria-label="Pinned folders"></div>
            <button type="button" id="open-folders" class="browse-folders-btn"><svg class="icon"><use href="#i-folder"></use></svg> All folders <span class="browse-folders-arrow">→</span></button>
            <div class="list-topline"><span id="list-heading">RECENT NOTES</span><button id="import-btn" class="subtle-action" title="Import text or code file"><svg class="icon"><use href="#i-upload"></use></svg> Import</button></div>
            <input id="import-file" type="file" hidden accept=".txt,.md,.php,.js,.jsx,.ts,.tsx,.py,.sql,.html,.css,.json,.xml,.yaml,.yml,.sh,.log,.csv,.tsv,.java,.go,.rs,.env,.ini,.conf,.rb,.vue,.vue,.java,.c,.cpp,.h,.cs,.swift,.kt,.text">
            <div id="notes-list" class="notes-list" role="listbox" aria-label="Saved notes"></div>
        </div>
        <div class="sidebar-footer">
            <div class="sidebar-storage"><span class="status-dot"></span> Private MySQL workspace</div>
            <span class="sidebar-footer-caption">All notes are stored on your server</span>
        </div>
    </aside>

    <main class="workspace">
        <header class="topbar">
            <div class="breadcrumb">
                <button id="sidebar-toggle" class="icon-btn sidebar-toggle" type="button" aria-label="Hide sidebar" aria-controls="sidebar" aria-expanded="true" title="Hide sidebar"><svg class="icon"><use href="#i-menu"></use></svg></button>
                <span class="breadcrumb-root">Workspace</span><svg class="icon crumb-chevron"><use href="#i-chevron"></use></svg><span id="breadcrumb-current">All notes</span>
            </div>
            <div class="top-actions"><span class="clock-chip"><span class="live-dot"></span><span id="ist-time">IST</span></span><span class="top-separator"></span><span class="top-profile"><span class="profile-dot">D</span> Personal space</span></div>
        </header>

        <iframe id="api-client-view" title="API client" hidden></iframe>
        <section id="folders-view" class="folder-manager" aria-label="Manage all folders" hidden>
            <div class="folder-manager-head">
                <div><div class="folder-manager-eyebrow">ORGANIZE YOUR WORKSPACE</div><h1>All folders</h1><p>Keep your library tidy. Pin the folders you use most to your sidebar.</p></div>
                <button type="button" id="manager-new-folder" class="primary-btn"><svg class="icon"><use href="#i-plus"></use></svg> New folder</button>
            </div>
            <div class="folder-manager-toolbar">
                <div class="folder-manager-search"><svg class="icon"><use href="#i-search"></use></svg><input id="folder-search" type="search" placeholder="Find a folder..." aria-label="Search folders"></div>
                <span id="folder-manager-count" class="folder-manager-count">0 folders</span>
            </div>
            <div class="folder-manager-grid" id="folder-manager-grid" aria-live="polite"></div>
        </section>
        <section id="welcome-view" class="welcome-view">
            <div class="welcome-content">
                <div class="welcome-art"><div class="art-grid"></div><div class="art-card art-card-back"><span>const ideas = [];</span></div><div class="art-card art-card-front"><svg class="icon"><use href="#i-code"></use></svg><span>your next great idea_</span><span class="art-cursor"></span></div><div class="art-orbit">✦</div></div>
                <div class="welcome-kicker">YOUR SPACE TO THINK</div>
                <h1>Everything starts<br>with a <em>little note.</em></h1>
                <p>Capture fleeting ideas, save useful snippets, and keep your daily development logs in one calm, organized place.</p>
                <button class="primary-btn welcome-button" id="welcome-new"><svg class="icon"><use href="#i-plus"></use></svg> Create your first note</button>
                <div class="welcome-shortcuts"><span><kbd>⌘</kbd> + <kbd>N</kbd> New note</span><span><kbd>⌘</kbd> + <kbd>K</kbd> Search</span></div>
            </div>
            <div class="welcome-footer">CRAFTED FOR DEVELOPERS <span>✦</span> MADE FOR FOCUS</div>
        </section>

        <section id="editor-view" class="editor-view" hidden>
            <div class="editor-top">
                <div class="editor-top-left"><span id="category-badge" class="category-badge">NOTE</span><span class="editor-muted">/</span><span id="created-label" class="editor-muted">Created just now</span></div>
                <div class="editor-top-right">
                    <span id="save-status" class="save-status"><svg class="icon"><use href="#i-check"></use></svg> Saved</span>
                    <button id="pin-btn" class="icon-btn" title="Pin/unpin note" aria-label="Pin note"><svg class="icon"><use href="#i-pin"></use></svg></button>
                    <button id="duplicate-btn" class="icon-btn" title="Duplicate note" aria-label="Duplicate note"><svg class="icon"><use href="#i-copy"></use></svg></button>
                    <button id="download-btn" class="outline-btn"><svg class="icon"><use href="#i-download"></use></svg><span>Export</span></button>
                    <button id="delete-btn" class="icon-btn danger-hover" title="Delete note" aria-label="Delete note"><svg class="icon"><use href="#i-trash"></use></svg></button>
                </div>
            </div>
            <div class="editor-header">
                <input id="note-title" class="note-title" aria-label="Note title" type="text" maxlength="180" placeholder="Untitled note" autocomplete="off" spellcheck="false">
                <div class="note-meta"><svg class="icon"><use href="#i-clock"></use></svg><span id="updated-label">Last edited just now</span><span class="meta-dot">·</span><span id="note-id-label">Personal workspace</span></div>
            </div>
            <div class="editor-tools">
                <div class="tool-select"><label for="note-category">TYPE</label><select id="note-category"><option value="note">📝 Note</option><option value="code">⌘ Code snippet</option><option value="log">◷ Daily log</option><option value="sheet">▦ Sheet</option></select></div>
                <span class="tool-divider"></span>
                <div class="tool-select" id="language-tool"><label for="note-language">FORMAT</label><select id="note-language"><option value="rich">✎ Rich text</option><option value="text">Plain text</option><option value="markdown">Markdown</option><option value="php">PHP</option><option value="javascript">JavaScript</option><option value="typescript">TypeScript</option><option value="python">Python</option><option value="sql">SQL</option><option value="json">JSON</option><option value="html">HTML</option><option value="css">CSS</option><option value="shell">Shell</option><option value="other">Other code</option></select></div>
                <span class="tool-divider"></span>
                <div class="tool-select folder-selector"><label for="note-folder">FOLDER</label><select id="note-folder"><option value="">Unfiled</option></select></div>
                <div class="tool-spacer"></div>
                <button type="button" id="preview-toggle" class="preview-toggle" aria-pressed="true" title="Show/hide live HTML preview" hidden><svg class="icon"><use href="#i-eye"></use></svg><span>Preview</span></button>
                <span class="editor-hint" id="editor-hint"><svg class="icon"><use href="#i-keyboard"></use></svg> Tab to indent</span>
            </div>
            <div id="sheet-view" class="sheet-view" hidden>
                <div class="sheet-actions"><div class="sheet-subtitle"><svg class="icon"><use href="#i-table"></use></svg> Spreadsheet editor <span id="sheet-size">0 rows · 0 columns</span></div><div class="sheet-buttons"><button type="button" id="sheet-import" class="outline-btn" title="Import rows from a CSV or TSV file (or drop a file onto the sheet)"><svg class="icon"><use href="#i-upload"></use></svg> Import CSV</button><input id="sheet-import-file" type="file" hidden accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"><button type="button" id="sheet-add-row" class="outline-btn"><svg class="icon"><use href="#i-plus"></use></svg> Row</button><button type="button" id="sheet-add-column" class="outline-btn"><svg class="icon"><use href="#i-plus"></use></svg> Column</button></div></div>
                <div class="sheet-scroller" tabindex="0"><table class="sheet-table" id="sheet-table" aria-label="Editable sheet"><thead></thead><tbody></tbody></table></div>
                <div class="sheet-tip">For rows, hover over the <strong>row number</strong> and click <strong>⋯</strong> to insert above or below. For columns, drag <strong>⠿</strong> to reorder, drag the <strong>right edge</strong> to resize, or click <strong>⋯</strong> for options. All changes autosave.</div>
            </div>
            <div class="editor-split" id="editor-split">
            <div class="rich-editor" id="rich-editor" hidden></div>
            <div class="code-editor" id="text-editor"><div class="editor-lines" id="line-numbers" aria-hidden="true">1</div><textarea id="note-content" aria-label="Note content" placeholder="Start typing your ideas, code snippets, daily logs..." autocomplete="off" autocapitalize="off" spellcheck="false" wrap="off"></textarea></div>
            <section class="html-preview" id="html-preview" aria-label="Live HTML preview" hidden>
                <div class="browser-bar">
                    <span class="browser-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                    <span class="browser-address"><svg class="icon"><use href="#i-lock"></use></svg><span id="preview-address">preview.local</span></span>
                    <div class="browser-actions">
                        <button type="button" class="browser-btn active" data-preview-width="100%" title="Full width" aria-label="Full width"><svg class="icon"><use href="#i-monitor"></use></svg></button>
                        <button type="button" class="browser-btn" data-preview-width="768px" title="Tablet (768px)" aria-label="Tablet width"><svg class="icon"><use href="#i-tablet"></use></svg></button>
                        <button type="button" class="browser-btn" data-preview-width="375px" title="Mobile (375px)" aria-label="Mobile width"><svg class="icon"><use href="#i-phone"></use></svg></button>
                        <button type="button" class="browser-btn" id="preview-refresh" title="Reload preview" aria-label="Reload preview"><svg class="icon"><use href="#i-refresh"></use></svg></button>
                    </div>
                </div>
                <div class="browser-viewport" id="preview-viewport"><iframe id="preview-frame" title="HTML preview" sandbox="allow-scripts allow-forms allow-modals allow-popups" referrerpolicy="no-referrer"></iframe></div>
            </section>
            </div>
            <div class="tags-row"><svg class="icon"><use href="#i-grid"></use></svg><label for="note-tags">TAGS</label><input type="text" id="note-tags" maxlength="255" placeholder="Add tags separated by commas (e.g. laravel, debugging)"></div>
            <footer class="editor-footer"><div><span class="footer-indicator"></span><span id="footer-save">All changes saved</span></div><div><span id="word-count">0 words</span><span class="footer-divider">·</span><span id="char-count">0 characters</span><span class="footer-divider">·</span><span id="line-count">1 line</span></div></footer>
        </section>
    </main>
</div>
<div id="mobile-overlay" class="mobile-overlay" hidden></div>
<dialog id="export-dialog" class="modal">
    <form id="export-form" class="modal-inner">
        <div class="modal-icon"><svg class="icon"><use href="#i-download"></use></svg></div>
        <h2>Export your note</h2>
        <p>Save a copy to your device in the format you choose. Your original stays safely in MySQL.</p>
        <label for="export-name">File name</label><input id="export-name" name="filename" type="text" required maxlength="150" placeholder="my-note">
        <label for="export-ext">File extension <span id="export-sheet-help" class="field-hint" hidden>(CSV/TSV opens in Excel; JSON preserves cell types)</span></label><div class="extension-field"><span>.</span><input id="export-ext" name="extension" type="text" value="txt" required maxlength="12" pattern="[a-zA-Z0-9]{1,12}" placeholder="txt" list="extensions"><datalist id="extensions"><option value="txt"><option value="md"><option value="php"><option value="js"><option value="ts"><option value="py"><option value="sql"><option value="json"><option value="html"><option value="css"><option value="log"><option value="sh"><option value="csv"><option value="tsv"></datalist></div>
        <div class="modal-footer"><button type="button" class="secondary-btn" data-close-dialog="export-dialog">Cancel</button><button type="submit" class="primary-btn"><svg class="icon"><use href="#i-download"></use></svg> Download file</button></div>
    </form>
</dialog>
<dialog id="delete-dialog" class="modal">
    <div class="modal-inner"><div class="modal-icon modal-icon-danger"><svg class="icon"><use href="#i-trash"></use></svg></div><h2>Delete this note?</h2><p>This will permanently remove the note from MySQL. This action can't be undone.</p><div class="modal-footer"><button type="button" class="secondary-btn" data-close-dialog="delete-dialog">Keep note</button><button type="button" class="danger-btn" id="confirm-delete">Delete note</button></div></div>
</dialog>
<dialog id="folder-dialog" class="modal">
    <form id="folder-form" class="modal-inner">
        <div class="modal-icon"><svg class="icon"><use href="#i-folder"></use></svg></div>
        <h2 id="folder-dialog-title">Create folder</h2>
        <p>Group related notes and sheets into a playlist-style collection.</p>
        <label for="folder-name">Folder name</label><input id="folder-name" type="text" required maxlength="100" placeholder="e.g. CRM Features, Git History">
        <div class="modal-footer"><button type="button" class="secondary-btn" data-close-dialog="folder-dialog">Cancel</button><button type="submit" class="primary-btn" id="folder-submit">Create folder</button></div>
    </form>
</dialog>
<dialog id="folder-delete-dialog" class="modal">
    <div class="modal-inner"><div class="modal-icon modal-icon-danger"><svg class="icon"><use href="#i-trash"></use></svg></div><h2>Delete folder?</h2><p>The folder will be removed, but <strong>its notes and sheets are kept</strong> and moved to Unfiled.</p><div class="modal-footer"><button type="button" class="secondary-btn" data-close-dialog="folder-delete-dialog">Cancel</button><button type="button" class="danger-btn" id="confirm-folder-delete">Delete folder</button></div></div>
</dialog>
<dialog id="csv-dialog" class="modal csv-modal">
    <form id="csv-form" class="modal-inner" method="dialog">
        <div class="modal-icon"><svg class="icon"><use href="#i-table"></use></svg></div>
        <h2>Import CSV into this sheet</h2>
        <p id="csv-summary" class="csv-summary"></p>
        <div class="csv-preview-wrap"><table class="csv-preview" id="csv-preview" aria-label="Preview of the first rows"></table></div>
        <label class="csv-check"><input type="checkbox" id="csv-header" checked> First row contains column names</label>
        <fieldset class="csv-modes">
            <legend>How should the rows be added?</legend>
            <label class="csv-mode"><input type="radio" name="csv-mode" value="append" checked><span><strong>Add to this sheet</strong><small>Rows are added below. Columns are matched by name; new names become new columns.</small></span></label>
            <label class="csv-mode"><input type="radio" name="csv-mode" value="replace"><span><strong>Replace this sheet</strong><small id="csv-replace-hint">All current columns and rows are replaced by the file.</small></span></label>
        </fieldset>
        <div id="csv-warnings" class="csv-warnings" hidden></div>
        <div class="modal-footer"><button type="button" class="secondary-btn" data-close-dialog="csv-dialog">Cancel</button><button type="submit" class="primary-btn" id="csv-submit"><svg class="icon"><use href="#i-upload"></use></svg> Import</button></div>
    </form>
</dialog>
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<?php endif; ?>
<script src="assets/rich-editor.js?v=10" defer></script>
<script src="assets/app.js?v=12" defer></script>
</body>
</html>

