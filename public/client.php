<?php
require_once __DIR__ . '/../src/bootstrap.php';
if (!isset($_GET['embedded'])) { header('Location: ./#api-client'); exit; }
if (!authenticated()) { header('Location: ./'); exit; }
header("Content-Security-Policy: default-src 'self'; connect-src 'self' https: http:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'none'");
header("X-Frame-Options: SAMEORIGIN");
?>
<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="csrf" content="<?= htmlspecialchars($_SESSION['csrf'], ENT_QUOTES) ?>"><title>API client · DevPad</title>
<link rel="stylesheet" href="assets/style.css?v=12"><link rel="stylesheet" href="assets/client.css?v=4"><script defer src="assets/client.js?v=5"></script></head><body>
<main>
<aside>
  <div class="heading"><h2>Collections</h2><button id="new">+ New</button></div>
  <nav id="library"></nav>
  <details><summary>Workspace variables</summary>
    <label>One key=value per line<textarea id="variables" placeholder="baseUrl=https://api.example.com"></textarea></label>
    <button id="save-vars">Save variables</button>
  </details>
  <button id="show-reference">Variable reference</button>
  <dialog id="reference" aria-labelledby="reference-title">
    <div class="heading"><h2 id="reference-title">Variable reference</h2>
      <button id="close-reference" aria-label="Close variable reference">&times;</button>
    </div>
    <p>Use variables in URLs, params, headers, authorization and bodies. Each Send generates a new set. Repeated names share one value per request.</p>
    <pre>{"firstName": "{{randomFirstName}}", "quantity": {{randomInt}}}</pre>
    <p>Quote text in JSON. Leave numbers and booleans unquoted. Workspace values override built-ins.</p>
    <input type="search" id="find-variable" aria-label="Search variables" placeholder="Search by name or use case" autofocus>
    <div id="variable-list"></div>
    <p id="copy-status" role="status"></p>
  </dialog>
</aside>
<article>
<section id="composer">
  <div class="heading">
    <input id="name" aria-label="Request name" placeholder="Untitled request">
    <input id="collection" aria-label="Collection" list="collections" placeholder="Collection">
    <datalist id="collections"></datalist>
    <button id="remove" hidden>Delete</button><button id="save">Save</button>
  </div>
  <div class="address">
    <select id="method" aria-label="Method"><?php foreach (['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'] as $m) echo "<option>$m</option>"; ?></select>
    <input id="url" aria-label="Endpoint URL" placeholder="{{baseUrl}}/activities">
    <button id="send">Send</button>
  </div>
  <div class="tabs">
    <button data-tab="params">Params</button><button data-tab="auth">Authorization</button>
    <button data-tab="headers">Headers</button><button data-tab="body">Body</button>
  </div>
  <?php foreach (['params','headers'] as $group): ?>
    <div data-panel="<?= $group ?>" hidden>
      <div class="row titles"><span></span><span>Key</span><span>Value</span></div>
      <div id="<?= $group ?>"></div>
      <button data-add="<?= $group ?>">+ Add <?= $group === 'params' ? 'parameter' : 'header' ?></button>
    </div>
  <?php endforeach; ?>
  <div data-panel="auth" hidden>
    <label>Auth type<select id="authMode">
      <option value="none">No Auth</option><option value="basic">Basic Auth</option>
      <option value="bearer">Bearer Token</option><option value="jwt">JWT Bearer</option>
      <option value="apiKey">API Key</option>
    </select></label>
    <div class="credentials">
      <p data-mode="none">No credentials added by this tab.</p>
      <label data-mode="basic">Username<input id="username" autocomplete="off"></label>
      <label data-mode="basic">Password<input id="password" type="password" autocomplete="new-password"></label>
      <label data-mode="bearer jwt"><span id="token-label">Token</span><input id="token" type="password" autocomplete="off" placeholder="{{accessToken}}"></label>
      <label data-mode="apiKey">Key<input id="keyName" placeholder="X-API-Key"></label>
      <label data-mode="apiKey">Value<input id="keyValue" type="password" autocomplete="off" placeholder="{{apiKey}}"></label>
      <label data-mode="apiKey">Add to<select id="placement"><option value="header">Header</option><option value="query">Query params</option></select></label>
      <small data-mode="basic bearer jwt apiKey">Saving includes these credentials. Use {{variables}} to reuse values.</small>
    </div>
  </div>
  <div data-panel="body" hidden>
    <select id="bodyType" aria-label="Body format"><option value="raw">Raw</option><option value="application/json">JSON</option><option value="text/plain">Text</option><option value="application/xml">XML</option><option value="application/x-www-form-urlencoded">URL encoded</option></select>
    <button type="button" id="format-json">Format JSON</button>
    <textarea id="body" aria-label="Request body" spellcheck="false"></textarea>
  </div>
</section>
<p id="notice" role="status"></p>
<section>
  <div class="heading"><h2>Response</h2><output id="status">Not sent</output></div>
  <div class="tabs"><button data-tab="result" class="active">Body</button><button data-tab="res-headers">Headers</button></div>
  <pre data-panel="result" id="result"></pre>
  <div data-panel="res-headers" id="res-headers" hidden></div>
</section>
</article>
</main></body></html>
