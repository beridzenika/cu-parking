'use strict';
/* Booking rules: no starts in the past, sensible lengths, start/duration shortcuts, and what a booking costs
   or has cost. Pure functions (no DOM, no app state), so they run in Node. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const B = require('../js/core/booking.js');

const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
/* Local-time helper so the tests behave the same in any time zone. */
const at = (h, m = 0, s = 0, dayOffset = 0) => new Date(2026, 11, 18 + dayOffset, h, m, s).getTime();
const PLATE = 'GG-104-ST';
const NOW = at(15, 33, 40);                                     // 15:33:40, a few seconds into the minute
const draft = (start, hours = 2) => ({ plate: PLATE, start, end: start + hours * HOUR });

/* ---------- minutes ---------- */
test('floorMinute drops the seconds', () => {
  assert.equal(B.floorMinute(NOW), at(15, 33));
  assert.equal(B.floorMinute(at(15, 33)), at(15, 33));
});
test('earliestStart is the current minute', () => assert.equal(B.earliestStart(NOW), at(15, 33)));
test('timeValue formats HH:MM for the time input, with leading zeros', () => {
  assert.equal(B.timeValue(at(6, 5)), '06:05');
  assert.equal(B.timeValue(at(15, 33, 59)), '15:33');
});

/* ---------- no booking in the past ---------- */
test('a start at the current minute is allowed', () => assert.equal(B.validate(draft(at(15, 33)), NOW).ok, true));
test('a start one minute earlier is refused, and it says what the earliest time is', () => {
  const r = B.validate(draft(at(15, 32)), NOW);
  assert.deepEqual([r.ok, r.reason, r.earliest], [false, 'past', at(15, 33)]);
});
test('the reported bug: 06:00 today at 15:33 is refused', () => assert.equal(B.validate(draft(at(6, 0)), NOW).reason, 'past'));
test('there is no grace period for the past (it used to be 10 minutes)', () => {
  for (const back of [1, 5, 9, 10, 11, 60, 600]) assert.equal(B.validate(draft(NOW - back * MIN), NOW).reason, 'past', back + ' min back');
});
test('later today and any time tomorrow are fine', () => {
  assert.equal(B.validate(draft(at(16, 0)), NOW).ok, true);
  assert.equal(B.validate(draft(at(6, 0, 0, 1)), NOW).ok, true);
});

/* ---------- other limits ---------- */
test('a missing or empty plate is refused', () => {
  for (const plate of [undefined, null, '', 0]) assert.equal(B.validate({ ...draft(at(16)), plate }, NOW).reason, 'bad_plate');
});
test('end must come after start', () => {
  assert.equal(B.validate({ plate: PLATE, start: at(16), end: at(16) }, NOW).reason, 'bad_range');
  assert.equal(B.validate({ plate: PLATE, start: at(16), end: at(15) }, NOW).reason, 'bad_range');
});
test('non-numeric, NaN and infinite times are refused without throwing', () => {
  for (const bad of [NaN, Infinity, '16:00', null, undefined, {}]) {
    assert.equal(B.validate({ plate: PLATE, start: bad, end: at(18) }, NOW).ok, false);
    assert.equal(B.validate({ plate: PLATE, start: at(16), end: bad }, NOW).ok, false);
  }
});
test('stays shorter than 30 minutes or longer than 12 hours are refused; the limits themselves are fine', () => {
  assert.equal(B.validate({ plate: PLATE, start: at(16), end: at(16) + 29 * MIN }, NOW).reason, 'too_short');
  assert.equal(B.validate({ plate: PLATE, start: at(16), end: at(16) + 30 * MIN }, NOW).ok, true);
  assert.equal(B.validate(draft(at(16), 12), NOW).ok, true);
  assert.equal(B.validate({ plate: PLATE, start: at(16), end: at(16) + 12 * HOUR + MIN }, NOW).reason, 'too_long');
});
test('bookings reach at most the end of the 7-day window', () => {
  assert.equal(B.MAX_DAYS_AHEAD, 7);
  assert.equal(B.validate(draft(at(10, 0, 0, 6)), NOW).ok, true);     // 6 days later
  assert.equal(B.validate(draft(at(10, 0, 0, 7)), NOW).reason, 'too_far');
});

