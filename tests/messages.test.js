/* Driver ↔ staff messages (js/core/messages.js, pure) and the contact actions built on them
   (js/core/contact.js: reminders, "please move", "I am late", early release, extending a stay). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');
const M = require('../js/core/messages.js');
const Access = require('../js/auth/access.js');

const MIN = 6e4, HOUR = 36e5;

/* ================= the pure message list ================= */

test('a message needs a thread, a sender and either free text or a translation key', () => {
  const list = [];
  assert.equal(M.add(list, 1, { thread: 'a@x.ge', from: 'user', text: '  hello  ', at: 5 }).ok, true);
  assert.equal(list[0].text, 'hello', 'text is trimmed');
  assert.equal(M.add(list, 2, { thread: 'a@x.ge', from: 'user', text: '   ' }).reason, 'empty');
  assert.equal(M.add(list, 3, { thread: '', from: 'user', text: 'x' }).reason, 'bad_thread');
  assert.equal(M.add(list, 4, { thread: 'a@x.ge', from: 'robot', text: 'x' }).reason, 'bad_sender');
  assert.equal(M.add(list, 5, { thread: 'a@x.ge', from: 'system', key: 'msg_ending', p: { spot: 'A1' } }).ok, true);
  assert.equal(list.length, 2, 'refused messages are not stored');
});

test('a message longer than the limit is refused, not cut', () => {
  const list = [];
  assert.equal(M.add(list, 1, { thread: 't', from: 'user', text: 'x'.repeat(M.MAX_LENGTH + 1) }).reason, 'too_long');
  assert.equal(M.add(list, 2, { thread: 't', from: 'user', text: 'x'.repeat(M.MAX_LENGTH) }).ok, true);
});

test('a driver cannot flood staff: a few unanswered messages, then they must wait for a reply', () => {
  const list = [];
  for (let i = 0; i < M.MAX_UNANSWERED; i++) assert.equal(M.add(list, i, { thread: 't', from: 'user', text: 'hi' }).ok, true);
  assert.equal(M.add(list, 99, { thread: 't', from: 'user', text: 'hi' }).reason, 'too_many');
  assert.equal(M.add(list, 100, { thread: 'other', from: 'user', text: 'hi' }).ok, true, 'another driver is unaffected');
  M.add(list, 101, { thread: 't', from: 'admin', text: 'on my way' });
  assert.equal(M.add(list, 102, { thread: 't', from: 'user', text: 'thanks' }).ok, true, 'a reply resets the count');
});

test('the list keeps only the newest messages', () => {
  const list = [];
  for (let i = 0; i < M.MAX_KEPT + 20; i++) M.add(list, i, { thread: 't' + (i % 50), from: 'admin', text: 'm' + i });
  assert.equal(list.length, M.MAX_KEPT);
  assert.equal(list[list.length - 1].text, 'm' + (M.MAX_KEPT + 19));
});

test('unread counts are per side: staff see driver messages, the driver sees staff and system ones', () => {
  const list = [];
  M.add(list, 1, { thread: 'a', from: 'user', text: 'help', at: 1 });
  M.add(list, 2, { thread: 'a', from: 'admin', text: 'ok', at: 2 });
  M.add(list, 3, { thread: 'a', from: 'system', key: 'msg_overdue', at: 3 });
  assert.equal(M.unread(list, 'admin'), 1);
  assert.equal(M.unread(list, 'user'), 2);
  M.markRead(list, 'a', 'admin');
  assert.equal(M.unread(list, 'admin'), 0);
  assert.equal(M.unread(list, 'user'), 2, 'reading on one side does not clear the other');
  M.markRead(list, 'a', 'user');
  assert.equal(M.unread(list, 'user'), 0);
});

test('threads are listed newest first with their unread count and last message', () => {
  const list = [];
  M.add(list, 1, { thread: 'a', from: 'user', text: 'one', at: 10 });
  M.add(list, 2, { thread: 'b', from: 'user', text: 'two', at: 30 });
  M.add(list, 3, { thread: 'a', from: 'user', text: 'three', at: 20 });
  const threads = M.threads(list);
  assert.deepEqual(threads.map(x => x.thread), ['b', 'a']);
  assert.equal(threads[1].last.text, 'three');
  assert.equal(threads[1].unreadAdmin, 2);
  assert.deepEqual(M.inThread(list, 'a').map(m => m.text), ['one', 'three']);
});

/* ================= who may read and answer ================= */

