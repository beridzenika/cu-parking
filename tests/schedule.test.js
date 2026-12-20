'use strict';
/* Scheduling rules: overlaps, one-car-one-place, overstay re-allocation, the map at a chosen time,
   and the limits of the simulated clock. Pure functions (no DOM, no app state), so they run in Node. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Sch = require('../js/core/schedule.js');
const Booking = require('../js/core/booking.js');

const MIN = 6e4, HOUR = 36e5;
const at = (h, m = 0) => new Date(2026, 11, 18, h, m).getTime();   // local time, so tests pass in any time zone
const NOW = at(15, 0);

const res = (o = {}) => ({ id: 1, plate: 'GG-104-ST', spot: 'B3', status: 'booked', start: at(16), end: at(18), ...o });
const ses = (o = {}) => ({ id: 50, plate: 'XX-111-XX', spot: 'B3', entry: at(13), ...o });   // exit missing = still inside

/* ---------- overlaps ---------- */
test('overlaps: intersecting windows overlap, separate ones do not', () => {
  assert.equal(Sch.overlaps({ start: at(10), end: at(12) }, { start: at(11), end: at(13) }), true);
  assert.equal(Sch.overlaps({ start: at(10), end: at(12) }, { start: at(13), end: at(14) }), false);
});
test('overlaps: back-to-back windows are fine without a buffer, and clash with one', () => {
  const a = { start: at(10), end: at(12) }, b = { start: at(12), end: at(14) };
  assert.equal(Sch.overlaps(a, b), false);
  assert.equal(Sch.overlaps(a, b, 30 * MIN), true);
  assert.equal(Sch.overlaps(b, a, 30 * MIN), true, 'symmetric');
});
test('the bay buffer is 30 minutes', () => assert.equal(Sch.BUFFER, 30 * MIN));

/* ---------- one car, one place at a time ---------- */
test('conflictFor finds an overlapping booking of the same car, on any bay', () => {
  const list = [res({ id: 1, spot: 'B3', start: at(16), end: at(18) })];
  assert.equal(Sch.conflictFor(list, { plate: 'GG-104-ST', start: at(17), end: at(19) }).id, 1);
  assert.equal(Sch.conflictFor(list, { plate: 'GG-104-ST', start: at(15), end: at(16, 30) }).id, 1);
});
test('conflictFor ignores other cars, back-to-back stays and finished bookings', () => {
  const list = [res()];
  assert.equal(Sch.conflictFor(list, { plate: 'DP-318-AA', start: at(17), end: at(19) }), undefined);
  assert.equal(Sch.conflictFor(list, { plate: 'GG-104-ST', start: at(18), end: at(19) }), undefined);
  for (const status of ['cancelled', 'noshow', 'completed'])
    assert.equal(Sch.conflictFor([res({ status })], { plate: 'GG-104-ST', start: at(17), end: at(19) }), undefined, status);
});
test('conflictFor counts a car that already arrived, and can skip one booking (for edits)', () => {
  assert.equal(Sch.conflictFor([res({ status: 'arrived' })], { plate: 'GG-104-ST', start: at(17), end: at(19) }).status, 'arrived');
  assert.equal(Sch.conflictFor([res({ id: 7 })], { plate: 'GG-104-ST', start: at(17), end: at(19) }, 7), undefined);
});
test('carInsideBlocks: a car already parked cannot book a stay starting within 30 minutes', () => {
  const inside = [ses({ plate: 'GG-104-ST' })];
  assert.equal(Sch.carInsideBlocks(inside, { plate: 'GG-104-ST', start: NOW }, NOW), true);
  assert.equal(Sch.carInsideBlocks(inside, { plate: 'GG-104-ST', start: NOW + 29 * MIN }, NOW), true);
  assert.equal(Sch.carInsideBlocks(inside, { plate: 'GG-104-ST', start: NOW + 30 * MIN }, NOW), false);
  assert.equal(Sch.carInsideBlocks(inside, { plate: 'DP-318-AA', start: NOW }, NOW), false);
  assert.equal(Sch.carInsideBlocks([ses({ plate: 'GG-104-ST', exit: at(14) })], { plate: 'GG-104-ST', start: NOW }, NOW), false);
});
test('limitReached: five upcoming bookings is the maximum; old and cancelled ones do not count', () => {
  const upcoming = n => Array.from({ length: n }, (_, i) => res({ id: i + 1, start: at(16) + i * 4 * HOUR, end: at(18) + i * 4 * HOUR }));
  assert.equal(Sch.MAX_ACTIVE, 5);
  assert.equal(Sch.limitReached(upcoming(4), NOW), false);
  assert.equal(Sch.limitReached(upcoming(5), NOW), true);
  const noise = [res({ id: 90, status: 'cancelled' }), res({ id: 91, status: 'completed' }), res({ id: 92, start: at(8), end: at(10) })];
  assert.equal(Sch.limitReached([...upcoming(4), ...noise], NOW), false);
});

