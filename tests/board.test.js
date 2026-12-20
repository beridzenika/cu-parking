/* The control-room board (js/core/board.js, pure): who is inside and for how long, who has not come yet,
   who is overdue. The admin screen only draws what this returns. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Board = require('../js/core/board.js');

const MIN = 6e4, HOUR = 36e5;
const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const hold = () => 15;

const res = (id, plate, startMin, hours, status = 'booked', x = {}) =>
  ({ id, plate, spot: 'C' + id, status, start: NOW + startMin * MIN, end: NOW + startMin * MIN + hours * HOUR, ...x });
const stay = (id, plate, spot, minutesAgo, resId = null) =>
  ({ id, plate, spot, entry: NOW - minutesAgo * MIN, resId });

function build(reservations, sessions) {
  return Board.build({ reservations, sessions, nowMs: NOW, holdMinOf: hold });
}

test('a car inside is "ok", "ending" in its last 15 minutes, or "over" after its time; a walk-in has no deadline', () => {
  const reservations = [
    res(1, 'AA', -60, 3, 'arrived'),        // ends in 2 h
    res(2, 'BB', -105, 2, 'arrived'),       // ends in 15 min
    res(3, 'CC', -150, 2, 'arrived'),       // ended 30 min ago
  ];
  const sessions = [stay(1, 'AA', 'C1', 60, 1), stay(2, 'BB', 'C2', 105, 2), stay(3, 'CC', 'C3', 150, 3), stay(4, 'DD', 'C4', 300)];
  const b = build(reservations, sessions);
  const by = plate => b.inside.find(x => x.session.plate === plate);
  assert.equal(by('AA').state, 'ok');
  assert.equal(by('BB').state, 'ending');
  assert.equal(by('CC').state, 'over');
  assert.equal(Math.round(by('CC').overMs / MIN), 30);
  assert.equal(by('DD').state, 'walkin');
  assert.equal(by('DD').leftMs, null);
});

test('inside is sorted with the overdue first (longest first), then the ones ending soonest, walk-ins last', () => {
  const reservations = [res(1, 'AA', -60, 3, 'arrived'), res(2, 'BB', -105, 2, 'arrived'), res(3, 'CC', -150, 2, 'arrived')];
  const sessions = [stay(4, 'DD', 'C4', 300), stay(1, 'AA', 'C1', 60, 1), stay(2, 'BB', 'C2', 105, 2), stay(3, 'CC', 'C3', 150, 3)];
  assert.deepEqual(build(reservations, sessions).inside.map(x => x.session.plate), ['CC', 'BB', 'AA', 'DD']);
});

test('cars that already left are not inside', () => {
  const b = build([], [{ ...stay(1, 'AA', 'C1', 60), exit: NOW - MIN }]);
  assert.equal(b.inside.length, 0);
});

test('a booking that has not started is "upcoming", within 30 minutes "soon", and after its start "late"', () => {
  const reservations = [res(1, 'AA', 90, 2), res(2, 'BB', 20, 2), res(3, 'CC', -7, 2)];
  const b = build(reservations, []);
  assert.deepEqual(b.expected.map(x => [x.res.plate, x.state]), [['CC', 'late'], ['BB', 'soon'], ['AA', 'upcoming']]);
  assert.equal(b.expected[0].minutes, -7);
  assert.equal(b.expected[0].holdUntil, NOW - 7 * MIN + 15 * MIN);
});

test('arrived, cancelled, finished or fully past bookings are not "expected"', () => {
  const reservations = [
    res(1, 'AA', 30, 1, 'arrived'), res(2, 'BB', 30, 1, 'cancelled'), res(3, 'CC', 30, 1, 'completed'),
    res(4, 'DD', -180, 1, 'booked'),   // ended an hour ago and never released: not something to wait for
  ];
  assert.equal(build(reservations, []).expected.length, 0);
});

test('no-shows are listed for today only', () => {
  const reservations = [res(1, 'AA', -60, 1, 'noshow'), res(2, 'BB', -26 * 60, 1, 'noshow')];
  assert.deepEqual(build(reservations, []).noshows.map(r => r.plate), ['AA']);
});

test('the counts add up what the tables show', () => {
  const reservations = [res(1, 'AA', -60, 3, 'arrived'), res(2, 'CC', -150, 2, 'arrived'), res(3, 'BB', -7, 1), res(4, 'EE', 120, 1), res(5, 'FF', -60, 1, 'noshow')];
  const sessions = [stay(1, 'AA', 'C1', 60, 1), stay(3, 'CC', 'C3', 150, 2)];
  assert.deepEqual(build(reservations, sessions).counts, { inside: 2, over: 1, ending: 0, expected: 2, late: 1, noshows: 1 });
});

test('a damaged or empty list never crashes the board', () => {
  assert.doesNotThrow(() => build([], []));
  assert.doesNotThrow(() => Board.build({ reservations: undefined, sessions: undefined, nowMs: NOW, holdMinOf: hold }));
});
