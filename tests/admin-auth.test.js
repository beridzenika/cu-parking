'use strict';
/* Admin sign-in: username + password, lockout, short sessions. Clock and storage are injected. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { createAdminAuth, MAX_ATTEMPTS, LOCK_TIME, SESSION_TTL } = require('../js/auth/admin-auth.js');
const { ADMINS } = require('../js/auth/admin-seed.js');
const { hashPassword } = require('../js/auth/sha256.js');

const HOUR = 36e5;
const SKEY = 'cuParking.admin.session';
const USER = ADMINS[0].username;
const PASS = 'CuAdmin#2026'; // the documented prototype password (README); the seeder holds only its hash

function memStore() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k), _m: m };
}
function setup(over = {}) {
  const clock = { t: 1_700_000_000_000 };
  const local = memStore(), session = memStore();
  const make = o => createAdminAuth({ admins: ADMINS, local, session, now: () => clock.t, ...o });
  return { a: make(over), make, clock, local, session };
}

/* ---------- seeder ---------- */
test('seeded admins: unique lowercase usernames, hex salt, 64-hex hash, no plaintext password in the file', () => {
  const seen = new Set();
  for (const ad of ADMINS) {
    assert.equal(ad.username, ad.username.trim().toLowerCase());
    assert.ok(!seen.has(ad.username)); seen.add(ad.username);
    assert.match(ad.salt, /^[0-9a-f]{16,}$/);
    assert.match(ad.hash, /^[0-9a-f]{64}$/);
    assert.ok(ad.name);
  }
  const src = fs.readFileSync(path.join(__dirname, '../js/auth/admin-seed.js'), 'utf8');
  assert.ok(!src.includes(PASS), 'the plaintext password must only live in the README, never in the seeder');
});
test('the seeded hash really is the salted hash of the documented password', () => {
  assert.equal(ADMINS[0].hash, hashPassword(PASS, ADMINS[0].salt));
});

/* ---------- logging in ---------- */
test('correct username and password open an admin session', () => {
  const { a } = setup();
  const r = a.login(USER, PASS);
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.admin).sort(), ['name', 'username']);
  assert.equal(a.currentAdmin().username, USER);
});
test('username is trimmed and case-insensitive; the password is case-sensitive', () => {
  const { a } = setup();
  assert.equal(a.login('  ' + USER.toUpperCase() + ' ', PASS).ok, true);
  a.logout();
  assert.equal(a.login(USER, PASS.toUpperCase()).ok, false);
});
test('wrong password and unknown username give the same answer shape (no account probing)', () => {
  const { a } = setup(), { a: b } = setup();
  const wrong = a.login(USER, 'nope'), unknown = b.login('nobody', 'nope');
  assert.equal(wrong.reason, 'invalid');
  assert.equal(unknown.reason, 'invalid');
  assert.deepEqual(Object.keys(wrong).sort(), Object.keys(unknown).sort());
  assert.equal(wrong.left, MAX_ATTEMPTS - 1);
  assert.equal(a.currentAdmin(), null);
});
test('empty, non-string and oversized inputs are rejected without crashing', () => {
  const { a } = setup();
  for (const [u, p] of [['', ''], [USER, ''], ['', PASS], [null, PASS], [USER, null], [{}, []], [USER, 'x'.repeat(1000)]])
    assert.equal(a.login(u, p).reason, 'invalid_input', JSON.stringify([u, typeof p]));
  assert.equal(a.currentAdmin(), null);
});
test('the password is never written to storage', () => {
  const { a, local, session } = setup();
  a.login(USER, PASS);
  a.login(USER, 'wrong-guess-123');
  for (const st of [local, session]) for (const v of st._m.values()) {
    assert.ok(!v.includes(PASS) && !v.includes('wrong-guess-123'));
  }
});

/* ---------- lockout ---------- */
test('MAX_ATTEMPTS wrong passwords lock the account, even for the right password', () => {
  const { a } = setup();
  let r;
  for (let i = 0; i < MAX_ATTEMPTS; i++) r = a.login(USER, 'bad');
  assert.equal(r.reason, 'locked');
  assert.ok(r.retryIn > 0);
  assert.equal(a.login(USER, PASS).reason, 'locked');
  assert.equal(a.currentAdmin(), null);
});
test('the lock survives a reload and lifts after LOCK_TIME', () => {
  const { a, make, clock } = setup();
  for (let i = 0; i < MAX_ATTEMPTS; i++) a.login(USER, 'bad');
  assert.equal(make().login(USER, PASS).reason, 'locked');
  clock.t += LOCK_TIME + 1;
  assert.equal(make().login(USER, PASS).ok, true);
});
test('a successful login resets the failure counter', () => {
  const { a } = setup();
  a.login(USER, 'bad'); a.login(USER, 'bad');
  assert.equal(a.login(USER, PASS).ok, true);
  a.logout();
  assert.equal(a.login(USER, 'bad').left, MAX_ATTEMPTS - 1);
});

/* ---------- sessions ---------- */
test('the admin session lives only for the browser session (never in localStorage) and lasts SESSION_TTL', () => {
  const { a, local, session, make, clock } = setup();
  a.login(USER, PASS);
  assert.equal(local.getItem(SKEY), null);
  assert.equal(make().currentAdmin().username, USER);                       // same tab, reload
  assert.equal(make({ session: memStore() }).currentAdmin(), null);         // new browser session
  clock.t += SESSION_TTL + 1;
  assert.equal(make().currentAdmin(), null);
  assert.equal(session.getItem(SKEY), null, 'expired session is deleted');
});
test('SESSION_TTL is shorter than a working day (8 hours)', () => assert.equal(SESSION_TTL, 8 * HOUR));
test('logout ends the admin session', () => {
  const { a, make } = setup();
  a.login(USER, PASS); a.logout();
  assert.equal(a.currentAdmin(), null);
  assert.equal(make().currentAdmin(), null);
});
test('tampered or corrupted stored sessions never authenticate', () => {
  const { a, session, clock } = setup();
  const future = clock.t + HOUR;
  for (const bad of ['not json', '{}', 'null', '[]',
    JSON.stringify({ id: USER, exp: future }),
    JSON.stringify({ id: USER, token: 'short', exp: future }),
    JSON.stringify({ id: USER, token: 'a'.repeat(32), exp: 'never' }),
    JSON.stringify({ id: 'ghost', token: 'a'.repeat(32), exp: future })]) {
    session.setItem(SKEY, bad);
    assert.equal(a.currentAdmin(), null, bad);
  }
});
test('a session for an admin removed from the seeder is rejected', () => {
  const { a, make } = setup();
  a.login(USER, PASS);
  assert.equal(make({ admins: [] }).currentAdmin(), null);
});
