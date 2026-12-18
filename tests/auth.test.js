'use strict';
/* Auth logic tests. Run: npm test  (Node 18+, no dependencies).
   The module is DOM-free: clock and storage are injected so every rule is testable. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const { createAuth, CODE_TTL, MAX_ATTEMPTS, LOCK_TIME, RESEND_COOLDOWN, SESSION_TTL, SESSION_TTL_SHORT } = require('../js/auth/auth.js');
const { DIRECTORY, SEED_CODE } = require('../js/auth/directory.js');

const DAY = 864e5;
function memStore() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k) };
}
function brokenStore() {
  const f = () => { throw new Error('denied'); };
  return { getItem: f, setItem: f, removeItem: f };
}
function setup(over = {}) {
  const clock = { t: 1_700_000_000_000 };
  const local = memStore(), session = memStore();
  const a = createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session, now: () => clock.t, ...over });
  return { a, clock, local, session };
}
const KNOWN = DIRECTORY[0].email;
const SKEY = 'cuParking.auth.session';

/* ---------- directory ---------- */
test('directory: emails are unique, lowercase, valid; every user has name and role', () => {
  const { a } = setup();
  const seen = new Set();
  for (const u of DIRECTORY) {
    assert.equal(u.email, u.email.trim().toLowerCase());
    assert.ok(a.isValidEmail(u.email), u.email);
    assert.ok(!seen.has(u.email), 'duplicate ' + u.email);
    seen.add(u.email);
    assert.ok(u.name && ['student', 'staff'].includes(u.role));
  }
  assert.ok(DIRECTORY.some(u => u.role === 'student') && DIRECTORY.some(u => u.role === 'staff'));
});

/* ---------- email handling ---------- */
test('normalizeEmail trims and lowercases; non-strings become empty', () => {
  const { a } = setup();
  assert.equal(a.normalizeEmail('  Nino.Beridze@CU.edu.ge '), 'nino.beridze@cu.edu.ge');
  for (const v of [null, undefined, 42, {}]) assert.equal(a.normalizeEmail(v), '');
});
test('isValidEmail accepts normal addresses and rejects junk', () => {
  const { a } = setup();
  for (const ok of ['a@b.co', 'first.last@cu.edu.ge', 'x+tag@mail.example.org']) assert.ok(a.isValidEmail(ok), ok);
  for (const bad of ['', 'abc', '@b.co', 'a@', 'a@b', 'a b@c.de', 'a@@b.co', 'a@b..co', '<script>@x.io', 'a'.repeat(250) + '@b.co'])
    assert.ok(!a.isValidEmail(bad), bad);
});

/* ---------- requesting a code ---------- */
test('requestCode rejects a malformed email without creating a challenge', () => {
  const { a } = setup();
  assert.deepEqual(a.requestCode('nope'), { ok: false, reason: 'invalid_email' });
  assert.equal(a.verifyCode(SEED_CODE).reason, 'no_challenge');
});
test('requestCode for a known email succeeds and normalizes the address', () => {
  const { a } = setup();
  const r = a.requestCode('  ' + KNOWN.toUpperCase() + ' ');
  assert.equal(r.ok, true);
  assert.equal(r.email, KNOWN);
});
test('requestCode for an email not in the directory is refused with unknown_email', () => {
  const { a } = setup();
  assert.deepEqual(a.requestCode('stranger@example.com'), { ok: false, reason: 'unknown_email' });
  assert.equal(a.verifyCode(SEED_CODE).reason, 'no_challenge');
  assert.equal(a.currentUser(), null);
});
test('resend is throttled by the cooldown, then allowed again', () => {
  const { a, clock } = setup();
  a.requestCode(KNOWN);
  clock.t += 5_000;
  const r = a.requestCode(KNOWN);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'cooldown');
  assert.equal(r.retryIn, Math.ceil((RESEND_COOLDOWN - 5_000) / 1000));
  clock.t += RESEND_COOLDOWN;
  assert.equal(a.requestCode(KNOWN).ok, true);
});

