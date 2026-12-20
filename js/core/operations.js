/* Operations: the things that change the lot: no-show and overstay upkeep, entry and exit at the gate,
   creating bookings, and the traffic simulator. No DOM here; the page code (js/app.js) calls these and
   decides what to show (including the route on the map, which these functions only return). */

/* ================= RULES ================= */

const ARRIVAL_WINDOW = 3 * HOUR;   // a car counts as "arriving for its booking" this long before the start
const MAX_NOTICES    = 30;         // notices kept per app (oldest dropped), so saved data stays small

/* Traffic simulator: each press moves the clock this far, this many times, with these arrival rules. */
const SIM_STEPS         = 6;
const SIM_STEP_MS       = 5 * MIN;
const SIM_LOOKAHEAD     = 10 * MIN;   // bookings starting within this get a simulated arrival
const SIM_FILL_TARGET   = 0.9;        // aim for this share of the typical occupancy curve
const SIM_MIN_STAY      = 45 * MIN;   // a car must have stayed this long before the simulator lets it leave
const SIM_WALKIN_CONF   = 0.95;       // simulated plate-reader confidence for cars without a booking

/* ================= UPKEEP (runs on every render) ================= */

/* Runs on every render. Keeps the books consistent with the (simulated) clock:
   - the clock never reads before real time (also for old saved data);
   - a booking becomes a no-show after its hold time, and comes back if the clock is moved back;
   - a booking whose bay is still occupied by another car gets a new bay (see reassignBlocked). */
function tick() {
  S.offset = Schedule.shiftOffset(S.offset, 0);
  const tm = now();
  for (const r of S.res) {
    // Only bookings that can still change need the (costly) hold-time estimate.
    if (r.status !== 'booked' && !(r.status === 'noshow' && r.auto)) continue;
    const hold = holdMin(r);
    if (Schedule.noShowUndo(r, tm, hold)) {
      r.status = 'booked';
      delete r.auto;
    } else if (Schedule.noShowDue(r, tm, hold)) {
      r.status = 'noshow';
      r.auto = true;
      const at = r.start + hold * MIN;
      if (!S.ev.some(e => e.k === 'noshow' && e.t === at && e.p.plate === r.plate))
        logEv('noshow', { plate: r.plate, spot: r.spot, hold }, at);
    }
  }
  reassignBlocked(tm);
  remindDrivers(tm);
}
/* Tell the owner of a booking something happened to it (shown as a banner until they dismiss it). */
function notify(r, kind, p) {
  S.notices = S.notices || [];
  S.notices.push({ id: S.seq++, resId: r.id, kind, at: now(), ...p });
  if (S.notices.length > MAX_NOTICES) S.notices.shift();
}
/* The previous car has not left (overstay) and the next booking is about to start: the person who booked cannot
   wait for someone else to move a car, so give the booking another allowed free bay. If none is free it is flagged
   for the admin, and recovers by itself when the car leaves. */
function reassignBlocked(tm) {
  for (const { res: r } of Schedule.blockedBookings(S.res, S.ses, tm)) {
    const to = bestSpotFor(r, r.id); // the occupied bay is excluded by canHold; so are bays booked by others
    if (to) {
      const from = r.spot;
      r.spot = to;
      r.moved = { from, at: tm };
      delete r.blocked;
      logEv('moved', { plate: r.plate, from, to });
      notify(r, 'moved', { from, to });
    } else if (!r.blocked) {
      r.blocked = true;
      logEv('blocked', { plate: r.plate, spot: r.spot });
      notify(r, 'blocked', { spot: r.spot });
    }
  }
  for (const r of S.res)
    if (r.blocked && !S.ses.some(s => !s.exit && s.spot === r.spot && s.plate !== r.plate))
      delete r.blocked;
}

/* ================= GATE: ENTRY AND EXIT ================= */

/* Should a person be asked "are you sure?" about this plate? Yes when it is not the usual Georgian format and the
   car is unfamiliar (not registered and without a booking). Foreign and custom plates are allowed, never refused. */
function plateNeedsConfirm(plate0) {
  const plate = normPlate(plate0);
  if (!plate || isStandardPlate(plate) || S.veh[plate]) return false;
  return !S.res.some(r => r.plate === plate && r.status === 'booked');
}

/* A car arrives. `conf` is how sure the plate reader was (0..1), `force` is an admin confirming a doubtful read.
   Returns the decision, the rules that fired and, when admitted, the route (the page decides to draw it). */