test('a user reads only their own thread; staff read all; staff alone may answer', () => {
  const list = [
    { id: 1, thread: 'nino@x.ge' }, { id: 2, thread: 'levan@x.ge' }, { id: 3, thread: 'plate:XX-1' },
  ];
  assert.deepEqual(Access.visibleMessages('user', { email: 'nino@x.ge' }, list).map(m => m.id), [1]);
  assert.deepEqual(Access.visibleMessages('admin', null, list).map(m => m.id), [1, 2, 3]);
  assert.deepEqual(Access.visibleMessages('user', null, list), []);
  assert.deepEqual(Access.visibleMessages(undefined, { email: 'nino@x.ge' }, list), []);
  assert.equal(Access.canDo('admin', 'respond'), true);
  assert.equal(Access.canDo('user', 'respond'), false);
});

/* ================= contact actions (need the app's state) ================= */

function lot() {
  const app = loadApp();
  app.blank();
  const at = (plate, spot, minutesAgo) =>
    app.exec(`S.ses.push({ id: S.seq++, plate: '${plate}', spot: '${spot}', entry: now() - ${minutesAgo} * MIN, role: roleOf('${plate}') })`);
  const booking = (plate, startMin, hours, x = {}) => {
    app.exec(`S.res.push(Object.assign({ id: S.seq++, plate: '${plate}', name: '', role: roleOf('${plate}'), needs: 'none',
      start: now() + ${startMin} * MIN, end: now() + ${startMin} * MIN + ${hours} * HOUR, status: 'booked', spot: 'C4', created: now() }, ${JSON.stringify(x)}))`);
    return app.run('S.res[S.res.length - 1].id');
  };
  return { app, at, booking };
}
const msgs = app => app.run('S.msgs');

test('a driver is warned 15 minutes before their time ends, once, and again when it is up', () => {
  const { app, at, booking } = lot();
  at('GG-104-ST', 'C4', 100);
  const id = booking('GG-104-ST', -100, 1.75, { status: 'arrived', spot: 'C4' });   // ends in 5 min
  app.exec('tick()');
  assert.deepEqual(msgs(app).map(m => m.key), ['msg_ending']);
  app.exec('tick(); tick()');
  assert.equal(msgs(app).length, 1, 'no repeat warnings');
  app.clock.ms += 10 * MIN;
  app.exec('tick()');
  assert.deepEqual(msgs(app).map(m => m.key), ['msg_ending', 'msg_overdue']);
  assert.equal(msgs(app)[1].thread, 'nino.beridze@cu.edu.ge', 'goes to the car owner from the directory');
  assert.ok(app.run(`S.ev.some(e => e.k === 'over')`), 'the log records the overstay');
  assert.ok(id);
});

test('at the exact minute the time ends the stay is not yet overdue (same rule as the control room)', () => {
  const { app, at, booking } = lot();
  at('GG-104-ST', 'C4', 100);
  booking('GG-104-ST', -100, 100 / 60, { status: 'arrived', spot: 'C4' });   // ends exactly now
  app.exec('tick()');
  assert.equal(msgs(app).some(m => m.key === 'msg_overdue'), false);
  assert.equal(app.run('Board.build({ reservations: S.res, sessions: S.ses, nowMs: now(), holdMinOf: holdMin }).counts.over'), 0);
});

test('a car nobody registered gets a thread named after its plate (staff only)', () => {
  const { app, at, booking } = lot();
  at('KT-640-BR', 'C4', 100);
  booking('KT-640-BR', -100, 1, { status: 'arrived' });
  app.exec('tick()');
  assert.equal(msgs(app)[0].thread, 'plate:KT-640-BR');
});

test('a walk-in has no deadline, so nobody is warned about it', () => {
  const { app, at } = lot();
  at('GG-104-ST', 'C4', 600);
  app.exec('tick()');
  assert.equal(msgs(app).length, 0);
});

test('a booking whose start has passed gets one "we are holding your bay" message, and one when it is released', () => {
  const { app, booking } = lot();
  booking('GG-104-ST', -5, 2);
  app.exec('tick()');
  assert.deepEqual(msgs(app).map(m => m.key), ['msg_waiting']);
  app.clock.ms += 40 * MIN;                       // past the longest hold time
  app.exec('tick()');
  assert.deepEqual(msgs(app).map(m => m.key), ['msg_waiting', 'msg_released']);
  app.exec('tick(); tick()');
  assert.equal(msgs(app).length, 2);
});

test('staff can ask a parked driver to move; a car that is not inside cannot be asked', () => {
  const { app, at } = lot();
  at('GG-104-ST', 'C4', 30);
  assert.equal(app.run(`askToMove('GG-104-ST').ok`), true);
  const m = msgs(app)[0];
  assert.equal(m.from, 'admin');
  assert.equal(m.kind, 'move');
  assert.equal(m.p.spot, 'C4');
  assert.ok(app.run(`S.ses[0].asked`) > 0, 'the stay remembers when it was asked');
  assert.equal(app.run(`askToMove('ZX-901-QA')`).reason, 'not_inside');
  assert.equal(app.run(`askToMove(null)`).reason, 'bad_plate');
});