/* ---------- quick start / duration choices ---------- */
test('start shortcuts begin with "now" and are never in the past', () => {
  const opts = B.startOptions(NOW);
  assert.deepEqual(opts.map(o => o.key), ['now', '30', '60', '120']);
  assert.equal(opts[0].start, at(15, 33));
  for (const o of opts) assert.equal(B.validate(draft(o.start), NOW).ok, true, o.key);
  assert.deepEqual(opts.map(o => o.start - opts[0].start), [0, 30 * MIN, 60 * MIN, 120 * MIN]);
});
test('duration shortcuts are 1 to 4 hours and all valid', () => {
  assert.deepEqual([...B.DURATIONS], [1, 2, 3, 4]);
  for (const h of B.DURATIONS) assert.equal(B.validate(draft(at(16), h), NOW).ok, true);
});

/* ---------- what a booking costs / has cost ---------- */
const quote = (a, b, role) => ({ total: Math.round(((b - a) / HOUR) * 2 * (role === 'student' ? 0.5 : 1) * 10) / 10 }); // 2 ₾/h test tariff
const booking = (o = {}) => ({ id: 1, plate: PLATE, role: 'student', status: 'booked', start: at(16), end: at(18), ...o });

test('an upcoming booking shows an estimate from the tariff', () => {
  assert.deepEqual(B.costOf(booking(), [], quote), { amount: 2, kind: 'estimate' });
});
test('a finished stay shows what was actually paid, found by booking id', () => {
  const ses = [{ id: 9, plate: PLATE, resId: 1, entry: at(16), exit: at(17), fee: 0.5, paid: true }];
  assert.deepEqual(B.costOf(booking({ status: 'completed' }), ses, quote), { amount: 0.5, kind: 'paid' });
});
test('a finished stay without a booking id falls back to the same plate around that time', () => {
  const near = { id: 9, plate: PLATE, entry: at(16, 5), exit: at(17), fee: 0.5, paid: true };
  const far = { id: 8, plate: PLATE, entry: at(2), exit: at(3), fee: 9, paid: true };
  const other = { id: 7, plate: 'DP-318-AA', entry: at(16, 5), exit: at(17), fee: 7, paid: true };
  assert.equal(B.costOf(booking({ status: 'completed' }), [far, other, near], quote).amount, 0.5);
});
test('cancelled and no-show bookings cost nothing', () => {
  for (const status of ['cancelled', 'noshow']) assert.deepEqual(B.costOf(booking({ status }), [], quote), { amount: 0, kind: 'none' });
});
test('a finished stay with no payment record is only an estimate, never shown as paid', () => {
  assert.equal(B.costOf(booking({ status: 'completed' }), [], quote).kind, 'estimate');
});
test('summarize adds up paid money and the estimate for upcoming bookings only', () => {
  const list = [booking({ id: 1 }), booking({ id: 2, start: at(20), end: at(21) }),
                booking({ id: 3, status: 'completed' }), booking({ id: 4, status: 'cancelled' })];
  const ses = [{ id: 9, plate: PLATE, resId: 3, entry: at(10), exit: at(11), fee: 0.5, paid: true }];
  assert.deepEqual(B.summarize(list, ses, quote), { paid: 0.5, upcoming: 3 });   // 2 + 1
});

/* ---------- translations and page wiring ---------- */
test('both languages have the same keys, including the booking strings', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/i18n/translations.js'), 'utf8') + ';this.L=L;', ctx);
  const en = Object.keys(ctx.L.en), ka = Object.keys(ctx.L.ka);
  assert.deepEqual(en.filter(k => !ka.includes(k)), []);
  assert.deepEqual(ka.filter(k => !en.includes(k)), []);
  assert.ok(en.filter(k => k.startsWith('bk_')).length >= 20);
});
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
test('the time field accepts any minute (no 15-minute step) and an inline error line exists', () => {
  assert.doesNotMatch(html, /id="rfTime"[^>]*step="900"/);
  assert.match(html, /id="rfErr"/);
});
test('users get one-click reserve cards on the dashboard and the bookings page; admins do not', () => {
  assert.match(html, /id="quickDash"[^>]*data-user/);
  assert.match(html, /id="quickRes"[^>]*data-user/);
  assert.match(html, /data-bookopen/);
});
test('the booking scripts load before app.js', () => {
  const pos = s => { const i = html.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(pos('js/core/booking.js') < pos('js/ui/helpers.js'));
  assert.ok(pos('js/views/booking.js') < pos('js/app.js'));
});
