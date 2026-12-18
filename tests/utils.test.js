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

test('normPlate rejects anything else, without throwing', () => {
  for (const bad of [`''`, `null`, `undefined`, `'GG-10-ST'`, `'<script>'`, `'GG-104-S'`, `42`]) {
    assert.equal(call(`normPlate(${bad})`), null, bad);
  }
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