function doEntry(plate0, conf, force) {
  const tm = now();
  const plate = normPlate(plate0);
  if (!plate) return { err: 'bad_plate' };
  const v = S.veh[plate];
  const inside = !!activeSes(plate);
  const res = S.res
    .filter(r => r.plate === plate && r.status === 'booked' && r.start - ARRIVAL_WINDOW <= tm && tm <= r.end)
    .sort((a, b) => Math.abs(a.start - tm) - Math.abs(b.start - tm))[0] || null;
  const released = res ? null : releasedBookingOf(plate, tm);
  const delta = res ? Math.round((tm - res.start) / MIN) : null;
  const resFree = res ? !S.ses.some(s => s.spot === res.spot && !s.exit) : false;
  const { f, fired } = infer({
    known: !!v,
    role: v?.role || 'guest',
    permit: !!v?.permit,
    ev: !!v?.ev,
    hasRes: !!res,
    delta,
    resFree,
    occ: occNow(),
    conf: force ? 1 : conf,
    inside,
  });
  let spot = null;
  if (f.decision !== 'deny') {
    spot = f.useRes ? res.spot : pickSpot(f, tm);
    if (!spot) {
      f.decision = 'deny';
      f.reason = 'full';
    }
  }
  const out = { plate, f, fired, spot, res, released, delta, v, tm };
  if (f.decision === 'admit') {
    S.ses.push({
      id: S.seq++,
      plate,
      spot,
      entry: tm,
      role: f.role,
      resId: res ? res.id : null,
      delta,
    });
    if (res) {
      res.status = 'arrived';
      res.arr = delta;
      res.spot = spot;
    }
    logEv('in', { plate, spot });
    out.route = routeTo(spot);
    out.ucs = routeTo(spot, ENT, false);   // only to compare with A* on screen
  }
  return out;
}
/* A booking of this car that was released as a no-show but whose time has not run out: the driver did come, just
   after the hold time. They are treated as a walk-in (their bay may already be someone else's), and the gate
   tells the operator why. */
function releasedBookingOf(plate, tm) {
  return S.res.find(r => r.plate === plate && r.status === 'noshow' && r.start - ARRIVAL_WINDOW <= tm && tm <= r.end) || null;
}
/* What a departing car owes right now (nothing is changed until doExit). */
function exitQuote(plate0) {
  const plate = normPlate(plate0);
  if (!plate) return { err: 'bad_plate' };
  const s = activeSes(plate);
  if (!s) return { err: 'not_inside' };
  const tm = now();
  const role = s.role || roleOf(plate);
  return { plate, s, role, fee: calcFee(s.entry, tm, role), tm };
}
/* The car pays (`method`) and leaves; its booking, if any, is completed. */
function doExit(q, method) {
  const s = q.s;
  s.exit = now();
  s.fee = calcFee(s.entry, s.exit, q.role).total;
  s.paid = true;
  s.pay = method;
  const r = S.res.find(x => x.id === s.resId);
  if (r) r.status = 'completed';
  logEv('out', { plate: s.plate, spot: s.spot, fee: gel(s.fee) });
}
/* ================= BOOKING ================= */

/* Business rules that do not depend on the bay: one car cannot hold two overlapping bookings, a car that is
   already inside cannot book a stay starting right away, and one person can hold only a few upcoming bookings.
   Returns 'conflict' | 'inside' | 'limit' | null. */
function bookingProblem(d) {
  const tm = now();
  if (Schedule.conflictFor(S.res, d, d.id)) return 'conflict';
  if (Schedule.carInsideBlocks(S.ses, d, tm)) return 'inside';
  const person = d.owner && DIRECTORY.find(u => u.email === d.owner);
  const theirs = person ? S.res.filter(x => Access.ownsReservation(person, x)) : [];
  if (person && Schedule.limitReached(theirs, tm)) return 'limit';
  return null;
}
/* Why a bay cannot be booked for request `d`: 'type' (reserved for other drivers, by the rule base),
   'taken' (booked or occupied around that time), or null when it is fine. */
function spotCheck(spotId, d) {
  if (!SP[spotId]) return 'taken';
  if (!resFacts(d).allowed.has(SP[spotId].type)) return 'type';
  return canHold(spotId, d) ? null : 'taken';
}
/* A booking made by a signed-in user (it carries their `owner` email) may only use what their own records
   allow, whatever the page sent: the car must be theirs or nobody's, their role is the one in the directory, and a
   special need (accessible, EV) comes from the car's registration, never from a form field or a chat sentence.
   Admin bookings have no owner and are taken as given. Fixes `r` in place; returns {ok} or {ok:false,reason}. */
