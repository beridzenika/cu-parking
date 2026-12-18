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