test('a driver who says they are late gets 15 more minutes, once, and staff are told', () => {
  const { app, booking } = lot();
  const id = booking('GG-104-ST', -5, 2);
  const before = app.run(`holdMin(S.res[0])`);
  const out = app.run(`reportLate({ email: 'nino.beridze@cu.edu.ge', plates: ['GG-104-ST'] }, 'GG-104-ST')`);
  assert.equal(out.ok, true);
  assert.equal(app.run(`holdMin(S.res[0])`), before + 15);
  assert.equal(app.run(`S.res.find(r => r.id === ${id}).holdExtra`), 15);
  assert.equal(msgs(app).filter(m => m.from === 'user').length, 1);
  assert.equal(app.run(`reportLate({ email: 'nino.beridze@cu.edu.ge', plates: ['GG-104-ST'] }, 'GG-104-ST')`).reason, 'already');
  assert.equal(app.run(`holdMin(S.res[0])`), before + 15, 'cannot be stacked');
});

test('"I am late" is refused for someone else\'s car, for no booking and for a released booking', () => {
  const { app, booking } = lot();
  booking('GG-104-ST', -5, 2);
  const nino = `{ email: 'nino.beridze@cu.edu.ge', plates: ['GG-104-ST'] }`;
  assert.equal(app.run(`reportLate(${nino}, 'LK-552-MM')`).reason, 'not_yours');
  assert.equal(app.run(`reportLate({ email: 'ana.lomidze@cu.edu.ge', plates: ['EV-220-EC'] }, 'EV-220-EC')`).reason, 'no_booking');
  app.exec(`S.res[0].status = 'noshow'`);
  assert.equal(app.run(`reportLate(${nino}, 'GG-104-ST')`).reason, 'released');
});

test('staff can release a booking early once its start has passed, not before', () => {
  const { app, booking } = lot();
  const future = booking('GG-104-ST', 30, 1);
  assert.equal(app.run(`releaseBooking(${future}).reason`), 'not_due');
  const due = booking('LK-552-MM', -5, 1, { spot: 'C5' });
  assert.equal(app.run(`releaseBooking(${due}).ok`), true);
  assert.equal(app.run(`S.res.find(r => r.id === ${due}).status`), 'noshow');
  assert.equal(app.run(`S.res.find(r => r.id === ${due}).auto`), undefined, 'a manual release is not undone by the clock');
  assert.equal(app.run(`releaseBooking(${due}).reason`), 'status');
  assert.equal(app.run(`releaseBooking(9999).reason`), 'not_found');
});

test('an overdue stay can be extended when the bay is free after it; the warnings come back for the new end', () => {
  const { app, at, booking } = lot();
  at('GG-104-ST', 'C4', 100);
  const id = booking('GG-104-ST', -100, 1, { status: 'arrived' });          // ended 40 min ago
  app.exec('tick()');
  assert.equal(app.run(`extendBooking(${id}, 60).ok`), true);
  const end = app.run(`S.res.find(r => r.id === ${id}).end`);
  assert.equal(end, app.clock.ms + 60 * MIN, 'an overdue stay is extended from now, not from the old end');
  assert.equal(app.run(`S.res.find(r => r.id === ${id}).warnOver`), undefined);
});

test('an extension is refused when the next booking on the bay is in the way, for odd lengths and for the wrong status', () => {
  const { app, booking } = lot();
  const id = booking('GG-104-ST', 0, 2, { status: 'arrived' });
  booking('LK-552-MM', 150, 1);                                               // same bay C4, starts 30 min after ours ends
  assert.equal(app.run(`extendBooking(${id}, 60).reason`), 'taken');
  assert.equal(app.run(`extendBooking(${id}, 7).reason`), 'bad_minutes');
  assert.equal(app.run(`extendBooking(${id}, -30).reason`), 'bad_minutes');
  assert.equal(app.run(`extendBooking(${id}, 'x').reason`), 'bad_minutes');
  app.exec(`S.res[0].status = 'completed'`);
  assert.equal(app.run(`extendBooking(${id}, 30).reason`), 'status');
});

test('a stay cannot be extended beyond the longest booking', () => {
  const { app, booking } = lot();
  const id = booking('GG-104-ST', 0, 11.5, { status: 'arrived' });
  assert.equal(app.run(`extendBooking(${id}, 60).reason`), 'too_long');
  assert.equal(app.run(`extendBooking(${id}, 30).ok`), true);
});

