/* Translations: English and Georgian match, and every string the code asks for exists (js/i18n/translations.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadApp } = require('./helpers/load-app');

const ROOT = path.join(__dirname, '..');
const L = loadApp().run('L');

const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const walk = dir => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const codeFiles = walk('js').filter(f => f.endsWith('.js') && !f.endsWith('translations.js'));

const placeholders = text => (typeof text === 'string' ? [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort() : []);

test('English and Georgian have exactly the same keys', () => {
  const en = Object.keys(L.en).sort(), ka = Object.keys(L.ka).sort();
  assert.deepEqual(en.filter(k => !(k in L.ka)), [], 'missing in Georgian');
  assert.deepEqual(ka.filter(k => !(k in L.en)), [], 'missing in English');
});

test('no string is empty, and both languages fill in the same {placeholders}', () => {
  for (const key of Object.keys(L.en)) {
    for (const lang of ['en', 'ka']) {
      const text = L[lang][key];
      if (typeof text === 'string') assert.ok(text.trim().length > 0, `${lang}.${key} is empty`);
    }
    assert.deepEqual(placeholders(L.ka[key]), placeholders(L.en[key]), `placeholders differ for "${key}"`);
  }
});

test('Georgian really is Georgian: long strings are not just copies of the English', () => {
  const copies = Object.keys(L.en).filter(k => typeof L.en[k] === 'string' && L.en[k].length > 25 && L.en[k] === L.ka[k]);
  assert.deepEqual(copies, []);
});

test('every translation key the code or the page uses by name exists', () => {
  const used = new Map();   // key -> where
  const note = (key, file) => { if (!used.has(key)) used.set(key, file); };
  for (const file of codeFiles) {
    const code = read(file);
    for (const m of code.matchAll(/\b(?:t|tl)\((?:[a-z]+,\s*)?'([a-z0-9_]+)'\s*[,)]/gi)) note(m[1], file);
  }
  const page = read('index.html');
  for (const m of page.matchAll(/data-i18n(?:-aria)?="([a-z0-9_]+)"/g)) note(m[1], 'index.html');
  assert.ok(used.size > 100, 'the scan should find many keys, found ' + used.size);
  const missing = [...used].filter(([key]) => !(key in L.en)).map(([key, file]) => `${key} (${file})`);
  assert.deepEqual(missing, []);
});
