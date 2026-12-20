/* Parking operations: booking, entry/exit, no-shows and overstay re-allocation (js/core/operations.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const MIN = 6e4, HOUR = 36e5;

/* A fresh empty lot at the fake time, plus small helpers to keep each test short. */
function setup() {
  const app = loadApp();
  app.blank();
  const draft = (over = {}) => ({
    plate: 'GG-104-ST', name: 'Nino', role: 'student', needs: 'none',
    start: app.clock.ms + 10 * MIN, end: app.clock.ms + 10 * MIN + 2 * HOUR, ...over,
  });
  const reserve = (d, spot) => app.run(`reserve(${JSON.stringify(d)}${spot ? `, '${spot}'` : ''})`);
  return { app, draft, reserve };
}

/* ---------- reserve ---------- */

test('reserve books the best free bay of an allowed type and logs it', () => {
  const { app, draft, reserve } = setup();
  const out = reserve(draft());
  assert.equal(out.ok, true);
  assert.equal(app.run(`SP['${out.res.spot}'].type`), 'reg');
  assert.equal(app.run('S.res.length'), 1);
  assert.equal(app.run(`S.ev[0].k`), 'res');
});

test('reserve refuses a start in the past, bad lengths and a bad plate (it validates by itself)', () => {
  const { app, draft, reserve } = setup();
  assert.deepEqual(reserve(draft({ start: app.clock.ms - 10 * MIN, end: app.clock.ms + HOUR })),
    { ok: false, reason: 'past' });
  assert.equal(reserve(draft({ end: app.clock.ms + 10 * MIN + 10 * MIN })).reason, 'too_short');
  assert.equal(reserve(draft({ end: app.clock.ms + 14 * HOUR })).reason, 'too_long');
  assert.equal(reserve(draft({ start: app.clock.ms + 9 * 24 * HOUR, end: app.clock.ms + 9 * 24 * HOUR + HOUR })).reason, 'too_far');
  assert.equal(reserve(draft({ plate: null })).reason, 'bad_plate');
  assert.equal(app.run('S.res.length'), 0, 'nothing was stored');
});

test('one car cannot hold two overlapping bookings, but back-to-back is fine', () => {
  const { app, draft, reserve } = setup();
  assert.equal(reserve(draft()).ok, true);
  assert.equal(reserve(draft({ start: app.clock.ms + 60 * MIN })).reason, 'conflict');
  assert.equal(reserve(draft({ start: app.clock.ms + 10 * MIN + 2 * HOUR, end: app.clock.ms + 10 * MIN + 3 * HOUR })).ok, true);
});

test('two different cars never end up on one bay at overlapping times', () => {
  const { app, draft, reserve } = setup();
  const a = reserve(draft());
  const b = reserve(draft({ plate: 'LK-552-MM' }));
  assert.equal(b.ok, true);
  assert.notEqual(a.res.spot, b.res.spot);
  // Asking for the taken bay by name is refused.
  assert.equal(reserve(draft({ plate: 'RS-273-NL' }), a.res.spot).reason, 'taken');
});

test('a bay the person is not allowed to use is refused with reason "type"', () => {
  const { draft, reserve } = setup();
  assert.equal(reserve(draft(), 'C13').reason, 'type');        // VIP bay, student
  assert.equal(reserve(draft(), 'A1').reason, 'type');         // accessible bay, no permit
  assert.equal(reserve(draft(), 'Z99').reason, 'taken');       // not a bay at all
});

test('needs come from the car record: a permit car may take the accessible bay', () => {
  const { draft, reserve } = setup();
  const out = reserve(draft({ plate: 'DP-318-AA', needs: 'dis' }), 'A1');
  assert.equal(out.ok, true);
});

test('reserve says "none" when no allowed bay is free', () => {
  const { app, draft, reserve } = setup();
  app.exec(`for (const sp of SPOTS) S.ses.push({ id: S.seq++, plate: 'ZZ-' + (100 + SPOTS.indexOf(sp)) + '-AA', spot: sp.id, entry: now() - 1000 })`);
  assert.equal(reserve(draft({ start: app.clock.ms + MIN })).reason, 'none');
});

test('a person holds at most five upcoming bookings', () => {
  const { app, draft, reserve } = setup();
  const owner = app.run(`DIRECTORY[0].email`);
  for (let i = 0; i < 5; i++) {
    const start = app.clock.ms + (i * 3 + 1) * HOUR;
    assert.equal(reserve(draft({ owner, start, end: start + HOUR })).ok, true, 'booking ' + i);
  }
  const start = app.clock.ms + 30 * HOUR;
  assert.equal(reserve(draft({ owner, start, end: start + HOUR })).reason, 'limit');
});

/* ---------- entry and exit ---------- */

test('doEntry rejects a malformed plate and admits a known car to an allowed bay', () => {
  const { app } = setup();
  assert.deepEqual(app.run(`doEntry('!!', 1)`).err, 'bad_plate');
  const out = app.run(`(() => { const o = doEntry('GG-104-ST', 1); return { d: o.f.decision, spot: o.spot }; })()`);
  assert.equal(out.d, 'admit');
  assert.equal(app.run(`SP['${out.spot}'].type`), 'reg');
  assert.equal(app.run('S.ses.length'), 1);
});

