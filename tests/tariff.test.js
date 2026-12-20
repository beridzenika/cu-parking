/* Fee calculation: grace period, time-of-day bands, role multipliers and rounding (js/core/tariff.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const MIN = 6e4;
const at = (h, m = 0) => new Date(2026, 5, 10, h, m).getTime();   // local time, like the app
const app = loadApp();
app.blank();
const fee = (a, b, role = 'guest') => app.run(`calcFee(${a}, ${b}, ${JSON.stringify(role)})`);

test('a stay inside the grace period is free', () => {
  const f = fee(at(9), at(9, 15));
  assert.equal(f.total, 0);
  assert.equal(f.free, true);
});

test('one hour in the 08-13 band costs that band rate (3 per hour)', () => {
  assert.equal(fee(at(9), at(10)).total, 3);
});

test('a stay crossing a band boundary is split minute by minute', () => {
  // 12:30-13:30 = 30 min at 3/h + 30 min at 2/h = 2.5
  const f = fee(at(12, 30), at(13, 30));
  assert.equal(f.total, 2.5);
  assert.deepEqual(f.parts.map(p => p.m), [30, 30]);
});

test('role multipliers: student half, staff free, VIP one and a half', () => {
  assert.equal(fee(at(9), at(10), 'student').total, 1.5);
  assert.equal(fee(at(9), at(10), 'staff').total, 0);
  assert.equal(fee(at(9), at(10), 'vip').total, 4.5);
});

test('an unknown role pays the normal rate', () => {
  assert.equal(fee(at(9), at(10), 'martian').total, 3);
});

test('the total is rounded UP to 0.1 and never shows float noise', () => {
  // 20 min at 3/h = 1.00 exactly; 21 min = 1.05 -> 1.1
  assert.equal(fee(at(9), at(9, 20)).total, 1);
  assert.equal(fee(at(9), at(9, 21)).total, 1.1);
});

test('a negative or reversed stay costs nothing', () => {
  assert.equal(fee(at(10), at(9)).total, 0);
});

test('a very long stay is capped at one week of charging (no endless loop)', () => {
  const f = fee(at(0), at(0) + 60 * 24 * 60 * MIN);   // 60 days
  const week = fee(at(0), at(0) + 7 * 24 * 60 * MIN);
  assert.equal(f.total, week.total);
});

test('rateAt gives the band rate for a time of day', () => {
  assert.equal(app.run(`rateAt(${at(9)})`), 3);
  assert.equal(app.run(`rateAt(${at(3)})`), 0.5);
});

/* ---------- editing a band ---------- */

test('editBand keeps every band at least one hour long and inside the day', () => {
  const edit = (band, key, value) => app.run(`editBand(${JSON.stringify(band)}, ${JSON.stringify(key)}, ${value})`);
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 't', 5), { f: 8, t: 9, r: 3 }, 'end cannot be before start + 1');
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 'f', 20), { f: 12, t: 13, r: 3 }, 'start cannot pass end - 1');
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 't', 99), { f: 8, t: 24, r: 3 });
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 'r', -4), { f: 8, t: 13, r: 0 });
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 'r', 5000), { f: 8, t: 13, r: 1000 });
  assert.deepEqual(edit({ f: 8, t: 13, r: 3 }, 'r', NaN), { f: 8, t: 13, r: 0 });
});

/* ---------- long durations read in days ---------- */

test('durTxt shows hours and minutes under a day, and days once a stay reaches 24 h', () => {
  const dur = ms => app.run(`durTxt(${ms})`);
  const MINUTE = 6e4, HR = 36e5, DAY = 864e5;
  assert.equal(dur(125 * MINUTE), '2 h 05 min');
  assert.equal(dur(23 * HR + 59 * MINUTE), '23 h 59 min');
  assert.equal(dur(DAY), '1 d 0 h 00 min');
  assert.equal(dur(2 * DAY + 3 * HR + 5 * MINUTE), '2 d 3 h 05 min');
  assert.equal(dur(-5), '0 h 00 min');
});
