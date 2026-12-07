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
 *  - Right after the pixel it adds the lead_created event block (see LEAD_SNIPPET): oaiq("measure", "lead_created",
 *    {type: "customer_action"}) fires once per lead the leads API accepts (2xx), never on failed submissions.
 *    It has its own marker, so pages that already have the pixel just get this block added.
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

// lead_created: fired once per accepted lead. Every lead form on the site (and the contact popup that pSEO pages
// open, which is contact.html in an iframe) POSTs to LEADS_ENDPOINT with fetch(), so this observes fetch instead of
// touching any form code: the page gets back the very same promise/response, the body is never read, and the event
// fires only when the server answers 2xx (res.ok, the same test the forms use to show their success message).
// Network errors and 4xx/5xx fire nothing. Duplicates: the observer installs once per page (__oaiqLeadTracking),
// and an identical request body that was already counted on this page is not counted again.
const LEADS_ENDPOINT = 'https://studio.forgegrowth.agency/api/leads';
const LEAD_MARKER = '__oaiqLeadTracking';
const LEAD_SNIPPET = [
  '<!-- OpenAI Pixel: lead_created -->',
  '<script>!function(w){if(w.' + LEAD_MARKER + '||typeof w.fetch!="function")return;w.' + LEAD_MARKER + '=1;' +
    'var f=w.fetch,sent={},n=0;w.fetch=function(input,init){var p=f.apply(w,arguments);try{' +
    'var u=new URL(typeof input=="string"?input:input&&input.url||String(input),location.href),' +
    'm=String(init&&init.method||input&&input.method||"GET").toUpperCase();' +
    `if(m=="POST"&&u.origin+u.pathname.replace(/\\/$/,"")=="${LEADS_ENDPOINT}"){` +
    'var k=init&&typeof init.body=="string"?init.body:"#"+n++;' +
    'p.then(function(r){try{if(r&&r.ok&&!sent[k]&&typeof w.oaiq=="function"){sent[k]=1;' +
    'w.oaiq("measure","lead_created",{type:"customer_action"})}}catch(e){}},function(){})}' +
    '}catch(e){}return p}}(window);</script>',
  '<!-- End OpenAI Pixel: lead_created -->',
];

// blocks are inserted in this order, each only if its marker is missing from the page
const BLOCKS = [
  { marker: PIXEL_ID, lines: HEAD_SNIPPET },
  { marker: LEAD_MARKER, lines: LEAD_SNIPPET },
];

