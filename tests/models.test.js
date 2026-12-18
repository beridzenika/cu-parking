/* The statistical models: Bayesian network and the occupancy forecast (js/ai/uncertainty.js, js/ai/ml.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const query = ev => app.run(`bnQuery('A', ${JSON.stringify(ev)})`);

test('the network answers with probabilities that add up to one', () => {
  const p = query({ W: 'rain', S: 'morning' });
  near(p.ontime + p.late + p.noshow, 1);
  assert.ok(Object.values(p).every(x => x >= 0 && x <= 1));
});

test('bad weather and a poor track record make lateness and no-shows more likely', () => {
  const calm = query({ W: 'sunny', R: 'good' });
  const bad = query({ W: 'snow', R: 'poor', E: 'yes' });
  assert.ok(bad.ontime < calm.ontime);
});

test('observing the network without evidence still works (marginalising unknowns)', () => {
  const p = query({});
  near(p.ontime + p.late + p.noshow, 1);
});

test('reliability: a past no-show or a long delay is "poor"; two on-time visits are "good"', () => {
  app.exec(`S.res = [{ plate: 'AA-111-AA', status: 'noshow' }]`);
  assert.equal(app.run(`reliability('AA-111-AA')`), 'poor');
  app.exec(`S.res = [{ plate: 'BB-111-BB', status: 'completed', arr: 2 }, { plate: 'BB-111-BB', status: 'completed', arr: -3 }]`);
  assert.equal(app.run(`reliability('BB-111-BB')`), 'good');
  assert.equal(app.run(`reliability('CC-111-CC')`), null);
});

test('hold time is between 10 and 30 minutes and grows with lateness risk', () => {
  app.exec(`S.weather = 'sunny'; S.exam = false`);
  const calm = app.run(`holdMin({ plate: 'GG-104-ST', start: now() })`);
  app.exec(`S.weather = 'snow'; S.exam = false`);
  const snow = app.run(`holdMin({ plate: 'GG-104-ST', start: now() })`);
  assert.ok(calm >= 10 && snow <= 30 && snow >= calm);
  app.exec(`S.weather = 'sunny'`);
});

test('the forecast covers 07:00-22:00, stays within 0..1 and peaks in the late morning on a weekday', () => {
  const fc = app.run(`forecastDay(Date.UTC(2026, 5, 10, 12))`);
  assert.equal(fc.length, 16);
  assert.ok(fc.every(([, v]) => v >= 0 && v <= 1));
  const peak = fc.reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(peak[0] >= 10 && peak[0] <= 13);
});

test('the model beats the naive "always the average" baseline on held-out days', () => {
  app.exec('mlEvaluate()');
  assert.ok(app.run('ML.mae') < app.run('ML.base'));
});

test('forecastExtremes finds the busiest hour, and the quietest one from a given hour on (up to 20:00)', () => {
  const fc = [[8, 0.4], [9, 0.9], [10, 0.6], [11, 0.1], [12, 0.5], [21, 0.0]];
  const all = app.run(`forecastExtremes(${JSON.stringify(fc)}, 7)`);
  assert.deepEqual(all.peak, [9, 0.9]);
  assert.deepEqual(all.quiet, [11, 0.1]);                 // 21:00 is after closing time and ignored
  const later = app.run(`forecastExtremes(${JSON.stringify(fc)}, 12.5)`);
  assert.deepEqual(later.quiet, [12, 0.5]);               // floor(12.5) = 12 is the first hour considered
  const lateNight = app.run(`forecastExtremes(${JSON.stringify(fc)}, 22)`);
  assert.deepEqual(lateNight.quiet, [21, 0]);             // nothing left today: fall back to the whole day
});
