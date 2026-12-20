'use strict';
function syncTheme() {
  document.body.classList.toggle('light', localStorage.getItem('devpad-theme') === 'light');
}
syncTheme();
window.addEventListener('storage', event => {
  if (event.key === 'devpad-theme') syncTheme();
});
const el = id => document.getElementById(id);
const fields = ['name','collection','method','url','body','bodyType','authMode','username','password','token','keyName','keyValue','placement'];
const varsId = '00000000-0000-4000-8000-000000000001';
const requests = new Map();
let active = '', controller, dirty = false, variablesDirty = false;
function message(text) { el('notice').textContent = text; }
async function library(method, body) {
  const res = await fetch('api/client.php', {method, headers:{
    'Content-Type':'application/json','X-CSRF-Token':document.querySelector('meta[name=csrf]').content
  }, body:body && JSON.stringify(body)});
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Library operation failed.');
  return data;
}
function action(id, fn) {
  el(id).onclick = async () => {
    el(id).disabled = true;
    try { await fn(); } catch (error) { message(error.message); }
    finally { el(id).disabled = false; }
  };
}
function openRequest(id) {
  if (dirty && !confirm('Discard unsaved request changes?')) return;
  controller?.abort();
  active = id;
  const data = requests.get(id) || {};
  const defaults = {method:'GET', authMode:'none', placement:'header', bodyType:'raw'};
  fields.forEach(key => el(key).value = data[key] ?? defaults[key] ?? '');
  showAuth();
  const rows = JSON.parse(data.rowData || '{}');
  for (const group of ['params','headers']) {
    el(group).replaceChildren();
    const saved = rows[group] || legacyRows(data[group], group === 'params' ? '=' : ':');
    saved.forEach(row => addRow(group,row));
    if (!saved.length) defaultRows(group);
  }
  dirty = false;
  el('remove').hidden = !id;
  el('status').textContent = 'Not sent';
  el('result').textContent = el('res-headers').textContent = '';
  message('');
  render();
}
function render() {
  const nav = el('library');
  nav.replaceChildren();
  el('collections').replaceChildren();
  const groups = new Map();
  for (const [id,r] of requests) {
    if (!groups.has(r.collection)) groups.set(r.collection,[]);
    groups.get(r.collection).push([id,r]);
  }
  for (const [group,items] of [...groups].sort(([a],[b])=>a.localeCompare(b))) {
    const heading = document.createElement('h3');
    heading.textContent = group || 'Unfiled';
    nav.append(heading);
    if (group) el('collections').append(new Option(group,group));
    for (const [id,r] of items.sort((a,b)=>a[1].name.localeCompare(b[1].name))) {
      const button = document.createElement('button');
      button.textContent = r.method + '  ' + r.name;
      button.classList.toggle('active',id === active);
      button.onclick = () => openRequest(id);
      nav.append(button);
    }
  }
  if (!requests.size) nav.textContent = 'No saved requests yet.';
}
function entries(value, separator) {
  return value.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const i = line.indexOf(separator);
    if (i < 1 || !line.slice(0,i).trim()) throw Error('Expected key' + separator + 'value: ' + line);
    return [line.slice(0,i).trim(),line.slice(i+1).trim()];
  });
}
fields.forEach(key => el(key).oninput = () => { dirty = true; });
el('variables').oninput = () => { variablesDirty = true; };
window.addEventListener('beforeunload', e=>{ if (dirty || variablesDirty) e.preventDefault(); });
el('new').onclick = () => openRequest('');
action('save', async ()=>{
  const data = Object.fromEntries(fields.map(k=>[k,el(k).value]));
  for (const input of document.querySelectorAll('[data-mode][hidden] input, [data-mode][hidden] select')) {
    delete data[input.id];
  }
  const rows = {params:readRows('params'),headers:readRows('headers')};
  data.rowData = JSON.stringify(rows);
  for (const group of ['params','headers']) {
    const separator = group === 'params' ? '=' : ': ';
    data[group] = rows[group].filter(r=>r.enabled && r.key).map(r=>r.key+separator+r.value).join('\n');
  }
  data.name = data.name.trim(); data.collection = data.collection.trim();
  if (!data.name) throw Error('Give the request a name before saving.');
  const id = active || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
    const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
  await library('PUT',{id,kind:'request',data});
  requests.set(id,data); active=id; dirty=false; el('remove').hidden=false;
  render(); message('Request saved.');
});
action('remove',async ()=>{
  if (!confirm('Delete this saved request?')) return;
  await library('DELETE',{id:active});
  requests.delete(active); dirty=false; openRequest('');
});
action('save-vars',async ()=>{
  const variables = el('variables').value;
  entries(variables,'=');
  await library('PUT',{id:varsId,kind:'variables',data:{variables}});
  variablesDirty=false; message('Variables saved.');
});

