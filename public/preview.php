<?php

declare(strict_types=1);

/*
 * Sandboxed HTML preview shell for DevPad.
 *
 * The main app sends a strict CSP that would block inline <style>/<script> in
 * previewed HTML (srcdoc frames inherit their parent's CSP). This page has its
 * own permissive CSP and is always loaded inside a sandboxed iframe WITHOUT
 * allow-same-origin, so previewed code runs in an opaque origin and cannot read
 * the DevPad session, cookies, or call the API. It contains no user data.
 */
header("Content-Security-Policy: default-src * data: blob: 'unsafe-inline' 'unsafe-eval'; frame-ancestors 'self'");
header('X-Frame-Options: SAMEORIGIN');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');
?><!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Preview</title>
<style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%;display:block}</style>
</head>
<body>
<iframe id="frame" title="HTML preview" sandbox="allow-scripts allow-forms allow-modals allow-popups"></iframe>
<script>
  (function () {
    var frame = document.getElementById('frame');
    window.addEventListener('message', function (event) {
      if (event.source !== window.parent || !event.data || event.data.type !== 'devpad-preview') return;
      frame.srcdoc = String(event.data.html || '');
    });
    window.parent.postMessage({ type: 'devpad-preview-ready' }, '*');
  })();
</script>
</body>
</html>
