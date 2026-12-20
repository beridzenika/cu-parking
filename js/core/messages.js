/* Messages between drivers and staff: the list itself (adding, limits, unread counts, threads).
   A message is { id, thread, from, kind, key|text, p, plate, at, readUser, readAdmin }.
   - `thread` groups one driver's conversation: their e-mail, or "plate:XX-123-YY" for a car that nobody is
     registered to (staff only).
   - `from` is 'user' (the driver), 'admin' (staff) or 'system' (an automatic reminder).
   - Staff and system messages carry a translation `key` + `p`, so each reader sees them in their own language;
     drivers' and staff's own words are free `text`.
   Pure functions (no DOM, no app state): unit-tested in Node (tests/messages.test.js). */
(function (root) {
  'use strict';

  /* ---------- rules ---------- */
  const MAX_LENGTH     = 500;   // characters in one message
  const MAX_UNANSWERED = 5;     // a driver may send this many in a row before staff answer (no flooding)
  const MAX_KEPT       = 300;   // oldest messages are dropped beyond this, so the saved data stays small
  const SENDERS        = Object.freeze(['user', 'admin', 'system']);

  /* ---------- adding ---------- */

  /* How many messages the driver has sent in this thread since staff (or the system) last wrote. */
  function unansweredCount(list, thread) {
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].thread !== thread) continue;
      if (list[i].from !== 'user') break;
      n++;
    }
    return n;
  }

  /* Add a message. Returns { ok: true, msg } or { ok: false, reason }:
     bad_thread | bad_sender | empty | too_long | too_many. Refused messages are not stored. */
  function add(list, id, fields) {
    const { thread, from, kind = 'info', key = null, p = {}, plate = null, at = 0 } = fields;
    if (typeof thread !== 'string' || !thread) return { ok: false, reason: 'bad_thread' };
    if (!SENDERS.includes(from)) return { ok: false, reason: 'bad_sender' };
    const text = typeof fields.text === 'string' ? fields.text.trim() : '';
    if (!key && !text) return { ok: false, reason: 'empty' };
    if (text.length > MAX_LENGTH) return { ok: false, reason: 'too_long' };
    if (from === 'user' && unansweredCount(list, thread) >= MAX_UNANSWERED) return { ok: false, reason: 'too_many' };
    const msg = {
      id, thread, from, kind, key, text: key ? null : text, p, plate, at,
      readUser: from === 'user',        // a driver has read what they wrote themselves
      readAdmin: from !== 'user',       // staff have "read" what staff and the system wrote
    };
    list.push(msg);
    if (list.length > MAX_KEPT) list.splice(0, list.length - MAX_KEPT);
    return { ok: true, msg };
  }

  /* ---------- reading ---------- */
  const inThread = (list, thread) =>
    list.filter(m => m.thread === thread).sort((a, b) => a.at - b.at || a.id - b.id);

  /* How many messages `side` ('admin' or 'user') has not read yet. Pass a driver's own messages for 'user'. */
  const unread = (list, side) => list.filter(m => !(side === 'admin' ? m.readAdmin : m.readUser)).length;

  /* Mark a thread read by `side`; returns how many messages changed (0 = nothing to save). */
  function markRead(list, thread, side) {
    const flag = side === 'admin' ? 'readAdmin' : 'readUser';
    let changed = 0;
    for (const m of list) if (m.thread === thread && !m[flag]) { m[flag] = true; changed++; }
    return changed;
  }

  /* The conversations, newest activity first: [{ thread, plate, last, count, unreadAdmin }]. */
  function threads(list) {
    const byThread = new Map();
    for (const m of list) {
      const entry = byThread.get(m.thread) || { thread: m.thread, plate: null, last: m, count: 0, unreadAdmin: 0 };
      entry.count++;
      if (!m.readAdmin) entry.unreadAdmin++;
      if (m.plate) entry.plate = m.plate;
      if (m.at > entry.last.at || (m.at === entry.last.at && m.id > entry.last.id)) entry.last = m;
      byThread.set(m.thread, entry);
    }
    return [...byThread.values()].sort((a, b) => b.last.at - a.last.at || b.last.id - a.last.id);
  }

  const api = { MAX_LENGTH, MAX_UNANSWERED, MAX_KEPT, add, inThread, unread, markRead, threads };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Messages = api;
})(typeof window !== 'undefined' ? window : globalThis);
