/* Weather and exam day: set by the administrator for TODAY, they feed the forecast (machine learning) and the
   arrival probabilities (Bayesian network), and the dashboard shows what they change. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const DAY = 864e5, HOUR = 36e5;
const app = loadApp();
app.blank();
const setConditions = (weather, exam) => app.exec(`S.weather = '${weather}'; S.exam = ${exam}`);
const dayAt = (offsetDays, hour) => `(dayStart(now()) + ${offsetDays} * DAY + ${hour} * HOUR)`;

test('an exam day makes the lot busier in the forecast', () => {
  setConditions('sunny', false);
  const normal = app.run(`forecastDay(${dayAt(0, 12)})`);
  setConditions('sunny', true);
  const exam = app.run(`forecastDay(${dayAt(0, 12)})`);
  const total = f => f.reduce((sum, [, v]) => sum + v, 0);
  assert.ok(total(exam) > total(normal), 'exam day must raise the forecast');
});

test('rain and snow raise the forecast too', () => {
  setConditions('sunny', false);
  const sun = app.run(`forecastDay(${dayAt(0, 12)})`).reduce((s, [, v]) => s + v, 0);
  setConditions('snow', false);
  const snow = app.run(`forecastDay(${dayAt(0, 12)})`).reduce((s, [, v]) => s + v, 0);
  assert.ok(snow > sun);
});

test('today\'s conditions are not applied to other days (nobody knows next week\'s weather)', () => {
  setConditions('snow', true);
  assert.deepEqual(app.run(`conditionsAt(${dayAt(0, 12)})`), { weather: 'snow', exam: true });
  assert.deepEqual(app.run(`conditionsAt(${dayAt(1, 12)})`), { weather: null, exam: null });
  const tomorrow = app.run(`forecastDay(${dayAt(1, 12)})`);
  setConditions('sunny', false);
  assert.deepEqual(app.run(`forecastDay(${dayAt(1, 12)})`), tomorrow, 'tomorrow looks the same whatever today is');
});

test('the lateness of a booking tomorrow does not depend on today\'s weather', () => {
  const draft = `{ plate: 'GG-104-ST', start: ${dayAt(1, 10)} }`;
  setConditions('snow', true);
  const a = app.run(`arrivalP(${draft})`);
  setConditions('sunny', false);
  const b = app.run(`arrivalP(${draft})`);
  assert.deepEqual(a, b);
});

test('the lateness of a booking today does follow the conditions', () => {
  const draft = `{ plate: 'GG-104-ST', start: ${dayAt(0, 10)} }`;
  setConditions('sunny', false);
  const calm = app.run(`arrivalP(${draft})`);
  setConditions('snow', false);
  const snow = app.run(`arrivalP(${draft})`);
  assert.ok(snow.late > calm.late);
  setConditions('sunny', false);
});

test('arrivalBySlot gives the arrival chances for every time of day under given conditions', () => {
  const rows = app.run(`arrivalBySlot('rain', false)`);
  assert.deepEqual(rows.map(r => r.slot), ['morning', 'midday', 'evening']);
  for (const r of rows) {
    const { ontime, late, noshow } = r.p;
    assert.ok(Math.abs(ontime + late + noshow - 1) < 1e-9);
  }
  const sun = app.run(`arrivalBySlot('sunny', false)`);
  rows.forEach((r, i) => assert.ok(r.p.late > sun[i].p.late, 'rain makes every slot later than sun'));
  const exam = app.run(`arrivalBySlot('rain', true)`);
  rows.forEach((r, i) => assert.ok(exam[i].p.late < r.p.late, 'exam day makes drivers more punctual'));
});

test('the ML training data contains exam days, and the model can tell them apart', () => {
  assert.ok(app.run(`ML.rows.some(r => r.exam)`));
  assert.ok(app.run(`ML.rows.some(r => !r.exam)`));
});

test('the model still beats the naive baseline with the exam feature', () => {
  app.exec('mlEvaluate()');
  assert.ok(app.run('ML.mae') < app.run('ML.base'));
});

test('the simulated traffic follows the exam day as well', () => {
  setConditions('sunny', false);
  const calm = app.run(`synthMean(2, 12, false, false)`);
  assert.ok(app.run(`synthMean(2, 12, false, true)`) > calm);
});
