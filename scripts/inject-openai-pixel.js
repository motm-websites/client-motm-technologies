#!/usr/bin/env node
/**
 * Insert the OpenAI Pixel snippet into the <head> of every .html page in the site.
 * The site has no shared layout, so this script is the shared "template" (same approach as inject-gtm.js):
 * GitHub Actions runs it on every push and daily, so new pages (incl. pSEO) get the pixel automatically.
 *
 *  - The snippet goes right before </head>, so it never touches the GTM block at the top of <head>.
 *  - Idempotent: pages that already contain this pixel ID are skipped (no duplicate script / init).
 *    The snippet itself also guards at runtime (`if(w.oaiq)return;`), so the SDK loads once per page.
 *  - Pages that already load the OpenAI Pixel SDK with a different pixel ID are left as they are and
 *    get this pixel added; they are reported so the extra init is visible.
 *
 * Run: node scripts/inject-openai-pixel.js          (edit files in place)
 *      node scripts/inject-openai-pixel.js --check  (exit 1 if any page is missing the pixel; edits nothing)
 *      node scripts/inject-openai-pixel.js --test   (self-check)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');

const PIXEL_ID = 'Sa8RyPCg4dBVoCcQN99Q2G';
const SDK_URL = 'https://bzrcdn.openai.com/sdk/oaiq.min.js';
const ROOT = path.resolve(__dirname, '..');
const SKIP_DIRS = new Set(['.git', '.github', 'node_modules', 'scripts']);

const HEAD_SNIPPET = [
  '<!-- OpenAI Pixel -->',
  '<script>!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;' +
    'var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f);}' +
    `(window,document,"script","${SDK_URL}");oaiq("init",{pixelId:"${PIXEL_ID}",debug:true});</script>`,
  '<!-- End OpenAI Pixel -->',
];

/** Returns { html, status } where status is 'added' | 'present' | 'skipped:<reason>'. */
function inject(html) {
  if (html.includes(PIXEL_ID)) return { html, status: 'present' };
  const eol = html.includes('\r\n') ? '\r\n' : '\n';

  const headOpen = html.match(/<head(\s[^>]*)?>/i);
  if (!headOpen) return { html, status: 'skipped:no <head>' };
  // the real </head> is the first one after <head>
  const closeRe = /<\/head\s*>/ig;
  closeRe.lastIndex = headOpen.index + headOpen[0].length;
  const headClose = closeRe.exec(html);
  if (!headClose) return { html, status: 'skipped:no </head>' };
  // a second </head> (e.g. inside a comment or script string) makes the real one ambiguous: leave the page alone
  if (closeRe.exec(html)) return { html, status: 'skipped:more than one </head>' };

  const at = headClose.index;
  // keep </head> on its own line: start the snippet on a fresh line if </head> isn't at line start
  const lineStart = at === 0 || html[at - 1] === '\n';
  const out = html.slice(0, at) + (lineStart ? '' : eol) + HEAD_SNIPPET.join(eol) + eol + html.slice(at);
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
    if (status === 'added' && src.includes(SDK_URL)) console.warn(`WARN ${rel}: already loads the OpenAI Pixel SDK with another pixel ID`);
    if (status === 'added') {
      missing++;
      if (!checkOnly) { fs.writeFileSync(f, html, 'utf8'); console.log(`added OpenAI Pixel: ${rel}`); }
      else console.log(`missing OpenAI Pixel: ${rel}`);
    }
  }
  console.log(JSON.stringify(counts));
  if (checkOnly && missing) process.exit(1);
}

function selftest() {
  const assert = require('assert');
  const gtm = '<!-- Google Tag Manager --><script>/* gtm */</script><!-- End Google Tag Manager -->';
  const page = (eol) => ['<!DOCTYPE html>', '<html>', '<head lang="x">', gtm, '<style>/* <header> is not <head> */</style>',
    '<title>t</title>', '</head>', '<body class="a">', '<header>h</header>', '</body>', '</html>'].join(eol);

  for (const eol of ['\n', '\r\n']) {
    const src = page(eol);
    const { html, status } = inject(src);
    assert.strictEqual(status, 'added');
    assert.strictEqual(html.split(PIXEL_ID).length - 1, 1, 'one init');
    assert.strictEqual(html.split(SDK_URL).length - 1, 1, 'one SDK loader');
    assert.ok(html.includes(`<title>t</title>${eol}<!-- OpenAI Pixel -->`), 'snippet sits at the end of <head>');
    assert.ok(html.includes(`<!-- End OpenAI Pixel -->${eol}</head>${eol}<body class="a">`));
    assert.ok(html.includes(`<head lang="x">${eol}${gtm}`), 'GTM block untouched');
    assert.strictEqual(html.replace(HEAD_SNIPPET.join(eol) + eol, ''), src, 'nothing else changes');
    if (eol === '\n') assert.ok(!html.includes('\r'), 'keeps LF files LF');
    else assert.ok(!/[^\r]\n/.test(html), 'keeps CRLF files CRLF');
    // idempotent
    const again = inject(html);
    assert.strictEqual(again.status, 'present');
    assert.strictEqual(again.html, html);
  }
  // </head> on the same line as other markup
  const inline = inject('<html><head><title>t</title></head><body></body></html>');
  assert.strictEqual(inline.status, 'added');
  assert.ok(inline.html.includes('<title>t</title>\n<!-- OpenAI Pixel -->'));
  assert.ok(inline.html.includes('<!-- End OpenAI Pixel -->\n</head><body>'));
  // the snippet is byte-for-byte the one provided
  assert.ok(HEAD_SNIPPET[1] === '<script>!function(w,d,s,u){if(w.oaiq)return;var q=function(){q.q.push(arguments)};q.q=[];w.oaiq=q;var j=d.createElement(s);j.async=1;j.src=u;var f=d.getElementsByTagName(s)[0];f.parentNode.insertBefore(j,f);}(window,document,"script","https://bzrcdn.openai.com/sdk/oaiq.min.js");oaiq("init",{pixelId:"Sa8RyPCg4dBVoCcQN99Q2G",debug:true});</script>');
  // malformed pages are left alone
  assert.strictEqual(inject('<p>fragment</p>').status, 'skipped:no <head>');
  assert.strictEqual(inject('<head><title>t</title>').status, 'skipped:no </head>');
  assert.strictEqual(inject('<head><style>/* </head> */</style></head><body></body>').status, 'skipped:more than one </head>');

  // listHtml skips .git/scripts and finds nested pages
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oaiq-'));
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