/* ---------- overstay: the next driver still gets a bay ---------- */
test('blockedBookings: a booking about to start on a bay another car still occupies is blocked', () => {
  const soon = res({ start: NOW + 10 * MIN, end: NOW + 3 * HOUR });
  const out = Sch.blockedBookings([soon], [ses()], NOW);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].res.id, out[0].session.id], [1, 50]);
});
test('blockedBookings: not blocked when it is the same car, far away in time, or the other car left', () => {
  const soon = res({ start: NOW + 10 * MIN, end: NOW + 3 * HOUR });
  assert.equal(Sch.blockedBookings([soon], [ses({ plate: 'GG-104-ST' })], NOW).length, 0, 'own car');
  assert.equal(Sch.blockedBookings([res({ start: NOW + 20 * MIN })], [ses()], NOW).length, 0, 'beyond the 15 min lead');
  assert.equal(Sch.blockedBookings([soon], [ses({ exit: NOW - MIN })], NOW).length, 0, 'car left');
  assert.equal(Sch.blockedBookings([soon], [ses({ spot: 'C1' })], NOW).length, 0, 'other bay');
  for (const status of ['arrived', 'cancelled', 'noshow', 'completed'])
    assert.equal(Sch.blockedBookings([{ ...soon, status }], [ses()], NOW).length, 0, status);
});
test('blockedBookings: a booking that already started and is still blocked is reported', () => {
  assert.equal(Sch.blockedBookings([res({ start: NOW - 5 * MIN, end: NOW + HOUR })], [ses()], NOW).length, 1);
});
test('overstayers: cars still inside after their booked time, with how late they are', () => {
  const booking = res({ id: 3, status: 'arrived', plate: 'XX-111-XX', start: at(12), end: at(14) });
  const out = Sch.overstayers([booking], [ses({ resId: 3 })], NOW);
  assert.equal(out.length, 1);
  assert.equal(out[0].overMs, HOUR);
});
test('overstayers: ignores cars within time, walk-ins without a booking, and cars that left', () => {
  const live = res({ id: 3, status: 'arrived', plate: 'XX-111-XX', start: at(14), end: at(16) });
  assert.equal(Sch.overstayers([live], [ses({ resId: 3 })], NOW).length, 0);
  assert.equal(Sch.overstayers([], [ses()], NOW).length, 0);
  const over = res({ id: 3, status: 'arrived', plate: 'XX-111-XX', start: at(10), end: at(12) });
  assert.equal(Sch.overstayers([over], [ses({ resId: 3, exit: at(14) })], NOW).length, 0);
});

/* ---------- automatic no-shows can be undone when the clock goes back ---------- */
test('noShowDue: a booking is a no-show only after start + hold', () => {
  const r = res({ start: at(14) });
  assert.equal(Sch.noShowDue(r, at(14, 20), 20), false);
  assert.equal(Sch.noShowDue(r, at(14, 21), 20), true);
  assert.equal(Sch.noShowDue({ ...r, status: 'arrived' }, at(16), 20), false);
});
test('noShowUndo: only automatic no-shows come back, and only when the clock is before the deadline', () => {
  const auto = res({ status: 'noshow', auto: true, start: at(14) });
  assert.equal(Sch.noShowUndo(auto, at(14, 10), 20), true);
  assert.equal(Sch.noShowUndo(auto, at(14, 21), 20), false);
  assert.equal(Sch.noShowUndo({ ...auto, auto: false }, at(14, 10), 20), false, 'manual / seeded no-shows stay');
  assert.equal(Sch.noShowUndo({ ...auto, status: 'cancelled' }, at(14, 10), 20), false);
});

/* ---------- the map at a chosen time ---------- */
test('statusAt "now" shows who is on the bay, else a booking window, else free', () => {
  assert.equal(Sch.statusAt('B3', NOW, NOW, [], [ses()]).st, 'o');
  assert.equal(Sch.statusAt('B3', NOW, NOW, [res({ start: NOW + 10 * MIN, end: NOW + 2 * HOUR })], []).st, 'r');
  assert.equal(Sch.statusAt('B3', NOW, NOW, [res({ start: NOW + 3 * HOUR, end: NOW + 4 * HOUR })], []).st, 'f');
});
test('statusAt in the future: bookings reserve the bay, and the 30-minute lead counts', () => {
  const r = [res({ start: at(18), end: at(20) })];
  assert.equal(Sch.statusAt('B3', at(17, 29), NOW, r, []).st, 'f');
  assert.equal(Sch.statusAt('B3', at(17, 30), NOW, r, []).st, 'r');
  assert.equal(Sch.statusAt('B3', at(20), NOW, r, []).st, 'r');
  assert.equal(Sch.statusAt('B3', at(20, 1), NOW, r, []).st, 'f');
  assert.equal(Sch.statusAt('B3', at(19), NOW, r, []).r.id, 1, 'carries the booking for tooltips');
});
test('statusAt in the future: a parked car leaves at its booked end, or after 2 h if it walked in', () => {
  const booked = res({ id: 3, status: 'arrived', plate: 'XX-111-XX', start: at(14), end: at(17) });
  assert.equal(Sch.statusAt('B3', at(16), NOW, [booked], [ses({ resId: 3 })]).st, 'o');
  assert.equal(Sch.statusAt('B3', at(17, 1), NOW, [booked], [ses({ resId: 3 })]).st, 'f');
  assert.equal(Sch.statusAt('B3', at(14, 59), NOW, [], [ses({ entry: at(13) })]).st, 'o');   // walk-in, in at 13:00
  assert.equal(Sch.statusAt('B3', at(15, 1), NOW, [], [ses({ entry: at(13) })]).st, 'f');   // gone by 15:00
});
test('statusAt: an overstaying car is assumed to leave soon, not to block the bay forever', () => {
  const over = res({ id: 3, status: 'arrived', plate: 'XX-111-XX', start: at(10), end: at(12) });
  assert.equal(Sch.statusAt('B3', NOW, NOW, [over], [ses({ resId: 3 })]).st, 'o');
  assert.equal(Sch.statusAt('B3', at(18), NOW, [over], [ses({ resId: 3 })]).st, 'f');
});
test('statusAt ignores cancelled and no-show bookings', () => {
  for (const status of ['cancelled', 'noshow', 'completed'])
    assert.equal(Sch.statusAt('B3', at(17), NOW, [res({ status })], []).st, 'f', status);
});

