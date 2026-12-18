/* Booking rules: no starts in the past, sensible lengths, quick start/duration choices, and what a
   booking costs or has cost. Everything here is a pure function (no DOM, no app state), so it is
   unit-tested in Node (tests/booking.test.js). The pricing itself is passed in as `quote`. */
(function (root) {
  'use strict';
  const MIN = 6e4, HOUR = 36e5;

  /* ---------- rules ---------- */
  const MIN_STAY = 30 * MIN;
  const MAX_STAY = 12 * HOUR;
  const MAX_DAYS_AHEAD = 7;                 // today plus the next 6 days (matches the date picker)
  const DURATIONS = Object.freeze([1, 2, 3, 4]);                 // hour shortcuts in the booking dialog
  const START_SHORTCUTS = Object.freeze([['now', 0], ['30', 30], ['60', 60], ['120', 120]]); // minutes from now

  /* ---------- time helpers ---------- */
  const floorMinute = ms => Math.floor(ms / MIN) * MIN;
  const earliestStart = nowMs => floorMinute(nowMs);        // a booking may start at the current minute, never before
  const pad = n => String(n).padStart(2, '0');
  const timeValue = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* First millisecond after the last bookable day. */
  function windowEnd(nowMs) {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + MAX_DAYS_AHEAD);
    return d.getTime();
  }

  /* ---------- validation ---------- */
  /* Check a booking request. Returns { ok: true } or { ok: false, reason } where reason is one of
     bad_plate | bad_range | past | too_short | too_long | too_far
     (`past` also carries `earliest`, the first start time that is allowed). */
  function validate({ plate, start, end }, nowMs) {
    if (!plate || typeof plate !== 'string') return { ok: false, reason: 'bad_plate' };
    if (!Number.isFinite(start) || !Number.isFinite(end)) return { ok: false, reason: 'bad_range' };

    const earliest = earliestStart(nowMs);
    if (start < earliest) return { ok: false, reason: 'past', earliest };
    if (end <= start) return { ok: false, reason: 'bad_range' };
    if (end - start < MIN_STAY) return { ok: false, reason: 'too_short' };
    if (end - start > MAX_STAY) return { ok: false, reason: 'too_long' };
    if (start >= windowEnd(nowMs)) return { ok: false, reason: 'too_far' };
    return { ok: true };
  }

  /* "Now", "in 30 min", "in 1 h", "in 2 h" as exact start times. */
  const startOptions = nowMs =>
    START_SHORTCUTS.map(([key, minutes]) => ({ key, start: earliestStart(nowMs) + minutes * MIN }));

  /* ---------- special needs ---------- */
  /* Accessible / EV needs come from the car's registration, never from something a person can tick.
     A disability permit wins over EV when a car has both. */
  const needsFor = vehicle => (vehicle && vehicle.permit ? 'dis' : vehicle && vehicle.ev ? 'ev' : 'none');

  /* ---------- money ---------- */
  /* The stay that belongs to a booking: matched by booking id, else the same car around that time. */
  function findSession(res, sessions) {
    const byId = sessions.find(s => s.resId === res.id);
    if (byId) return byId;
    const slack = 3 * HOUR;
    return sessions.find(s => s.plate === res.plate && s.entry >= res.start - slack && s.entry <= res.end + slack);
  }

  /* What a booking costs: what was really paid (kind 'paid'), a tariff estimate ('estimate'),
     or nothing ('none', for cancelled and no-show bookings). `quote(start, end, role)` → { total }. */
  function costOf(res, sessions, quote) {
    if (res.status === 'cancelled' || res.status === 'noshow') return { amount: 0, kind: 'none' };
    if (res.status === 'completed' || res.status === 'arrived') {
      const stay = findSession(res, sessions);
      if (stay && stay.paid && Number.isFinite(stay.fee)) return { amount: stay.fee, kind: 'paid' };
    }
    return { amount: quote(res.start, res.end, res.role).total, kind: 'estimate' };
  }

  /* Totals for a list of bookings: money already paid, and the estimate for bookings still to come. */
  function summarize(list, sessions, quote) {
    let paid = 0, upcoming = 0;
    for (const res of list) {
      const { amount, kind } = costOf(res, sessions, quote);
      if (kind === 'paid') paid += amount;
      else if (kind === 'estimate' && res.status === 'booked') upcoming += amount;
    }
    return { paid, upcoming };
  }

  const api = {
    MIN_STAY, MAX_STAY, MAX_DAYS_AHEAD, DURATIONS,
    floorMinute, earliestStart, timeValue, validate, startOptions, needsFor, costOf, summarize,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Booking = api;
})(typeof window !== 'undefined' ? window : globalThis);
