(() => {
  'use strict';

  const cfg = JSON.parse(document.querySelector('#app-config').textContent);
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
  const modifier = isMac ? '⌘' : 'Ctrl';
  $$('kbd').forEach((key) => { key.textContent = key.textContent.replaceAll('⌘', modifier); });

  // Global loader: a top progress bar plus a small status pill, shown while any
  // user-triggered request is in flight. Background autosaves pass { quiet: true }.
  const loader = (() => {
    const SHOW_DELAY = 120;  // skip the flash for instant responses
    const MIN_VISIBLE = 350; // once shown, stay long enough to be readable
    const labels = { GET: 'Loading…', POST: 'Saving…', PATCH: 'Saving…', DELETE: 'Deleting…' };
    let root = null, text = null, pending = [], showTimer = 0, hideTimer = 0, shownAt = 0;
    function build() {
      if (root) return;
      root = document.createElement('div');
      root.className = 'global-loader';
      root.setAttribute('role', 'status');
      root.setAttribute('aria-live', 'polite');
      root.innerHTML = '<div class="global-loader-bar"></div><div class="global-loader-pill"><span class="global-loader-spin"></span><span class="global-loader-text"></span></div>';
      text = root.querySelector('.global-loader-text');
      document.body.appendChild(root);
    }
    function refresh() {
      const label = pending.length ? labels[pending[pending.length - 1]] || 'Working…' : '';
      if (text && label) text.textContent = label;
    }
    function show() {
      build();
      refresh();
      shownAt = Date.now();
      root.classList.add('is-active');
      document.documentElement.classList.add('is-busy');
    }
    function hide() {
      if (!root) return;
      root.classList.remove('is-active');
      document.documentElement.classList.remove('is-busy');
    }
    return {
      start(method) {
        pending.push(method);
        clearTimeout(hideTimer);
        if (root?.classList.contains('is-active')) refresh();
        else if (!showTimer) showTimer = setTimeout(() => { showTimer = 0; if (pending.length) show(); }, SHOW_DELAY);
        let done = false;
        return () => {
          if (done) return;
          done = true;
          pending.splice(pending.lastIndexOf(method), 1);
          if (pending.length) { refresh(); return; }
          clearTimeout(showTimer);
          showTimer = 0;
          if (!root?.classList.contains('is-active')) return;
          hideTimer = setTimeout(hide, Math.max(0, MIN_VISIBLE - (Date.now() - shownAt)));
        };
      },
    };
  })();

  async function api(endpoint, method = 'GET', body = undefined, { quiet = false } = {}) {
    const finish = quiet ? () => {} : loader.start(method);
    try {
      return await request(endpoint, method, body);
    } finally {
      finish();
    }
  }

  async function request(endpoint, method, body) {
    const options = {
      method,
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json', 'X-CSRF-Token': cfg.csrf },
    };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(`api/${endpoint}`, options);
    } catch (_) {
      throw new Error('Could not reach the server. Check your connection.');
    }
    let data = {};
    try { data = await response.json(); } catch (_) { /* Display a useful error below. */ }
    if (!response.ok) {
      if (response.status === 401 && cfg.authenticated) {
        window.location.reload();
      }
      throw new Error(data.error || `Request failed (${response.status})`);
    }
    return data;
  }

  if (!cfg.configured) return;

  const loginForm = $('#login-form');
  if (!cfg.authenticated) {
    loginForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = loginForm.querySelector('button[type=submit]');
      const error = $('#login-error');
      button.disabled = true;
      error.textContent = '';
      try {
        await api('auth.php', 'POST', { action: 'login', password: $('#password').value });
        window.location.reload();
      } catch (problem) {
        error.textContent = problem.message;
        button.disabled = false;
        $('#password').focus();
      }
    });
    return;
  }

  const state = {
    active: null, list: [], filter: 'all', search: '', dirty: false,
    savePromise: null, saveTimer: null, searchTimer: null,
    loadGeneration: 0, toastTimer: null, changingNote: false,
    // navToken: bumped by every note navigation, so a slower, older request can never
    // replace the note the user switched to. editorNoteId: the note currently on screen.
    navToken: 0, editorNoteId: null,
    folders: [], folderId: null, folderEditId: null, folderDeleteId: null, folderCreatePinned: false, page: 'notes', sheet: null,
    editorLanguage: null,
  };

  // Rich-text editor (assets/rich-editor.js). Used when a note's FORMAT is "Rich text".
  const rich = window.DevPadRich.create({
    mount: $('#rich-editor'),
    placeholder: 'Start writing… select text to format it with the toolbar above.',
    onChange: () => { updateCounts(); scheduleSave(); },
    onError: (message) => notify(message, true),
  });

  function isRichNote() {
    return Boolean(state.active) && state.active.category !== 'sheet' && $('#note-language').value === 'rich';
  }

  function syncEditorMode() {
    const isSheet = state.active?.category === 'sheet';
    const richMode = isRichNote();
    $('#text-editor').hidden = isSheet || richMode;
    $('#rich-editor').hidden = !richMode;
    $('#editor-hint').hidden = isSheet || richMode;
  }

  const icons = {
    file: '<svg class="icon"><use href="#i-file"></use></svg>',
    search: '<svg class="icon"><use href="#i-search"></use></svg>',
    pin: '<svg class="icon"><use href="#i-pin"></use></svg>',
    folder: '<svg class="icon"><use href="#i-folder"></use></svg>',
    table: '<svg class="icon"><use href="#i-table"></use></svg>',
  };
  const typeLabels = { note: 'NOTE', code: 'CODE', log: 'LOG', sheet: 'SHEET' };
  const filterLabels = { all: 'All notes', pinned: 'Pinned', code: 'Code snippets', log: 'Daily logs', sheet: 'Sheets', unfiled: 'Unfiled' };
  const languageExtensions = {
    rich: 'html', text: 'txt', markdown: 'md', sheet: 'csv', php: 'php', javascript: 'js', typescript: 'ts',
    python: 'py', sql: 'sql', json: 'json', html: 'html', css: 'css', shell: 'sh', other: 'txt',
  };

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[char]));
  }

  function notify(message, error = false) {
    const node = $('#toast');
    node.textContent = message;
    node.classList.toggle('error', error);
    node.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => node.classList.remove('show'), 3600);
  }

  function localDate(date) {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
    }).format(date);
  }

  function dateLabel(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'Unknown date';
    const today = localDate(new Date());
    const yesterday = localDate(new Date(Date.now() - 86400000));
    const relevant = localDate(date);
    if (relevant === today) return 'Today';
    if (relevant === yesterday) return 'Yesterday';
    return relevant;
  }

  function updateClock() {
    $('#ist-time').textContent = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true,
    }).format(new Date()) + ' IST';
  }
  updateClock();
  setInterval(updateClock, 30000);

  function setStatus(kind) {
    const saved = $('#save-status');
    const footer = $('#footer-save');
    saved.classList.toggle('is-saving', kind === 'saving' || kind === 'unsaved');
    saved.classList.toggle('is-error', kind === 'error');
    const label = { saved: 'Saved', unsaved: 'Unsaved', saving: 'Saving...', error: 'Save failed' }[kind];
    saved.innerHTML = (kind === 'saved' ? '<svg class="icon"><use href="#i-check"></use></svg>' : '<svg class="icon"><use href="#i-clock"></use></svg>') + ' ' + label;
    footer.textContent = { saved: 'All changes saved', unsaved: 'Unsaved changes', saving: 'Saving to MySQL...', error: 'Save failed — retry with Ctrl+S' }[kind];
    $('.footer-indicator').style.background = kind === 'error' ? 'var(--danger)' : kind === 'saved' ? 'var(--success)' : 'var(--accent)';
  }

  function renderList() {
    const folder = state.folders.find((item) => item.id === state.folderId);
    const label = state.filter === 'folder' ? (folder?.name || 'Folder') : filterLabels[state.filter];
    $('#filter-title').textContent = label;
    if (state.page === 'notes') $('#breadcrumb-current').textContent = label;
    $('#list-heading').textContent = state.filter === 'folder' ? 'IN THIS FOLDER' : 'RECENT NOTES';
    $('#note-count').textContent = state.list.length >= 500 ? '500+' : String(state.list.length);
    const root = $('#notes-list');
    if (!state.list.length) {
      root.innerHTML = `<div class="list-blank">${icons.search}${state.search ? 'No results for this search.<br>Try a different word.' : 'Nothing here yet.<br>Create a note to get started.'}</div>`;
      return;
    }
    root.innerHTML = state.list.map((note) => {
      const preview = note.category === 'sheet' ? 'Spreadsheet · Edit rows, columns and statuses' : (note.language === 'rich' ? window.DevPadRich.htmlToText(note.excerpt || '') : (note.excerpt || '')).replace(/\s+/g, ' ').trim().slice(0, 115);
      const selected = state.active?.id === note.id;
      return `<button type="button" class="note-card${selected ? ' selected' : ''}" role="option" aria-selected="${selected}" data-id="${escapeHTML(note.id)}">
        <span class="note-card-title"><strong>${escapeHTML(note.title)}</strong>${note.pinned ? icons.pin : ''}</span>
        <span class="note-card-preview">${note.category === 'sheet' ? icons.table : ''}${escapeHTML(preview || 'Empty note — start writing something...')}</span>
        <span class="note-card-bottom"><span class="note-date">${escapeHTML(dateLabel(note.updated_at))}</span><span class="mini-type">${escapeHTML(typeLabels[note.category] || 'NOTE')}</span></span>
      </button>`;
    }).join('');
  }

  async function loadNotes(openFirst = false, { quiet = false } = {}) {
    const currentLoad = ++state.loadGeneration;
    const navAtStart = state.navToken;
    try {
      const params = new URLSearchParams({ filter: state.filter, q: state.search });
      if (state.filter === 'folder' && state.folderId) params.set('folder_id', state.folderId);
      const result = await api('notes.php?' + params.toString(), 'GET', undefined, { quiet });
      if (currentLoad !== state.loadGeneration) return;
      state.list = result.notes;
      renderList();
      // Only auto-open if the user hasn't already opened or created a note meanwhile.
      if (openFirst && state.page === 'notes' && state.navToken === navAtStart) {
        if (state.list.length) await openNote(state.list[0].id);
        else showWelcome();
      }
    } catch (problem) {
      if (currentLoad === state.loadGeneration) notify(problem.message, true);
    }
  }

  function showWelcome() {
    ++state.navToken;
    state.active = null;
    state.editorNoteId = null;
    state.dirty = false;
    $('#editor-view').hidden = true;
    $('#folders-view').hidden = true;
    $('#welcome-view').hidden = false;
    renderList();
  }

  function formatTime(iso) {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric',
      hour: 'numeric', minute: '2-digit', hour12: true,
    }).format(new Date(iso)) + ' IST';
  }

  function updateCounts() {
    if (state.active?.category === 'sheet' && state.sheet) {
      const rows = state.sheet.rows.length;
      const columns = state.sheet.columns.length;
      $('#word-count').textContent = rows + (rows === 1 ? ' row' : ' rows');
      $('#char-count').textContent = columns + (columns === 1 ? ' column' : ' columns');
      $('#line-count').textContent = 'Sheet';
      $('#sheet-size').textContent = `${rows} rows · ${columns} columns`;
      return;
    }
    const value = isRichNote() ? rich.getText() : $('#note-content').value;
    const lineCount = (value.match(/\n/g) || []).length + 1;
    const count = value.trim() ? value.trim().split(/\s+/).length : 0;
    $('#word-count').textContent = count.toLocaleString() + (count === 1 ? ' word' : ' words');
    $('#char-count').textContent = value.length.toLocaleString() + (value.length === 1 ? ' character' : ' characters');
    $('#line-count').textContent = lineCount.toLocaleString() + (lineCount === 1 ? ' line' : ' lines');
    const numbers = $('#line-numbers');
    // Line numbers are presentational only. Limit DOM work for extremely long pasted logs.
    const visibleNumberCount = Math.min(lineCount, 10000);
    if (numbers.dataset.count !== String(visibleNumberCount)) {
      numbers.textContent = Array.from({ length: visibleNumberCount }, (_, i) => i + 1).join('\n');
      numbers.dataset.count = String(visibleNumberCount);
    }
  }

  function renderEditor(note) {
    state.page = 'notes';
    state.editorNoteId = note.id;
    syncFilterButtons();
    $('#folders-view').hidden = true;
    $('#welcome-view').hidden = true;
    $('#editor-view').hidden = false;
    $('#note-title').value = note.title;
    $('#note-content').value = note.content;
    $('#note-tags').value = note.tags;
    $('#note-category').value = note.category;
    $('#note-language').value = languageExtensions[note.language] ? note.language : 'other';
    $('#note-category').disabled = note.category === 'sheet';
    $('#note-folder').value = note.folder_id || '';
    const isSheet = note.category === 'sheet';
    $('#editor-split').hidden = isSheet;
    $('#sheet-view').hidden = !isSheet;
    $('#language-tool').hidden = isSheet;
    state.editorLanguage = $('#note-language').value;
    if (!isSheet && state.editorLanguage === 'rich') rich.setHTML(note.content);
    syncEditorMode();
    state.sheet = null;
    if (isSheet) {
      try { state.sheet = JSON.parse(note.content); renderSheet(); }
      catch (_) { notify('Sheet content cannot be read. Export a backup before changing it.', true); }
    }
    $('#pin-btn').classList.toggle('is-pinned', note.pinned);
    $('#pin-btn').title = note.pinned ? 'Unpin note' : 'Pin note';
    $('#category-badge').textContent = typeLabels[note.category];
    $('#created-label').textContent = 'Created ' + formatTime(note.created_at);
    $('#updated-label').textContent = 'Last edited ' + formatTime(note.updated_at);
    $('#note-id-label').textContent = note.folder_id ? (state.folders.find((folder) => folder.id === note.folder_id)?.name || 'Folder') : 'Unfiled';
    $('#note-content').scrollTop = 0;
    $('#line-numbers').scrollTop = 0;
    updateCounts();
    syncPreview(true);
    setStatus('saved');
    renderList();
  }

  // ---- Live HTML preview -------------------------------------------------
  // Rendered by preview.php inside a sandboxed iframe (no allow-same-origin),
  // so pasted HTML/JS can run but can never reach the DevPad session or API.
  const preview = { ready: false, pending: null, timer: null, open: localStorage.getItem('devpad-preview-open') !== 'false' };

  function previewApplies() {
    return state.page === 'notes' && Boolean(state.active) && state.active.category !== 'sheet' && $('#note-language').value === 'html';
  }

  function updatePreviewAddress() {
    const slug = ($('#note-title').value || '').trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).join('-') || 'untitled';
    $('#preview-address').textContent = 'preview.local/' + slug + '.html';
  }

  function postPreview() {
    const frame = $('#preview-frame');
    if (!preview.ready || preview.pending === null || !frame.contentWindow) return;
    frame.contentWindow.postMessage({ type: 'devpad-preview', html: preview.pending }, '*');
    preview.pending = null;
  }

  function loadPreviewFrame() {
    preview.ready = false;
    $('#preview-frame').src = 'preview.php?t=' + Date.now();
  }

  function syncPreview(immediate = false) {
    const applies = previewApplies();
    const visible = applies && preview.open;
    $('#preview-toggle').hidden = !applies;
    $('#preview-toggle').setAttribute('aria-pressed', String(preview.open));
    $('#preview-toggle').classList.toggle('active', preview.open);
    $('#html-preview').hidden = !visible;
    $('#editor-split').classList.toggle('has-preview', visible);
    clearTimeout(preview.timer);
    if (!visible) return;
    updatePreviewAddress();
    const push = () => {
      preview.pending = $('#note-content').value;
      if (!$('#preview-frame').getAttribute('src')) loadPreviewFrame();
      else postPreview();
    };
    if (immediate) push(); else preview.timer = setTimeout(push, 350);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== $('#preview-frame').contentWindow || event.data?.type !== 'devpad-preview-ready') return;
    preview.ready = true;
    if (preview.pending === null && previewApplies()) preview.pending = $('#note-content').value;
    postPreview();
  });
  $('#preview-toggle').addEventListener('click', () => {
    preview.open = !preview.open;
    try { localStorage.setItem('devpad-preview-open', String(preview.open)); } catch (_) { /* storage unavailable */ }
    syncPreview(true);
  });
  $('#preview-refresh').addEventListener('click', () => { preview.pending = $('#note-content').value; loadPreviewFrame(); });
  $$('[data-preview-width]').forEach((button) => button.addEventListener('click', () => {
    $$('[data-preview-width]').forEach((other) => other.classList.toggle('active', other === button));
    $('#preview-frame').style.width = button.dataset.previewWidth;
    $('#preview-viewport').classList.toggle('is-device', button.dataset.previewWidth !== '100%');
  }));

  async function openNote(id) {
    if (state.active?.id === id && state.page === 'notes') { closeMobile(); return; }
    if (state.changingNote) return;
    state.changingNote = true;
    const token = ++state.navToken;
    try {
      if (!(await flushSave())) return;
      if (token !== state.navToken) return;
      const result = await api('notes.php?id=' + encodeURIComponent(id));
      // A newer navigation (e.g. "New note" clicked while this was loading) wins.
      if (token !== state.navToken) return;
      state.active = result.note;
      state.dirty = false;
      renderEditor(result.note);
      closeMobile();
    } catch (problem) {
      notify(problem.message, true);
    } finally {
      state.changingNote = false;
    }
  }

  function currentPayload() {
    return {
      title: $('#note-title').value,
      content: state.active?.category === 'sheet' && state.sheet ? JSON.stringify(state.sheet) : isRichNote() ? rich.getHTML() : $('#note-content').value,
      category: $('#note-category').value,
      language: $('#note-language').value,
      tags: $('#note-tags').value,
      pinned: Boolean(state.active?.pinned),
      folder_id: $('#note-folder').value || null,
    };
  }

  function updateListDraft() {
    if (!state.active) return;
    const row = state.list.find((note) => note.id === state.active.id);
    if (!row) return;
    Object.assign(row, {
      title: $('#note-title').value || 'Untitled note',
      excerpt: state.active.category === 'sheet' ? 'Editable spreadsheet' : isRichNote() ? rich.getHTML().slice(0, 220) : $('#note-content').value.slice(0, 220),
      language: $('#note-language').value,
      pinned: state.active.pinned,
      category: $('#note-category').value,
    });
    renderList();
  }

  function scheduleSave() {
    if (!state.active) return;
    state.dirty = true;
    setStatus('unsaved');
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => { void saveNow(); }, 750);
    updateListDraft();
  }

  async function saveNow() {
    clearTimeout(state.saveTimer);
    if (state.savePromise) {
      await state.savePromise;
      if (!state.dirty) return true;
    }
    if (!state.active || !state.dirty) return true;
    if (state.editorNoteId !== state.active.id) {
      // Safety net: never write what is on screen into a different note.
      state.dirty = false;
      console.error('DevPad: save skipped, editor shows', state.editorNoteId, 'but active note is', state.active.id);
      notify('Save skipped to protect your notes — please reopen this note.', true);
      return true;
    }
    const id = state.active.id;
    const payload = currentPayload();
    state.dirty = false;
    setStatus('saving');
    let saved = false;
    const job = api('notes.php?id=' + encodeURIComponent(id), 'PATCH', payload, { quiet: true });
    // Store a resolved promise, so simultaneous navigation never triggers an unhandled rejection.
    state.savePromise = job.then((value) => ({ value, problem: null }), (problem) => ({ value: null, problem }));
    const { value, problem } = await state.savePromise;
    state.savePromise = null;
    if (problem) {
      if (state.active?.id === id) {
        state.dirty = true;
        setStatus('error');
      }
      notify(problem.message, true);
      return false;
    }
    saved = true;
    if (state.active?.id === id) {
      state.active.updated_at = value.note.updated_at;
      state.active.title = value.note.title;
      $('#updated-label').textContent = 'Last edited ' + formatTime(value.note.updated_at);
      if (!state.dirty) setStatus('saved');
    }
    // Refresh the sorted library without resetting the open editor.
    void loadNotes(false, { quiet: true });
    void loadFolders({ quiet: true });
    if (state.dirty && state.active?.id === id) {
      clearTimeout(state.saveTimer);
      state.saveTimer = setTimeout(() => { void saveNow(); }, 400);
    }
    return saved;
  }

  async function flushSave() {
    clearTimeout(state.saveTimer);
    if (state.savePromise) {
      const { problem } = await state.savePromise;
      if (problem) { notify(problem.message, true); return false; }
    }
    if (state.dirty) return saveNow();
    return true;
  }

  async function createNote(initial = {}) {
    // Taking a token cancels any note that is still loading (e.g. the first note on startup).
    const token = ++state.navToken;
    if (!(await flushSave())) return;
    try {
      const intendedFolder = state.filter === 'folder' ? state.folderId : state.filter === 'unfiled' ? null : (state.active?.folder_id || null);
      const result = await api('notes.php', 'POST', { folder_id: intendedFolder, ...initial });
      const label = result.note.category === 'sheet' ? 'New sheet created' : 'New note created';
      if (token !== state.navToken) {
        // The user opened something else while this was being created: keep their choice.
        void loadNotes();
        notify(label);
        return;
      }
      // Switch the active note and the editor together, so autosave can never target
      // a different note than the one on screen.
      state.active = result.note;
      state.page = 'notes';
      state.dirty = false;
      if (state.filter !== 'folder') { state.filter = 'all'; state.folderId = null; }
      state.search = '';
      $('#search-input').value = '';
      syncFilterButtons();
      renderEditor(result.note);
      closeMobile();
      if (result.note.category === 'sheet') $('#sheet-table input')?.focus();
      else if (isRichNote()) rich.focus();
      else $('#note-content').focus();
      notify(label);
      await loadFolders();
      ++state.loadGeneration;
      await loadNotes();
    } catch (problem) {
      notify(problem.message, true);
    }
  }

  async function openClient() {
    if (!(await flushSave())) return;
    ++state.navToken;
    state.page = 'client';
    const frame = $('#api-client-view');
    if (!frame.hasAttribute('src')) frame.src = 'client.php?embedded=1';
    for (const id of ['editor-view','welcome-view','folders-view']) document.getElementById(id).hidden = true;
    $('#breadcrumb-current').textContent = 'API client';
    syncFilterButtons();
    closeMobile();
  }

  $$('[data-open-client]').forEach(link => link.addEventListener('click', event => {
    event.preventDefault();
    void openClient();
  }));

  function syncFilterButtons() {
    const clientOpen = state.page === 'client';
    $('#api-client-view').hidden = !clientOpen;
    $$('[data-open-client]').forEach(link => link.classList.toggle('active', clientOpen));
    if (clientOpen || location.hash === '#api-client') {
      history.replaceState(null, '', location.pathname + location.search + (clientOpen ? '#api-client' : ''));
    }
    $$('[data-filter]').forEach((button) => {
      button.classList.toggle('active', state.page === 'notes' && button.dataset.filter === state.filter);
    });
    $('[data-page="folders"]').classList.toggle('active', state.page === 'folders');
  }

  function chooseFilter(filter) {
    state.page = 'notes';
    $('#folders-view').hidden = true;
    if (state.active) renderEditor(state.active);
    else showWelcome();
    state.filter = filter;
    state.folderId = null;
    syncFilterButtons();
    renderFolders();
    void loadNotes();
    closeMobile();
  }

  // Desktop focus mode hides both the icon rail and notes library.
  // On mobile the same button operates the existing overlay drawer.
  function isMobileSidebar() {
    return window.matchMedia('(max-width: 720px)').matches;
  }

  function updateSidebarToggle() {
    const expanded = isMobileSidebar()
      ? $('#sidebar').classList.contains('open')
      : !$('#app').classList.contains('sidebar-collapsed');
    const label = isMobileSidebar()
      ? (expanded ? 'Close navigation' : 'Open navigation')
      : (expanded ? 'Hide sidebar' : 'Show sidebar');
    const button = $('#sidebar-toggle');
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  function setSidebarCollapsed(collapsed) {
    $('#app').classList.toggle('sidebar-collapsed', collapsed);
    localStorage.setItem('devpad-sidebar-collapsed', String(collapsed));
    updateSidebarToggle();
  }

  function openMobile() {
    if (!isMobileSidebar()) return;
    $('#sidebar').classList.add('open');
    $('#mobile-overlay').hidden = false;
    updateSidebarToggle();
  }

  function closeMobile() {
    $('#sidebar').classList.remove('open');
    $('#mobile-overlay').hidden = true;
    updateSidebarToggle();
  }

  function toggleSidebar() {
    if (isMobileSidebar()) {
      if ($('#sidebar').classList.contains('open')) closeMobile();
      else openMobile();
      return;
    }
    setSidebarCollapsed(!$('#app').classList.contains('sidebar-collapsed'));
  }

  $('#app').classList.toggle('sidebar-collapsed', localStorage.getItem('devpad-sidebar-collapsed') === 'true');
  updateSidebarToggle();
  window.addEventListener('resize', () => {
    if (!isMobileSidebar()) closeMobile();
    else updateSidebarToggle();
  });


  // Folder pinning is independent from note pinning. The sidebar only shows shortcuts.
  function renderFolders() {
    const root = $('#folders-list');
    const pinned = state.folders.filter((folder) => Boolean(Number(folder.pinned)));
    root.innerHTML = pinned.length ? pinned.map((folder) => `<div class="folder-item${state.filter === 'folder' && state.folderId === folder.id && state.page === 'notes' ? ' selected' : ''}">
        <button class="folder-open" data-folder="${escapeHTML(folder.id)}" title="Open ${escapeHTML(folder.name)}">${icons.folder}<span>${escapeHTML(folder.name)}</span><small>${Number(folder.note_count) || 0}</small></button>
      </div>`).join('') : '<div class="folders-empty">No pinned folders yet.<br>Pin your favorites in All folders.</div>';
    const folderSelect = $('#note-folder');
    const value = state.active?.folder_id || '';
    folderSelect.innerHTML = '<option value="">Unfiled</option>' + state.folders.map((folder) => `<option value="${escapeHTML(folder.id)}">${escapeHTML(folder.name)}</option>`).join('');
    folderSelect.value = state.folders.some((folder) => folder.id === value) ? value : '';
    renderFolderManager();
  }

  function renderFolderManager() {
    const query = $('#folder-search').value.trim().toLocaleLowerCase();
    const matching = state.folders.filter((folder) => folder.name.toLocaleLowerCase().includes(query));
    $('#folder-manager-count').textContent = `${state.folders.length} folder${state.folders.length === 1 ? '' : 's'}`;
    const root = $('#folder-manager-grid');
    const unfiled = query === '' || 'unfiled'.includes(query);
    root.innerHTML = (unfiled ? `<article class="folder-tile folder-tile-unfiled"><div class="folder-tile-top"><span class="folder-tile-icon">${icons.folder}</span><span class="folder-tile-type">SYSTEM</span></div><h2>Unfiled</h2><p>Notes that have not been added to a folder</p><button type="button" class="folder-tile-open" data-unfiled="1">Open notes →</button></article>` : '') +
      matching.map((folder) => {
        const isPinned = Boolean(Number(folder.pinned));
        return `<article class="folder-tile"><div class="folder-tile-top"><span class="folder-tile-icon">${icons.folder}</span><button type="button" class="folder-pin-btn${isPinned ? ' is-pinned' : ''}" data-pin-folder="${escapeHTML(folder.id)}" aria-pressed="${isPinned}" title="${isPinned ? 'Unpin from sidebar' : 'Pin to sidebar'}">${icons.pin}<span>${isPinned ? 'Pinned' : 'Pin'}</span></button></div>
            <h2 title="${escapeHTML(folder.name)}">${escapeHTML(folder.name)}</h2><p>${Number(folder.note_count) || 0} saved note${Number(folder.note_count) === 1 ? '' : 's'}</p><div class="folder-tile-actions"><button type="button" class="folder-tile-open" data-folder="${escapeHTML(folder.id)}">Open notes →</button><button type="button" class="folder-action-visible" data-rename-folder="${escapeHTML(folder.id)}" title="Rename folder">Rename</button><button type="button" class="folder-action-visible folder-delete" data-delete-folder="${escapeHTML(folder.id)}" title="Delete folder">Delete</button></div>
          </article>`;
      }).join('') + (!unfiled && !matching.length ? '<div class="folder-manager-empty">No folders match your search.</div>' : '');
  }

  async function loadFolders({ quiet = false } = {}) {
    try {
      const result = await api('folders.php', 'GET', undefined, { quiet });
      state.folders = result.folders;
      renderFolders();
      renderList();
      if (state.active) $('#note-id-label').textContent = state.folders.find((folder) => folder.id === state.active.folder_id)?.name || 'Unfiled';
    } catch (problem) {
      notify(problem.message + ' If upgrading from v4, run database/migrate_v5.sql once.', true);
    }
  }

  function chooseFolder(id) {
    state.folderId = id;
    state.filter = id ? 'folder' : 'unfiled';
    state.page = 'notes';
    $('#folders-view').hidden = true;
    if (state.active) renderEditor(state.active);
    else showWelcome();
    syncFilterButtons();
    renderFolders();
    void loadNotes();
    closeMobile();
  }

  async function showFolderManager() {
    if (!(await flushSave())) return;
    state.page = 'folders';
    $('#editor-view').hidden = true;
    $('#welcome-view').hidden = true;
    $('#folders-view').hidden = false;
    $('#breadcrumb-current').textContent = 'Folders';
    syncFilterButtons();
    renderFolders();
    closeMobile();
  }

  function openFolderDialog(folder = null, pinned = false) {
    state.folderEditId = folder?.id || null;
    state.folderCreatePinned = pinned;
    $('#folder-dialog-title').textContent = folder ? 'Rename folder' : 'Create folder';
    $('#folder-submit').textContent = folder ? 'Save name' : 'Create folder';
    $('#folder-name').value = folder?.name || '';
    $('#folder-dialog').showModal();
    $('#folder-name').focus();
  }

  function folderClick(event) {
    const pin = event.target.closest('[data-pin-folder]');
    const rename = event.target.closest('[data-rename-folder]');
    const remove = event.target.closest('[data-delete-folder]');
    const open = event.target.closest('[data-folder], [data-unfiled]');
    if (pin) {
      const folder = state.folders.find((f) => f.id === pin.dataset.pinFolder);
      if (!folder || pin.disabled) return;
      pin.disabled = true;
      void (async () => {
        try {
          const pinned = !Boolean(Number(folder.pinned));
          await api('folders.php?id=' + encodeURIComponent(folder.id), 'PATCH', { pinned });
          folder.pinned = pinned;
          renderFolders();
          notify(pinned ? 'Folder pinned to sidebar' : 'Folder unpinned');
        } catch (problem) { pin.disabled = false; notify(problem.message, true); }
      })();
    } else if (rename) {
      const folder = state.folders.find((f) => f.id === rename.dataset.renameFolder);
      if (folder) openFolderDialog(folder);
    } else if (remove) {
      state.folderDeleteId = remove.dataset.deleteFolder;
      $('#folder-delete-dialog').showModal();
    } else if (open) chooseFolder(open.dataset.folder || null);
  }

  $('#folders-list').addEventListener('click', folderClick);
  $('#folder-manager-grid').addEventListener('click', folderClick);
  $('#folder-search').addEventListener('input', renderFolderManager);
  $('[data-page="folders"]').addEventListener('click', () => void showFolderManager());
  $('#open-folders').addEventListener('click', () => void showFolderManager());
  $('#manager-new-folder').addEventListener('click', () => openFolderDialog(null, false));
  $('#new-folder').addEventListener('click', () => openFolderDialog(null, true));

  $('#folder-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('#folder-name').value.trim();
    if (!name) return;
    const button = $('#folder-submit');
    button.disabled = true;
    try {
      if (state.folderEditId) {
        await api('folders.php?id=' + encodeURIComponent(state.folderEditId), 'PATCH', { name });
        notify('Folder renamed');
      } else {
        const { folder } = await api('folders.php', 'POST', { name, pinned: state.folderCreatePinned });
        if (state.page !== 'folders') chooseFolder(folder.id);
        notify('Folder created');
      }
      $('#folder-dialog').close();
      await loadFolders();
      renderList();
    } catch (problem) { notify(problem.message, true); }
    finally { button.disabled = false; }
  });

  $('#confirm-folder-delete').addEventListener('click', async () => {
    const id = state.folderDeleteId;
    if (!id) return;
    if (!(await flushSave())) return;
    try {
      await api('folders.php?id=' + encodeURIComponent(id), 'DELETE');
      $('#folder-delete-dialog').close();
      state.folderDeleteId = null;
      if (state.active?.folder_id === id) { state.active.folder_id = null; $('#note-folder').value = ''; $('#note-id-label').textContent = 'Unfiled'; }
      if (state.filter === 'folder' && state.folderId === id) chooseFolder(null);
      await loadFolders();
      await loadNotes();
      notify('Folder deleted; its notes are in Unfiled');
    } catch (problem) { notify(problem.message, true); }
  });

  // Sheets are stored as structured JSON in notes.content. Column widths and ordering
  // are presentation metadata on each column; cell values remain keyed by stable ids.
  const statuses = ['', 'Yes', 'No', 'In progress', 'Blocked'];
  const MIN_COLUMN_WIDTH = 120;
  const MAX_COLUMN_WIDTH = 650;
  const DEFAULT_COLUMN_WIDTH = 220;
  const makeId = (prefix) => prefix + (typeof crypto.randomUUID === 'function' ? crypto.randomUUID().replaceAll('-', '').slice(0, 12) : Math.random().toString(36).slice(2, 14));
  const newColumn = (name, type = 'text') => ({ id: makeId('c'), name, type, width: DEFAULT_COLUMN_WIDTH });
  const newRow = () => ({ id: makeId('r'), cells: {} });
  const sheetTable = $('#sheet-table');
  let draggingColumnId = null;
  let openColumnMenuId = null;
  let openRowMenuId = null;

  function columnWidth(column) {
    const width = Number(column.width);
    return Number.isFinite(width) && width >= MIN_COLUMN_WIDTH && width <= MAX_COLUMN_WIDTH
      ? Math.round(width) : DEFAULT_COLUMN_WIDTH;
  }

  function setSheetWidths() {
    if (!state.sheet) return;
    const widths = state.sheet.columns.map(columnWidth);
    sheetTable.style.width = `${48 + widths.reduce((total, width) => total + width, 0) + 38}px`;
    sheetTable.querySelectorAll('col[data-sheet-col]').forEach((node, index) => {
      node.style.width = `${widths[index]}px`;
    });
  }

  function defaultSheet() {
    return { columns: [
      newColumn('Feature name'), newColumn('Dev env deployed', 'status'),
      newColumn('Stage env deployed', 'status'), newColumn('Prod env deployed', 'status'),
      newColumn('Have issues', 'status'),
    ], rows: [newRow(), newRow(), newRow()] };
  }

  function renderSheet() {
    const sheet = state.sheet;
    if (!sheet || !Array.isArray(sheet.columns) || !Array.isArray(sheet.rows)) return;
    openColumnMenuId = null;
    openRowMenuId = null;
    draggingColumnId = null;
    sheetTable.querySelector('colgroup')?.remove();
    const group = document.createElement('colgroup');
    group.innerHTML = '<col class="sheet-fixed-col" style="width:48px">' +
      sheet.columns.map((column) => `<col data-sheet-col="${escapeHTML(column.id)}">`).join('') +
      '<col class="sheet-fixed-col" style="width:38px">';
    sheetTable.prepend(group);
    const head = sheetTable.querySelector('thead');
    const body = sheetTable.querySelector('tbody');
    head.innerHTML = '<tr><th class="sheet-index">#</th>' + sheet.columns.map((column, index) => `
      <th class="sheet-header-cell" data-col-id="${escapeHTML(column.id)}">
        <div class="sheet-column-tools">
          <button type="button" draggable="true" class="sheet-drag-handle" data-col-drag="${escapeHTML(column.id)}" title="Drag to reorder column" aria-label="Drag ${escapeHTML(column.name)} column to reorder">⠿</button>
          <span class="sheet-col-label">${index + 1}</span>
          <button type="button" class="sheet-col-menu-toggle" data-col-menu-toggle="${escapeHTML(column.id)}" title="Column options" aria-label="Options for ${escapeHTML(column.name)}" aria-expanded="false">⋯</button>
        </div>
        <input class="sheet-column-name" data-col-name="${escapeHTML(column.id)}" maxlength="80" value="${escapeHTML(column.name)}" title="Rename column" aria-label="Column name">
        <select data-col-type="${escapeHTML(column.id)}" title="Column type" aria-label="Column type"><option value="text"${column.type === 'text' ? ' selected' : ''}>Text</option><option value="status"${column.type === 'status' ? ' selected' : ''}>Status</option></select>
        <div class="sheet-column-menu" data-col-menu="${escapeHTML(column.id)}" hidden role="group" aria-label="Column actions">
          <button type="button" data-col-action="insert-before" data-action-col="${escapeHTML(column.id)}" ${sheet.columns.length >= 30 ? 'disabled' : ''}>＋ Insert column before</button>
          <button type="button" data-col-action="insert-after" data-action-col="${escapeHTML(column.id)}" ${sheet.columns.length >= 30 ? 'disabled' : ''}>＋ Insert column after</button>
          <button type="button" data-col-action="move-left" data-action-col="${escapeHTML(column.id)}" ${index === 0 ? 'disabled' : ''}>← Move left</button>
          <button type="button" data-col-action="move-right" data-action-col="${escapeHTML(column.id)}" ${index === sheet.columns.length - 1 ? 'disabled' : ''}>→ Move right</button>
          <button type="button" class="sheet-menu-danger" data-col-action="delete" data-action-col="${escapeHTML(column.id)}" ${sheet.columns.length <= 1 ? 'disabled' : ''}>× Delete column</button>
        </div>
        <span class="sheet-col-resizer" data-col-resize="${escapeHTML(column.id)}" role="separator" aria-orientation="vertical" aria-label="Resize ${escapeHTML(column.name)} column" title="Drag to resize (${MIN_COLUMN_WIDTH}–${MAX_COLUMN_WIDTH}px)"></span>
      </th>`).join('') + '<th class="sheet-end">+</th></tr>';
    body.innerHTML = sheet.rows.map((row, index) => `<tr><th class="sheet-row-number">
      <span>${index + 1}</span>
      <button type="button" class="sheet-row-menu-toggle" data-row-menu-toggle="${escapeHTML(row.id)}" title="Row options" aria-label="Options for row ${index + 1}" aria-expanded="false">⋯</button>
      <button type="button" class="sheet-remove-row" data-del-row="${escapeHTML(row.id)}" title="Delete row ${index + 1}" aria-label="Delete row ${index + 1}">×</button>
      <div class="sheet-row-menu" data-row-menu="${escapeHTML(row.id)}" hidden role="group" aria-label="Row ${index + 1} actions">
        <button type="button" data-row-action="insert-before" data-action-row="${escapeHTML(row.id)}" ${sheet.rows.length >= 500 ? 'disabled' : ''}>＋ Insert row above</button>
        <button type="button" data-row-action="insert-after" data-action-row="${escapeHTML(row.id)}" ${sheet.rows.length >= 500 ? 'disabled' : ''}>＋ Insert row below</button>
        <button type="button" class="sheet-menu-danger" data-row-action="delete" data-action-row="${escapeHTML(row.id)}">× Delete row</button>
      </div>
    </th>` + sheet.columns.map((column) => {
      const value = row.cells[column.id] || '';
      return `<td>${column.type === 'status' ? `<select class="status-cell ${value === 'Yes' ? (/issue|bug|problem/i.test(column.name) ? 'status-blocked' : 'status-yes') : value === 'No' ? (/issue|bug|problem/i.test(column.name) ? 'status-yes' : 'status-no') : value === 'Blocked' ? 'status-blocked' : ''}" data-cell-row="${escapeHTML(row.id)}" data-cell-col="${escapeHTML(column.id)}" aria-label="${escapeHTML(column.name)} row ${index + 1}">${statuses.map((status) => `<option value="${escapeHTML(status)}"${value === status ? ' selected' : ''}>${escapeHTML(status || '—')}</option>`).join('')}</select>` : `<input type="text" maxlength="5000" data-cell-row="${escapeHTML(row.id)}" data-cell-col="${escapeHTML(column.id)}" value="${escapeHTML(value)}" aria-label="${escapeHTML(column.name)} row ${index + 1}" placeholder="${index === 0 ? 'Enter value...' : ''}">`}</td>`;
    }).join('') + '<td class="sheet-end"></td></tr>').join('');
    setSheetWidths();
    updateCounts();
  }

  function updateSheetCell(event) {
    if (!state.sheet) return;
    const target = event.target;
    const row = state.sheet.rows.find((r) => r.id === target.dataset.cellRow);
    if (!row) return;
    row.cells[target.dataset.cellCol] = target.value;
    if (target.matches('select')) {
      target.className = 'status-cell ' + (target.value === 'Yes' ? (/issue|bug|problem/i.test(state.sheet.columns.find(c => c.id === target.dataset.cellCol)?.name || '') ? 'status-blocked' : 'status-yes') : target.value === 'No' ? (/issue|bug|problem/i.test(state.sheet.columns.find(c => c.id === target.dataset.cellCol)?.name || '') ? 'status-yes' : 'status-no') : target.value === 'Blocked' ? 'status-blocked' : '');
    }
    scheduleSave();
  }

  function closeColumnMenus() {
    openColumnMenuId = null;
    sheetTable.querySelectorAll('[data-col-menu]').forEach((menu) => { menu.hidden = true; menu.closest('th')?.classList.remove('sheet-menu-active'); });
    sheetTable.querySelectorAll('[data-col-menu-toggle]').forEach((button) => { button.setAttribute('aria-expanded', 'false'); });
  }

  function closeRowMenus() {
    openRowMenuId = null;
    sheetTable.querySelectorAll('[data-row-menu]').forEach((menu) => {
      menu.hidden = true;
      menu.closest('th')?.classList.remove('sheet-row-menu-active');
      menu.classList.remove('sheet-row-menu-up');
    });
    sheetTable.querySelectorAll('[data-row-menu-toggle]').forEach((button) => { button.setAttribute('aria-expanded', 'false'); });
  }

  function openRowMenu(id) {
    const shouldOpen = openRowMenuId !== id;
    closeRowMenus();
    closeColumnMenus();
    if (!shouldOpen) return;
    const menu = [...sheetTable.querySelectorAll('[data-row-menu]')].find((element) => element.dataset.rowMenu === id);
    const button = [...sheetTable.querySelectorAll('[data-row-menu-toggle]')].find((element) => element.dataset.rowMenuToggle === id);
    if (menu && button) {
      menu.hidden = false;
      menu.closest('th')?.classList.add('sheet-row-menu-active');
      button.setAttribute('aria-expanded', 'true');
      // Keep actions accessible when the chosen row is near the bottom of the sheet viewport.
      const viewport = $('.sheet-scroller').getBoundingClientRect();
      const bounds = menu.getBoundingClientRect();
      menu.classList.toggle('sheet-row-menu-up', bounds.bottom > viewport.bottom && menu.closest('th').getBoundingClientRect().bottom - bounds.height >= viewport.top);
      openRowMenuId = id;
    }
  }

  function openColumnMenu(id) {
    const shouldOpen = openColumnMenuId !== id;
    closeColumnMenus();
    closeRowMenus();
    if (!shouldOpen) return;
    const menu = [...sheetTable.querySelectorAll('[data-col-menu]')].find((element) => element.dataset.colMenu === id);
    const button = [...sheetTable.querySelectorAll('[data-col-menu-toggle]')].find((element) => element.dataset.colMenuToggle === id);
    if (menu && button) {
      menu.hidden = false;
      menu.closest('th')?.classList.add('sheet-menu-active');
      button.setAttribute('aria-expanded', 'true');
      openColumnMenuId = id;
    }
  }

  // Reorder by ids, never by cell position: moving a header cannot mix up row values.
  function moveColumnToIndex(id, insertionIndex) {
    if (!state.sheet) return;
    const columns = state.sheet.columns;
    const oldIndex = columns.findIndex((column) => column.id === id);
    if (oldIndex < 0) return;
    const [column] = columns.splice(oldIndex, 1);
    const destination = Math.max(0, Math.min(columns.length, insertionIndex - (oldIndex < insertionIndex ? 1 : 0)));
    columns.splice(destination, 0, column);
    if (oldIndex !== destination) { renderSheet(); scheduleSave(); }
  }

  function insertColumnBeside(id, after) {
    if (!state.sheet) return;
    if (state.sheet.columns.length >= 30) { notify('Maximum 30 columns per sheet.', true); return; }
    const index = state.sheet.columns.findIndex((column) => column.id === id);
    if (index < 0) return;
    const column = newColumn('New column');
    state.sheet.columns.splice(index + (after ? 1 : 0), 0, column);
    renderSheet(); scheduleSave();
    [...sheetTable.querySelectorAll('[data-col-name]')].find((input) => input.dataset.colName === column.id)?.focus();
  }

  function insertRowBeside(id, after) {
    if (!state.sheet) return;
    if (state.sheet.rows.length >= 500) { notify('Maximum 500 rows per sheet.', true); return; }
    const index = state.sheet.rows.findIndex((row) => row.id === id);
    if (index < 0) return;
    const row = newRow();
    state.sheet.rows.splice(index + (after ? 1 : 0), 0, row);
    renderSheet(); scheduleSave();
    // Start editing the new row immediately, without changing adjacent cell values.
    [...sheetTable.querySelectorAll('[data-cell-row]')].find((input) => input.dataset.cellRow === row.id)?.focus();
  }

  function deleteSheetRow(id) {
    if (!state.sheet || !state.sheet.rows.some((row) => row.id === id)) return;
    state.sheet.rows = state.sheet.rows.filter((row) => row.id !== id);
    renderSheet(); scheduleSave();
  }

  sheetTable.addEventListener('input', (event) => {
    const target = event.target;
    if (target.matches('[data-cell-row]')) updateSheetCell(event);
    if (target.matches('[data-col-name]') && state.sheet) {
      const col = state.sheet.columns.find((c) => c.id === target.dataset.colName);
      if (col) { col.name = target.value.trim() || 'Column'; scheduleSave(); }
    }
  });
  sheetTable.addEventListener('change', (event) => {
    const target = event.target;
    if (target.matches('select[data-cell-row]')) updateSheetCell(event);
    if (target.matches('[data-col-type]') && state.sheet) {
      const col = state.sheet.columns.find((c) => c.id === target.dataset.colType);
      if (!col) return;
      col.type = target.value;
      if (col.type === 'status') state.sheet.rows.forEach((row) => { if (!statuses.includes(row.cells[col.id] || '')) row.cells[col.id] = ''; });
      renderSheet(); scheduleSave();
    }
    if (target.matches('[data-col-name]') && !target.value.trim()) { target.value = 'Column'; }
  });
  sheetTable.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-col-menu-toggle]');
    const action = event.target.closest('[data-col-action]');
    const rowToggle = event.target.closest('[data-row-menu-toggle]');
    const rowAction = event.target.closest('[data-row-action]');
    const rowButton = event.target.closest('[data-del-row]');
    if (!state.sheet) return;
    if (rowToggle) { openRowMenu(rowToggle.dataset.rowMenuToggle); return; }
    if (rowAction) {
      const id = rowAction.dataset.actionRow;
      const operation = rowAction.dataset.rowAction;
      closeRowMenus();
      if (operation === 'insert-before' || operation === 'insert-after') insertRowBeside(id, operation === 'insert-after');
      else if (operation === 'delete') deleteSheetRow(id);
      return;
    }
    if (toggle) { openColumnMenu(toggle.dataset.colMenuToggle); return; }
    if (action) {
      const id = action.dataset.actionCol;
      const index = state.sheet.columns.findIndex((column) => column.id === id);
      if (index < 0) return;
      const operation = action.dataset.colAction;
      closeColumnMenus();
      if (operation === 'insert-before' || operation === 'insert-after') {
        insertColumnBeside(id, operation === 'insert-after');
      } else if (operation === 'move-left' && index > 0) {
        moveColumnToIndex(id, index - 1);
      } else if (operation === 'move-right' && index < state.sheet.columns.length - 1) {
        moveColumnToIndex(id, index + 2);
      } else if (operation === 'delete') {
        if (state.sheet.columns.length <= 1) { notify('A sheet needs at least one column.', true); return; }
        if (!window.confirm('Delete this column and all its cell values?')) return;
        state.sheet.columns.splice(index, 1);
        state.sheet.rows.forEach((row) => delete row.cells[id]);
        renderSheet(); scheduleSave();
      }
      return;
    }
    if (rowButton) deleteSheetRow(rowButton.dataset.delRow);
  });
  sheetTable.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && (openColumnMenuId !== null || openRowMenuId !== null)) {
      const rowButton = openRowMenuId === null ? null : [...sheetTable.querySelectorAll('[data-row-menu-toggle]')].find((button) => button.dataset.rowMenuToggle === openRowMenuId);
      closeColumnMenus(); closeRowMenus();
      rowButton?.focus();
      event.preventDefault();
      return;
    }
    if (event.key !== 'Enter' || !event.target.matches('input[data-cell-row]')) return;
    event.preventDefault();
    const rowIndex = state.sheet?.rows.findIndex(r => r.id === event.target.dataset.cellRow) ?? -1;
    const next = state.sheet?.rows[rowIndex + 1];
    if (next) [...sheetTable.querySelectorAll('[data-cell-row]')].find((input) => input.dataset.cellRow === next.id && input.dataset.cellCol === event.target.dataset.cellCol)?.focus();
  });
  document.addEventListener('click', (event) => {
    if (openColumnMenuId && !event.target.closest('.sheet-column-menu, .sheet-col-menu-toggle')) closeColumnMenus();
    if (openRowMenuId && !event.target.closest('.sheet-row-menu, .sheet-row-menu-toggle')) closeRowMenus();
  });
  $('.sheet-scroller').addEventListener('scroll', closeRowMenus);

  // Native HTML drag-and-drop is available on desktop; menu actions also work
  // for touchscreens, keyboard navigation, and browsers without DnD.
  function clearDropIndicators() {
    sheetTable.querySelectorAll('.sheet-drop-before, .sheet-drop-after').forEach((th) => th.classList.remove('sheet-drop-before', 'sheet-drop-after'));
  }
  sheetTable.addEventListener('dragstart', (event) => {
    const handle = event.target.closest('[data-col-drag]');
    if (!handle || !state.sheet) return;
    closeColumnMenus();
    draggingColumnId = handle.dataset.colDrag;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', draggingColumnId);
    sheetTable.classList.add('sheet-is-dragging');
  });
  sheetTable.addEventListener('dragover', (event) => {
    const header = event.target.closest('th[data-col-id]');
    if (!draggingColumnId || !header) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    clearDropIndicators();
    header.classList.add(event.clientX < header.getBoundingClientRect().left + header.getBoundingClientRect().width / 2 ? 'sheet-drop-before' : 'sheet-drop-after');
  });
  sheetTable.addEventListener('drop', (event) => {
    const header = event.target.closest('th[data-col-id]');
    if (!draggingColumnId || !header || !state.sheet) return;
    event.preventDefault();
    const targetIndex = state.sheet.columns.findIndex((column) => column.id === header.dataset.colId);
    const isAfter = event.clientX >= header.getBoundingClientRect().left + header.getBoundingClientRect().width / 2;
    const source = draggingColumnId;
    draggingColumnId = null;
    clearDropIndicators();
    sheetTable.classList.remove('sheet-is-dragging');
    if (targetIndex >= 0) moveColumnToIndex(source, targetIndex + (isAfter ? 1 : 0));
  });
  sheetTable.addEventListener('dragend', () => {
    draggingColumnId = null;
    sheetTable.classList.remove('sheet-is-dragging');
    clearDropIndicators();
  });

  // Pointer resizing only adjusts the colgroup while dragging (no input loses
  // focus, no rows are recreated). Save the final pixel width on release.
  sheetTable.addEventListener('pointerdown', (event) => {
    const grip = event.target.closest('[data-col-resize]');
    if (!grip || !state.sheet || event.button !== 0) return;
    const id = grip.dataset.colResize;
    const column = state.sheet.columns.find((item) => item.id === id);
    if (!column) return;
    event.preventDefault();
    closeColumnMenus();
    const startX = event.clientX;
    const originalWidth = columnWidth(column);
    const originalNoteId = state.active?.id;
    let currentWidth = originalWidth;
    document.body.classList.add('sheet-resizing');
    const onMove = (moveEvent) => {
      currentWidth = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(originalWidth + moveEvent.clientX - startX)));
      column.width = currentWidth;
      setSheetWidths();
    };
    const finish = (endEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      document.body.classList.remove('sheet-resizing');
      if (endEvent.type === 'pointercancel') { column.width = originalWidth; setSheetWidths(); return; }
      if (state.active?.id === originalNoteId && currentWidth !== originalWidth) scheduleSave();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  });

  $('#sheet-add-row').addEventListener('click', () => {
    if (!state.sheet) return;
    if (state.sheet.rows.length >= 500) { notify('Maximum 500 rows per sheet.', true); return; }
    state.sheet.rows.push(newRow()); renderSheet(); scheduleSave();
  });
  $('#sheet-add-column').addEventListener('click', () => {
    if (!state.sheet) return;
    if (state.sheet.columns.length >= 30) { notify('Maximum 30 columns per sheet.', true); return; }
    const column = newColumn('New column');
    state.sheet.columns.push(column); renderSheet(); scheduleSave();
    [...sheetTable.querySelectorAll('[data-col-name]')].find((input) => input.dataset.colName === column.id)?.focus();
  });
  function safeSpreadsheetValue(value) {
    const str = String(value ?? '');
    // Prevent CSV formula injection when opened in Excel/LibreOffice.
    return /^[\s\x00-\x1f]*[=+@-]/.test(str) ? "'" + str : str;
  }
  function sheetDelimited(sheet, delimiter) {
    const escapeField = (value) => {
      const str = safeSpreadsheetValue(value);
      return /["\r\n]/.test(str) || str.includes(delimiter) ? '"' + str.replaceAll('"', '""') + '"' : str;
    };
    const lines = [sheet.columns.map((c) => escapeField(c.name)).join(delimiter)];
    sheet.rows.forEach((row) => lines.push(sheet.columns.map((c) => escapeField(row.cells[c.id] || '')).join(delimiter)));
    return '\ufeff' + lines.join('\r\n');
  }
  /* ---------- CSV / TSV import ---------- */
  const SHEET_MAX_ROWS = 500;
  const SHEET_MAX_COLS = 30;
  const SHEET_CELL_MAX = 5000;
  const delimiterNames = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' };

  // Picks the separator that appears most consistently across the first lines
  // (ignoring anything inside quotes). Handles Excel's semicolon CSVs in EU locales.
  function detectDelimiter(text) {
    const lines = [];
    let line = '';
    let inQuotes = false;
    const sample = text.slice(0, 50000);
    for (let i = 0; i < sample.length && lines.length < 10; i++) {
      const char = sample[i];
      if (char === '"') { inQuotes = !inQuotes; continue; }
      if (inQuotes) continue;
      if (char === '\n' || char === '\r') { if (line.trim()) lines.push(line); line = ''; continue; }
      line += char;
    }
    if (line.trim() && lines.length < 10) lines.push(line);
    let best = ',';
    let bestScore = 0;
    [',', ';', '\t', '|'].forEach((delimiter) => {
      const counts = lines.map((text) => text.split(delimiter).length - 1);
      if (!counts.length || !counts[0]) return;
      const score = counts.filter((count) => count === counts[0]).length * 1000 + counts[0];
      if (score > bestScore) { best = delimiter; bestScore = score; }
    });
    return best;
  }

  function parseDelimited(content, forcedDelimiter = null) {
    let input = String(content).replace(/^﻿/, '');
    let delimiter = forcedDelimiter;
    const sepLine = /^sep=(.)\r?\n/i.exec(input);
    if (sepLine) { delimiter = sepLine[1]; input = input.slice(sepLine[0].length); }
    if (!delimiter) delimiter = detectDelimiter(input);
    const records = [];
    let record = [];
    let cell = '';
    let inQuotes = false;
    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      if (char === '"') {
        if (inQuotes && input[i + 1] === '"') { cell += '"'; i++; }
        else if (inQuotes || cell === '') inQuotes = !inQuotes;
        else cell += char;
      } else if (char === delimiter && !inQuotes) { record.push(cell); cell = ''; }
      else if ((char === '\n' || char === '\r') && !inQuotes) {
        if (char === '\r' && input[i + 1] === '\n') i++;
        record.push(cell); records.push(record); record = []; cell = '';
      } else cell += char;
    }
    if (inQuotes) throw new Error('The file has a quoted value that never closes (a stray " character).');
    if (record.length || cell) { record.push(cell); records.push(record); }
    return { records: records.filter((row) => row.some((value) => value.trim() !== '')), delimiter };
  }

  // Normalises parsed records into headings + equal-length rows within sheet limits.
  function csvTable(records, hasHeader) {
    const warnings = [];
    const width = records.reduce((max, row) => Math.max(max, row.length), 0);
    if (!width) throw new Error('The file is empty.');
    const count = Math.min(width, SHEET_MAX_COLS);
    if (width > SHEET_MAX_COLS) warnings.push(`Only the first ${SHEET_MAX_COLS} of ${width} columns can be imported (sheet limit).`);
    const head = hasHeader ? records[0] : [];
    const headings = Array.from({ length: count }, (_, i) => String(head[i] ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || `Column ${i + 1}`);
    let clipped = 0;
    const body = (hasHeader ? records.slice(1) : records).map((row) => Array.from({ length: count }, (_, i) => {
      const value = String(row[i] ?? '');
      if (value.length > SHEET_CELL_MAX) { clipped++; return value.slice(0, SHEET_CELL_MAX); }
      return value;
    }));
    if (clipped) warnings.push(`${clipped} very long cell${clipped === 1 ? ' was' : 's were'} cut to ${SHEET_CELL_MAX} characters.`);
    return { headings, body, warnings };
  }

  const statusMatch = (value) => statuses.find((status) => status.toLowerCase() === String(value).trim().toLowerCase());
  // A new column becomes a status column only if every filled value is a known status,
  // so arbitrary text is never thrown away.
  function columnTypeFor(values) {
    const filled = values.filter((value) => value.trim() !== '');
    return filled.length && filled.every((value) => statusMatch(value) !== undefined) ? 'status' : 'text';
  }

  // Pure: returns a new sheet object; the current sheet is not mutated.
  function applyCsvImport(current, table, mode) {
    const warnings = [...table.warnings];
    let sheet;
    let mapping;
    const newColumns = new Set();
    if (mode === 'replace' || !current) {
      const columns = table.headings.map((name, i) => newColumn(name, columnTypeFor(table.body.map((row) => row[i]))));
      sheet = { columns, rows: [] };
      mapping = columns;
      columns.forEach((column) => newColumns.add(column.id));
    } else {
      sheet = { columns: current.columns.map((column) => ({ ...column })), rows: current.rows.map((row) => ({ ...row, cells: { ...row.cells } })) };
      // Trailing blank rows (e.g. a new sheet's placeholders) are replaced by the import.
      while (sheet.rows.length && Object.values(sheet.rows[sheet.rows.length - 1].cells).every((value) => !String(value ?? '').trim())) sheet.rows.pop();
      const taken = new Set();
      let dropped = 0;
      mapping = table.headings.map((name, i) => {
        const existing = sheet.columns.find((column) => !taken.has(column.id) && column.name.trim().toLowerCase() === name.toLowerCase());
        if (existing) { taken.add(existing.id); return existing; }
        if (sheet.columns.length >= SHEET_MAX_COLS) { dropped++; return null; }
        const column = newColumn(name, columnTypeFor(table.body.map((row) => row[i])));
        sheet.columns.push(column);
        taken.add(column.id);
        newColumns.add(column.id);
        return column;
      });
      if (dropped) warnings.push(`${dropped} column${dropped === 1 ? ' was' : 's were'} skipped because the sheet already has ${SHEET_MAX_COLS} columns.`);
    }
    const room = Math.max(0, SHEET_MAX_ROWS - sheet.rows.length);
    const rows = table.body.slice(0, room);
    if (table.body.length > rows.length) warnings.push(`Only ${rows.length} of ${table.body.length} rows fit — a sheet holds up to ${SHEET_MAX_ROWS} rows.`);
    let blanked = 0;
    rows.forEach((values) => {
      const row = newRow();
      mapping.forEach((column, i) => {
        if (!column) return;
        if (column.type === 'status') {
          const match = statusMatch(values[i]);
          if (match === undefined) blanked++;
          row.cells[column.id] = match ?? '';
        } else row.cells[column.id] = values[i];
      });
      sheet.rows.push(row);
    });
    if (blanked) warnings.push(`${blanked} value${blanked === 1 ? '' : 's'} in status columns didn't match ${statuses.filter(Boolean).join(' / ')} and will be left empty.`);
    return { sheet, added: rows.length, warnings, mapping, newColumns };
  }

  // Used by the sidebar "Import" button: a CSV/TSV file becomes a brand-new sheet.
  function sheetFromDelimited(content, delimiter) {
    const { records } = parseDelimited(content, delimiter);
    return applyCsvImport(null, csvTable(records, true), 'replace');
  }

  // ---- "Import CSV" inside an open sheet ----
  const csvDialog = $('#csv-dialog');
  const csvImport = { records: null, delimiter: ',', fileName: '' };

  function guessHeader(records) {
    if (records.length < 2) return true;
    const first = records[0].map((value) => value.trim());
    const numeric = first.some((value) => value !== '' && /^[-+]?[\d.,\s]+%?$/.test(value));
    const unique = new Set(first.map((value) => value.toLowerCase())).size === first.length;
    return !numeric && unique && first.every((value) => value !== '');
  }

  function csvMode() {
    return csvDialog.querySelector('input[name="csv-mode"]:checked')?.value === 'replace' ? 'replace' : 'append';
  }

  function renderCsvPreview() {
    if (!csvImport.records || !state.sheet) return;
    const mode = csvMode();
    let table;
    try { table = csvTable(csvImport.records, $('#csv-header').checked); }
    catch (problem) { notify(problem.message, true); return; }
    const result = applyCsvImport(state.sheet, table, mode);
    const separator = delimiterNames[csvImport.delimiter] || `"${csvImport.delimiter}"`;
    $('#csv-summary').textContent = `${csvImport.fileName} · ${table.body.length} row${table.body.length === 1 ? '' : 's'} · ${table.headings.length} column${table.headings.length === 1 ? '' : 's'} · ${separator}-separated`;
    const clip = (value) => { const text = String(value).replace(/\s+/g, ' '); return text.length > 48 ? text.slice(0, 47) + '…' : text; };
    const headCells = table.headings.map((name, i) => {
      const column = result.mapping[i];
      const badge = !column ? '<span class="csv-badge skip">skipped</span>'
        : mode === 'append' && result.newColumns.has(column.id) ? '<span class="csv-badge">new</span>'
        : mode === 'append' ? '<span class="csv-badge match">matched</span>' : '';
      return `<th>${escapeHTML(clip(name))}${badge}</th>`;
    }).join('');
    const previewRows = table.body.slice(0, 5).map((row) => `<tr>${row.map((value) => `<td>${escapeHTML(clip(value))}</td>`).join('')}</tr>`).join('');
    const more = table.body.length > 5 ? `<tr class="csv-more"><td colspan="${table.headings.length}">+ ${table.body.length - 5} more row${table.body.length - 5 === 1 ? '' : 's'}</td></tr>` : '';
    $('#csv-preview').innerHTML = `<thead><tr>${headCells}</tr></thead><tbody>${previewRows || `<tr><td colspan="${table.headings.length}">No data rows</td></tr>`}${more}</tbody>`;
    $('#csv-replace-hint').textContent = `Removes the current ${state.sheet.columns.length} column${state.sheet.columns.length === 1 ? '' : 's'} and ${state.sheet.rows.length} row${state.sheet.rows.length === 1 ? '' : 's'}, then uses the file's columns.`;
    const warnings = $('#csv-warnings');
    warnings.hidden = !result.warnings.length;
    warnings.innerHTML = result.warnings.map((text) => `<div>⚠ ${escapeHTML(text)}</div>`).join('');
    $('#csv-submit').disabled = result.added === 0 && mode === 'append';
    $('#csv-submit').lastChild.textContent = ` Import ${result.added} row${result.added === 1 ? '' : 's'}`;
  }

  async function openCsvImport(file) {
    if (!file || state.active?.category !== 'sheet' || !state.sheet) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name) && !/csv|tab-separated/i.test(file.type)) { notify('Choose a .csv or .tsv file to import into the sheet.', true); return; }
    if (file.size > 5 * 1024 * 1024) { notify('File is over 5 MB. Split it before importing.', true); return; }
    try {
      const parsed = parseDelimited(await file.text(), /\.tsv$/i.test(file.name) ? '\t' : null);
      if (!parsed.records.length) throw new Error('The file has no rows.');
      Object.assign(csvImport, { records: parsed.records, delimiter: parsed.delimiter, fileName: file.name });
      $('#csv-header').checked = guessHeader(parsed.records);
      csvDialog.querySelector('input[name="csv-mode"][value="append"]').checked = true;
      renderCsvPreview();
      csvDialog.showModal();
    } catch (problem) {
      notify('Import failed: ' + problem.message, true);
    }
  }

  $('#sheet-import').addEventListener('click', () => $('#sheet-import-file').click());
  $('#sheet-import-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    void openCsvImport(file);
  });
  $('#csv-header').addEventListener('change', renderCsvPreview);
  csvDialog.querySelectorAll('input[name="csv-mode"]').forEach((input) => input.addEventListener('change', renderCsvPreview));
  csvDialog.addEventListener('click', (event) => { if (event.target === csvDialog) csvDialog.close(); });
  csvDialog.addEventListener('close', () => { csvImport.records = null; });
  $('#csv-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!csvImport.records || !state.sheet) return;
    const result = applyCsvImport(state.sheet, csvTable(csvImport.records, $('#csv-header').checked), csvMode());
    if (!result.added && csvMode() === 'append') return;
    state.sheet = result.sheet;
    renderSheet();
    updateCounts();
    scheduleSave();
    csvDialog.close();
    notify(`Imported ${result.added} row${result.added === 1 ? '' : 's'} from ${csvImport.fileName || 'file'}` + (result.warnings.length ? ` — ${result.warnings.length} warning${result.warnings.length === 1 ? '' : 's'}, see the import preview.` : ''), false);
  });

  // Drop a CSV file straight onto the sheet.
  const sheetView = $('#sheet-view');
  sheetView.addEventListener('dragover', (event) => {
    if (![...(event.dataTransfer?.types || [])].includes('Files')) return;
    event.preventDefault();
    sheetView.classList.add('is-dropping');
  });
  sheetView.addEventListener('dragleave', (event) => {
    if (!sheetView.contains(event.relatedTarget)) sheetView.classList.remove('is-dropping');
  });
  sheetView.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    sheetView.classList.remove('is-dropping');
    if (!file) return;
    event.preventDefault();
    void openCsvImport(file);
  });

  $('#sidebar-toggle').addEventListener('click', toggleSidebar);
  $('#close-sidebar').addEventListener('click', closeMobile);
  $('#mobile-overlay').addEventListener('click', closeMobile);
  $('#new-note').addEventListener('click', () => void createNote({ language: 'rich' }));
  $('#welcome-new').addEventListener('click', () => void createNote({ language: 'rich' }));
  $('#new-sheet').addEventListener('click', () => void createNote({category: 'sheet', language: 'sheet', content: JSON.stringify(defaultSheet())}));
  $$('[data-filter]').forEach((button) => button.addEventListener('click', () => chooseFilter(button.dataset.filter)));
  $('#notes-list').addEventListener('click', (event) => {
    const card = event.target.closest('[data-id]');
    if (card) void openNote(card.dataset.id);
  });

  $('#search-input').addEventListener('input', (event) => {
    state.search = event.target.value.trim();
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => void loadNotes(), 240);
  });

  $('#note-title').addEventListener('input', () => { scheduleSave(); if (previewApplies()) updatePreviewAddress(); });
  $('#note-content').addEventListener('input', () => { updateCounts(); scheduleSave(); syncPreview(); });
  $('#note-tags').addEventListener('input', scheduleSave);
  $('#note-category').addEventListener('change', () => {
    if ($('#note-category').value === 'sheet' && state.active?.category !== 'sheet') {
      $('#note-category').value = state.active?.category || 'note';
      notify('Use New sheet to create a spreadsheet.', true);
      return;
    }
    $('#category-badge').textContent = typeLabels[$('#note-category').value];
    scheduleSave();
  });
  $('#note-language').addEventListener('change', () => {
    const next = $('#note-language').value;
    const previous = state.editorLanguage;
    if (previous === 'rich' && next !== 'rich') {
      if (rich.getHTML() && !window.confirm('Switch this note to ' + $('#note-language').selectedOptions[0].textContent.trim() + '? Formatting (colors, fonts, headings…) will be removed and only the text kept.')) {
        $('#note-language').value = 'rich';
        return;
      }
      $('#note-content').value = rich.getText();
    } else if (previous !== 'rich' && next === 'rich') {
      rich.setHTML(window.DevPadRich.textToHTML($('#note-content').value));
    }
    state.editorLanguage = next;
    syncEditorMode();
    updateCounts();
    scheduleSave();
    syncPreview(true);
  });
  $('#note-folder').addEventListener('change', () => {
    if (!state.active) return;
    state.active.folder_id = $('#note-folder').value || null;
    $('#note-id-label').textContent = state.folders.find((folder) => folder.id === state.active.folder_id)?.name || 'Unfiled';
    scheduleSave();
  });
  $('#note-content').addEventListener('scroll', () => {
    $('#line-numbers').scrollTop = $('#note-content').scrollTop;
  });
  $('#note-content').addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;
    event.preventDefault();
    const editor = event.target;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    if (event.shiftKey) {
      const lineStart = editor.value.lastIndexOf('\n', start - 1) + 1;
      const prefix = editor.value.slice(lineStart, start);
      const remove = prefix.startsWith('  ') ? 2 : prefix.startsWith(' ') ? 1 : 0;
      if (remove) {
        editor.setRangeText('', lineStart, lineStart + remove, 'preserve');
        editor.setSelectionRange(Math.max(lineStart, start - remove), Math.max(lineStart, end - remove));
      }
    } else {
      editor.setRangeText('  ', start, end, 'end');
    }
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  });

  $('#pin-btn').addEventListener('click', () => {
    if (!state.active) return;
    state.active.pinned = !state.active.pinned;
    $('#pin-btn').classList.toggle('is-pinned', state.active.pinned);
    $('#pin-btn').title = state.active.pinned ? 'Unpin note' : 'Pin note';
    scheduleSave();
  });

  $('#duplicate-btn').addEventListener('click', async () => {
    if (!state.active) return;
    if (!(await flushSave())) return;
    const payload = currentPayload();
    await createNote({ ...payload, title: 'Copy of ' + payload.title.slice(0, 170), pinned: false });
  });

  $('#delete-btn').addEventListener('click', () => {
    if (state.active) $('#delete-dialog').showModal();
  });
  $('#confirm-delete').addEventListener('click', async () => {
    if (!state.active) return;
    const id = state.active.id;
    try {
      // No need to save note contents that are about to be discarded.
      clearTimeout(state.saveTimer);
      await api('notes.php?id=' + encodeURIComponent(id), 'DELETE');
      $('#delete-dialog').close();
      state.dirty = false;
      state.active = null;
      notify('Note deleted');
      await loadFolders();
      await loadNotes(true);
    } catch (problem) {
      notify(problem.message, true);
    }
  });

  const exportDialog = $('#export-dialog');
  $('#download-btn').addEventListener('click', () => {
    if (!state.active) return;
    const filename = ($('#note-title').value || 'untitled-note')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '-')
      .replace(/\s+/g, '_').replace(/\.+$/g, '').slice(0, 120) || 'untitled-note';
    $('#export-name').value = filename;
    const isSheet = state.active.category === 'sheet';
    $('#export-ext').value = isSheet ? 'csv' : languageExtensions[$('#note-language').value] || 'txt';
    $('#export-sheet-help').hidden = !isSheet;
    exportDialog.showModal();
    $('#export-name').select();
  });

  $('#export-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!state.active) return;
    const name = $('#export-name').value.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').replace(/\.+$/g, '');
    const extension = $('#export-ext').value.trim().replace(/^\./, '').toLowerCase();
    if (!name || !/^[a-z0-9]{1,12}$/.test(extension)) {
      notify('Enter a valid file name and extension.', true);
      return;
    }
    // Plain notes export verbatim; sheets export a CSV, TSV or JSON representation.
    let content = $('#note-content').value;
    if (isRichNote()) {
      content = ['html', 'htm'].includes(extension)
        ? window.DevPadRich.toStandaloneHTML(rich.getHTML(), $('#note-title').value)
        : window.DevPadRich.htmlToText(rich.getHTML());
    }
    if (state.active.category === 'sheet') {
      if (!['csv', 'tsv', 'json'].includes(extension)) {
        notify('Choose csv, tsv, or json for a sheet.', true); return;
      }
      content = extension === 'json' ? JSON.stringify(state.sheet, null, 2) : sheetDelimited(state.sheet, extension === 'tsv' ? '\t' : ',');
    }
    const type = extension === 'json' ? 'application/json;charset=utf-8' : ['html', 'htm'].includes(extension) ? 'text/html;charset=utf-8' : extension === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${name}.${extension}`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    exportDialog.close();
    notify(`Downloaded ${name}.${extension}`);
  });
  $$('[data-close-dialog]').forEach((button) => button.addEventListener('click', () => {
    $('#' + button.dataset.closeDialog).close();
  }));
  [exportDialog, $('#delete-dialog'), $('#folder-dialog'), $('#folder-delete-dialog')].forEach((dialog) => {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  });

  const extensionMap = {
    php: 'php', js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
    py: 'python', sql: 'sql', json: 'json', html: 'html', css: 'css',
    sh: 'shell', md: 'markdown', yml: 'other', yaml: 'other', xml: 'other',
    java: 'other', go: 'other', rs: 'other', txt: 'text', log: 'text',
  };
  $('#import-btn').addEventListener('click', () => $('#import-file').click());
  $('#import-file').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      notify('File is over 5 MB. Split it before importing.', true);
      return;
    }
    try {
      const content = await file.text();
      const extension = file.name.split('.').pop()?.toLowerCase() || 'txt';
      const language = extensionMap[extension] || 'text';
      if (extension === 'json') {
        try {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed?.columns) && Array.isArray(parsed?.rows) && parsed.columns.length && parsed.columns.length <= 30 && parsed.rows.length <= 500) {
            await createNote({ title: file.name.slice(0, 180), category: 'sheet', language: 'sheet', content: JSON.stringify(parsed) });
            return;
          }
        } catch (_) { /* Ordinary JSON code snippet, not a DevPad sheet. */ }
      }
      if (extension === 'csv' || extension === 'tsv') {
        const imported = sheetFromDelimited(content, extension === 'tsv' ? '\t' : null);
        await createNote({ title: file.name.slice(0, 180), category: 'sheet', language: 'sheet', content: JSON.stringify(imported.sheet) });
        if (imported.warnings.length) notify(imported.warnings.join(' '), true);
        return;
      }
      await createNote({
        title: file.name.slice(0, 180),
        content,
        language,
        category: extension === 'log' ? 'log' : language !== 'text' && language !== 'markdown' ? 'code' : 'note',
      });
    } catch (problem) {
      notify('Import failed: ' + problem.message, true);
    }
  });

  function applyTheme(name) {
    document.body.classList.toggle('light', name === 'light');
    $('#theme-toggle').innerHTML = `<svg class="icon"><use href="#i-${name === 'light' ? 'sun' : 'moon'}"></use></svg>`;
    $('#theme-toggle').title = name === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
    localStorage.setItem('devpad-theme', name);
  }
  applyTheme(localStorage.getItem('devpad-theme') === 'light' ? 'light' : 'dark');
  $('#theme-toggle').addEventListener('click', () => applyTheme(document.body.classList.contains('light') ? 'dark' : 'light'));

  $('#logout-btn').addEventListener('click', async () => {
    if (!(await flushSave())) return;
    try {
      await api('auth.php', 'POST', { action: 'logout' });
      window.location.reload();
    } catch (problem) {
      notify(problem.message, true);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMobile();
    if (!(isMac ? event.metaKey : event.ctrlKey)) return;
    if (event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (isMobileSidebar()) openMobile();
      else if ($('#app').classList.contains('sidebar-collapsed')) setSidebarCollapsed(false);
      $('#search-input').focus();
      $('#search-input').select();
    } else if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      void createNote({ language: 'rich' });
    } else if (event.key.toLowerCase() === 's') {
      event.preventDefault();
      void saveNow();
    }
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.dirty || state.savePromise) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  void (async () => { if (location.hash === '#api-client') await openClient(); await loadFolders(); await loadNotes(true); })();
})();
