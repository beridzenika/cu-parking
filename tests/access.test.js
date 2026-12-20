'use strict';
/* Role-based access rules: which screens and actions each role may use, and whose data they may see.
   Pure functions, no DOM. The page wiring checks at the bottom make sure the HTML matches the rules. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const A = require('../js/auth/access.js');
const { canView, canDo, viewsFor, ADMIN_VIEWS, ADMIN_ACTIONS } = A;
const { DIRECTORY } = require('../js/auth/directory.js');

const ALL_VIEWS = ['dashboard', 'lot', 'reservations', 'messages', 'ops', 'gate', 'tariffs', 'ai', 'admin'];

/* People and bookings used by the data-visibility tests. */
const nino  = { email: 'nino@x.ge',  plates: ['GG-104-ST'] };
const levan = { email: 'levan@x.ge', plates: ['DP-318-AA'] };
const bookings = [
  { id: 1, plate: 'GG-104-ST', status: 'booked' },                    // Nino's car (seeded, no owner field)
  { id: 2, plate: 'DP-318-AA', status: 'booked' },                    // Levan's car
  { id: 3, plate: 'NEW-GUEST', owner: 'nino@x.ge', status: 'booked' },// booked by Nino for a guest's car
  { id: 4, plate: 'VV-777-IP', status: 'completed' },                 // someone else, history
];

/* ---------- screens ---------- */
test('the control room, money, the gate console, the AI lab and the admin page are admin-only screens', () => {
  assert.deepEqual([...ADMIN_VIEWS].sort(), ['admin', 'ai', 'gate', 'ops', 'tariffs']);
});
test('regular users see only the dashboard, the map, their bookings and their messages (the assistant is a floating panel, not a screen)', () => {
  assert.deepEqual(viewsFor('user', ALL_VIEWS), ['dashboard', 'lot', 'reservations', 'messages']);
  assert.equal(canView('user', 'assistant'), false);
  assert.equal(canView('admin', 'assistant'), false);
  for (const v of ADMIN_VIEWS) assert.equal(canView('user', v), false, v);
});
test('admins see every screen', () => assert.deepEqual(viewsFor('admin', ALL_VIEWS), ALL_VIEWS));
test('no role (signed out) or an unknown role sees nothing', () => {
  for (const role of [null, undefined, '', 'guest', 'root', 42]) {
    assert.deepEqual(viewsFor(role, ALL_VIEWS), [], String(role));
    assert.equal(canDo(role, 'clock'), false);
  }
});
test('unknown screens are not viewable by anyone', () => {
  assert.equal(canView('admin', 'secret'), false);
  assert.equal(canView('user', '__proto__'), false);
});

/* ---------- actions ---------- */
test('prices, simulation, clock, conditions, gate console, answering drivers, optimizer and reset are admin-only actions', () => {
  assert.deepEqual([...ADMIN_ACTIONS].sort(), ['clock', 'conditions', 'gate', 'optimize', 'reset', 'respond', 'simulate', 'tariff']);
  for (const a of ADMIN_ACTIONS) {
    assert.equal(canDo('admin', a), true, a);
    assert.equal(canDo('user', a), false, a);
  }
});
test('unknown actions are denied, even for admins', () => assert.equal(canDo('admin', 'launch-rockets'), false));