/* ---------- verifying a code ---------- */
test('seed code is 1111', () => assert.equal(SEED_CODE, '1111'));
test('correct code for a known email logs in and returns the user', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  const r = a.verifyCode(SEED_CODE, { remember: true });
  assert.equal(r.ok, true);
  assert.equal(r.user.email, KNOWN);
  assert.equal(a.currentUser().email, KNOWN);
});
test('code input is trimmed; wrong codes are rejected and counted', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  const r = a.verifyCode('2222');
  assert.deepEqual([r.ok, r.reason, r.left], [false, 'wrong', MAX_ATTEMPTS - 1]);
  assert.equal(a.currentUser(), null);
  assert.equal(a.verifyCode(' 1111 ').ok, true);
});
test('non-string and malformed codes never log in', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  for (const bad of [undefined, null, 1111, {}, [], '', '111', '11111', '1111x', '１１１１']) {
    assert.equal(a.verifyCode(bad).ok, false);
  }
  assert.equal(a.currentUser(), null);
});
test('verify without requesting first fails', () => {
  const { a } = setup();
  assert.equal(a.verifyCode(SEED_CODE).reason, 'no_challenge');
  assert.equal(a.currentUser(), null);
});
test('the code expires after CODE_TTL', () => {
  const { a, clock } = setup();
  a.requestCode(KNOWN);
  clock.t += CODE_TTL + 1;
  assert.equal(a.verifyCode(SEED_CODE).reason, 'expired');
  assert.equal(a.currentUser(), null);
});
test('a code works once: the challenge is consumed on success', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  assert.equal(a.verifyCode(SEED_CODE).ok, true);
  a.logout();
  assert.equal(a.verifyCode(SEED_CODE).reason, 'no_challenge');
});

/* ---------- brute-force protection ---------- */
test('after MAX_ATTEMPTS wrong codes the account is locked, even for the right code', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  let r;
  for (let i = 0; i < MAX_ATTEMPTS; i++) r = a.verifyCode('0000');
  assert.equal(r.reason, 'locked');
  assert.ok(r.retryIn > 0);
  assert.equal(a.verifyCode(SEED_CODE).reason, 'locked');
  assert.equal(a.currentUser(), null);
});
test('the lock survives a reload (new instance, same storage) and cannot be dodged by re-requesting', () => {
  const { a, local, session, clock } = setup();
  a.requestCode(KNOWN);
  for (let i = 0; i < MAX_ATTEMPTS; i++) a.verifyCode('0000');
  const b = createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session, now: () => clock.t });
  const r = b.requestCode(KNOWN);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'locked');
  assert.equal(b.verifyCode(SEED_CODE).ok, false);
});
test('the lock lifts after LOCK_TIME and the counter resets', () => {
  const { a, clock } = setup();
  a.requestCode(KNOWN);
  for (let i = 0; i < MAX_ATTEMPTS; i++) a.verifyCode('0000');
  clock.t += LOCK_TIME + 1;
  assert.equal(a.requestCode(KNOWN).ok, true);
  assert.equal(a.verifyCode('0000').left, MAX_ATTEMPTS - 1);
  assert.equal(a.verifyCode(SEED_CODE).ok, true);
});
test('locks are per email: another user is unaffected', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  for (let i = 0; i < MAX_ATTEMPTS; i++) a.verifyCode('0000');
  assert.equal(a.requestCode(DIRECTORY[1].email).ok, true);
  assert.equal(a.verifyCode(SEED_CODE).ok, true);
});
test('a successful login clears earlier failures', () => {
  const { a } = setup();
  a.requestCode(KNOWN);
  a.verifyCode('0000'); a.verifyCode('0000');
  assert.equal(a.verifyCode(SEED_CODE).ok, true);
  a.logout();
  a.requestCode(KNOWN);
  assert.equal(a.verifyCode('0000').left, MAX_ATTEMPTS - 1);
});

