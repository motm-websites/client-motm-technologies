#!/usr/bin/env node
/**
 * Build pseo-sitemap.xml from every .html page in pseo-pages/ (including subfolders).
 *
 * lastmod = the page's original publication date, taken in this order:
 *   1. JSON-LD "datePublished" inside the page
 *   2. "publishedAt" for the page in pseo-pages/index.json
 *   3. the date git first added the file
 * It never uses file mtime or last-commit date, so later edits don't move it.
 *
 * Excluded: noindex pages, pages whose canonical points at another URL (duplicates),
 * index.json entries with no file behind them (would 404), and repeated URLs.
 *
 * Run: node scripts/build-pseo-sitemap.js         (writes pseo-sitemap.xml)
 *      node scripts/build-pseo-sitemap.js --test  (self-check)
 * No npm dependencies.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const BASE = 'https://growthtorque.com';
const ROOT = path.resolve(__dirname, '..');
const DIR_NAME = 'pseo-pages';

const NOINDEX = /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i;
const NOINDEX_REV = /<meta[^>]+content=["'][^"']*noindex[^"']*["'][^>]*name=["']robots["']/i;
const CANONICAL = /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i;
const PUBLISHED = /"datePublished"\s*:\s*"([^"]+)"/;

/** Normalise to W3C datetime (UTC, seconds) or plain YYYY-MM-DD; null if unparseable. */
function iso(value) {
  if (!value || typeof value !== 'string') return null;
  const v = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const hasTz = /(Z|[+-]\d{2}:?\d{2})$/i.test(v);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  if (!hasTz) return v.slice(0, 10); // no timezone: keep the calendar date only
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function gitAddedDate(file, root) {
  try {
    const out = execFileSync('git', ['log', '--diff-filter=A', '--follow', '--format=%cI', '--', file],
      { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(/\s+/).filter(Boolean);
    return out.length ? iso(out[out.length - 1]) : null; // oldest add = original creation
  } catch { return null; }
}

function listHtml(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? listHtml(path.join(dir, e.name))
      : e.name.toLowerCase().endsWith('.html') ? [path.join(dir, e.name)] : []);
}

const escapeXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

function build(root = ROOT) {
  const pagesDir = path.join(root, DIR_NAME);
  const index = {};
  try {
    for (const e of JSON.parse(fs.readFileSync(path.join(pagesDir, 'index.json'), 'utf8'))) {
      if (e && e.path) index[String(e.path).replace(/^\/+/, '')] = e.publishedAt;
    }
  } catch { /* index.json is optional; pages are found from the folder itself */ }

  const urls = new Map();
  for (const f of listHtml(pagesDir).sort()) {
    const rel = path.relative(root, f).split(path.sep).join('/');
    const url = `${BASE}/${rel}`;
    const html = fs.readFileSync(f, 'utf8');
    if (NOINDEX.test(html) || NOINDEX_REV.test(html)) continue;
    const canon = html.match(CANONICAL);
    if (canon && canon[1].trim().replace(/\/$/, '') !== url.replace(/\/$/, '')) continue; // duplicate
    if (urls.has(url)) continue;
    const pub = html.match(PUBLISHED);
    urls.set(url, (pub && iso(pub[1])) || iso(index[rel]) || gitAddedDate(f, root));
  }
  // index.json entries without a file never get here: only real files are listed (no 404s)

  const lines = ['<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
  for (const [url, lastmod] of urls) {
    lines.push('  <url>', `    <loc>${escapeXml(url)}</loc>`);
    if (lastmod) lines.push(`    <lastmod>${lastmod}</lastmod>`);
    lines.push('  </url>');
  }
  lines.push('</urlset>', '');
  return lines.join('\n');
}

function main() {
  const out = path.join(ROOT, 'pseo-sitemap.xml');
  const xml = build();
  if (fs.existsSync(out) && fs.readFileSync(out, 'utf8') === xml) {
    console.log('pseo-sitemap.xml unchanged');
    return;
  }
  fs.writeFileSync(out, xml, 'utf8');
  console.log(`wrote pseo-sitemap.xml (${(xml.match(/<url>/g) || []).length} urls)`);
}

function selftest() {
  const assert = require('assert');
  // date handling
  assert.strictEqual(iso('2026-01-02T03:04:05.678Z'), '2026-01-02T03:04:05Z');
  assert.strictEqual(iso('2026-01-02T05:04:05+02:00'), '2026-01-02T03:04:05Z');
  assert.strictEqual(iso('2026-03-04'), '2026-03-04');
  assert.strictEqual(iso('2026-03-04T10:00:00'), '2026-03-04');
  assert.strictEqual(iso('not a date'), null);
  assert.strictEqual(iso(undefined), null);

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pseo-'));
  try {
    const d = path.join(root, DIR_NAME);
    fs.mkdirSync(path.join(d, 'sub'), { recursive: true });
    const page = (canon, extra = '') =>
      `<html><head><link rel="canonical" href="${BASE}/${DIR_NAME}/${canon}.html">${extra}</head></html>`;
    fs.writeFileSync(path.join(d, 'a.html'), page('a') + '<script>{"datePublished":"2026-01-02T03:04:05.678Z"}</script>');
    fs.writeFileSync(path.join(d, 'b.html'), page('b', '<meta name="robots" content="noindex, follow">'));
    fs.writeFileSync(path.join(d, 'b2.html'), page('b2', '<meta content="NOINDEX" name="robots">'));
    fs.writeFileSync(path.join(d, 'c.html'), page('a')); // canonical -> a: duplicate
    fs.writeFileSync(path.join(d, 'e.html'), page('e'));
    fs.writeFileSync(path.join(d, 'sub', 'f&g.html'), page('sub/f&g') + '"datePublished": "2026-07-08"');
    fs.writeFileSync(path.join(d, 'index.json'), JSON.stringify([
      { path: `/${DIR_NAME}/e.html`, publishedAt: '2026-05-06T00:00:00Z' },
      { path: `/${DIR_NAME}/gone.html`, publishedAt: '2026-01-01' }]));

    const xml = build(root);
    // well-formed shape: one urlset, every <url> has exactly one loc, no raw '&'
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
    assert.ok(xml.trimEnd().endsWith('</urlset>'));
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;)/.test(xml), 'unescaped &');
    const got = {};
    for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?\s*<\/url>/g)) {
      got[m[1].slice(`${BASE}/${DIR_NAME}/`.length)] = m[2];
    }
    assert.strictEqual((xml.match(/<url>/g) || []).length, Object.keys(got).length);
    assert.deepStrictEqual(got, {
      'a.html': '2026-01-02T03:04:05Z',      // from datePublished
      'e.html': '2026-05-06T00:00:00Z',      // from index.json
      'sub/f&amp;g.html': '2026-07-08',      // subfolder + escaping
    });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
  console.log('selftest ok');
}

if (require.main === module) process.argv.includes('--test') ? selftest() : main();
module.exports = { build, iso };