/** Returns { html, status } where status is 'added' | 'present' | 'skipped:<reason>'. */
function inject(html) {
  const missing = BLOCKS.filter(b => !html.includes(b.marker));
  if (!missing.length) return { html, status: 'present' };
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
  const snippet = missing.map(b => b.lines.join(eol)).join(eol);
  const out = html.slice(0, at) + (lineStart ? '' : eol) + snippet + eol + html.slice(at);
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
    if (src.includes(SDK_URL) && !src.includes(PIXEL_ID)) console.warn(`WARN ${rel}: already loads the OpenAI Pixel SDK with another pixel ID`);
    if (status === 'added') {
      missing++;
      const what = BLOCKS.filter(b => !src.includes(b.marker)).map(b => b.lines[0]).join(' + ');
      if (!checkOnly) { fs.writeFileSync(f, html, 'utf8'); console.log(`added ${what}: ${rel}`); }
      else console.log(`missing ${what}: ${rel}`);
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
    assert.ok(html.includes(`<!-- End OpenAI Pixel -->${eol}<!-- OpenAI Pixel: lead_created -->`), 'lead block right after the pixel');
    assert.ok(html.includes(`<!-- End OpenAI Pixel: lead_created -->${eol}</head>${eol}<body class="a">`));
    assert.strictEqual(html.split(LEAD_MARKER).length - 1, 2, 'one lead observer (guard + set)');
    assert.ok(html.includes(`<head lang="x">${eol}${gtm}`), 'GTM block untouched');
    assert.strictEqual(html.replace(HEAD_SNIPPET.join(eol) + eol + LEAD_SNIPPET.join(eol) + eol, ''), src, 'nothing else changes');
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
  assert.ok(inline.html.includes('<!-- End OpenAI Pixel: lead_created -->\n</head><body>'));
  // page that already has the pixel (from before lead tracking existed) gets only the lead block, after the pixel
  const pixelOnly = '<head>\n<title>t</title>\n' + HEAD_SNIPPET.join('\n') + '\n</head>\n<body></body>';
  const upgraded = inject(pixelOnly);
  assert.strictEqual(upgraded.status, 'added');
  assert.strictEqual(upgraded.html, '<head>\n<title>t</title>\n' + HEAD_SNIPPET.join('\n') + '\n' + LEAD_SNIPPET.join('\n') + '\n</head>\n<body></body>');
  assert.strictEqual(inject(upgraded.html).status, 'present');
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
  return leadSelftest().then(() => console.log('selftest ok'));
}

/** Runs the lead_created snippet against a fake window/fetch and checks when the event fires. */
async function leadSelftest() {
  const assert = require('assert');
  const vm = require('vm');
  const code = LEAD_SNIPPET[1].replace(/^<script>|<\/script>$/g, '');
  const calls = [];
  let reply; // what the fake server does with the next request
  const w = {
    oaiq: (...a) => calls.push(JSON.parse(JSON.stringify(a))), // copy out of the vm realm for deepStrictEqual
    fetch: () => reply(),
  };
  const ctx = vm.createContext({ window: w, URL, location: { href: 'https://growthtorque.com/contact.html' } });
  vm.runInContext(code, ctx);
  vm.runInContext(code, ctx); // second copy on the same page must not wrap fetch again
  const post = (body, url = LEADS_ENDPOINT, method = 'POST') =>
    w.fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const ok = { ok: true, status: 200, json: () => Promise.resolve({ id: 1 }) };
  const bad = { ok: false, status: 400, json: () => Promise.resolve({ error: 'Invalid email' }) };
  const tick = () => new Promise(r => setTimeout(r, 0));
  const EXPECTED = ['measure', 'lead_created', { type: 'customer_action' }];

  // failed submissions: 4xx/5xx and network errors fire nothing, and the page still sees the same outcome
  reply = () => Promise.resolve(bad);
  assert.strictEqual(await post({ email: 'x' }), bad, 'page gets the very same response object');
  reply = () => Promise.resolve({ ...bad, status: 500 });
  await post({ email: 'y' });
  reply = () => Promise.reject(new TypeError('Failed to fetch'));
  await assert.rejects(post({ email: 'z' }), /Failed to fetch/, 'network error still reaches the form');
  await tick();
  assert.deepStrictEqual(calls, [], 'no event for failed submissions');

  // accepted submission fires exactly once, with exactly the requested arguments
  reply = () => Promise.resolve(ok);
  assert.strictEqual(await post({ email: 'a@b.co' }), ok);
  await tick();
  assert.deepStrictEqual(calls, [EXPECTED]);
  // the same submission accepted again (double submit) is not counted twice; a different lead is
  await post({ email: 'a@b.co' }); await tick();
  assert.strictEqual(calls.length, 1, 'duplicate submission not re-counted');
  await post({ email: 'c@d.co' }); await tick();
  assert.deepStrictEqual(calls, [EXPECTED, EXPECTED]);
  // a lead that failed earlier and is then accepted on retry is counted
  await post({ email: 'x' }); await tick();
  assert.strictEqual(calls.length, 3, 'retry after failure counted once accepted');

  // other requests are ignored: other URLs, GET to the endpoint, look-alike hosts
  await post({ q: 1 }, 'https://growthtorque.com/api/leads'); await tick();
  await post({ q: 2 }, LEADS_ENDPOINT, 'GET'); await tick();
  await post({ q: 3 }, 'https://studio.forgegrowth.agency.evil.example/api/leads'); await tick();
  await post({ q: 4 }, LEADS_ENDPOINT + '/extra'); await tick();
  await w.fetch(LEADS_ENDPOINT); await tick();
  assert.strictEqual(calls.length, 3, 'non-lead requests ignored');
  // lowercase method and a Request-like object are still recognised
  await w.fetch({ url: LEADS_ENDPOINT, method: 'post' }); await tick();
  assert.strictEqual(calls.length, 4);

  // a broken oaiq never breaks the form's submission
  w.oaiq = () => { throw new Error('boom'); };
  assert.strictEqual(await post({ email: 'e@f.co' }), ok);
  await tick();
}

if (require.main === module) {
  if (process.argv.includes('--test')) selftest().catch(e => { console.error(e); process.exit(1); });
  else main(process.argv.includes('--check'));
}
module.exports = { inject };