/* ---------- whose bookings a person may see ---------- */
test('ownsReservation: by registered plate or by who booked it', () => {
  assert.equal(A.ownsReservation(nino, bookings[0]), true);   // own plate
  assert.equal(A.ownsReservation(nino, bookings[2]), true);   // booked it themselves
  assert.equal(A.ownsReservation(nino, bookings[1]), false);  // someone else's car
  assert.equal(A.ownsReservation(nino, bookings[3]), false);
});
test('ownsReservation never matches on missing data', () => {
  assert.equal(A.ownsReservation(null, bookings[0]), false);
  assert.equal(A.ownsReservation({}, bookings[0]), false);
  assert.equal(A.ownsReservation({ email: undefined, plates: [] }, { plate: 'X', owner: undefined }), false);
  assert.equal(A.ownsReservation(nino, null), false);
});
test('visibleReservations: users get only their own, admins get everything, others nothing', () => {
  assert.deepEqual(A.visibleReservations('user', nino, bookings).map(r => r.id), [1, 3]);
  assert.deepEqual(A.visibleReservations('user', levan, bookings).map(r => r.id), [2]);
  assert.deepEqual(A.visibleReservations('admin', null, bookings).map(r => r.id), [1, 2, 3, 4]);
  assert.deepEqual(A.visibleReservations(null, nino, bookings), []);
  assert.deepEqual(A.visibleReservations('user', null, bookings), []);
});
test('visibleReservations returns a new array and never mutates the input', () => {
  const copy = JSON.stringify(bookings);
  const out = A.visibleReservations('admin', null, bookings);
  out.pop();
  assert.equal(JSON.stringify(bookings), copy);
});
test('canCancel: users only their own bookings, admins any, nobody else', () => {
  assert.equal(A.canCancel('user', nino, bookings[0]), true);
  assert.equal(A.canCancel('user', nino, bookings[1]), false);
  assert.equal(A.canCancel('admin', null, bookings[1]), true);
  assert.equal(A.canCancel(null, nino, bookings[0]), false);
});

/* ---------- booking and finding cars ---------- */
test('canBookPlate: any free plate, own plates, but never a plate registered to someone else', () => {
  const dir = [{ email: nino.email, plates: nino.plates }, { email: levan.email, plates: levan.plates }];
  assert.equal(A.canBookPlate(nino, 'GG-104-ST', dir), true);
  assert.equal(A.canBookPlate(nino, 'ZZ-999-ZZ', dir), true);     // a guest's car, not registered to anyone
  assert.equal(A.canBookPlate(nino, 'DP-318-AA', dir), false);    // Levan's car
  assert.equal(A.canBookPlate(null, 'ZZ-999-ZZ', dir), false);
});
test('canLocateCar: users may look up only their own cars, admins any car', () => {
  assert.equal(A.canLocateCar('user', nino, 'GG-104-ST'), true);
  assert.equal(A.canLocateCar('user', nino, 'DP-318-AA'), false);
  assert.equal(A.canLocateCar('admin', null, 'DP-318-AA'), true);
  assert.equal(A.canLocateCar(null, nino, 'GG-104-ST'), false);
});

/* ---------- the seeded directory carries the plates ---------- */
test('directory plates: valid format and never shared between two people', () => {
  const seen = new Set();
  for (const u of DIRECTORY) {
    assert.ok(Array.isArray(u.plates) && u.plates.length >= 1, u.email);
    for (const p of u.plates) {
      assert.match(p, /^[A-Z]{2}-\d{3}-[A-Z]{2}$/);
      assert.ok(!seen.has(p), 'plate shared: ' + p);
      seen.add(p);
    }
  }
});

/* ---------- page wiring (static checks on index.html) ---------- */
const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
const section = (from, to) => html.slice(html.indexOf(from), html.indexOf(to));