function legacyRows(text = '', separator) {
  return text.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
    const i = line.indexOf(separator);
    return {key:i < 0 ? line : line.slice(0,i).trim(), value:i < 0 ? '' : line.slice(i+1).trim(), enabled:true};
  });
}

function addRow(group, {key='',value='',enabled=true} = {}) {
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = '<input type="checkbox" aria-label="Include row"><input aria-label="Key" placeholder="Key"><input aria-label="Value" placeholder="Value"><button aria-label="Remove row">&times;</button>';
  const [check,name,content,remove] = row.children;
  check.checked = enabled;
  name.value = key;
  content.value = value;
  remove.onclick = () => {
    row.remove();
    dirty = true;
    if (!el(group).children.length) addRow(group);
  };
  el(group).append(row);
  return name;
}

function defaultRows(group) {
  if (group === 'headers') {
    for (const key of ['Content-Type','Accept']) {
      addRow(group,{key,value:'application/json',enabled:false});
    }
  }
  addRow(group);
}

function readRows(group) {
  return Array.from(el(group).children, row => {
    const [check,name,content] = row.children;
    return {enabled:check.checked,key:name.value.trim(),value:content.value};
  }).filter(row=>row.key || row.value);
}

function showAuth() {
  const mode = el('authMode').value;
  document.querySelectorAll('[data-mode]').forEach(label=>{
    label.hidden = !label.dataset.mode.split(' ').includes(mode);
  });
  el('token-label').textContent = mode === 'jwt' ? 'Signed JWT' : 'Bearer token';
}

function authorize(url,headers,expand) {
  const mode = el('authMode').value;
  if (mode === 'none') return;
  const field = id => expand(el(id).value);
  let key = 'Authorization';
  let value;
  if (mode === 'basic') {
    const user = field('username');
    if (!user || user.includes(':')) throw Error('Enter a Basic Auth username without colons.');
    const bytes = new TextEncoder().encode(user + ':' + field('password'));
    value = 'Basic ' + btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join(''));
  } else if (mode === 'apiKey') {
    key = field('keyName').trim();
    value = field('keyValue');
    if (!key || !value) throw Error('Enter both the API key name and value.');
    if (el('placement').value === 'query') {
      if (url.searchParams.has(key)) throw Error('API key already exists in the query.');
      url.searchParams.set(key,value);
      return;
    }
  } else {
    const token = field('token').trim().replace(/^Bearer\s+/i,'');
    if (!token) throw Error('Enter a token in Authorization.');
    value = 'Bearer ' + token;
  }
  if (headers.has(key)) throw Error('Disable the duplicate ' + key + ' row in Headers.');
  headers.set(key,value);
}

