/* AI 2 · KNOWLEDGE: an IF-THEN rule base with forward chaining. It decides who may use which kind of bay,
   whether a car is admitted at the gate, and (with the helpers at the bottom) which bay to give them. */

/* ================= RULES ================= */

/* Thresholds the rules use (named so the rule text below reads like the policy). */
const ON_TIME_MIN       = 5;     // arriving within +-5 min of the booking counts as on time
const FULL_FOR_GUESTS   = 0.9;   // from this occupancy, walk-in guests are turned away
const MIN_PLATE_CONF    = 0.6;   // below this plate-reader confidence, a person must confirm
const OFF_TYPE_PENALTY  = 6;     // metres-equivalent cost of a bay that is not the preferred type
const HELD_AHEAD        = 3 * HOUR;   // a walk-in may not take a bay booked to start within this
const OCCUPIED_LOOKAHEAD = 2 * HOUR;  // a bay taken by a parked car is not offered to bookings starting before this

const RULES = [
  {
    id: 'R1',
    if: f => !f.known && f.role !== 'guest',
    then: f => {
      f.role = 'guest';
    },
  },
  {
    id: 'R2',
    if: f => true,
    then: f => {
      f.allowed.add('reg');
    },
  },
  {
    id: 'R3',
    if: f => f.role === 'vip',
    then: f => {
      f.allowed.add('vip');
      f.prefer = 'vip';
    },
  },
  {
    id: 'R4',
    if: f => f.permit,
    then: f => {
      f.allowed.add('dis');
      f.prefer = 'dis';
    },
  },
  {
    id: 'R5',
    if: f => f.ev && !f.permit,
    then: f => {
      f.allowed.add('ev');
      f.prefer = f.prefer || 'ev';
    },
  },
  {
    id: 'R6',
    if: f => f.hasRes && f.delta < -ON_TIME_MIN,
    then: f => {
      f.arrival = 'early';
    },
  },
  {
    id: 'R7',
    if: f => f.hasRes && f.delta > ON_TIME_MIN,
    then: f => {
      f.arrival = 'late';
    },
  },
  {
    id: 'R8',
    if: f => f.hasRes && Math.abs(f.delta) <= ON_TIME_MIN,
    then: f => {
      f.arrival = 'ontime';
    },
  },
  {
    id: 'R9',
    if: f => f.hasRes && f.resFree,
    then: f => {
      f.useRes = true;
    },
  },
  {
    id: 'R10',
    if: f => !f.hasRes && f.role === 'guest' && f.occ >= FULL_FOR_GUESTS,
    then: f => {
      f.decision = 'deny';
      f.reason = 'full_guest';
    },
  },
  {
    id: 'R11',
    if: f => f.conf != null && f.conf < MIN_PLATE_CONF && f.decision !== 'deny',
    then: f => {
      f.decision = 'confirm';
      f.reason = 'low_conf';
    },
  },
  {
    id: 'R12',
    if: f => f.inside,
    then: f => {
      f.decision = 'deny';
      f.reason = 'inside';
    },
  },
];
/* ================= FORWARD CHAINING ================= */

/* Start from the known facts and keep firing rules whose IF is true until nothing new fires.
   Returns the final facts `f` and the ids of the rules that fired, in order (shown as the "why" trace). */
function infer(facts) {
  const f = {
    allowed: new Set(),
    prefer: null,
    decision: 'admit',
    arrival: null,
    useRes: false,
    known: true,
    role: 'guest',
    ...facts,
  };
  const fired = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of RULES) {
      if (!fired.includes(r.id) && r.if(f)) {
        r.then(f);
        fired.push(r.id);
        changed = true;
      }
    }
  }
  return { f, fired };
}

/* ================= CHOOSING A BAY ================= */

/* How "far" a bay is for this person: walking distance, plus a penalty when it is not their preferred type.
   `weight` makes distance count double for VIPs and accessible users. */
const typeCost = (sp, prefer, weight = 1) =>
  WALK[sp.id] * weight + (prefer && sp.type !== prefer ? OFF_TYPE_PENALTY : 0);

const distanceWeight = r => (r.role === 'vip' || r.needs === 'dis' ? 2 : 1);

/* Two bookings clash on a bay if they overlap, or come closer than the buffer (rule in schedule.js). */
const overlap = (a, b) => Schedule.overlaps(a, b, Schedule.BUFFER);

/* The cheapest of `candidates` (bay ids, or null if there are none). Ties keep the first. */
function cheapest(candidates, cost) {
  let best = null;
  let bestCost = Infinity;
  for (const id of candidates) {
    const c = cost(SP[id]);
    if (c < bestCost) { bestCost = c; best = id; }
  }
  return best;
}

/* A car arrives without (a usable) booking: the nearest free bay the rules allow that nobody booked soon. */
function pickSpot(f, tm) {
  const free = SPOTS.filter(sp => {
    if (!f.allowed.has(sp.type) || spotStatus(sp.id, tm).st !== 'f') return false;
    const bookedSoon = S.res.some(
      r => r.spot === sp.id && r.status === 'booked' &&
           r.start - Schedule.BUFFER < tm + HELD_AHEAD && r.end > tm,
    );
    return !bookedSoon;
  });
  return cheapest(free.map(sp => sp.id), sp => typeCost(sp, f.prefer));
}

/* What the rules say about a booking request (allowed bay types, preferred type). */
function resFacts(r) {
  const v = S.veh[r.plate];
  return infer({
    known: true,
    role: r.role,
    permit: r.needs === 'dis' || !!v?.permit,
    ev: r.needs === 'ev' || !!v?.ev,
  }).f;
}

/* Can bay `spotId` hold request `r` for its whole window? `ignoreId` skips one booking (when re-assigning it). */
function canHold(spotId, r, ignoreId) {
  // A car parked there now is assumed to still be there for bookings starting soon.
  if (r.start < now() + OCCUPIED_LOOKAHEAD && S.ses.some(s => s.spot === spotId && !s.exit)) return false;
  return !S.res.some(
    o => o.id !== ignoreId && o.spot === spotId && (o.status === 'booked' || o.status === 'arrived') && overlap(o, r),
  );
}

/* Every bay the rules allow for this request and that is free for its whole window, best (closest,
   preferred type) first. */
function availableSpots(r, ignoreId) {
  const f = resFacts(r);
  const weight = distanceWeight(r);
  return SPOTS.filter(sp => f.allowed.has(sp.type) && canHold(sp.id, r, ignoreId))
    .sort((a, b) => typeCost(a, f.prefer, weight) - typeCost(b, f.prefer, weight))
    .map(sp => sp.id);
}

/* The best bay for the request, or null when none is free. */
const bestSpotFor = (r, ignoreId) => availableSpots(r, ignoreId)[0] ?? null;
