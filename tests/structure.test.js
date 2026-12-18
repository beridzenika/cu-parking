/* Project hygiene: every file loaded and documented, readable line lengths, no unsafe patterns.
   These are the "house rules" from CLAUDE.md that a machine can check. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ADMIN_VIEWS, PUBLIC_VIEWS } = require('../js/auth/access.js');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const jsFiles = walk('js').filter(f => f.endsWith('.js'));
const cssFiles = walk('css').filter(f => f.endsWith('.css'));
const page = read('index.html');
const scripts = [...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);

/* Longest allowed line. HTML template lines are the long ones; translations are prose and exempt. */
const MAX_JS_LINE = 200;
const MAX_CSS_LINE = 160;

test('index.html loads every script exactly once, and every script it loads exists', () => {
  assert.equal(new Set(scripts).size, scripts.length, 'a script is loaded twice');
  for (const src of scripts) assert.ok(fs.existsSync(path.join(ROOT, src)), `${src} does not exist`);
  const loaded = new Set(scripts);
  assert.deepEqual(jsFiles.filter(f => !loaded.has(f)), [], 'files in js/ that the page never loads');
});

test('every stylesheet the page links exists, and every stylesheet is linked', () => {
  const linked = [...page.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]).filter(h => h.startsWith('css/'));
  for (const href of linked) assert.ok(fs.existsSync(path.join(ROOT, href)), href);
  assert.deepEqual(cssFiles.filter(f => !linked.includes(f)), [], 'css files the page never links');
});

test('every source file starts with a header comment saying what it is for', () => {
  for (const file of [...jsFiles, ...cssFiles]) {
    assert.match(read(file).trimStart(), /^\/\*/, `${file} has no header comment`);
  }
});

test('lines stay short enough to read without scrolling sideways', () => {
  const tooLong = [];
  for (const file of [...jsFiles, ...cssFiles]) {
    if (file.endsWith('translations.js')) continue;
    const limit = file.endsWith('.css') ? MAX_CSS_LINE : MAX_JS_LINE;
    read(file).split('\n').forEach((line, i) => { if (line.length > limit) tooLong.push(`${file}:${i + 1} (${line.length})`); });
  }
  assert.deepEqual(tooLong, []);
});

test('no inline scripts, styles or event-handler attributes in the page (CSS and JS live in their own files)', () => {
  assert.doesNotMatch(page, /<script(?![^>]*\ssrc=)[^>]*>/i, 'inline <script>');
  assert.doesNotMatch(page, /<style[\s>]/i, 'inline <style>');
  assert.doesNotMatch(page, /\son[a-z]+\s*=\s*["']/i, 'inline on...= handler');
});

test('the code never uses eval, new Function or document.write', () => {
  for (const file of jsFiles) {
    assert.doesNotMatch(read(file), /\beval\s*\(|new Function\s*\(|document\.write\s*\(/, file);
  }
});

test('every screen has a section in the page and a view function; the access lists name exactly those screens', () => {
  const sections = [...page.matchAll(/<section class="view[^"]*" id="v-([a-z]+)"/g)].map(m => m[1]).sort();
  assert.deepEqual(sections, [...PUBLIC_VIEWS, ...ADMIN_VIEWS].sort());
  const viewCode = walk('js/views').map(read).join('\n');
  for (const name of sections) assert.match(viewCode, new RegExp(`RV\\.${name}\\s*=`), `no RV.${name}`);
});

test('the Georgian page language and the viewport are set (accessibility and mobile basics)', () => {
  assert.match(page, /<html[^>]*\blang=/);
  assert.match(page, /<meta name="viewport"/);
});
