/* AI 4 · OPTIMIZATION: assigns upcoming bookings to bays with simulated annealing. The cost is walking
   distance (plus a penalty for a bay that is not the preferred type) and a big penalty for two bookings
   on one bay at the same time. Allowed bays per booking come from the rule base (js/ai/knowledge.js). */

/* ================= RULES ================= */

/* The bookings in play are those that have not started more than this long ago (older ones are settled). */
const OPT_RECENT_START = 30 * MIN;
const OPT_MIN_BOOKINGS = 2;         // rearranging needs at least two bookings to swap
const OPT_ITERATIONS   = 6000;      // annealing steps
const OPT_START_TEMP   = 30;
const OPT_COOLING      = 0.9988;    // temperature is multiplied by this each step
const CLASH_PENALTY    = 100;       // cost of two bookings sharing a bay at the same time (huge on purpose)
const OPT_TRACE_EVERY  = 60;        // record the cost every N steps for the chart
function optimize() {
  const tm = now();
  const R0 = S.res.filter(r => r.status === 'booked' && r.start > tm - OPT_RECENT_START);
  const dom = R0.map(r => {
    const f = resFacts(r);
    return SPOTS.filter(
      sp =>
        f.allowed.has(sp.type) &&
        !(r.start < tm + OCCUPIED_LOOKAHEAD && S.ses.some(s => s.spot === sp.id && !s.exit)) &&
        !S.res.some(o => o.status === 'arrived' && o.spot === sp.id && overlap(o, r)),
    ).map(sp => sp.id);
  });
  const R = R0.filter((r, i) => dom[i].length);
  const D = dom.filter(d => d.length);
  if (R.length < OPT_MIN_BOOKINGS) return null;
  const pref = R.map(r => resFacts(r).prefer);
  const wt = R.map(distanceWeight);
  const conflicts = a => {
    let n = 0;
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++) if (a[i] === a[j] && overlap(R[i], R[j])) n++;
    return n;
  };
  const cost = a => {
    let c = 0;
    for (let i = 0; i < a.length; i++) c += typeCost(SP[a[i]], pref[i], wt[i]);
    return c + conflicts(a) * CLASH_PENALTY;
  };
  let cur = R.map((r, i) => (D[i].includes(r.spot) ? r.spot : D[i][0]));
  let cc = cost(cur);
  const start = cc;
  const startConf = conflicts(cur);
  let best = cur.slice();
  let bc = cc;
  const trace = [cc];
  let T = OPT_START_TEMP;
  const rng = Math.random;
  for (let it = 0; it < OPT_ITERATIONS; it++) {
    const n = cur.slice();
    const i = (rng() * R.length) | 0;
    if (rng() < 0.5) {
      const j = (rng() * R.length) | 0;
      if (D[i].includes(n[j]) && D[j].includes(n[i])) [n[i], n[j]] = [n[j], n[i]];
    } else n[i] = D[i][(rng() * D[i].length) | 0];
    const nc = cost(n);
    if (nc <= cc || rng() < Math.exp((cc - nc) / T)) {
      cur = n;
      cc = nc;
    }
    if (cc < bc) {
      bc = cc;
      best = cur.slice();
    }
    T *= OPT_COOLING;
    if (it % OPT_TRACE_EVERY === 0) trace.push(cc);
  }
  trace.push(bc);
  let moved = 0;
  R.forEach((r, i) => {
    if (r.spot !== best[i]) {
      const from = r.spot;
      r.spot = best[i];
      moved++;
      notify(r, 'rearranged', { from, to: r.spot });   // the driver must not turn up at a bay that is no longer theirs
    }
  });
  S.opt = {
    start,
    best: bc,
    trace,
    moved,
    n: R.length,
    startConf,
    endConf: conflicts(best),
    at: tm,
  };
  logEv('opt', { n: R.length, moved, from: Math.round(start), to: Math.round(bc) });
  return S.opt;
}