test('only a booked booking can be cancelled (a finished one cannot be turned back into "cancelled")', () => {
  const { app, booking } = lot();
  const a = booking('GG-104-ST', 30, 1);
  const b = booking('LK-552-MM', 30, 1, { status: 'completed' });
  assert.equal(app.run(`cancelReservation(${a}).ok`), true);
  assert.equal(app.run(`cancelReservation(${b}).reason`), 'status');
  assert.equal(app.run(`S.res.find(r => r.id === ${b}).status`), 'completed');
  assert.equal(app.run(`cancelReservation(12345).reason`), 'not_found');
});

test('the optimizer tells the owner when it moves a booking to another bay', () => {
  const { app } = lot();
  const plates = ['GG-104-ST', 'LK-552-MM', 'RS-273-NL', 'ZX-901-QA', 'SA-415-BA', 'MN-860-TT'];
  plates.forEach((p, i) => app.exec(`S.res.push({ id: S.seq++, plate: '${p}', name: '', role: roleOf('${p}'), needs: 'none',
    start: now() + 60 * MIN, end: now() + 3 * HOUR, status: 'booked', spot: 'D${i + 1}', created: now() })`));
  const before = app.run('S.res.map(r => r.spot)');
  app.exec('optimize()');
  const after = app.run('S.res.map(r => r.spot)');
  const moved = before.filter((s, i) => s !== after[i]).length;
  assert.ok(moved > 0, 'the set-up must give the optimizer something to move');
  assert.equal(app.run(`(S.notices || []).filter(n => n.kind === 'rearranged').length`), moved);
});

/* ================= live updates between tabs ================= */

test('markRead says how many messages it changed (so the page knows whether to save)', () => {
  const list = [];
  M.add(list, 1, { thread: 'a', from: 'user', text: 'x' });
  M.add(list, 2, { thread: 'a', from: 'user', text: 'y' });
  assert.equal(M.markRead(list, 'a', 'admin'), 2);
  assert.equal(M.markRead(list, 'a', 'admin'), 0);
});

test('parseSaved turns another tab\'s saved text into a state, and refuses damaged or old text', () => {
  const { app } = lot();
  const raw = app.run('JSON.stringify(S)');
  const parsed = app.run(`parseSaved(${JSON.stringify(raw)})`);
  assert.equal(parsed.v, 2);
  assert.equal(parsed.offset, 0, 'a saved clock offset is never adopted');
  for (const bad of [null, '', '{', '{"v":1}', '[]', '"x"']) assert.equal(app.run(`parseSaved(${JSON.stringify(bad)})`), null, String(bad));
});

test('adopting another tab\'s state keeps this tab\'s own clock, language, theme and chat', () => {
  const { app } = lot();
  app.exec(`S.offset = 5 * HOUR; S.lang = 'ka'; S.theme = 'dark'; S.chat = [{ w: 'u', x: 'mine' }]; S.chatFor = 'user:me'`);
  const other = JSON.stringify({ ...app.run('S'), msgs: [{ id: 9, thread: 't', from: 'admin', text: 'hi', at: 1, readUser: false, readAdmin: true }], lang: 'en', theme: null, chat: [], offset: 0 });
  app.exec(`adoptSaved(${JSON.stringify(other)})`);
  assert.equal(app.run('S.msgs.length'), 1, 'the other tab\'s messages arrived');
  assert.equal(app.run('S.offset'), 5 * 36e5);
  assert.equal(app.run('S.lang'), 'ka');
  assert.equal(app.run('S.theme'), 'dark');
  assert.deepEqual(app.run('S.chat'), [{ w: 'u', x: 'mine' }]);
  assert.equal(app.run(`adoptSaved('garbage')`), false, 'damaged text changes nothing');
  assert.equal(app.run('S.msgs.length'), 1);
});

/* ---------- "I am late" with an earlier released booking ---------- */

test('reportLate looks at the live booking, not at an older released one of the same car', () => {
  const app = loadApp();
  app.blank();
  const t0 = app.clock.ms, nino = `{ email: 'nino.beridze@cu.edu.ge', plates: ['GG-104-ST'] }`;
  app.exec(`S.res.push(
    { id: 1, plate: 'GG-104-ST', status: 'noshow', auto: true, start: ${t0 - HOUR}, end: ${t0 + HOUR}, spot: 'C1', role: 'student' },
    { id: 2, plate: 'GG-104-ST', status: 'booked', start: ${t0 + 3 * HOUR}, end: ${t0 + 5 * HOUR}, spot: 'C2', role: 'student' });`);
  assert.equal(app.run(`reportLate(${nino}, 'GG-104-ST')`).ok, true);
  assert.equal(app.run('S.res[1].holdExtra') > 0, true, 'the booked one got the extra hold');
});
