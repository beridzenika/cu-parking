/* The control-room board: what the lot looks like to staff. Who is inside and for how long, who is past
   their time, and who has a booking but has not come yet. Pure functions (no DOM, no app state): the app
   passes in its bookings and stays, and tests/board.test.js checks the classification. */
(function (root) {
  'use strict';
  const MIN = 6e4;
  const DAY = 864e5;

  /* ---------- rules ---------- */
  const ENDING_SOON = 15 * MIN;   // "ending" = this close to the booked end
  const SOON        = 30 * MIN;   // an expected booking is "soon" this close to its start

  /* The booking a stay belongs to: by id, else the same car marked as arrived. */
  const bookingOf = (session, reservations) =>
    reservations.find(r => r.id === session.resId) ||
    reservations.find(r => r.plate === session.plate && r.status === 'arrived') || null;

  /* How a car inside stands against its booked time: 'walkin' (no booking, no deadline), 'ok', 'ending', 'over'. */
  function insideState(session, res, nowMs) {
    if (!res) return { state: 'walkin', leftMs: null, overMs: 0 };
    const leftMs = res.end - nowMs;
    if (leftMs < 0) return { state: 'over', leftMs, overMs: -leftMs };
    return { state: leftMs <= ENDING_SOON ? 'ending' : 'ok', leftMs, overMs: 0 };
  }

  /* Order cars so the ones that need attention come first: the longest overdue, then the ones ending soonest,
     then everyone else by time left, and walk-ins last. */
  const urgency = c => (c.state === 'over' ? -1e15 - c.overMs : c.leftMs ?? Infinity);

  /* How a booking that has not arrived stands: 'late' (its start has passed), 'soon' or 'upcoming'. */
  function expectedState(res, nowMs) {
    if (res.start <= nowMs) return 'late';
    return res.start - nowMs <= SOON ? 'soon' : 'upcoming';
  }

  /* The whole board. `holdMinOf(res)` says how long a bay is held for a late driver (minutes). */
  function build({ reservations, sessions, nowMs, holdMinOf }) {
    const reservationList = Array.isArray(reservations) ? reservations : [];
    const sessionList = Array.isArray(sessions) ? sessions : [];
    const dayStart = new Date(nowMs).setHours(0, 0, 0, 0);

    const inside = sessionList
      .filter(s => !s.exit)
      .map(session => {
        const res = bookingOf(session, reservationList);
        return { session, res, ...insideState(session, res, nowMs) };
      })
      .sort((a, b) => urgency(a) - urgency(b));

    const expected = reservationList
      .filter(r => r.status === 'booked' && r.end > nowMs)
      .sort((a, b) => a.start - b.start)
      .map(res => ({
        res,
        state: expectedState(res, nowMs),
        minutes: Math.round((res.start - nowMs) / MIN),
        holdUntil: res.start + holdMinOf(res) * MIN,
      }));

    const noshows = reservationList.filter(r => r.status === 'noshow' && r.start >= dayStart && r.start < dayStart + DAY);
    const count = state => inside.filter(c => c.state === state).length;

    return {
      inside, expected, noshows,
      counts: {
        inside: inside.length,
        over: count('over'),
        ending: count('ending'),
        expected: expected.length,
        late: expected.filter(e => e.state === 'late').length,
        noshows: noshows.length,
      },
    };
  }

  const api = { ENDING_SOON, SOON, insideState, expectedState, build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Board = api;
})(typeof window !== 'undefined' ? window : globalThis);
