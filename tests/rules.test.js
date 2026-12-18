/* The knowledge base: IF-THEN rules, forward chaining and spot choice (js/ai/knowledge.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();
const infer = facts => app.run(`(() => { const o = infer(${JSON.stringify(facts)}); return { ...o.f, allowed: [...o.f.allowed].sort(), fired: o.fired }; })()`);

test('everybody may use regular bays', () => {
  assert.deepEqual(infer({ known: true, role: 'student' }).allowed, ['reg']);
});

test('VIP role unlocks VIP bays and prefers them', () => {
  const f = infer({ known: true, role: 'vip' });
  assert.deepEqual(f.allowed, ['reg', 'vip']);
  assert.equal(f.prefer, 'vip');
});

test('a disability permit unlocks accessible bays; EV unlocks EV bays only without a permit', () => {
  assert.deepEqual(infer({ known: true, role: 'staff', permit: true }).allowed, ['dis', 'reg']);
  assert.deepEqual(infer({ known: true, role: 'staff', ev: true }).allowed, ['ev', 'reg']);
  assert.deepEqual(infer({ known: true, role: 'staff', ev: true, permit: true }).allowed, ['dis', 'reg']);
});

test('an unknown car is treated as a guest, whatever role it claims', () => {
  const f = infer({ known: false, role: 'vip' });
  assert.equal(f.role, 'guest');
  assert.deepEqual(f.allowed, ['reg']);
});

test('arrival is classified early / on time / late around the booking (5 min tolerance)', () => {
  assert.equal(infer({ known: true, role: 'student', hasRes: true, delta: -6 }).arrival, 'early');
  assert.equal(infer({ known: true, role: 'student', hasRes: true, delta: 5 }).arrival, 'ontime');
  assert.equal(infer({ known: true, role: 'student', hasRes: true, delta: 6 }).arrival, 'late');
});

test('a guest without a booking is turned away when the lot is 90% full', () => {
  const f = infer({ known: false, hasRes: false, occ: 0.9 });
  assert.equal(f.decision, 'deny');
  assert.equal(f.reason, 'full_guest');
  assert.equal(infer({ known: false, hasRes: false, occ: 0.89 }).decision, 'admit');
});

test('a low-confidence plate read asks a human to confirm; a car already inside is denied', () => {
  assert.equal(infer({ known: true, role: 'staff', conf: 0.59 }).decision, 'confirm');
  assert.equal(infer({ known: true, role: 'staff', conf: 0.6 }).decision, 'admit');
  const inside = infer({ known: true, role: 'staff', conf: 0.3, inside: true });
  assert.equal(inside.decision, 'deny');
  assert.equal(inside.reason, 'inside');
});

test('each rule fires at most once (forward chaining terminates)', () => {
  const { fired } = infer({ known: true, role: 'vip', permit: true, hasRes: true, delta: 0, resFree: true });
  assert.equal(new Set(fired).size, fired.length);
});

test('availableSpots lists only allowed, free bays, nearest first; bestSpotFor is the first of them', () => {
  const draft = { plate: 'GG-104-ST', role: 'student', needs: 'none', start: app.clock.ms + 6e4, end: app.clock.ms + 36e5 };
  app.exec(`S.res.length = 0; S.ses.length = 0`);
  const list = app.run(`availableSpots(${JSON.stringify(draft)})`);
  assert.ok(list.length > 0);
  assert.ok(list.every(id => app.run(`SP['${id}'].type`) === 'reg'));
  const walk = list.map(id => app.run(`WALK['${id}']`));
  assert.deepEqual(walk, [...walk].sort((a, b) => a - b));
  assert.equal(app.run(`bestSpotFor(${JSON.stringify(draft)})`), list[0]);
});

test('bestSpotFor is null when the rules allow no free bay', () => {
  app.exec(`S.res.length = 0; S.ses.length = 0; for (const sp of SPOTS) S.ses.push({ id: sp.id, plate: 'XX-000-' + sp.id.length + 'A', spot: sp.id, entry: now() - 1000 })`);
  const draft = { plate: 'GG-104-ST', role: 'student', needs: 'none', start: app.clock.ms + 6e4, end: app.clock.ms + 36e5 };
  assert.equal(app.run(`bestSpotFor(${JSON.stringify(draft)})`), null);
  app.blank();
});