test('script order: kit/sha256 before the auth modules, access before app.js', () => {
  const pos = s => { const i = html.indexOf(s); assert.ok(i > 0, s + ' missing'); return i; };
  assert.ok(pos('js/auth/kit.js') < pos('js/auth/auth.js'));
  assert.ok(pos('js/auth/sha256.js') < pos('js/auth/admin-auth.js'));
  assert.ok(pos('js/auth/access.js') < pos('js/views/login.js'));
  assert.ok(pos('js/views/admin.js') < pos('js/app.js'));
});
test('every admin-only screen has an admin-only nav link, and the admin view exists', () => {
  for (const v of ADMIN_VIEWS) assert.match(html, new RegExp(`<a href="#${v}" data-v="${v}" data-admin`), v);
  assert.match(html, /id="v-admin"/);
  assert.match(html, /id="adminForm"/);
});
test('public nav links are not marked admin-only', () => {
  for (const v of A.PUBLIC_VIEWS) assert.doesNotMatch(html, new RegExp(`<a href="#${v}" data-v="${v}" data-admin`), v);
});
test('costs, activity log and simulation controls are not on the public dashboard or header', () => {
  const dash = section('id="v-dashboard"', 'id="v-lot"');
  for (const id of ['id="evs"', 'id="simBtn"'])
    assert.ok(!dash.includes(id), id + ' still on the dashboard');
  // The weather / exam-day switches live in an admin-only card on the dashboard (hidden, refused for users).
  assert.match(dash, /<div class="grid g2 start" data-admin hidden>[\s\S]*id="wSel"[\s\S]*id="examChk"/);
  assert.ok(!section('<header', '</header>').includes('data-clock'));
  assert.ok(!section('<nav', '</nav>').includes('resetBtn'));
  const admin = html.slice(html.indexOf('id="v-admin"'));
  for (const id of ['id="evs"', 'id="simBtn"', 'id="resetBtn"'])
    assert.ok(admin.includes(id), id + ' missing from the admin view');
  for (const id of ['id="wSel"', 'id="examChk"']) assert.ok(!admin.includes(id), id + ' belongs on the dashboard now');
  // The clock panel is on the admin page, which users cannot open; its buttons are refused for users as well.
  assert.ok(admin.includes('id="timebar"') && !dash.includes('id="timebar"'));
});
test('admin-only widgets inside shared screens are marked: optimizer, NLP debug, role picker, arrivals tag', () => {
  const marked = id => assert.match(html, new RegExp(`id="${id}"[^>]*data-admin|data-admin[^>]*id="${id}"`), id);
  marked('optCard'); marked('nlpCard'); marked('rfRoleWrap'); marked('upcTag');
});
test('the control room lists every parked car, every booking still to arrive and the no-shows', () => {
  const ops = section('id="v-ops"', 'Administrators only');
  for (const id of ['opsInside', 'opsExpected', 'opsNoshows', 'opsKpis']) assert.match(ops, new RegExp(`id="${id}"`), id);
});
test('the messages screen is public; its staff-only list of conversations is marked admin-only', () => {
  assert.match(html, /<a href="#messages" data-v="messages">/);
  assert.match(html, /id="msgThreads"[^>]*data-admin/);
});

/* ---------- which clicked control is an admin action ---------- */
/* Every control that does something admin-only must map to its action, so the click handler can refuse it. */
test('adminActionFor maps each admin-only control to its action and leaves ordinary ones alone', () => {
  const A = require('../js/auth/access.js');
  const cases = [
    [{ id: 'optBtn' }, 'optimize'], [{ data: { runopt: '' } }, 'optimize'],
    [{ id: 'inBtn' }, 'gate'], [{ id: 'outBtn' }, 'gate'], [{ id: 'readBtn' }, 'gate'], [{ id: 'genPlate' }, 'gate'],
    [{ data: { confirm: 'AA-111-AA' } }, 'gate'], [{ data: { pay: 'AA-111-AA' } }, 'gate'], [{ data: { dopay: 'x' } }, 'gate'],
    [{ id: 'simChip' }, 'clock'], [{ data: { clock: '15' } }, 'clock'], [{ data: { clockreal: '' } }, 'clock'],
    [{ data: { clockgo: '' } }, 'clock'],
    [{ id: 'simBtn' }, 'simulate'],
    [{ id: 'resetBtn' }, 'reset'], [{ data: { doreset: '' } }, 'reset'],
    [{ data: { askmove: 'AA-111-AA' } }, 'respond'], [{ data: { release: '3' } }, 'respond'],
    [{ data: { quickreply: 'qr_ok' } }, 'respond'], [{ data: { openthread: 'a@x.ge' } }, 'respond'],
    [{ data: { togateexit: 'AA-111-AA' } }, 'gate'], [{ data: { checkin: 'AA-111-AA' } }, 'gate'],
    [{ id: 'addBand' }, 'tariff'], [{ data: { delband: '2' } }, 'tariff'],
  ];
  for (const [control, action] of cases) assert.equal(A.adminActionFor(control), action, JSON.stringify(control));
  for (const control of [{ id: 'themeBtn' }, { data: { spot: 'A1' } }, { data: { cancel: '4' } }, {}, null, undefined]) {
    assert.equal(A.adminActionFor(control), null, JSON.stringify(control));
  }
  // Whatever it returns must be a real admin action.
  for (const [, action] of cases) assert.ok(A.ADMIN_ACTIONS.includes(action), action);
});
