/* Scheduling rules: overlaps, one-car-one-place, overstay re-allocation, the map at a chosen time,
   and the limits of the simulated clock.
   Everything here is a pure function (no DOM, no app state), so it is unit-tested in Node
   (tests/schedule.test.js). The app passes in its reservations and sessions. */
(function (root) {
  'use strict';
  const MIN = 6e4;
  const HOUR = 36e5;

  /* ---------- rules ---------- */
  const BUFFER       = 30 * MIN;   // gap kept between two bookings on one bay (and how early a bay shows as reserved)
  const LEAD         = 15 * MIN;   // a booking is "about to start" this long before its time (overstay check)
  const INSIDE_LEAD  = 30 * MIN;   // a car already inside cannot book a stay starting sooner than this
  const MAX_ACTIVE   = 5;          // upcoming bookings one person may hold
  const WALKIN_STAY  = 2 * HOUR;   // how long a car without a booking is expected to stay
  const OVERSTAY_ETA = 30 * MIN;   // an overstaying car is assumed to leave this long after "now"

  const isLive = r => r.status === 'booked' || r.status === 'arrived';

  /* ---------- overlaps ---------- */

  /* Do two time windows overlap? `buffer` widens the check (30 min between bookings on one bay). */
  const overlaps = (a, b, buffer = 0) => a.start - buffer < b.end && b.start - buffer < a.end;

  /* The booking of the SAME car that overlaps `draft`, on any bay (back-to-back is fine). `ignoreId` skips one booking. */
  const conflictFor = (list, draft, ignoreId) =>
    list.find(r => r.id !== ignoreId && r.plate === draft.plate && isLive(r) && overlaps(r, draft, 0));

  /* A car that is parked right now cannot book a stay that starts within the next 30 minutes. */
  const carInsideBlocks = (sessions, draft, nowMs) =>
    sessions.some(s => s.plate === draft.plate && !s.exit) && draft.start < nowMs + INSIDE_LEAD;

  /* Has this person reached the cap? `list` is their bookings. */
  const limitReached = (list, nowMs) => list.filter(r => r.status === 'booked' && r.end > nowMs).length >= MAX_ACTIVE;

  /* Why booking `res` cannot run until `newEnd`: 'taken' when another booking on the same bay starts too soon
     after it, 'conflict' when the same car has another booking in the extra time, else null. */
  function extensionProblem(res, newEnd, list) {
    const extra = { start: res.end, end: newEnd };
    const others = list.filter(r => r.id !== res.id && isLive(r));
    if (others.some(r => r.spot === res.spot && overlaps(extra, r, BUFFER))) return 'taken';
    if (others.some(r => r.plate === res.plate && overlaps(extra, r, 0))) return 'conflict';
    return null;
  }

  /* ---------- overstays ---------- */

  /* The stay that belongs to a booking: by booking id, else the same car marked as arrived. */
  const bookingOf = (s, reservations) =>
    reservations.find(r => r.id === s.resId) || reservations.find(r => r.plate === s.plate && r.status === 'arrived');

  /* Cars still inside after their booked time: [{ session, res, overMs }]. Walk-ins have no deadline. */
  function overstayers(reservations, sessions, nowMs) {
    const out = [];
    for (const session of sessions) {
      if (session.exit) continue;
      const res = bookingOf(session, reservations);
      if (res && res.end < nowMs) out.push({ session, res, overMs: nowMs - res.end });
    }
    return out;
  }

  /* Bookings about to start (or started) on a bay that ANOTHER car still occupies: [{ res, session }].
     These need a new bay, because the occupant is not there to move their car. */
  function blockedBookings(reservations, sessions, nowMs, lead = LEAD) {
    const out = [];
    for (const res of reservations) {
      if (res.status !== 'booked' || res.start - lead > nowMs || res.end <= nowMs) continue;
      const session = sessions.find(s => !s.exit && s.spot === res.spot && s.plate !== res.plate);
      if (session) out.push({ res, session });
    }
    return out;
  }

  /* ---------- automatic no-shows (reversible when the simulated clock goes back) ---------- */
  const noShowDue  = (r, nowMs, holdMin) => r.status === 'booked' && nowMs > r.start + holdMin * MIN;
  const noShowUndo = (r, nowMs, holdMin) => r.status === 'noshow' && r.auto === true && nowMs <= r.start + holdMin * MIN;

  /* ---------- the map at a chosen time ---------- */

  /* When is the car on a bay expected to leave? Its booking's end, or 2 h after a walk-in; an overstayer "soon". */
  function expectedExit(session, reservations, nowMs) {
    const res = bookingOf(session, reservations);
    const end = res ? res.end : session.entry + WALKIN_STAY;
    return end < nowMs ? nowMs + OVERSTAY_ETA : end;
  }

  /* Status of one bay at time T: { st: 'o' | 'r' | 'f', s?: session, r?: booking }.
     For T up to "now" this is the live picture; for later times it uses bookings and expected departures. */
  function statusAt(spotId, T, nowMs, reservations, sessions) {
    const parked = sessions.find(s => s.spot === spotId && !s.exit);
    if (parked && (T <= nowMs || T < expectedExit(parked, reservations, nowMs))) return { st: 'o', s: parked };
    const r = reservations.find(x => x.spot === spotId && x.status === 'booked' && T >= x.start - BUFFER && T <= x.end);
    return r ? { st: 'r', r } : { st: 'f' };
  }

  /* ---------- the simulated clock: forward and back, never before real time ---------- */
  const cleanOffset = o => (Number.isFinite(o) && o > 0 ? o : 0);

  /* Move the clock by `deltaMs` (negative = back); it can never go before real time. */
  const shiftOffset = (offset, deltaMs) =>
    typeof deltaMs === 'number' && Number.isFinite(deltaMs) ? Math.max(0, cleanOffset(offset) + deltaMs) : cleanOffset(offset);

  /* The offset that makes the simulated clock read `targetMs` (0 if that is before real time). */
  const offsetForTarget = (targetMs, realNow) =>
    Number.isFinite(targetMs) && Number.isFinite(realNow) ? Math.max(0, targetMs - realNow) : 0;

  const api = {
    BUFFER, LEAD, INSIDE_LEAD, MAX_ACTIVE,
    overlaps, conflictFor, carInsideBlocks, limitReached, extensionProblem,
    overstayers, blockedBookings, noShowDue, noShowUndo,
    statusAt, shiftOffset, offsetForTarget,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Schedule = api;
})(typeof window !== 'undefined' ? window : globalThis);
