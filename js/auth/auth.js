/* Student/staff sign-in: email checked against the directory, then a one-time code.
   Lockout and sessions come from kit.js. No DOM access, so it is unit-tested in Node.

   PROTOTYPE NOTE: no email is sent; the accepted code is the `code` option (see directory.js).
   Everything runs in the browser, so this shows the flow but is not real security. */
(function (root) {
  'use strict';
  const SEC = 1e3;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  /* ---------- rules ---------- */
  const CODE_TTL          = 5 * MIN;    // how long a code stays valid
  const RESEND_COOLDOWN   = 30 * SEC;   // min gap between codes for the same email
  const MAX_ATTEMPTS      = 5;          // wrong codes before lockout
  const LOCK_TIME         = 5 * MIN;
  const SESSION_TTL       = 30 * DAY;   // "remember this device"
  const SESSION_TTL_SHORT = 12 * HOUR;  // until the browser closes, capped
  const SESSION_KEY = 'cuParking.auth.session';
  const LOCKS_KEY   = 'cuParking.auth.locks';
  const EMAIL_RE = /^[^\s@<>]+@[^\s@.<>]+(\.[^\s@.<>]+)+$/;

  const Kit = typeof module !== 'undefined' && module.exports ? require('./kit.js') : root.CUKit;

  function createAuth({ directory, code, local, session, now = Date.now }) {
    const kit = Kit.createKit({ local, session, now });
    const users = new Map(directory.map(u => [u.email, u]));
    const locks = kit.lockout({ key: LOCKS_KEY, maxAttempts: MAX_ATTEMPTS, lockTime: LOCK_TIME });
    const sessions = kit.sessions({ key: SESSION_KEY, find: email => users.has(email) });

    const publicUser = u => ({ email: u.email, name: u.name, role: u.role, plates: [...(u.plates || [])] });
    const normalizeEmail = v => (typeof v === 'string' ? v.trim().toLowerCase() : '');
    const isValidEmail = v => typeof v === 'string' && v.length <= 254 && EMAIL_RE.test(v);

    let challenge = null;           // the code currently waiting to be entered: { email, exp }
    const lastSent = new Map();     // email -> time of the last code request (resend cooldown)

    /* Step 1: ask for a code. Only emails in the directory get one. */
    function requestCode(raw) {
      const email = normalizeEmail(raw);
      if (!isValidEmail(email)) return { ok: false, reason: 'invalid_email' };
      if (!users.has(email)) return { ok: false, reason: 'unknown_email' };

      const lock = locks.status(email);
      if (lock.locked) return { ok: false, reason: 'locked', retryIn: lock.retryIn };

      const prev = lastSent.get(email);
      if (prev != null && now() - prev < RESEND_COOLDOWN)
        return { ok: false, reason: 'cooldown', retryIn: Math.ceil((RESEND_COOLDOWN - (now() - prev)) / SEC) };

      lastSent.set(email, now());
      challenge = { email, exp: now() + CODE_TTL };
      return { ok: true, email, expiresIn: Math.round(CODE_TTL / SEC) };
    }

    /* Step 2: check the code. Only a registered email plus the right code opens a session. */
    function verifyCode(input, { remember = false } = {}) {
      if (!challenge) return { ok: false, reason: 'no_challenge' };
      const { email } = challenge;

      const lock = locks.status(email);
      if (lock.locked) return { ok: false, reason: 'locked', retryIn: lock.retryIn };
      if (now() > challenge.exp) { challenge = null; return { ok: false, reason: 'expired' }; }

      const user = users.get(email);
      const good = typeof input === 'string' && /^\d{4}$/.test(input.trim()) && Kit.sameText(input.trim(), code) && !!user;
      if (!good) {
        const f = locks.fail(email);
        return f.locked ? { ok: false, reason: 'locked', retryIn: f.retryIn } : { ok: false, reason: 'wrong', left: f.left };
      }

      locks.clear(email);
      lastSent.delete(email);   // so signing out and straight back in is not blocked by the cooldown
      challenge = null;
      sessions.start(email, { remember: !!remember, ttl: remember ? SESSION_TTL : SESSION_TTL_SHORT });
      return { ok: true, user: publicUser(user) };
    }

    /* The signed-in user (a copy, never the directory entry), or null. */
    function currentUser() {
      const email = sessions.current();
      return email ? publicUser(users.get(email)) : null;
    }
    function logout() { sessions.clear(); challenge = null; }

    return { normalizeEmail, isValidEmail, requestCode, verifyCode, currentUser, logout };
  }

  const api = { createAuth, CODE_TTL, RESEND_COOLDOWN, MAX_ATTEMPTS, LOCK_TIME, SESSION_TTL, SESSION_TTL_SHORT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CUAuth = api;
})(typeof window !== 'undefined' ? window : globalThis);
