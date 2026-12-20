/* Shared helpers: plate format, HTML escaping, translation lookup, money and time formatting (js/core/utils.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();
const call = (expr) => app.run(expr);

test('normPlate accepts the Georgian format in any case and spacing', () => {
  assert.equal(call(`normPlate('gg-104-st')`), 'GG-104-ST');
  assert.equal(call(`normPlate(' gg 104 st ')`), 'GG-104-ST');
  assert.equal(call(`normPlate('GG104ST')`), 'GG-104-ST');
});

test('normPlate also takes foreign and custom plates: upper-cased, spaces and dashes dropped', () => {
  assert.equal(call(`normPlate('abc-1234')`), 'ABC1234');
  assert.equal(call(`normPlate(' b 123 xy ')`), 'B123XY');
  assert.equal(call(`normPlate('GG-101-G')`), 'GG101G');          // an older Georgian plate
  assert.equal(call(`normPlate('1AA6487')`), '1AA6487');          // a US plate
  assert.equal(call(`normPlate('ГРУЗИЯ1')`), 'ГРУЗИЯ1');          // any alphabet
  assert.equal(call(`normPlate('MY-CAR')`), 'MYCAR');             // a vanity plate
});

test('normPlate rejects what cannot be a plate, without throwing', () => {
  const bad = [`''`, `null`, `undefined`, `42`, `'<script>'`, `'A'`, `'AB'`, `'ABCDEFGHIJK'`, `'A$B-123'`, `'--'`, `'   '`];
  for (const text of bad) assert.equal(call(`normPlate(${text})`), null, text);
});

test('isStandardPlate: only AB-123-CD counts as the usual Georgian format', () => {
  assert.equal(call(`isStandardPlate('GG-104-ST')`), true);
  for (const odd of [`'ABC1234'`, `'GG101G'`, `'1AA6487'`, `null`, `''`])
    assert.equal(call(`isStandardPlate(${odd})`), false, odd);
});

test('esc neutralises every character that could break out of HTML', () => {
  assert.equal(call(`esc('<img src=x onerror="a()">&\\'')`), '&lt;img src=x onerror=&quot;a()&quot;&gt;&amp;&#39;');
  assert.equal(call(`esc(null)`), '');
});

test('tl fills {placeholders} with ESCAPED values and falls back to English, then to the key', () => {
  assert.match(call(`tl('en', 'dash_h', { n: '<b>5</b>' })`), /&lt;b&gt;5&lt;\/b&gt;/);
  assert.equal(call(`tl('ka', 'no_such_key_anywhere')`), 'no_such_key_anywhere');
});

test('gel formats money with two decimals and the lari sign', () => {
  assert.equal(call('gel(2.5)'), '2.50 ₾');
  assert.equal(call('gel(0.1 + 0.2)'), '0.30 ₾');
});

test('time helpers: hm pads, sameDay compares calendar days, dayStart is midnight', () => {
  const ms = new Date(2026, 5, 10, 7, 5).getTime();
  assert.equal(call(`hm(${ms})`), '07:05');
  assert.equal(call(`sameDay(${ms}, ${ms + 3 * 6e4})`), true);
  assert.equal(call(`sameDay(${ms}, ${ms + 864e5})`), false);
  assert.equal(call(`new Date(dayStart(${ms})).getHours()`), 0);
});

test('randPlate always produces a valid plate', () => {
  for (let i = 0; i < 50; i++) assert.ok(call(`normPlate(randPlate(Math.random))`));
});

test('clamp keeps a value inside its range', () => {
  assert.equal(call('clamp(5, 0, 3)'), 3);
  assert.equal(call('clamp(-5, 0, 3)'), 0);
  assert.equal(call('clamp(2, 0, 3)'), 2);
});

test('initialsOf: first letter of the first and last word, any alphabet, never empty', () => {
  assert.equal(call(`initialsOf('Nino Beridze')`), 'NB');
  assert.equal(call(`initialsOf('System Administrator')`), 'SA');
  assert.equal(call(`initialsOf('ნინო ბერიძე')`), 'ნბ');
  assert.equal(call(`initialsOf('  anna   maria  lopez ')`), 'AL');
  assert.equal(call(`initialsOf('Madonna')`), 'M');
  for (const nothing of [`''`, `'   '`, `null`, `undefined`]) assert.equal(call(`initialsOf(${nothing})`), '?');
});

/* ---------- checking text read from a plate photo ---------- */
const issue = text => call(`plateIssue(${JSON.stringify(text)})`);

test('plateIssue: null for two letters, three digits, two letters (any case or separators)', () => {
  assert.equal(issue('AB-123-CD'), null);
  assert.equal(issue('ab 123 cd'), null);
  assert.equal(issue('AB123CD'), null);
});
test('plateIssue: 1AA1111 has seven characters but the wrong shape', () => {
  assert.deepEqual(issue('1AA1111'), { kind: 'shape', text: '1AA1111', shape: 'DLLDDDD' });
});
test('plateIssue: too few or too many characters is a length problem', () => {
  assert.equal(issue('AB12CD').kind, 'length');
  assert.deepEqual(issue('AB1234CD'), { kind: 'length', text: 'AB1234CD', shape: 'LLDDDDLL' });
  assert.equal(issue('').kind, 'length');
  assert.equal(issue(null).kind, 'length');
});

/* ---- readingOrder: plates written on two lines are read top row first ---- */
const box = (x0, y0) => ({ x0, y0, x1: x0 + 20, y1: y0 + 40 });
const order = boxes => JSON.parse(call(`JSON.stringify(readingOrder(${JSON.stringify(boxes)}))`));

test('readingOrder: one line stays left to right', () => {
  assert.deepEqual(order([box(90, 10), box(10, 12), box(50, 9)]).map(b => b.x0), [10, 50, 90]);
});
test('readingOrder: two lines read the top row first, each left to right', () => {
  const out = order([box(60, 70), box(10, 8), box(10, 70), box(50, 10), box(35, 71)]);
  assert.deepEqual(out.map(b => `${b.x0},${b.y0}`), ['10,8', '50,10', '10,70', '35,71', '60,70']);
});
test('readingOrder: a small wobble within one line is not mistaken for two lines', () => {
  assert.deepEqual(order([box(70, 20), box(10, 4), box(40, 12)]).map(b => b.x0), [10, 40, 70]);
});
test('readingOrder: handles empty input', () => {
  assert.deepEqual(order([]), []);
});

test('dragRect: a drag in any direction gives the same rectangle', () => {
  assert.deepEqual(call(`dragRect([10, 20], [50, 60], 200, 100)`), { x: 10, y: 20, w: 40, h: 40 });
  assert.deepEqual(call(`dragRect([50, 60], [10, 20], 200, 100)`), { x: 10, y: 20, w: 40, h: 40 });
});

test('dragRect: a drag that leaves the photo is cut at its edge (width and height shrink with it)', () => {
  assert.deepEqual(call(`dragRect([150, 50], [260, 140], 200, 100)`), { x: 150, y: 50, w: 50, h: 50 });
  assert.deepEqual(call(`dragRect([40, 30], [-30, -10], 200, 100)`), { x: 0, y: 0, w: 40, h: 30 });
});