test('a car already inside is denied a second entry', () => {
  const { app } = setup();
  app.exec(`doEntry('GG-104-ST', 1)`);
  assert.equal(app.run(`doEntry('GG-104-ST', 1).f.decision`), 'deny');
  assert.equal(app.run('S.ses.length'), 1);
});

test('arriving with a booking uses the booked bay and marks it arrived', () => {
  const { app, draft, reserve } = setup();
  const booked = reserve(draft({ start: app.clock.ms + MIN }));
  const out = app.run(`(() => { const o = doEntry('GG-104-ST', 1); return { spot: o.spot, status: S.res[0].status }; })()`);
  assert.equal(out.spot, booked.res.spot);
  assert.equal(out.status, 'arrived');
});

test('exit: unknown car has no quote; paying closes the stay and completes the booking', () => {
  const { app, draft, reserve } = setup();
  assert.equal(app.run(`exitQuote('GG-104-ST').err`), 'not_inside');
  assert.equal(app.run(`exitQuote('!!').err`), 'bad_plate');
  reserve(draft({ start: app.clock.ms + MIN }));
  app.exec(`doEntry('GG-104-ST', 1)`);
  app.clock.ms += 3 * HOUR;
  app.exec(`doExit(exitQuote('GG-104-ST'), 'card')`);
  const s = app.run('S.ses[0]');
  assert.equal(s.paid, true);
  assert.ok(s.fee > 0);
  assert.equal(app.run('S.res[0].status'), 'completed');
});

/* ---------- no-shows and overstays ---------- */

test('a booking becomes a no-show after its hold time and comes back when the clock goes back', () => {
  const { app, draft, reserve } = setup();
  reserve(draft({ start: app.clock.ms + MIN }));
  const hold = app.run('holdMin(S.res[0])');
  assert.ok(hold >= 10 && hold <= 30);
  app.clock.ms += (hold + 5) * MIN;
  app.exec('tick()');
  assert.equal(app.run('S.res[0].status'), 'noshow');
  assert.equal(app.run(`S.ev.filter(e => e.k === 'noshow').length`), 1);
  app.exec('tick()');
  assert.equal(app.run(`S.ev.filter(e => e.k === 'noshow').length`), 1, 'logged once, not on every tick');
  app.clock.ms -= HOUR;
  app.exec('tick()');
  assert.equal(app.run('S.res[0].status'), 'booked');
});

test('overstay: the next booking on an occupied bay is moved to another free bay and its owner is told', () => {
  const { app, draft, reserve } = setup();
  const first = reserve(draft({ plate: 'LK-552-MM', start: app.clock.ms + MIN, end: app.clock.ms + HOUR }));
  app.exec(`doEntry('LK-552-MM', 1)`);
  // The next driver books the same bay right after the first one is due to leave.
  const bay = first.res.spot;
  app.exec(`S.res.push({ id: S.seq++, plate: 'RS-273-NL', name: 'T', role: 'staff', needs: 'none', status: 'booked',
    spot: '${bay}', start: ${app.clock.ms + 2 * HOUR}, end: ${app.clock.ms + 3 * HOUR}, created: now() })`);
  app.clock.ms += 2 * HOUR - 5 * MIN;           // first car is 1 h overdue, next booking starts in 5 min
  app.exec('tick()');
  const moved = app.run(`S.res.find(r => r.plate === 'RS-273-NL')`);
  assert.notEqual(moved.spot, bay);
  assert.equal(moved.moved.from, bay);
  assert.equal(app.run(`S.notices.filter(n => n.kind === 'moved').length`), 1);
});

test('notices are capped so the saved state cannot grow without limit', () => {
  const { app } = setup();
  app.exec(`for (let i = 0; i < 100; i++) notify({ id: 1 }, 'moved', {})`);
  assert.ok(app.run('S.notices.length') <= 30);
});

/* ---------- a user cannot book more than their own record allows ---------- */

/* People in js/auth/directory.js: Nino (student, GG-104-ST), Levan (student, DP-318-AA with a disability permit). */
const NINO = 'nino.beridze@cu.edu.ge';

test('a user cannot claim a special need: the accessible bay is refused for a car without a permit', () => {
  const { draft, reserve } = setup();
  const out = reserve(draft({ owner: NINO, needs: 'dis' }), 'A1');
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'type');
});

test('a user cannot claim an electric car either, nor choose a higher role than their own', () => {
  const { draft, reserve } = setup();
  assert.equal(reserve(draft({ owner: NINO, needs: 'ev' }), 'B1').reason, 'type');
  assert.equal(reserve(draft({ owner: NINO, role: 'vip' }), 'C13').reason, 'type');
});

test('what the car record says is what counts: Levan\'s permit car may take the accessible bay', () => {
  const { app, draft, reserve } = setup();
  const out = reserve(draft({ owner: 'levan.gelashvili@cu.edu.ge', plate: 'DP-318-AA', needs: 'none' }), 'A1');
  assert.equal(out.ok, true);
  assert.equal(out.res.needs, 'dis');
  assert.equal(app.run('S.res[0].role'), 'student');
});

