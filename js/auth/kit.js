/* Shared building blocks for every sign-in flow (students/staff and administrators):
   storage that never throws, brute-force lockout, and expiring sessions.
   No DOM access: the clock and storage are injected so it can be unit-tested in Node. */
(function (root) {
  'use strict';
  const SEC = 1e3;
  const TOKEN_RE = /^[0-9a-f]{32,}$/;

  /* 32 hex chars from the browser's secure random source (or Node's, in tests). */
  function randomToken() {
    const cr = root.crypto || (typeof require === 'function' ? require('node:crypto').webcrypto : null);
    if (!cr) throw new Error('No secure random source available');
    return Array.from(cr.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  }

  /* Constant-time-ish string comparison that does not leak where the first difference is. */
  function sameText(a, b) {
    let diff = a.length ^ b.length;
    for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return diff === 0;
  }

  /* `local` persists, `session` ends with the browser session. */
  function createKit({ local, session, now = Date.now }) {
    /* --- storage that falls back to memory when blocked (private mode, disabled cookies) --- */
    const mem = new Map();
    const read  = (store, key) => { try { return store.getItem(key); } catch { return mem.get(key) ?? null; } };
    const write = (store, key, v) => { try { store.setItem(key, v); } catch { mem.set(key, v); } };
    const drop  = (store, key) => { try { store.removeItem(key); } catch { /* memory below */ } mem.delete(key); };
    const parse = raw => { try { return JSON.parse(raw); } catch { return null; } };

    /* --- lockout: N wrong tries lock an id for a while; persisted so a reload cannot reset it --- */
    function lockout({ key, maxAttempts, lockTime }) {
      const load = () => {
        const saved = parse(read(local, key));
        const t = now();
        const live = {};
        if (saved && typeof saved === 'object' && !Array.isArray(saved))
          for (const [id, rec] of Object.entries(saved)) if (rec && rec.until > t) live[id] = rec; // drop expired locks
          else if (rec && rec.until === 0 && rec.fails > 0) live[id] = rec;                         // keep partial counts
        return live;
      };
      const save = recs => Object.keys(recs).length ? write(local, key, JSON.stringify(recs)) : drop(local, key);
      const retryIn = rec => Math.ceil((rec.until - now()) / SEC);

      return {
        /* { locked: true, retryIn } while locked, otherwise { locked: false } */
        status(id) {
          const rec = load()[id];
          return rec && rec.until > now() ? { locked: true, retryIn: retryIn(rec) } : { locked: false };
        },
        /* Count a failed try. Returns the lock (when this try tripped it) or the tries left. */
        fail(id) {
          const recs = load();
          const rec = recs[id] || { fails: 0, until: 0 };
          rec.fails += 1;
          if (rec.fails >= maxAttempts) { rec.until = now() + lockTime; rec.fails = 0; }
          recs[id] = rec; save(recs);
          return rec.until > now() ? { locked: true, retryIn: retryIn(rec) } : { locked: false, left: maxAttempts - rec.fails };
        },
        clear(id) { const recs = load(); delete recs[id]; save(recs); },
      };
    }

    /* --- sessions: a random token + expiry saved under `key`; `find(id)` says whether the id is still valid --- */
    function sessions({ key, find }) {
      const clear = () => { drop(session, key); drop(local, key); };
      return {
        /* remember → localStorage (survives restarts); otherwise sessionStorage (this browser session only). */
        start(id, { remember, ttl }) {
          clear();
          const rec = { id, token: randomToken(), exp: now() + ttl };
          write(remember ? local : session, key, JSON.stringify(rec));
        },
        /* The id of the valid session, else null. Broken, expired or orphaned records are deleted. */
        current() {
          for (const store of [session, local]) {
            const raw = read(store, key);
            if (raw == null) continue;
            const rec = parse(raw);
            const ok = rec && typeof rec === 'object' && typeof rec.id === 'string' && find(rec.id)
              && typeof rec.token === 'string' && TOKEN_RE.test(rec.token) && Number.isFinite(rec.exp) && rec.exp > now();
            if (ok) return rec.id;
            drop(store, key);
          }
          return null;
        },
        clear,
      };
    }

    return { lockout, sessions };
  }

  const api = { createKit, randomToken, sameText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CUKit = api;
})(typeof window !== 'undefined' ? window : globalThis);