el('authMode').onchange = showAuth;
el('format-json').onclick = () => {
  const body = el('body');
  const source = body.value;
  if (!source.trim()) return message('Paste JSON into the request body first.');
  try {
    // Validate template values without generating data or changing the draft.
    JSON.parse(source.replace(/"(?:\\.|[^"\\])*"|\{\{\s*[\w.-]+\s*\}\}/g,
      token => token.startsWith('"') ? token : 'null'));
  } catch (error) {
    return message('Invalid JSON: ' + error.message);
  }

  // Change whitespace only, preserving large IDs, numeric precision and key order.
  const tokens = source.match(/"(?:\\.|[^"\\])*"|\{\{\s*[\w.-]+\s*\}\}|[{}\[\],:]|[^\s{}\[\],:"]+/g);
  let depth = 0;
  const newline = () => '\n' + '  '.repeat(depth);
  const formatted = tokens.map((token, index) => {
    if (token === '{' || token === '[') {
      if (['}', ']'].includes(tokens[index + 1])) return token;
      depth++;
      return token + newline();
    }
    if (token === '}' || token === ']') {
      if (['{', '['].includes(tokens[index - 1])) return token;
      depth--;
      return newline() + token;
    }
    if (token === ',') return ',' + newline();
    if (token === ':') return ': ';
    return token;
  }).join('');
  if (formatted !== source) {
    body.value = formatted;
    dirty = true;
  }
  message('JSON formatted.');
};
el('composer').oninput = () => { dirty = true; };
document.querySelectorAll('[data-add]').forEach(button=>{
  button.onclick = () => addRow(button.dataset.add).focus();
});
document.querySelectorAll('.tabs').forEach(bar=>{
  const tabs = bar.querySelectorAll('[data-tab]');
  tabs.forEach(button=>button.onclick=()=>{
    tabs.forEach(tab=>{
      tab.classList.toggle('active',tab===button);
      tab.setAttribute('aria-pressed',String(tab===button));
    });
    bar.parentElement.querySelectorAll('[data-panel]').forEach(panel=>{
      panel.hidden = panel.dataset.panel !== button.dataset.tab;
    });
  });
  tabs[0].click();
});
openRequest('');
el('send').onclick = async ()=>{
  if (controller) { controller.abort(); return; }
  const run = new AbortController();
  controller=run; el('send').textContent='Cancel';
  el('result').textContent=el('res-headers').textContent='';
  el('status').textContent='Sending…'; message('');
  const start=performance.now();
  try {
    const vars=new Map(entries(el('variables').value,'='));
    const expand = requestExpander(vars);
    const url=new URL(expand(el('url').value));
    if (!['http:','https:'].includes(url.protocol)) throw Error('Use an HTTP or HTTPS endpoint.');
    const headers = new Headers();
    for (const group of ['params','headers']) {
      for (const row of readRows(group)) {
        if (!row.enabled) continue;
        const key = expand(row.key);
        if (!key) throw Error('Missing key in ' + group + '.');
        const value = expand(row.value);
        if (group === 'params') url.searchParams.append(key,value);
        else headers.append(key,value);
      }
    }
    authorize(url,headers,expand);
    const type = el('bodyType').value;
    if (type !== 'raw' && el('body').value && !headers.has('Content-Type')) headers.set('Content-Type',type);
    const method=el('method').value;
    const body=expand(el('body').value);
    if (body && ['GET','HEAD'].includes(method)) throw Error(method+' does not accept a body.');
    const response=await fetch(url,{method,headers,body:body || undefined,credentials:'omit',signal:run.signal,cache:'no-store',referrerPolicy:'no-referrer'});
    let text=await response.text();
    if (response.headers.get('content-type')?.includes('json')) {
      try { text=JSON.stringify(JSON.parse(text),null,2); } catch { /* Show original response. */ }
    }
    el('status').textContent=response.status+' '+response.statusText+' · '+Math.round(performance.now()-start)+' ms';
    for (const [name,value] of response.headers) {
      const row = document.createElement('div');
      const key = document.createElement('strong');
      key.textContent = name;
      row.append(key,document.createTextNode(value));
      el('res-headers').append(row);
    }
    el('result').textContent=text || '(Empty response)';
  } catch (error) {
    el('status').textContent=run.signal.aborted?'Cancelled':'Request failed';
    if (!run.signal.aborted) message(error.message === 'Failed to fetch' ? 'Could not reach the API. Check the URL, network and CORS settings.' : error.message);
  } finally { controller=null; el('send').textContent='Send'; }
};
library('GET').then(({items})=>{
  for (const item of items) {
    const data=JSON.parse(item.content);
    if (item.kind==='variables') el('variables').value=data.variables;
    else requests.set(item.id,data);
  }
  render();
}).catch(error=>message(error.message));
const firstNames = ['Asha','Maya','Leo','Aarav','Sofia','Kabir','Noah','Zara','Mei','Ravi','Nina','Alia'];
const lastNames = ['Shah','Garcia','Kim','Patel','Singh','Miller','Silva','Roy','Chen','Dubois'];
const pick = choices => choices[Math.floor(Math.random() * choices.length)];
const digits = count => Array.from({length:count}, () => Math.floor(Math.random()*10)).join('');

function randomUuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, b=>b.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}

// The reference and the request builder share this catalog.
const builtins = new Map([
  ['randomFirstName', ['Profile first name', 'Maya', () => pick(firstNames)]],
  ['randomLastName', ['Profile surname', 'Shah', () => pick(lastNames)]],
  ['randomFullName', ['Display name', 'Maya Shah', get => get('randomFirstName')+' '+get('randomLastName')]],
  ['randomUsername', ['Account handle', 'maya483102', get => get('randomFirstName').toLowerCase()+digits(6)]],
  ['randomEmail', ['Registration email', 'maya483102@example.com', get => get('randomUsername')+'@example.com']],
  ['randomPhoneNumber', ['Test contact number', '+12025550142', () => '+120255501'+digits(2)]],
  ['randomCity', ['Shipping city', 'Pune', () => pick(['Pune','London','Toronto','Chennai','Berlin'])]],
  ['randomCompanyName', ['Organization name', 'Cedar Labs', () => pick(['Cedar','Orbit','Maple','Summit'])+' '+pick(['Labs','Works','Studio'])]],
  ['randomUUID', ['Request or resource ID', 'a98cdef1-bc34-4d42-814a-2543774225af', randomUuid]],
  ['randomInt', ['Quantity from 1 to 1000', '42', () => String(1+Math.floor(Math.random()*1000))]],
  ['randomBoolean', ['Feature flag', 'true', () => pick(['true','false'])]],
  ['randomString', ['12-character test label', 'Ab2Xz4R1mTy8', () => Array.from({length:12},()=>pick('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')).join('')]],
  ['timestamp', ['Unix time in seconds', '1735689600', () => String(Math.floor(Date.now()/1000))]],
  ['isoTimestamp', ['UTC event time', '2025-01-01T00:00:00.000Z', () => new Date().toISOString()]]
]);

function requestExpander(workspace) {
  const generated = new Map();
  function generate(key) {
    if (!generated.has(key)) generated.set(key,builtins.get(key)[2](generate));
    return generated.get(key);
  }
  return text => text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g,(_,key)=>{
    if (workspace.has(key)) return workspace.get(key);
    if (!builtins.has(key)) throw Error('Unknown variable: '+key);
    return generate(key);
  });
}

function renderReference() {
  const list = el('variable-list');
  list.replaceChildren();
  const query = el('find-variable').value.trim().toLowerCase();
  const catalog = new Map(builtins);
  for (const line of el('variables').value.split(/\r?\n/)) {
    const key = line.split('=',1)[0].trim();
    if (line.includes('=') && /^[\w.-]+$/.test(key)) catalog.set(key,['Workspace variable','value hidden']);
  }
  for (const [key,[usage,example]] of catalog) {
    const placeholder = '{{'+key+'}}';
    if (!(placeholder+' '+usage+' '+example).toLowerCase().includes(query)) continue;
    const row = document.createElement('div');
    const code = document.createElement('code');
    code.textContent = placeholder;
    const detail = document.createElement('small');
    detail.textContent = usage+' / '+example;
    const copy = document.createElement('button');
    copy.textContent = 'Copy';
    copy.setAttribute('aria-label','Copy '+key);
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(placeholder);
        el('copy-status').textContent = 'Copied '+placeholder;
      } catch {
        const range = document.createRange();
        range.selectNodeContents(code);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        el('copy-status').textContent = 'Press Ctrl+C or Cmd+C to copy the selected variable.';
      }
    };
    row.append(code,detail,copy);
    list.append(row);
  }
  if (!list.childElementCount) list.textContent = 'No matching variables.';
}
el('show-reference').onclick = () => {
  el('find-variable').value = '';
  el('copy-status').textContent = '';
  renderReference();
  el('reference').showModal();
};
el('close-reference').onclick = () => el('reference').close();
el('find-variable').oninput = renderReference;