/* ---------- the simulated clock can move forward and back, never before real time ---------- */
test('shiftOffset moves the simulated clock but never before real time', () => {
  assert.equal(Sch.shiftOffset(0, 15 * MIN), 15 * MIN);
  assert.equal(Sch.shiftOffset(HOUR, -15 * MIN), 45 * MIN);
  assert.equal(Sch.shiftOffset(10 * MIN, -HOUR), 0, 'clamped at real time');
  assert.equal(Sch.shiftOffset(0, -MIN), 0);
});
test('shiftOffset ignores nonsense', () => {
  for (const bad of [NaN, Infinity, '5', null, undefined]) assert.equal(Sch.shiftOffset(HOUR, bad), HOUR);
  for (const bad of [NaN, -5, undefined, null]) assert.equal(Sch.shiftOffset(bad, 15 * MIN), 15 * MIN);
});
test('offsetForTarget: the offset that makes the clock read the target, never negative', () => {
  assert.equal(Sch.offsetForTarget(NOW + 3 * HOUR, NOW), 3 * HOUR);
  assert.equal(Sch.offsetForTarget(NOW - HOUR, NOW), 0);
  assert.equal(Sch.offsetForTarget(NaN, NOW), 0);
});

/* ---------- special needs come from the car, not from a form field ---------- */
test('needsFor: derived from the vehicle record; a permit wins over EV', () => {
  assert.equal(Booking.needsFor({ permit: true }), 'dis');
  assert.equal(Booking.needsFor({ ev: true }), 'ev');
  assert.equal(Booking.needsFor({ permit: true, ev: true }), 'dis');
  for (const v of [{}, null, undefined, { permit: false, ev: false }]) assert.equal(Booking.needsFor(v), 'none');
});

/* ---------- translations and page wiring ---------- */
test('both languages have the same keys, including the new strings', () => {
  const vm = require('node:vm');
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/i18n/translations.js'), 'utf8') + ';this.L=L;', ctx);
  const en = Object.keys(ctx.L.en), ka = Object.keys(ctx.L.ka);
  assert.deepEqual(en.filter(k => !ka.includes(k)), []);
  assert.deepEqual(ka.filter(k => !en.includes(k)), []);
  assert.ok(en.filter(k => k.startsWith('tt_')).length >= 8, 'time-travel strings');
  assert.ok(en.filter(k => k.startsWith('pk_')).length >= 8, 'spot-picking strings');
});
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('the header clock is read-only; the admin time controls are a panel on the Administration page', () => {
  assert.doesNotMatch(html, /id="clockBtn"/);
  const dash = html.slice(html.indexOf('id="v-dashboard"'), html.indexOf('id="v-lot"'));
  const admin = html.slice(html.indexOf('id="v-admin"'));
  assert.doesNotMatch(dash, /id="timebar"/, 'the clock is not on the dashboard any more');
  for (const id of ['timebar', 'ttIn', 'ttTime', 'ttState']) assert.match(admin, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(html, /data-ttopen/);
  assert.match(html.slice(html.indexOf('id="v-lot"'), html.indexOf('id="v-reservations"')), /data-viewatbar/);
  assert.match(html.slice(html.indexOf('id="v-dashboard"'), html.indexOf('id="v-lot"')), /data-viewatbar/);
});
test('schedule.js loads before the app code that uses it', () => {
  const pos = s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(pos('js/core/schedule.js') < pos('js/ai/knowledge.js'));
  assert.ok(pos('js/views/timetravel.js') < pos('js/app.js'));
});
test('the booking dialog draws a clickable map', () => {
  assert.match(src('js/views/booking.js'), /bkMap/);
  assert.match(src('js/ui/map.js'), /data-pick/);
});