test('an administrator may book for any car and set its needs (they are not a user claiming something)', () => {
  const { draft, reserve } = setup();
  assert.equal(reserve(draft({ needs: 'dis' }), 'A1').ok, true);
});

test('a user cannot book a car registered to somebody else, and an unknown owner is refused', () => {
  const { draft, reserve } = setup();
  assert.equal(reserve(draft({ owner: NINO, plate: 'DP-318-AA' })).reason, 'plate_taken');
  assert.equal(reserve(draft({ owner: 'nobody@example.com' })).reason, 'bad_owner');
});

test('a user may book a car that belongs to nobody (a guest\'s car)', () => {
  const { draft, reserve } = setup();
  assert.equal(reserve(draft({ owner: NINO, plate: 'AB-123-CD' })).ok, true);
});

/* ---------- foreign and custom plates ---------- */

test('a foreign plate can enter, as a guest, and is stored in its plain form', () => {
  const { app } = setup();
  const out = app.run(`(() => { const o = doEntry('abc-1234', 1); return { d: o.f.decision, p: o.plate }; })()`);
  assert.equal(out.d, 'admit');
  assert.equal(out.p, 'ABC1234');
  assert.equal(app.run(`activeSes('ABC1234') != null`), true);
  assert.equal(app.run(`exitQuote('ABC 1234').err`), undefined, 'typed another way, it is the same car');
});

test('a foreign plate can be booked', () => {
  const { app, draft, reserve } = setup();
  assert.equal(reserve(draft({ plate: 'ABC1234' })).ok, true);
});

test('plateNeedsConfirm: ask "are you sure?" only for an unfamiliar plate that is not AB-123-CD', () => {
  const { app, draft, reserve } = setup();
  const ask = plate => app.run(`plateNeedsConfirm(${JSON.stringify(plate)})`);
  assert.equal(ask('AB-123-CD'), false, 'usual format');
  assert.equal(ask('GG-104-ST'), false, 'registered car');
  assert.equal(ask('abc 1234'), true, 'foreign plate nobody knows');
  assert.equal(ask('!!'), false, 'not a plate at all: refused elsewhere, not asked about');
  reserve(draft({ plate: 'ABC1234' }));
  assert.equal(ask('ABC-1234'), false, 'it already has a booking, so it was confirmed once');
});

/* ---------- a booking released as a no-show, then the car turns up ---------- */
test('a car that arrives after its booking was released is a walk-in, and the gate says why', () => {
  const { app, draft, reserve } = setup();
  const booked = reserve(draft({ start: app.clock.ms, end: app.clock.ms + 2 * HOUR }));
  assert.equal(booked.ok, true);
  app.clock.ms += 45 * MIN;                                    // longer than the longest hold time
  app.exec('tick()');
  assert.equal(app.run('S.res[0].status'), 'noshow');
  const out = app.run(`doEntry('GG-104-ST', 1)`);
  assert.equal(out.f.decision, 'admit');
  assert.equal(out.res, null, 'the released booking is not used');
  assert.equal(out.released.id, booked.res.id, 'but the gate is told it existed');
});

test('a car with a live booking has no "released" note', () => {
  const { app, draft, reserve } = setup();
  reserve(draft());
  assert.equal(app.run(`doEntry('GG-104-ST', 1)`).released, null);
});

/* ---------- reserve: what a caller can and cannot decide ---------- */

test('reserve stores the plate in its normal form, so "gg-104-st" and "GG-104-ST" are one car', () => {
  const { app, draft, reserve } = setup();
  const first = reserve(draft({ plate: 'gg 104 st' }));
  assert.equal(first.res.plate, 'GG-104-ST');
  const clash = reserve(draft({ plate: 'GG-104-ST', start: app.clock.ms + 30 * MIN, end: app.clock.ms + 3 * HOUR }));
  assert.deepEqual(clash, { ok: false, reason: 'conflict' }, 'the same car cannot hold two overlapping bookings');
});

test('reserve refuses text that is not a plate', () => {
  const { app, draft, reserve } = setup();
  assert.equal(reserve(draft({ plate: '<b>x</b>' })).reason, 'bad_plate');
  assert.equal(app.run('S.res.length'), 0);
});

test('reserve decides id, status and creation time itself: the caller cannot set them', () => {
  const { app, draft, reserve } = setup();
  const out = reserve(draft({ id: 999, status: 'completed', created: 1 }));
  assert.equal(out.res.status, 'booked');
  assert.notEqual(out.res.id, 999);
  assert.equal(out.res.created, app.clock.ms);
});

test('reserve refuses an unknown role or need instead of storing it', () => {
  const { app, draft, reserve } = setup();
  assert.equal(reserve(draft({ role: '<b>x' })).reason, 'bad_driver');
  assert.equal(reserve(draft({ needs: 'zzz' })).reason, 'bad_driver');
  assert.equal(app.run('S.res.length'), 0);
});