function applyOwnerRules(r) {
  if (!r.owner) return { ok: true };
  const person = DIRECTORY.find(u => u.email === r.owner);
  if (!person) return { ok: false, reason: 'bad_owner' };
  if (!Access.canBookPlate(person, r.plate, DIRECTORY)) return { ok: false, reason: 'plate_taken' };
  r.role = person.role;
  r.needs = Booking.needsFor(S.veh[r.plate]);
  return { ok: true };
}

/* Book request `d`. With `spotId` it takes exactly that bay (after checking it), otherwise the best free one.
   Every booking path ends here, so this re-checks everything itself instead of trusting the caller:
   the time rules first (Booking.validate), then the car and person rules, then the bay.
   Returns {ok:true,res} or {ok:false,reason}, reason being a Booking.validate reason, 'conflict' | 'inside'
   | 'limit', 'bad_owner' | 'plate_taken' | 'bad_driver' (unknown role or need), 'type' | 'taken', or 'none' (no allowed bay is free). */
function reserve(d, spotId) {
  // The caller's fields come first so it can never set the id, status or creation time; the plate is stored in
  // its normal form so "gg 104 st" and "GG-104-ST" are one car for the overlap and limit rules.
  const r = { ...d, plate: normPlate(d.plate), id: S.seq, status: 'booked', created: now() };
  const timeCheck = Booking.validate(r, now());
  if (!timeCheck.ok) return { ok: false, reason: timeCheck.reason };
  const ownerCheck = applyOwnerRules(r);
  if (!ownerCheck.ok) return ownerCheck;
  if (!ROLES.includes(r.role) || !NEEDS.includes(r.needs)) return { ok: false, reason: 'bad_driver' };
  const bad = bookingProblem(r);
  if (bad) return { ok: false, reason: bad };
  if (spotId) {
    const why = spotCheck(spotId, r);
    if (why) return { ok: false, reason: why };
    r.spot = spotId;
  } else {
    r.spot = bestSpotFor(r);
    if (!r.spot) return { ok: false, reason: 'none' };
  }
  S.seq++;
  S.res.push(r);
  logEv('res', { plate: r.plate, spot: r.spot, when: when(r.start, 'en') });
  return { ok: true, res: r };
}

/* ================= TRAFFIC SIMULATOR (admin only: gated in js/app.js) ================= */

/* Decide once how a booking will behave: on time, late (8-30 min) or never turning up. */
function planArrival(res, random) {
  const p = arrivalP(res);
  const u = random();
  res._d = u < p.ontime ? 'ontime' : u < p.ontime + p.late ? 'late' : 'noshow';
  res._l = res._d === 'ontime' ? Math.round((random() - 0.6) * 8) : Math.round(8 + random() * 22);
}

/* Advance the clock in small steps; at each step bookings arrive, walk-ins come and old cars leave,
   following the typical occupancy curve for that hour. */
function simulate() {
  const random = Math.random;
  for (let step = 0; step < SIM_STEPS; step++) {
    S.offset += SIM_STEP_MS;
    const tm = now();

    for (const res of S.res.filter(x => x.status === 'booked' && x.start <= tm + SIM_LOOKAHEAD)) {
      if (res._d == null) planArrival(res, random);
      if (res._d !== 'noshow' && tm >= res.start + res._l * MIN) doEntry(res.plate, 1);
    }

    const hour = new Date(tm).getHours() + new Date(tm).getMinutes() / 60;
    const target =
      synthMean(new Date(tm).getDay(), hour, isRainy(conditionsAt(tm)), !!conditionsAt(tm).exam) * SPOTS.length * SIM_FILL_TARGET;
    const inside = S.ses.filter(s => !s.exit);
    if (inside.length < target - 1) {
      const arrivals = 1 + ((random() * 3) | 0);
      for (let j = 0; j < arrivals; j++) doEntry(randPlate(random), SIM_WALKIN_CONF);
    } else {
      const departures = 1 + ((random() * 2) | 0);
      for (let j = 0; j < departures && inside.length; j++) {
        const old = inside.filter(x => tm - x.entry > SIM_MIN_STAY);
        if (!old.length) break;
        const s = old[(random() * old.length) | 0];
        inside.splice(inside.indexOf(s), 1);
        const q = exitQuote(s.plate);
        if (!q.err) doExit(q, 'card');
      }
    }
    tick();
  }
}
