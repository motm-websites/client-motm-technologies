#!/usr/bin/env node
/**
 * Insert the Google Tag Manager snippet into every .html page in the site.
 * The site has no shared layout, so this script is the shared "template":
 * GitHub Actions runs it on every push and daily, so new pages (incl. pSEO) get GTM automatically.
 *
 *  - <script> snippet goes right after the opening <head>, the <noscript> iframe right after <body>.
 *  - Idempotent: pages that already contain this container ID are skipped (no duplicate GTM).
 *  - GA4 is configured inside the GTM container, not here. A page that also loads GA4 directly
 *    (gtag.js with the same ID) is reported, because that would double-count page views.
 *
 * Run: node scripts/inject-gtm.js          (edit files in place)
 *      node scripts/inject-gtm.js --check  (exit 1 if any page is missing GTM; edits nothing)
 *      node scripts/inject-gtm.js --test   (self-check)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const GTM_ID = 'GTM-TWQ5TP88';
const GA4_ID = 'G-72W37SQTHC';
const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'scripts']);

const HEAD_SNIPPET = [
  '<!-- Google Tag Manager -->',
  "<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':",
  "new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],",
  "j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=",
  "'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);",
  `})(window,document,'script','dataLayer','${GTM_ID}');</script>`,
  '<!-- End Google Tag Manager -->',
];
const BODY_SNIPPET = [
  '<!-- Google Tag Manager (noscript) -->',
  `<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=${GTM_ID}"`,
  'height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>',
  '<!-- End Google Tag Manager (noscript) -->',
];

/** Returns { html, status } where status is 'added' | 'present' | 'skipped:<reason>'. */
function inject(html) {
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  const hasHead = html.includes(`googletagmanager.com/gtm.js`) && html.includes(GTM_ID);
  const hasBody = html.includes(`googletagmanager.com/ns.html?id=${GTM_ID}`);
  if (hasHead && hasBody) return { html, status: 'present' };

  const headEnd = html.search(/<\/head\s*>/i);
  const headOpen = html.match(/<head(\s[^>]*)?>/i);
  if (!headOpen || headEnd < 0 || headOpen.index > headEnd) return { html, status: 'skipped:no <head>' };
  // <body> must be searched after </head>: CSS comments in <head> can mention "<body>"
  const bodyRe = /<body(\s[^>]*)?>/ig;
  bodyRe.lastIndex = headEnd;
  const bodyOpen = bodyRe.exec(html);
  if (!bodyOpen) return { html, status: 'skipped:no <body>' };

  let out = html;
  // insert body first so the head insert doesn't shift the body index
  if (!hasBody) {
    const at = bodyOpen.index + bodyOpen[0].length;
    out = out.slice(0, at) + eol + BODY_SNIPPET.join(eol) + out.slice(at);
  }
  if (!hasHead) {
    const at = headOpen.index + headOpen[0].length;
    out = out.slice(0, at) + eol + HEAD_SNIPPET.join(eol) + out.slice(at);
  }
  return { html: out, status: 'added' };
}

function listHtml(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    if (e.isDirectory()) return SKIP_DIRS.has(e.name) ? [] : listHtml(path.join(dir, e.name));
    return e.name.toLowerCase().endsWith('.html') ? [path.join(dir, e.name)] : [];
  });
}

function main(checkOnly) {
  let missing = 0;
  const counts = {};
  for (const f of listHtml(ROOT).sort()) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    const src = fs.readFileSync(f, 'utf8');
    const { html, status } = inject(src);
    counts[status] = (counts[status] || 0) + 1;
    if (status.startsWith('skipped')) console.warn(`WARN ${rel}: ${status}`);
    if (src.includes(`gtag/js?id=${GA4_ID}`)) console.warn(`WARN ${rel}: loads GA4 directly as well as via GTM -> duplicate page views`);
    if (status === 'added') {
      missing++;
      if (!checkOnly) { fs.writeFileSync(f, html, 'utf8'); console.log(`added GTM: ${rel}`); }
      else console.log(`missing GTM: ${rel}`);
    }
  }
  console.log(JSON.stringify(counts));
  if (checkOnly && missing) process.exit(1);
}

function selftest() {
  const assert = require('assert');
  const page = (eol) => ['<!DOCTYPE html>', '<html>', '<head lang="x">', '<style>/* makes <body> a scroll container */</style>',
    '<title>t</title>', '</head>', '<body class="a">', '<header>h</header>', '</body>', '</html>'].join(eol);

  for (const eol of ['\n', '\r\n']) {
    const { html, status } = inject(page(eol));
    assert.strictEqual(status, 'added');
    assert.strictEqual(html.split(GTM_ID).length - 1, 2, 'one head + one noscript reference');
    // head snippet directly after <head ...>, noscript directly after the real <body>, not the CSS comment
    assert.ok(html.includes(`<head lang="x">${eol}<!-- Google Tag Manager -->`));
    assert.ok(html.includes(`<body class="a">${eol}<!-- Google Tag Manager (noscript) -->`));
    assert.ok(html.includes('/* makes <body> a scroll container */'));
    assert.ok(!html.includes('<header>' + eol + '<!--'), '<header> must not be treated as <head>');
    if (eol === '\n') assert.ok(!html.includes('\r'), 'keeps LF files LF');
    else assert.ok(!/[^\r]\n/.test(html), 'keeps CRLF files CRLF');
    // idempotent
    const again = inject(html);
    assert.strictEqual(again.status, 'present');
    assert.strictEqual(again.html, html);
  }
  // partial install (head only) gets just the missing noscript
  const headOnly = inject(page('\n')).html.replace(/<!-- Google Tag Manager \(noscript\) -->[\s\S]*?<!-- End Google Tag Manager \(noscript\) -->\n/, '');
  const fixed = inject(headOnly);
  assert.strictEqual(fixed.status, 'added');
  assert.strictEqual(fixed.html.split('gtm.js?id=').length - 1, 1, 'head snippet not duplicated');
  assert.strictEqual(fixed.html.split('ns.html?id=').length - 1, 1);
  // malformed pages are left alone
  assert.strictEqual(inject('<p>fragment</p>').status, 'skipped:no <head>');

  // listHtml skips .git/scripts and finds nested pages
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gtm-'));
  try {
    for (const p of ['a.html', 'pseo-pages/sub/b.html', '.git/x.html', 'scripts/y.html']) {
      fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true });
      fs.writeFileSync(path.join(root, p), 'x');
    }
    const found = listHtml(root).map(f => path.relative(root, f).split(path.sep).join('/')).sort();
    assert.deepStrictEqual(found, ['a.html', 'pseo-pages/sub/b.html']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
  console.log('selftest ok');
}

if (require.main === module) {
  if (process.argv.includes('--test')) selftest();
  else main(process.argv.includes('--check'));
}
module.exports = { inject };
