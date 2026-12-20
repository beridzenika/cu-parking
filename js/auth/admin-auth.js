/* Administrator sign-in: username + password, kept apart from the student/staff flow.
   Stricter on purpose: a short session that is never "remembered", and a longer lockout.
   Lockout and sessions come from kit.js. No DOM access, so it is unit-tested in Node. */
(function (root) {
  'use strict';
  const SEC = 1e3;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;

  /* ---------- rules ---------- */
  const MAX_ATTEMPTS = 5;
  const LOCK_TIME    = 10 * MIN;
  const SESSION_TTL  = 8 * HOUR;       // one working day, then sign in again
  const MAX_FIELD    = 128;            // longest username or password we will even look at
  const SESSION_KEY = 'cuParking.admin.session';
  const LOCKS_KEY   = 'cuParking.admin.locks';

  const isNode = typeof module !== 'undefined' && module.exports;
  const Kit = isNode ? require('./kit.js')    : root.CUKit;
  const Sha = isNode ? require('./sha256.js') : root.CUSha;

  /* `admins` is a list of { username, name, salt, hash } (see admin-seed.js). */
  function createAdminAuth({ admins, local, session, now = Date.now }) {
    const kit = Kit.createKit({ local, session, now });
    const byName = new Map(admins.map(a => [a.username, a]));
    const locks = kit.lockout({ key: LOCKS_KEY, maxAttempts: MAX_ATTEMPTS, lockTime: LOCK_TIME });
    const sessions = kit.sessions({ key: SESSION_KEY, find: name => byName.has(name) });

    const normalize = v => (typeof v === 'string' ? v.trim().toLowerCase() : '');
    const usable = v => typeof v === 'string' && v.length > 0 && v.length <= MAX_FIELD;
    const publicAdmin = a => ({ username: a.username, name: a.name });

    /* A fixed salt/hash so an unknown username costs the same work as a known one (no timing tell). */
    const DECOY = { salt: '0'.repeat(16), hash: '0'.repeat(64) };

    function login(username, password) {
      if (!usable(username) || !usable(password)) return { ok: false, reason: 'invalid_input' };
      const name = normalize(username);

      const lock = locks.status(name);
      if (lock.locked) return { ok: false, reason: 'locked', retryIn: lock.retryIn };

      const admin = byName.get(name);
      const { salt, hash } = admin || DECOY;
      const matches = Kit.sameText(Sha.hashPassword(password, salt), hash) && !!admin;

      if (!matches) {
        // Same answer for "no such admin" and "wrong password" so usernames cannot be probed.
        const f = locks.fail(name);
        return f.locked ? { ok: false, reason: 'locked', retryIn: f.retryIn } : { ok: false, reason: 'invalid', left: f.left };
      }

      locks.clear(name);
      sessions.start(name, { remember: false, ttl: SESSION_TTL });   // never in localStorage
      return { ok: true, admin: publicAdmin(admin) };
    }

    /* The signed-in administrator (a copy), or null. */
    function currentAdmin() {
      const name = sessions.current();
      return name ? publicAdmin(byName.get(name)) : null;
    }
    const logout = () => sessions.clear();

    return { login, currentAdmin, logout };
  }

  const api = { createAdminAuth, MAX_ATTEMPTS, LOCK_TIME, SESSION_TTL };
  if (isNode) module.exports = api;
  else root.CUAdminAuth = api;
})(typeof window !== 'undefined' ? window : globalThis);