/* ---------- remembered sessions ---------- */
test('remember=true persists across reload in local storage for SESSION_TTL', () => {
  const { a, local, session, clock } = setup();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: true });
  const b = createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session, now: () => clock.t });
  assert.equal(b.currentUser().email, KNOWN);
  clock.t += SESSION_TTL - DAY;
  assert.equal(b.currentUser().email, KNOWN);
  clock.t += 2 * DAY;
  assert.equal(b.currentUser(), null);
  assert.equal(local.getItem(SKEY), null, 'expired session is deleted');
});
test('remember=false keeps the login only for the browser session, not in local storage', () => {
  const { a, local, session, clock } = setup();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: false });
  assert.equal(local.getItem(SKEY), null);
  const sameTab = createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session, now: () => clock.t });
  assert.equal(sameTab.currentUser().email, KNOWN);
  const newBrowser = createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session: memStore(), now: () => clock.t });
  assert.equal(newBrowser.currentUser(), null);
  assert.ok(SESSION_TTL_SHORT < SESSION_TTL);
});
test('logout removes the remembered session everywhere', () => {
  const { a, local, session, clock } = setup();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: true });
  a.logout();
  assert.equal(a.currentUser(), null);
  assert.equal(createAuth({ code: SEED_CODE, directory: DIRECTORY, local, session, now: () => clock.t }).currentUser(), null);
});
test('session tokens are random, long and different per login', () => {
  const { a, local } = setup();
  const tok = () => JSON.parse(local.getItem(SKEY)).token;
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: true });
  const t1 = tok(); a.logout();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: true });
  const t2 = tok();
  assert.match(t1, /^[0-9a-f]{32,}$/);
  assert.notEqual(t1, t2);
});
test('a stored session for a user removed from the directory is rejected and cleared', () => {
  const { a, local, session, clock } = setup();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE, { remember: true });
  const b = createAuth({ code: SEED_CODE, directory: DIRECTORY.filter(u => u.email !== KNOWN), local, session, now: () => clock.t });
  assert.equal(b.currentUser(), null);
  assert.equal(local.getItem(SKEY), null);
});
test('tampered or corrupted stored data never authenticates', () => {
  const { a, local, clock } = setup();
  const future = clock.t + DAY;
  for (const bad of ['not json', '{}', 'null', '[]', '"x"',
    JSON.stringify({ email: KNOWN, exp: future }),
    JSON.stringify({ email: KNOWN, token: 'short', exp: future }),
    JSON.stringify({ email: KNOWN, token: 'a'.repeat(32), exp: 'never' }),
    JSON.stringify({ email: 'x@y.zz', token: 'a'.repeat(32), exp: future })]) {
    local.setItem(SKEY, bad);
    assert.equal(a.currentUser(), null, bad);
  }
});
test('unavailable storage (private mode) degrades gracefully: login still works for this page', () => {
  const { a } = setup({ local: brokenStore(), session: brokenStore() });
  assert.equal(a.requestCode(KNOWN).ok, true);
  assert.equal(a.verifyCode(SEED_CODE, { remember: true }).ok, true);
  assert.equal(a.currentUser().email, KNOWN);
  a.logout();
  assert.equal(a.currentUser(), null);
});
test('the returned user is a copy: callers cannot mutate the directory', () => {
  const { a } = setup();
  a.requestCode(KNOWN); a.verifyCode(SEED_CODE);
  const u = a.currentUser(); u.role = 'admin'; u.email = 'evil@x.io';
  assert.equal(a.currentUser().email, KNOWN);
  assert.notEqual(a.currentUser().role, 'admin');
});

/* ---------- translations ---------- */
test('both languages have identical keys and at least 15 auth strings', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/i18n/translations.js'), 'utf8') + ';this.L=L;', ctx);
  const en = Object.keys(ctx.L.en), ka = Object.keys(ctx.L.ka);
  assert.deepEqual(en.filter(k => !ka.includes(k)), [], 'missing in ka');
  assert.deepEqual(ka.filter(k => !en.includes(k)), [], 'missing in en');
  assert.ok(en.filter(k => k.startsWith('auth_')).length >= 15);
  assert.ok(en.includes('auth_err_unknown'));
  assert.ok(en.filter(k => k.startsWith('adm_')).length >= 5);
});

/* ---------- wiring (static checks on the page) ---------- */
test('index.html loads auth scripts before app.js, and the app shell starts hidden', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const pos = s => html.indexOf(s);
  assert.ok(pos('js/auth/directory.js') > 0 && pos('js/auth/auth.js') > pos('js/auth/directory.js'));
  assert.ok(pos('js/views/login.js') > pos('js/auth/auth.js') && pos('js/views/login.js') < pos('js/app.js'));
  assert.match(html, /<div class="app" id="app" hidden>/);
  assert.match(html, /id="login"/);
});
