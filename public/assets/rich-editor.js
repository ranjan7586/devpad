/*
 * DevPad rich-text editor.
 *
 * DevPad's Content-Security-Policy forbids inline `style="..."` attributes, so
 * formatting is stored as validated data attributes (data-color, data-bg,
 * data-size, data-font) and classes (al-*, ind-*, checklist). Styles are
 * applied through the CSSOM (element.style.*), which CSP allows, and are
 * stripped again before saving. All HTML entering the editor (stored notes,
 * paste, drop) is rebuilt node-by-node from an allowlist, so scripts, event
 * handlers and foreign styles never reach the live document.
 */
(() => {
  'use strict';

  const FONTS = {
    sans: { label: 'Sans', stack: "Inter, ui-sans-serif, -apple-system, 'Segoe UI', Roboto, sans-serif" },
    serif: { label: 'Serif', stack: "Georgia, Cambria, 'Times New Roman', serif" },
    mono: { label: 'Mono', stack: "'JetBrains Mono', 'Fira Code', Consolas, 'Liberation Mono', monospace" },
    wide: { label: 'Verdana', stack: 'Verdana, Geneva, Tahoma, sans-serif' },
    humanist: { label: 'Trebuchet', stack: "'Trebuchet MS', 'Segoe UI', sans-serif" },
    hand: { label: 'Handwritten', stack: "'Comic Sans MS', 'Comic Neue', 'Segoe Print', 'Bradley Hand', cursive" },
  };
  const SIZES = [12, 13, 14, 15, 16, 18, 20, 24, 28, 32, 40, 48];
  const DEFAULT_SIZE = 15;
  const TEXT_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#94a3b8', '#ffffff', '#111827'];
  const BG_COLORS = ['#fef08a', '#fed7aa', '#fecaca', '#fbcfe8', '#e9d5ff', '#bfdbfe', '#a5f3fc', '#bbf7d0', '#e5e7eb', '#facc15', '#f87171', '#4ade80', '#60a5fa', '#c084fc', '#334155', '#000000'];
  const HEX = /^#[0-9a-f]{6}$/i;
  const LEAF_BLOCKS = 'p,h1,h2,h3,h4,li,blockquote,pre,div';
  const ALIGNS = ['left', 'center', 'right', 'justify'];
  const BLOCK_TAGS = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'LI', 'BLOCKQUOTE', 'PRE']);
  const KEEP = new Set(['P', 'DIV', 'BR', 'B', 'I', 'U', 'S', 'CODE', 'PRE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'A', 'HR', 'SPAN', 'SUB', 'SUP']);
  const RENAME = { STRONG: 'B', EM: 'I', STRIKE: 'S', DEL: 'S', INS: 'U', H5: 'H4', H6: 'H4', TT: 'CODE', KBD: 'CODE', SAMP: 'CODE', CENTER: 'DIV' };
  const BLOCKISH = new Set(['SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'NAV', 'FIGURE', 'FIGCAPTION', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'DL', 'DT', 'DD', 'ADDRESS', 'DETAILS', 'SUMMARY', 'CAPTION']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'HEAD', 'TITLE', 'META', 'LINK', 'BASE', 'IMG', 'PICTURE', 'SOURCE', 'VIDEO', 'AUDIO', 'CANVAS', 'INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'BUTTON', 'FRAME', 'FRAMESET', 'APPLET', 'PARAM', 'MAP', 'AREA', 'DIALOG']);
  const DATA_ATTRS = ['color', 'bg', 'size', 'font'];

  const ICONS = {
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    code: '<path d="m8 8-4 4 4 4m8-8 4 4-4 4"/>',
    left: '<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>',
    center: '<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>',
    right: '<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>',
    justify: '<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>',
    ul: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    ol: '<path d="M10 6h10M10 12h10M10 18h10M4 4h1.5v4M4 8h3M4 11.5a1.5 1.5 0 0 1 3 .5L4 16h3"/>',
    check: '<rect x="3" y="4" width="6" height="6" rx="1.2"/><path d="m4.5 7 1.2 1.2L8 5.8M12 7h9M3 15h6v6H3zM12 18h9"/>',
    outdent: '<path d="M21 6H11M21 12H11M21 18H3M3 6h4M7 9 4 12l3 3"/>',
    indent: '<path d="M21 6H11M21 12H11M21 18H3M3 6h4M4 9l3 3-3 3"/>',
    quote: '<path d="M7 7h4v4c0 3-2 5-4 6M15 7h4v4c0 3-2 5-4 6"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    hr: '<path d="M3 12h18M8 7h8M8 17h8"/>',
    clear: '<path d="M4 7V5h12v2M10 5l-3 14M6 19h4M15 14l5 5M20 14l-5 5"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    codeblock: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 8.5h18M9 12l-2 2 2 2M15 12l2 2-2 2"/>',
  };

  /* ---------- Code blocks: languages + a small syntax highlighter ---------- */
  const LANGS = {
    plain: 'Plain text', javascript: 'JavaScript', typescript: 'TypeScript', php: 'PHP', python: 'Python',
    html: 'HTML', css: 'CSS', sql: 'SQL', json: 'JSON', bash: 'Shell', java: 'Java', cpp: 'C / C++', go: 'Go', yaml: 'YAML',
  };
  const LANG_ALIASES = { js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', py: 'python', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', c: 'cpp', 'c++': 'cpp', golang: 'go', yml: 'yaml', xml: 'html', svg: 'html', vue: 'html', text: 'plain', txt: 'plain', mysql: 'sql', scss: 'css' };

  function normLang(value) {
    let lang = String(value || '').toLowerCase().trim();
    lang = LANG_ALIASES[lang] || lang;
    return Object.prototype.hasOwnProperty.call(LANGS, lang) ? lang : 'plain';
  }

  const KW = {
    javascript: 'async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch throw try typeof var void while with yield',
    php: 'abstract and array as break case catch class clone const continue declare default do echo else elseif empty enum extends final finally fn for foreach function global if implements include include_once instanceof interface isset list match namespace new or print private protected public readonly require require_once return static switch throw trait try unset use var while yield',
    python: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case print',
    java: 'abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long native new package private protected public return short static super switch synchronized throw throws transient try void volatile while var record String',
    cpp: 'auto bool break case catch char class const constexpr continue default delete do double else enum explicit extern float for friend goto if inline int long namespace new noexcept operator private protected public return short signed sizeof static struct switch template throw try typedef typename union unsigned using virtual void volatile while std',
    go: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var string int bool error',
    bash: 'if then else elif fi case esac for while until do done in function return local export echo exit set unset source alias sudo cd',
    sql: 'select from where and or not insert into values update set delete create table alter drop index view join left right inner outer full cross on as group by order having limit offset distinct union all is like in between exists case when then else end primary key foreign references default unique constraint database begin commit rollback transaction asc desc count sum avg min max varchar int integer text datetime timestamp auto_increment',
  };
  KW.typescript = KW.javascript + ' interface type enum implements private public protected readonly abstract as declare namespace keyof string number boolean any unknown never';
  const LITERALS = 'true false null undefined None True False nil NULL this self';
  const RX = {
    slash: String.raw`\/\/[^\n]*`,
    block: String.raw`\/\*[\s\S]*?(?:\*\/|$)`,
    dq: String.raw`"(?:\\[\s\S]|[^"\\\n])*"?`,
    sq: String.raw`'(?:\\[\s\S]|[^'\\\n])*'?`,
    bt: String.raw`\`(?:\\[\s\S]|[^\`\\])*\`?`,
    num: String.raw`\b(?:0[xob][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b`,
    fn: String.raw`\b[A-Za-z_][\w]*(?=\s*\()`,
  };
  const words = (list) => String.raw`\b(?:` + list.trim().split(/\s+/).join('|') + String.raw`)\b`;
  const cLike = (lang, extra = []) => [['com', RX.slash + '|' + RX.block], ...extra, ['str', RX.dq + '|' + RX.sq + '|' + RX.bt], ['kw', words(KW[lang])], ['lit', words(LITERALS)], ['num', RX.num], ['fn', RX.fn]];
  const GRAMMARS = {
    javascript: { rules: cLike('javascript') },
    typescript: { rules: cLike('typescript') },
    java: { rules: cLike('java') },
    go: { rules: cLike('go') },
    cpp: { rules: cLike('cpp', [['kw', String.raw`#\s*[a-z]+`]]) },
    php: { rules: [['com', RX.slash + '|' + String.raw`#(?!\[)[^\n]*` + '|' + RX.block], ['tag', String.raw`<\?php|<\?=|\?>`], ['str', RX.dq + '|' + RX.sq], ['var', String.raw`\$[A-Za-z_]\w*`], ['kw', words(KW.php)], ['lit', words(LITERALS)], ['num', RX.num], ['fn', RX.fn]] },
    python: { rules: [['com', String.raw`#[^\n]*`], ['str', String.raw`[rbfuRBFU]{0,2}(?:"{3}[\s\S]*?(?:"{3}|$)|'{3}[\s\S]*?(?:'{3}|$))|` + RX.dq + '|' + RX.sq], ['fn', String.raw`@[\w.]+`], ['kw', words(KW.python)], ['lit', words(LITERALS)], ['num', RX.num], ['fn', RX.fn]] },
    bash: { rules: [['com', String.raw`(?<![\w$])#[^\n]*`], ['str', RX.dq + '|' + RX.sq], ['var', String.raw`\$\{[^}\n]*\}|\$[A-Za-z_]\w*|\$[\d#?@*!$]`], ['kw', words(KW.bash)], ['num', RX.num]] },
    sql: { flags: 'gi', rules: [['com', String.raw`--[^\n]*|` + RX.block], ['str', RX.sq + '|' + RX.dq], ['kw', words(KW.sql)], ['lit', words('true false null')], ['num', RX.num], ['fn', RX.fn]] },
    css: { rules: [['com', RX.block], ['str', RX.dq + '|' + RX.sq], ['kw', String.raw`@[\w-]+|!important`], ['num', String.raw`#[\da-fA-F]{3,8}\b|-?(?:\d*\.)?\d+(?:px|em|rem|vh|vw|ms|s|deg|fr|%)?`], ['attr', String.raw`[\w-]+(?=\s*:[^:{;]*;)`], ['fn', String.raw`[\w-]+(?=\()`]] },
    html: { rules: [['com', String.raw`<!--[\s\S]*?(?:-->|$)`], ['tag', String.raw`<\/?[A-Za-z][\w:-]*|\/?>`], ['attr', String.raw`(?<=<[^>]*\s)[\w:@.-]+(?=\s*=)`], ['str', String.raw`(?<=<[^>]*=\s*)(?:"[^"]*"|'[^']*')`]] },
    json: { rules: [['attr', String.raw`"(?:\\.|[^"\\\n])*"(?=\s*:)`], ['str', RX.dq], ['lit', words('true false null')], ['num', String.raw`-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b`]] },
    yaml: { flags: 'gm', rules: [['com', String.raw`(?<!\S)#[^\n]*`], ['attr', String.raw`[\w.-]+(?=[ \t]*:(?:[ \t]|$))`], ['str', RX.dq + '|' + RX.sq], ['lit', words('true false null yes no on off')], ['num', RX.num]] },
  };
  const compiled = {};

  function grammar(lang) {
    if (!GRAMMARS[lang]) return null;
    if (!compiled[lang]) {
      const g = GRAMMARS[lang];
      compiled[lang] = { re: new RegExp(g.rules.map((rule) => '(' + rule[1] + ')').join('|'), g.flags || 'g'), classes: g.rules.map((rule) => rule[0]) };
    }
    return compiled[lang];
  }

  /* Returns escaped HTML with <span class="tk-*"> tokens (classes only, CSP-safe). */
  function highlight(code, lang) {
    const g = grammar(lang);
    if (!g || code.length > 200000) return escapeHTML(code);
    let out = ''; let last = 0; let match;
    g.re.lastIndex = 0;
    while ((match = g.re.exec(code))) {
      if (!match[0]) { g.re.lastIndex++; continue; }
      const index = match.slice(1).findIndex((group) => group !== undefined);
      out += escapeHTML(code.slice(last, match.index)) + '<span class="tk-' + g.classes[index] + '">' + escapeHTML(match[0]) + '</span>';
      last = match.index + match[0].length;
    }
    return out + escapeHTML(code.slice(last));
  }

  function preText(pre) {
    const clone = pre.cloneNode(true);
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    clone.querySelectorAll('div,p').forEach((block) => block.append('\n'));
    return clone.textContent.replace(/\u00a0/g, ' ').replace(/\n$/, '');
  }

  function preLang(pre) {
    const fromData = pre.getAttribute('data-lang');
    if (fromData) return normLang(fromData);
    const classes = (pre.getAttribute('class') || '') + ' ' + (pre.querySelector('code')?.getAttribute('class') || '');
    const match = /(?:language|lang)-([\w+#-]+)/.exec(classes);
    return normLang(match ? match[1] : 'plain');
  }

  let tokenCounter = 0;

  function svg(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
  }

  function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }

  function validData(attr, value) {
    if (attr === 'color') return value === 'default' || HEX.test(value);
    if (attr === 'bg') return value === 'none' || HEX.test(value);
    if (attr === 'size') return SIZES.includes(Number(value));
    if (attr === 'font') return Object.prototype.hasOwnProperty.call(FONTS, value);
    return false;
  }

  function hasData(el) {
    return DATA_ATTRS.some((attr) => el.hasAttribute('data-' + attr));
  }

  function isLight(hex) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150;
  }

  function cssColor(value) {
    const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(String(value || '').trim());
    if (!match || (match[4] !== undefined && Number(match[4]) === 0)) return null;
    return '#' + [match[1], match[2], match[3]].map((n) => Number(n).toString(16).padStart(2, '0')).join('');
  }

  /* Applies data-attribute formatting through the CSSOM (CSP-safe). */
  function applyStyle(el, forExport = false) {
    el.removeAttribute('style');
    const data = el.dataset;
    if (data.color) el.style.color = data.color === 'default' ? (forExport ? 'inherit' : 'var(--rich-text)') : data.color;
    if (data.bg && data.bg !== 'none') {
      el.style.backgroundColor = data.bg;
      el.style.borderRadius = '3px';
      // Keep highlighted text readable in both themes unless the user chose a colour.
      if (!data.color && !el.parentElement?.closest('[data-color]')) el.style.color = isLight(data.bg) ? '#1f2330' : '#ffffff';
    } else if (data.bg === 'none') {
      el.style.backgroundColor = 'transparent';
    }
    if (data.size) el.style.fontSize = data.size + 'px';
    if (data.font) el.style.fontFamily = FONTS[data.font].stack;
  }

  function applyStyles(container, forExport = false) {
    container.querySelectorAll('span').forEach((span) => { if (hasData(span)) applyStyle(span, forExport); });
  }

  function unwrap(el) {
    const parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    el.remove();
  }

  /* ---------- Allowlist sanitizer: rebuilds markup as fresh live-document nodes ---------- */
  function cleanChildren(src, dest, depth) {
    for (const child of [...src.childNodes]) {
      for (const node of cleanNode(child, depth + 1)) dest.appendChild(node);
    }
  }

  function cleanNode(node, depth) {
    if (node.nodeType === Node.TEXT_NODE) return [document.createTextNode(node.nodeValue)];
    if (node.nodeType !== Node.ELEMENT_NODE || depth > 80) return [];
    let tag = node.tagName.toUpperCase();
    if (DROP.has(tag)) return [];
    tag = RENAME[tag] || tag;
    if (BLOCKISH.has(tag)) tag = 'DIV';

    let el;
    if (tag === 'FONT' || tag === 'MARK') {
      el = document.createElement('span');
      const color = node.getAttribute('color');
      if (color && HEX.test(color)) el.setAttribute('data-color', color.toLowerCase());
      if (tag === 'MARK') el.setAttribute('data-bg', '#fef08a');
    } else if (tag === 'TD' || tag === 'TH') {
      const frag = document.createDocumentFragment();
      cleanChildren(node, frag, depth);
      frag.appendChild(document.createTextNode(' '));
      return [...frag.childNodes];
    } else if (!KEEP.has(tag)) {
      const frag = document.createDocumentFragment();
      cleanChildren(node, frag, depth);
      return [...frag.childNodes];
    } else {
      el = document.createElement(tag.toLowerCase());
    }

    if (tag === 'A') {
      const href = (node.getAttribute('href') || '').trim();
      if (/^(https?:\/\/|mailto:)/i.test(href)) el.setAttribute('href', href);
    }
    if (tag === 'SPAN') {
      DATA_ATTRS.forEach((attr) => {
        const value = node.getAttribute('data-' + attr);
        if (value !== null && validData(attr, value)) el.setAttribute('data-' + attr, value.toLowerCase());
      });
    }
    if (tag === 'LI' && node.getAttribute('data-checked') === 'true') el.setAttribute('data-checked', 'true');
    if (tag === 'PRE') el.setAttribute('data-lang', preLang(node));
    const classes = String(node.getAttribute('class') || '').split(/\s+/).filter((name) =>
      (BLOCK_TAGS.has(tag) && (/^al-(center|right|justify)$/.test(name) || /^ind-[1-6]$/.test(name))) ||
      (tag === 'UL' && name === 'checklist'));
    if (classes.length) el.className = classes.join(' ');

    if (tag !== 'BR' && tag !== 'HR') cleanChildren(node, el, depth);
    if (tag === 'SPAN' && !el.attributes.length) return [...el.childNodes];
    return [el];
  }

  function parseInert(html) {
    // A document without a browsing context: nothing executes and nothing loads.
    const doc = document.implementation.createHTMLDocument('');
    doc.body.innerHTML = String(html || '');
    return doc.body;
  }

  function sanitizeToContainer(html, forExport = false) {
    const container = document.createElement('div');
    cleanChildren(parseInert(html), container, 0);
    applyStyles(container, forExport);
    return container;
  }

  function containerToText(container) {
    const clone = container.cloneNode(true);
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    clone.querySelectorAll('hr').forEach((hr) => hr.replaceWith('\n---\n'));
    clone.querySelectorAll('li').forEach((li) => {
      const checklist = li.parentElement?.classList.contains('checklist');
      const ordered = li.parentElement?.tagName === 'OL';
      const index = [...li.parentElement.children].indexOf(li) + 1;
      li.prepend(checklist ? (li.dataset.checked === 'true' ? '[x] ' : '[ ] ') : ordered ? index + '. ' : '- ');
    });
    clone.querySelectorAll('p,div,h1,h2,h3,h4,li,blockquote,pre,ul,ol').forEach((block) => block.append('\n'));
    return clone.textContent.replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function htmlToText(html) {
    return containerToText(sanitizeToContainer(html));
  }

  function textToHTML(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    if (lines.length === 1 && lines[0] === '') return '';
    return lines.map((line) => {
      const safe = escapeHTML(line).replace(/\t/g, '    ').replace(/ {2}/g, '  ').replace(/^ /, ' ');
      return '<p>' + (safe || '<br>') + '</p>';
    }).join('');
  }

  const EXPORT_CSS = 'body{font:15px/1.7 Inter,ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1f2330;max-width:820px;margin:40px auto;padding:0 20px}'
    + 'h1{font-size:2em}h2{font-size:1.5em}h3{font-size:1.25em}blockquote{border-left:3px solid #8e7ff1;margin:0;padding:2px 14px;color:#555}'
    + 'pre{background:#f4f4f8;padding:12px 14px;border-radius:8px;overflow:auto}code{font-family:"JetBrains Mono",Consolas,monospace;background:#f1f1f6;padding:1px 5px;border-radius:4px;font-size:.9em}pre code{background:none;padding:0}'
    + '.al-center{text-align:center}.al-right{text-align:right}.al-justify{text-align:justify}'
    + '.ind-1{margin-left:2em}.ind-2{margin-left:4em}.ind-3{margin-left:6em}.ind-4{margin-left:8em}.ind-5{margin-left:10em}.ind-6{margin-left:12em}'
    + 'ul.checklist{list-style:none;padding-left:4px}ul.checklist li::before{content:"\\2610  "}ul.checklist li[data-checked=true]::before{content:"\\2611  "}ul.checklist li[data-checked=true]{text-decoration:line-through;color:#888}';

  const EXPORT_CODE_CSS = '.codeblock{margin:1em 0;border-radius:10px;overflow:hidden;background:#0f111a;border:1px solid #232637}'
    + '.codeblock-head{display:flex;align-items:center;gap:6px;height:32px;padding:0 12px;background:#161925;border-bottom:1px solid #232637;color:#9aa0b8;font:600 11px Inter,sans-serif}'
    + '.codeblock-head i{width:10px;height:10px;border-radius:50%;background:#ff5f57;display:inline-block}.codeblock-head i:nth-child(2){background:#febc2e}.codeblock-head i:nth-child(3){background:#28c840;margin-right:8px}'
    + '.codeblock pre{margin:0;border-radius:0;background:none;color:#d6deeb;font:13px/1.65 "JetBrains Mono",Consolas,monospace;padding:12px 16px;overflow:auto}.codeblock pre code{background:none;padding:0;color:inherit;font-size:inherit}'
    + '.tk-kw{color:#c792ea}.tk-str{color:#c3e88d}.tk-num,.tk-lit{color:#f78c6c}.tk-com{color:#6a7394}.tk-fn{color:#82aaff}.tk-var{color:#ffcb8b}.tk-tag{color:#7fdbca}.tk-attr{color:#ffcb6b}';

  function toStandaloneHTML(html, title) {
    const container = sanitizeToContainer(html, true);
    container.querySelectorAll('pre').forEach((pre) => {
      const lang = preLang(pre);
      const wrap = document.createElement('div');
      wrap.className = 'codeblock';
      wrap.innerHTML = '<div class="codeblock-head"><i></i><i></i><i></i>' + escapeHTML(LANGS[lang]) + '</div><pre><code>' + highlight(preText(pre), lang) + '</code></pre>';
      pre.replaceWith(wrap);
    });
    return '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>'
      + escapeHTML(title || 'Note') + '</title>\n<style>' + EXPORT_CSS + EXPORT_CODE_CSS + '</style>\n</head>\n<body>\n<article>\n'
      + container.innerHTML + '\n</article>\n</body>\n</html>\n';
  }

  /* ---------- Editor instance ---------- */
  function create({ mount, onChange = () => {}, onError = () => {}, placeholder = 'Start writing...' }) {
    const tokens = new Map();
    let savedRange = null;
    let openPopover = null;

    const fontOptions = Object.entries(FONTS).map(([key, font]) => `<option value="${key}">${font.label}</option>`).join('');
    const sizeOptions = SIZES.map((size) => `<option value="${size}">${size}</option>`).join('');
    mount.innerHTML = `
      <div class="rich-toolbar" role="toolbar" aria-label="Text formatting">
        <div class="rt-group">
          <button type="button" class="rt-btn" data-cmd="undo" title="Undo (Ctrl+Z)" aria-label="Undo">${svg('undo')}</button>
          <button type="button" class="rt-btn" data-cmd="redo" title="Redo (Ctrl+Y)" aria-label="Redo">${svg('redo')}</button>
        </div>
        <div class="rt-group">
          <select class="rt-select rt-block" data-select="block" title="Text style" aria-label="Text style">
            <option value="p">Paragraph</option><option value="h1">Heading 1</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="blockquote">Quote</option><option value="pre">Code block</option>
          </select>
          <select class="rt-select rt-font" data-select="font" title="Font" aria-label="Font">${fontOptions}</select>
          <select class="rt-select rt-size" data-select="size" title="Font size" aria-label="Font size">${sizeOptions}</select>
        </div>
        <div class="rt-group">
          <button type="button" class="rt-btn rt-letter" data-cmd="bold" data-state="bold" title="Bold (Ctrl+B)" aria-label="Bold"><b>B</b></button>
          <button type="button" class="rt-btn rt-letter" data-cmd="italic" data-state="italic" title="Italic (Ctrl+I)" aria-label="Italic"><i>I</i></button>
          <button type="button" class="rt-btn rt-letter" data-cmd="underline" data-state="underline" title="Underline (Ctrl+U)" aria-label="Underline"><u>U</u></button>
          <button type="button" class="rt-btn rt-letter" data-cmd="strikeThrough" data-state="strikeThrough" title="Strikethrough" aria-label="Strikethrough"><s>S</s></button>
          <button type="button" class="rt-btn" data-cmd="code" title="Inline code" aria-label="Inline code">${svg('code')}</button>
        </div>
        <div class="rt-group">
          <button type="button" class="rt-btn rt-color" data-pop="color" title="Text color" aria-label="Text color" aria-haspopup="true"><span class="rt-color-a">A</span><span class="rt-color-bar" data-bar="color"></span>${svg('chevron')}</button>
          <button type="button" class="rt-btn rt-color" data-pop="bg" title="Highlight color" aria-label="Highlight color" aria-haspopup="true"><span class="rt-color-a rt-hl">ab</span><span class="rt-color-bar" data-bar="bg"></span>${svg('chevron')}</button>
        </div>
        <div class="rt-group">
          <button type="button" class="rt-btn" data-cmd="align" data-value="left" title="Align left" aria-label="Align left">${svg('left')}</button>
          <button type="button" class="rt-btn" data-cmd="align" data-value="center" title="Align center" aria-label="Align center">${svg('center')}</button>
          <button type="button" class="rt-btn" data-cmd="align" data-value="right" title="Align right" aria-label="Align right">${svg('right')}</button>
          <button type="button" class="rt-btn" data-cmd="align" data-value="justify" title="Justify" aria-label="Justify">${svg('justify')}</button>
        </div>
        <div class="rt-group">
          <button type="button" class="rt-btn" data-cmd="insertUnorderedList" data-state="insertUnorderedList" title="Bulleted list" aria-label="Bulleted list">${svg('ul')}</button>
          <button type="button" class="rt-btn" data-cmd="insertOrderedList" data-state="insertOrderedList" title="Numbered list" aria-label="Numbered list">${svg('ol')}</button>
          <button type="button" class="rt-btn" data-cmd="checklist" title="Checklist" aria-label="Checklist">${svg('check')}</button>
          <button type="button" class="rt-btn" data-cmd="outdent" title="Decrease indent (Shift+Tab)" aria-label="Decrease indent">${svg('outdent')}</button>
          <button type="button" class="rt-btn" data-cmd="indent" title="Increase indent (Tab)" aria-label="Increase indent">${svg('indent')}</button>
        </div>
        <div class="rt-group">
          <button type="button" class="rt-btn" data-cmd="codeblock" title="Code block — or type \`\`\` and press Enter" aria-label="Insert code block">${svg('codeblock')}</button>
          <button type="button" class="rt-btn" data-cmd="quote" title="Quote" aria-label="Quote">${svg('quote')}</button>
          <button type="button" class="rt-btn" data-cmd="link" title="Insert / edit link" aria-label="Insert link">${svg('link')}</button>
          <button type="button" class="rt-btn" data-cmd="insertHorizontalRule" title="Divider line" aria-label="Divider line">${svg('hr')}</button>
          <button type="button" class="rt-btn" data-cmd="clear" title="Clear formatting" aria-label="Clear formatting">${svg('clear')}</button>
        </div>
      </div>
      <div class="rich-scroll"><div class="rich-content" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Note content" spellcheck="true"></div></div>
      <div class="rt-popover" hidden role="dialog" aria-label="Choose a color"></div>`;

    const toolbar = mount.querySelector('.rich-toolbar');
    const root = mount.querySelector('.rich-content');
    const popover = mount.querySelector('.rt-popover');
    root.dataset.placeholder = placeholder;
    toolbar.querySelector('[data-select="size"]').value = String(DEFAULT_SIZE);

    function exec(command, value = null) {
      return document.execCommand(command, false, value);
    }

    function selectionInRoot() {
      const sel = window.getSelection();
      return sel && sel.rangeCount && root.contains(sel.getRangeAt(0).commonAncestorContainer) ? sel.getRangeAt(0) : null;
    }

    function restoreSelection() {
      root.focus({ preventScroll: true });
      if (selectionInRoot()) return;
      const sel = window.getSelection();
      sel.removeAllRanges();
      if (savedRange && root.contains(savedRange.commonAncestorContainer)) sel.addRange(savedRange);
      else { const range = document.createRange(); range.selectNodeContents(root); range.collapse(false); sel.addRange(range); }
    }

    function anchorElement() {
      const range = selectionInRoot() || (savedRange && root.contains(savedRange.commonAncestorContainer) ? savedRange : null);
      if (!range) return null;
      let node = range.startContainer;
      if (node.nodeType !== Node.ELEMENT_NODE) node = node.parentElement;
      return node && root.contains(node) ? node : null;
    }

    function closestInRoot(selector) {
      const el = anchorElement();
      const match = el?.closest(selector);
      return match && root.contains(match) && match !== root ? match : null;
    }

    /* Caret save/restore by character offset, used when normalisation moves nodes. */
    function textOffset(node, offset) {
      const range = document.createRange();
      range.selectNodeContents(root);
      try { range.setEnd(node, offset); } catch (_) { return 0; }
      return range.toString().length;
    }

    function saveCaret() {
      const range = selectionInRoot();
      return range ? [textOffset(range.startContainer, range.startOffset), textOffset(range.endContainer, range.endOffset)] : null;
    }

    function locate(offset) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node; let remaining = offset;
      while ((node = walker.nextNode())) {
        if (remaining <= node.length) return [node, remaining];
        remaining -= node.length;
      }
      return [root, root.childNodes.length];
    }

    function restoreCaret(caret) {
      if (!caret) return;
      const range = document.createRange();
      range.setStart(...locate(caret[0]));
      range.setEnd(...locate(caret[1]));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }

    function convertToken(font, job) {
      const el = document.createElement(job.attr === 'code' ? 'code' : 'span');
      if (job.attr !== 'code') el.setAttribute('data-' + job.attr, job.value);
      while (font.firstChild) el.appendChild(font.firstChild);
      font.replaceWith(el);
      if (job.attr === 'code') return;
      const name = 'data-' + job.attr;
      // The newest choice wins: strip the same property from nested spans.
      el.querySelectorAll(`span[${name}]`).forEach((inner) => {
        inner.removeAttribute(name);
        if (hasData(inner)) applyStyle(inner); else unwrap(inner);
      });
      // If an enclosing span covers exactly the same text and already sets this
      // property, update that span instead of nesting a new one inside it.
      let target = el;
      for (let parent = el.parentElement; parent && parent !== root && parent.tagName === 'SPAN' && parent.textContent === el.textContent; parent = parent.parentElement) {
        if (parent.hasAttribute(name)) { parent.setAttribute(name, job.value); unwrap(el); target = parent; break; }
      }
      // A "reset" value with no formatted ancestor is a no-op wrapper.
      const reset = (job.attr === 'color' && job.value === 'default') || (job.attr === 'bg' && job.value === 'none') ||
        (job.attr === 'size' && Number(job.value) === DEFAULT_SIZE) || (job.attr === 'font' && job.value === 'sans');
      if (reset && !target.parentElement.closest(`[${name}]`)) target.removeAttribute(name);
      if (hasData(target)) applyStyle(target); else unwrap(target);
    }

    /* ---------- Code block widget ----------
     * Live form: <div class="rt-code" contenteditable="false"> with a header (language, copy,
     * remove), a line-number gutter and a transparent <textarea> laid over a highlighted <pre>.
     * Saved form: <pre data-lang="..."><code>text</code></pre>. */
    const langOptions = Object.entries(LANGS).map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
    let lastLang = 'plain';
    let upgradedBlocks = [];

    function free(selector) {
      return [...root.querySelectorAll(selector)].filter((el) => !el.closest('.rt-code'));
    }

    function newParagraph() {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      return p;
    }

    function renderCode(widget) {
      const text = widget.querySelector('.rt-code-input').value;
      widget.querySelector('.rt-code-hl').innerHTML = highlight(text, widget.dataset.lang) + (!text || text.endsWith('\n') ? ' ' : '');
      const lines = text.split('\n').length;
      const gutter = widget.querySelector('.rt-code-gutter');
      if (gutter.dataset.lines !== String(lines)) {
        gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join('\n');
        gutter.dataset.lines = String(lines);
      }
    }

    function makeCodeBlock(text, lang) {
      const widget = document.createElement('div');
      widget.className = 'rt-code';
      widget.contentEditable = 'false';
      widget.dataset.lang = normLang(lang);
      widget.innerHTML = `<div class="rt-code-head"><span class="rt-code-dots" aria-hidden="true"><i></i><i></i><i></i></span><select class="rt-code-lang" aria-label="Code language" title="Language">${langOptions}</select><span class="rt-code-spacer"></span><button type="button" class="rt-code-btn" data-code="copy" title="Copy code">Copy</button><button type="button" class="rt-code-btn rt-code-remove" data-code="remove" title="Remove code block" aria-label="Remove code block">✕</button></div>`
        + '<div class="rt-code-body"><div class="rt-code-gutter" aria-hidden="true"></div><div class="rt-code-area"><pre class="rt-code-hl" aria-hidden="true"></pre><textarea class="rt-code-input" rows="1" spellcheck="false" autocomplete="off" autocapitalize="off" wrap="off" aria-label="Code" placeholder="// Write or paste code here"></textarea></div></div>';
      widget.querySelector('.rt-code-lang').value = widget.dataset.lang;
      widget.querySelector('.rt-code-input').value = text;
      renderCode(widget);
      return widget;
    }

    function liftToTop(widget) {
      let top = widget;
      while (top.parentElement && top.parentElement !== root) top = top.parentElement;
      if (top !== widget) top.after(widget);
      if (!widget.nextElementSibling || widget.nextElementSibling.classList.contains('rt-code')) widget.after(newParagraph());
    }

    function upgradePres() {
      const made = [];
      free('pre').forEach((pre) => {
        const widget = makeCodeBlock(preText(pre), preLang(pre));
        pre.replaceWith(widget);
        liftToTop(widget);
        made.push(widget);
      });
      return made;
    }

    function focusBlock(block, atEnd) {
      root.focus({ preventScroll: true });
      const range = document.createRange();
      range.selectNodeContents(block);
      range.collapse(!atEnd);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      block.scrollIntoView({ block: 'nearest' });
    }

    function focusCode(widget, atStart = false) {
      const input = widget.querySelector('.rt-code-input');
      input.focus({ preventScroll: true });
      const pos = atStart ? 0 : input.value.length;
      input.setSelectionRange(pos, pos);
      widget.scrollIntoView({ block: 'nearest' });
    }

    function exitAfter(widget) {
      let next = widget.nextElementSibling;
      if (!next || next.classList.contains('rt-code')) { next = newParagraph(); widget.after(next); onChange(); }
      focusBlock(next, false);
    }

    function exitBefore(widget) {
      let prev = widget.previousElementSibling;
      if (!prev || prev.classList.contains('rt-code')) { prev = newParagraph(); widget.before(prev); onChange(); }
      focusBlock(prev, true);
    }

    function topBlockAtCaret() {
      let node = anchorElement();
      if (!node || node === root) return null;
      while (node.parentElement && node.parentElement !== root) node = node.parentElement;
      return node.parentElement === root ? node : null;
    }

    function insertCodeBlock(lang = lastLang, text = null) {
      restoreSelection();
      const range = selectionInRoot();
      let code = text;
      if (code === null) {
        code = range && !range.collapsed ? range.toString() : '';
        if (range && !range.collapsed) range.deleteContents();
      }
      const block = topBlockAtCaret();
      const widget = makeCodeBlock(code, lang);
      if (block && !block.classList.contains('rt-code')) {
        if (!block.textContent.trim() && !block.querySelector('li,hr')) block.replaceWith(widget);
        else block.after(widget);
      } else if (block) block.after(widget);
      else root.appendChild(widget);
      liftToTop(widget);
      refreshEmpty();
      focusCode(widget);
      onChange();
      return widget;
    }

    function insertIntoCode(input, text) {
      input.focus();
      // execCommand keeps the textarea's native undo history; setRangeText is the fallback.
      if (!document.execCommand('insertText', false, text)) {
        input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }

    function codeKeydown(event, input, widget) {
      const { selectionStart: start, selectionEnd: end, value } = input;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (start === end && !event.shiftKey) { insertIntoCode(input, '  '); return; }
        const lines = value.slice(lineStart, end).split('\n');
        const replaced = lines.map((line) => (event.shiftKey ? line.replace(/^( {1,2}|\t)/, '') : '  ' + line)).join('\n');
        input.setSelectionRange(lineStart, end);
        insertIntoCode(input, replaced);
        input.setSelectionRange(lineStart, lineStart + replaced.length);
        return;
      }
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); exitAfter(widget); return; }
      if (event.key === 'Escape') { event.preventDefault(); exitAfter(widget); return; }
      if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
        event.preventDefault();
        const indent = (value.slice(lineStart).match(/^[ \t]*/) || [''])[0];
        const before = value.slice(lineStart, start).trimEnd();
        const opener = before.slice(-1);
        const extra = opener && '{[(:'.includes(opener) ? '  ' : '';
        insertIntoCode(input, '\n' + indent + extra);
        return;
      }
      if (event.key === 'ArrowDown' && start === end && value.indexOf('\n', start) === -1 && start === value.length) { event.preventDefault(); exitAfter(widget); return; }
      if (event.key === 'ArrowUp' && start === end && start === 0) { event.preventDefault(); exitBefore(widget); return; }
      if (event.key === 'Backspace' && value === '') {
        event.preventDefault();
        const prev = widget.previousElementSibling;
        const next = widget.nextElementSibling;
        widget.remove();
        if (prev) focusBlock(prev, true); else if (next) focusBlock(next, false); else { ensureBlock(); focusBlock(root.firstElementChild, false); }
        refreshEmpty();
        onChange();
      }
    }

    async function copyCode(widget, button) {
      const input = widget.querySelector('.rt-code-input');
      try { await navigator.clipboard.writeText(input.value); }
      catch (_) { input.focus(); input.select(); document.execCommand('copy'); }
      button.textContent = 'Copied ✓';
      button.classList.add('done');
      setTimeout(() => { button.textContent = 'Copy'; button.classList.remove('done'); }, 1400);
    }

    function caretAtBlockStart(block) {
      const range = selectionInRoot();
      if (!range || !range.collapsed) return false;
      const before = document.createRange();
      before.selectNodeContents(block);
      before.setEnd(range.startContainer, range.startOffset);
      return before.toString() === '';
    }

    /* Cleans what the browser's editing engine inserted. Returns true if the DOM changed. */
    function normalize() {
      let changed = false;
      upgradedBlocks = upgradePres();
      if (upgradedBlocks.length) changed = true;
      free('font').forEach((font) => {
        const job = tokens.get(font.getAttribute('face'));
        changed = true;
        if (job) { convertToken(font, job); return; }
        const color = font.getAttribute('color');
        if (color && HEX.test(color)) {
          const span = document.createElement('span');
          span.setAttribute('data-color', color.toLowerCase());
          while (font.firstChild) span.appendChild(font.firstChild);
          font.replaceWith(span);
          applyStyle(span);
        } else unwrap(font);
      });
      free('[style]').forEach((el) => {
        if (el.tagName === 'SPAN' && hasData(el)) return;
        el.removeAttribute('style');
        changed = true;
        if (el.tagName === 'SPAN' && !el.attributes.length) unwrap(el);
      });
      free('span').forEach((span) => {
        if (!span.attributes.length) { unwrap(span); changed = true; }
      });
      free('img,script,style,iframe,object,embed,svg,video,audio,input,button,select,textarea,meta,link').forEach((el) => {
        el.remove(); changed = true;
      });
      // Chrome nests lists inside the paragraph they were created from (<p><ul>), which is
      // invalid HTML and re-parses into stray empty paragraphs. Lift such lists out.
      root.querySelectorAll('p > ul, p > ol, h1 > ul, h1 > ol, h2 > ul, h2 > ol, h3 > ul, h3 > ol, h4 > ul, h4 > ol').forEach((list) => {
        const host = list.parentElement;
        const rest = [...host.childNodes].filter((node) => node !== list && !(node.nodeType === Node.TEXT_NODE && !node.nodeValue.trim()) && node.nodeName !== 'BR');
        if (!rest.length) host.replaceWith(list); else host.after(list);
        changed = true;
      });
      root.querySelectorAll('a[href]').forEach((a) => {
        if (!/^(https?:\/\/|mailto:)/i.test(a.getAttribute('href').trim())) { a.removeAttribute('href'); changed = true; }
      });
      return changed;
    }

    function ensureBlock() {
      if (!root.firstChild) root.innerHTML = '<p><br></p>';
    }

    function refreshEmpty() {
      const empty = !root.querySelector('.rt-code') && !root.textContent.trim() && !root.querySelector('hr,li,pre');
      root.classList.toggle('is-empty', empty);
    }

    function changed() {
      const caret = saveCaret();
      if (normalize()) {
        // A freshly converted code block takes the caret; otherwise restore it.
        if (upgradedBlocks.length) focusCode(upgradedBlocks[upgradedBlocks.length - 1]);
        else restoreCaret(caret);
      }
      refreshEmpty();
      updateToolbar();
      onChange();
    }

    function wrapSelection(attr, value) {
      restoreSelection();
      const token = 'dptoken' + (++tokenCounter) + Math.random().toString(36).slice(2, 8);
      tokens.set(token, { attr, value: String(value) });
      exec('styleWithCSS', false);
      exec('fontName', token);
      changed();
    }

    function leafBlocks() {
      const range = selectionInRoot();
      if (!range) return [];
      const find = () => [...root.querySelectorAll(LEAF_BLOCKS)].filter((block) => range.intersectsNode(block) && !block.querySelector(LEAF_BLOCKS));
      let blocks = find();
      if (!blocks.length) { exec('formatBlock', '<p>'); blocks = find(); }
      return blocks;
    }

    function setAlign(value) {
      restoreSelection();
      leafBlocks().forEach((block) => {
        ALIGNS.forEach((name) => block.classList.remove('al-' + name));
        if (value !== 'left') block.classList.add('al-' + value);
        if (!block.classList.length) block.removeAttribute('class');
      });
      changed();
    }

    function shiftIndent(delta) {
      restoreSelection();
      if (closestInRoot('li')) { exec(delta > 0 ? 'indent' : 'outdent'); changed(); return; }
      leafBlocks().forEach((block) => {
        const current = Number((block.className.match(/ind-(\d)/) || [0, 0])[1]);
        const next = Math.max(0, Math.min(6, current + delta));
        block.classList.remove('ind-' + current);
        if (next) block.classList.add('ind-' + next);
        if (!block.classList.length) block.removeAttribute('class');
      });
      changed();
    }

    function toggleChecklist() {
      restoreSelection();
      const list = closestInRoot('ul,ol');
      if (list?.classList.contains('checklist')) { exec('insertUnorderedList'); changed(); return; }
      if (!list || list.tagName === 'OL') exec('insertUnorderedList');
      const ul = closestInRoot('ul');
      if (ul) ul.classList.add('checklist');
      changed();
    }

    function toggleCode() {
      restoreSelection();
      const code = closestInRoot('code');
      if (code && !code.closest('pre')) { unwrap(code); changed(); return; }
      wrapSelection('code', '1');
    }

    function editLink() {
      restoreSelection();
      const existing = closestInRoot('a');
      const range = selectionInRoot()?.cloneRange();
      const url = window.prompt('Link URL (leave empty to remove the link)', existing?.getAttribute('href') || 'https://');
      if (url === null) return;
      root.focus({ preventScroll: true });
      const sel = window.getSelection();
      sel.removeAllRanges();
      if (range) sel.addRange(range);
      const href = url.trim();
      if (!href) {
        if (existing) { const r = document.createRange(); r.selectNodeContents(existing); sel.removeAllRanges(); sel.addRange(r); exec('unlink'); changed(); }
        return;
      }
      if (!/^(https?:\/\/|mailto:)/i.test(href)) { onError('Links must start with http://, https:// or mailto:'); return; }
      if (existing) existing.setAttribute('href', href);
      else if (!range || range.collapsed) exec('insertHTML', `<a href="${escapeHTML(href)}">${escapeHTML(href)}</a>`);
      else exec('createLink', href);
      changed();
    }

    function clearFormatting() {
      restoreSelection();
      exec('removeFormat');
      const range = selectionInRoot();
      if (range) {
        free('span,code').forEach((el) => { if (!el.closest('pre') && range.intersectsNode(el)) unwrap(el); });
        leafBlocks().forEach((block) => { block.removeAttribute('class'); });
        const block = closestInRoot('h1,h2,h3,h4,blockquote,pre');
        if (block) exec('formatBlock', '<p>');
      }
      changed();
    }

    function runCommand(cmd, value) {
      if (cmd === 'align') return setAlign(value);
      if (cmd === 'indent') return shiftIndent(1);
      if (cmd === 'outdent') return shiftIndent(-1);
      if (cmd === 'checklist') return toggleChecklist();
      if (cmd === 'code') return toggleCode();
      if (cmd === 'link') return editLink();
      if (cmd === 'clear') return clearFormatting();
      if (cmd === 'codeblock') return insertCodeBlock();
      restoreSelection();
      if (cmd === 'quote') exec('formatBlock', closestInRoot('blockquote') ? '<p>' : '<blockquote>');
      else exec(cmd);
      changed();
    }

    /* ---------- Toolbar state ---------- */
    function updateToolbar() {
      const el = anchorElement();
      toolbar.querySelectorAll('[data-state]').forEach((button) => {
        let active = false;
        try { active = Boolean(el) && document.queryCommandState(button.dataset.state); } catch (_) { /* unsupported */ }
        button.classList.toggle('active', active);
      });
      const block = el?.closest('h1,h2,h3,pre,blockquote') || el?.closest('p,div,li');
      const blockTag = block && root.contains(block) && block !== root ? block.tagName.toLowerCase() : 'p';
      toolbar.querySelector('[data-select="block"]').value = ['h1', 'h2', 'h3', 'pre', 'blockquote'].includes(blockTag) ? blockTag : 'p';
      toolbar.querySelector('[data-select="font"]').value = closestInRoot('[data-font]')?.dataset.font || 'sans';
      toolbar.querySelector('[data-select="size"]').value = closestInRoot('[data-size]')?.dataset.size || String(DEFAULT_SIZE);
      const leaf = el?.closest(LEAF_BLOCKS);
      const align = ALIGNS.find((name) => leaf?.classList.contains('al-' + name)) || 'left';
      toolbar.querySelectorAll('[data-cmd="align"]').forEach((button) => button.classList.toggle('active', Boolean(el) && button.dataset.value === align));
      toolbar.querySelector('[data-cmd="checklist"]').classList.toggle('active', Boolean(closestInRoot('ul.checklist')));
      toolbar.querySelector('[data-cmd="code"]').classList.toggle('active', Boolean(closestInRoot('code')));
      toolbar.querySelector('[data-cmd="quote"]').classList.toggle('active', Boolean(closestInRoot('blockquote')));
      toolbar.querySelector('[data-cmd="link"]').classList.toggle('active', Boolean(closestInRoot('a')));
      if (el && toolbar.querySelector('[data-state="insertUnorderedList"]').classList.contains('active') && closestInRoot('ul.checklist')) {
        toolbar.querySelector('[data-state="insertUnorderedList"]').classList.remove('active');
      }
      const color = closestInRoot('[data-color]')?.dataset.color;
      const bg = closestInRoot('[data-bg]')?.dataset.bg;
      toolbar.querySelector('[data-bar="color"]').style.background = color && color !== 'default' ? color : 'var(--rich-text)';
      toolbar.querySelector('[data-bar="bg"]').style.background = bg && bg !== 'none' ? bg : 'transparent';
    }

    /* ---------- Colour popovers ---------- */
    function closePopover() {
      popover.hidden = true;
      openPopover = null;
    }

    function showPopover(kind, button) {
      if (openPopover === kind) { closePopover(); return; }
      openPopover = kind;
      const colors = kind === 'color' ? TEXT_COLORS : BG_COLORS;
      const resetValue = kind === 'color' ? 'default' : 'none';
      popover.innerHTML = `<div class="rt-pop-title">${kind === 'color' ? 'Text color' : 'Highlight'}</div>
        <button type="button" class="rt-reset" data-swatch="${resetValue}">${kind === 'color' ? 'Default color' : 'No highlight'}</button>
        <div class="rt-swatches">${colors.map((hex) => `<button type="button" class="rt-swatch" data-swatch="${hex}" title="${hex}" aria-label="${hex}"></button>`).join('')}</div>
        <label class="rt-custom">Custom <input type="color" value="${kind === 'color' ? '#3b82f6' : '#fef08a'}" aria-label="Custom color"></label>`;
      popover.querySelectorAll('.rt-swatch').forEach((swatch) => { swatch.style.background = swatch.dataset.swatch; });
      popover.dataset.kind = kind;
      popover.hidden = false;
      const rect = button.getBoundingClientRect();
      const width = popover.offsetWidth;
      popover.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left)) + 'px';
      popover.style.top = (rect.bottom + 6) + 'px';
    }

    popover.addEventListener('mousedown', (event) => {
      if (!event.target.closest('input')) event.preventDefault();
    });
    popover.addEventListener('click', (event) => {
      const swatch = event.target.closest('[data-swatch]');
      if (!swatch) return;
      const kind = popover.dataset.kind;
      closePopover();
      wrapSelection(kind, swatch.dataset.swatch);
    });
    popover.addEventListener('change', (event) => {
      if (!event.target.matches('input[type="color"]') || !HEX.test(event.target.value)) return;
      const kind = popover.dataset.kind;
      closePopover();
      wrapSelection(kind, event.target.value.toLowerCase());
    });
    document.addEventListener('mousedown', (event) => {
      if (openPopover && !popover.contains(event.target) && !event.target.closest('[data-pop]')) closePopover();
    });
    window.addEventListener('resize', closePopover);
    mount.querySelector('.rich-scroll').addEventListener('scroll', closePopover);

    /* ---------- Toolbar events ---------- */
    toolbar.addEventListener('mousedown', (event) => {
      // Keep the text selection while clicking toolbar buttons.
      if (event.target.closest('button')) event.preventDefault();
    });
    toolbar.addEventListener('click', (event) => {
      const pop = event.target.closest('[data-pop]');
      if (pop) { showPopover(pop.dataset.pop, pop); return; }
      const button = event.target.closest('[data-cmd]');
      if (button) runCommand(button.dataset.cmd, button.dataset.value);
    });
    toolbar.addEventListener('change', (event) => {
      const select = event.target.closest('[data-select]');
      if (!select) return;
      if (select.dataset.select === 'block') {
        if (select.value === 'pre') { select.value = 'p'; insertCodeBlock(); return; }
        restoreSelection();
        exec('formatBlock', '<' + select.value + '>');
        changed();
      } else {
        wrapSelection(select.dataset.select, select.value);
      }
    });

    /* ---------- Editing events ---------- */
    document.addEventListener('selectionchange', () => {
      const range = selectionInRoot();
      if (!range) return;
      savedRange = range.cloneRange();
      updateToolbar();
    });
    root.addEventListener('input', (event) => {
      const widget = event.target.closest?.('.rt-code');
      if (widget) { renderCode(widget); onChange(); return; }
      changed();
    });
    root.addEventListener('change', (event) => {
      if (!event.target.matches('.rt-code-lang')) return;
      const widget = event.target.closest('.rt-code');
      widget.dataset.lang = normLang(event.target.value);
      lastLang = widget.dataset.lang;
      renderCode(widget);
      onChange();
      focusCode(widget);
    });
    root.addEventListener('keydown', (event) => {
      const widget = event.target.closest?.('.rt-code');
      if (widget) {
        if (event.target.matches('.rt-code-input')) codeKeydown(event, event.target, widget);
        return;
      }
      // Markdown-style shortcut: a paragraph containing ``` or ```lang + Enter becomes a code block.
      if (event.key === 'Enter' && !event.shiftKey) {
        const block = topBlockAtCaret();
        const fence = block && block.tagName === 'P' ? /^```([\w+#-]*)$/.exec(block.textContent.trim()) : null;
        if (fence) {
          event.preventDefault();
          const created = makeCodeBlock('', fence[1] ? normLang(fence[1]) : lastLang);
          block.replaceWith(created);
          liftToTop(created);
          focusCode(created);
          onChange();
          return;
        }
      }
      // Backspace at the start of the paragraph after a code block jumps into the block
      // instead of deleting the whole block.
      if (event.key === 'Backspace' && !event.ctrlKey && !event.metaKey) {
        const block = topBlockAtCaret();
        if (block && block.previousElementSibling?.classList.contains('rt-code') && caretAtBlockStart(block)) {
          event.preventDefault();
          const widget = block.previousElementSibling;
          if (!block.textContent.trim() && !block.querySelector('li,hr') && block.nextElementSibling) { block.remove(); onChange(); }
          focusCode(widget);
          return;
        }
      }
      if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        if (closestInRoot('li')) { exec(event.shiftKey ? 'outdent' : 'indent'); changed(); }
        else if (!event.shiftKey) exec('insertText', '    ');
        return;
      }
      if (event.key === 'Escape' && openPopover) { closePopover(); return; }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'x') { event.preventDefault(); runCommand('strikeThrough'); }
    });
    root.addEventListener('paste', (event) => {
      if (event.target.closest?.('.rt-code')) return; // native paste inside code
      const data = event.clipboardData;
      if (!data) return;
      event.preventDefault();
      const html = data.getData('text/html');
      const text = data.getData('text/plain');
      if (html && !closestInRoot('pre')) {
        const clean = sanitizeToContainer(html);
        clean.querySelectorAll('[style]').forEach((el) => el.removeAttribute('style'));
        if (!clean.querySelector('pre')) {
          if (clean.textContent.trim() || clean.querySelector('hr')) exec('insertHTML', clean.innerHTML);
        } else {
          // Chrome flattens pasted <pre> into plain text, so code parts become code blocks here.
          clean.querySelectorAll('pre').forEach((pre) => {
            while (pre.parentElement !== clean) {
              const parent = pre.parentElement;
              const others = [...parent.childNodes].some((node) => node !== pre && node.textContent.trim());
              if (others) { let top = parent; while (top.parentElement !== clean) top = top.parentElement; top.after(pre); break; }
              parent.replaceWith(pre);
            }
          });
          const range = selectionInRoot();
          if (range && !range.collapsed) exec('delete');
          let chunk = document.createElement('div');
          const flush = () => {
            if (chunk.textContent.trim() || chunk.querySelector('hr')) { restoreSelection(); exec('insertHTML', chunk.innerHTML); }
            chunk = document.createElement('div');
          };
          [...clean.childNodes].forEach((node) => {
            if (node.nodeName !== 'PRE') { chunk.appendChild(node); return; }
            flush();
            exitAfter(insertCodeBlock(preLang(node), preText(node)));
          });
          flush();
        }
      } else if (text) {
        exec('insertText', text);
      }
      changed();
    });
    root.addEventListener('dragover', (event) => { if (!event.target.closest?.('.rt-code')) event.preventDefault(); });
    root.addEventListener('drop', (event) => {
      if (event.target.closest?.('.rt-code')) return;
      event.preventDefault();
      const text = event.dataTransfer?.getData('text/plain');
      if (!text) return;
      let range = null;
      if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(event.clientX, event.clientY);
      else if (document.caretPositionFromPoint) {
        const pos = document.caretPositionFromPoint(event.clientX, event.clientY);
        if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); }
      }
      root.focus({ preventScroll: true });
      if (range && root.contains(range.startContainer)) {
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      }
      exec('insertText', text);
      changed();
    });
    root.addEventListener('click', (event) => {
      const codeButton = event.target.closest('[data-code]');
      if (codeButton && root.contains(codeButton)) {
        const widget = codeButton.closest('.rt-code');
        if (codeButton.dataset.code === 'copy') void copyCode(widget, codeButton);
        if (codeButton.dataset.code === 'remove') {
          const next = widget.nextElementSibling;
          widget.remove();
          ensureBlock();
          if (next) focusBlock(next, false);
          refreshEmpty();
          onChange();
        }
        return;
      }
      if (event.target.closest('.rt-code-gutter,.rt-code-hl,.rt-code-body')) {
        if (!event.target.matches('.rt-code-input')) focusCode(event.target.closest('.rt-code'));
        return;
      }
      const li = event.target.closest('ul.checklist > li');
      if (li && root.contains(li) && event.clientX - li.getBoundingClientRect().left < 26) {
        event.preventDefault();
        if (li.dataset.checked === 'true') li.removeAttribute('data-checked'); else li.setAttribute('data-checked', 'true');
        onChange();
        return;
      }
      const link = event.target.closest('a[href]');
      if (link && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        window.open(link.getAttribute('href'), '_blank', 'noopener,noreferrer');
      }
    });
    root.addEventListener('mouseover', (event) => {
      const link = event.target.closest('a[href]');
      if (link) link.title = link.getAttribute('href') + ' — Ctrl/⌘ + click to open';
    });

    try { exec('defaultParagraphSeparator', 'p'); } catch (_) { /* older browsers */ }

    /* Saved form of the document: code widgets become <pre data-lang><code>, styles are dropped. */
    function cleanClone() {
      normalize();
      const clone = root.cloneNode(true);
      const live = [...root.querySelectorAll('.rt-code')];
      clone.querySelectorAll('.rt-code').forEach((widget, index) => {
        const pre = document.createElement('pre');
        pre.setAttribute('data-lang', normLang(widget.dataset.lang));
        const code = document.createElement('code');
        code.textContent = live[index].querySelector('.rt-code-input').value;
        pre.appendChild(code);
        widget.replaceWith(pre);
      });
      clone.querySelectorAll('[style]').forEach((el) => el.removeAttribute('style'));
      clone.querySelectorAll('[title]').forEach((el) => el.removeAttribute('title'));
      return clone;
    }

    return {
      root,
      setHTML(html) {
        closePopover();
        root.replaceChildren(...sanitizeToContainer(html).childNodes);
        upgradePres();
        ensureBlock();
        refreshEmpty();
        savedRange = null;
        root.scrollTop = 0;
        mount.querySelector('.rich-scroll').scrollTop = 0;
      },
      getHTML() {
        const clone = cleanClone();
        if (!clone.textContent.trim() && !clone.querySelector('hr,li,pre')) return '';
        return clone.innerHTML;
      },
      getText() {
        return containerToText(cleanClone());
      },
      focus() {
        root.focus({ preventScroll: true });
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(root.lastElementChild || root);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      },
    };
  }

  window.DevPadRich = { create, textToHTML, htmlToText, toStandaloneHTML };
})();

