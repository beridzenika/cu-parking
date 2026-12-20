/* AI 3 · UNCERTAINTY: a Bayesian network that estimates whether a booked driver arrives on time, late or not
   at all, from weather, time of day, exam day and how reliable they were before. Exact inference by
   enumeration (the network is small). The result also sets how long a booking is held. */

/* ================= THE NETWORK ================= */

const SLOTS = ['morning', 'midday', 'evening'];
const BN = {
  order: ['W', 'S', 'E', 'R', 'T', 'A'],
  vars: {
    W: { dom: ['sunny', 'rain', 'snow'], par: [], cpt: () => [0.6, 0.3, 0.1] },
    S: { dom: SLOTS, par: [], cpt: () => [0.4, 0.35, 0.25] },
    E: { dom: ['yes', 'no'], par: [], cpt: () => [0.2, 0.8] },
    R: { dom: ['good', 'poor'], par: [], cpt: () => [0.75, 0.25] },
    T: {
      dom: ['light', 'heavy'],
      par: ['W', 'S'],
      cpt: (w, s) => {
        const h = { sunny: [0.5, 0.3, 0.55], rain: [0.75, 0.55, 0.8], snow: [0.9, 0.75, 0.9] }[w][
          SLOTS.indexOf(s)
        ];
        return [1 - h, h];
      },
    },
    A: {
      dom: ['ontime', 'late', 'noshow'],
      par: ['T', 'R', 'E'],
      cpt: (tr, r, e) => {
        const p = {
          'light|good': [0.85, 0.12, 0.03],
          'heavy|good': [0.6, 0.35, 0.05],
          'light|poor': [0.6, 0.22, 0.18],
          'heavy|poor': [0.35, 0.4, 0.25],
        }[tr + '|' + r].slice();
        if (e === 'yes') {
          p[1] *= 0.8;
          p[2] *= 0.4;
          p[0] = 1 - p[1] - p[2];
        }
        return p;
      },
    },
  },
};
function bnQuery(q, ev) {
  const out = Object.fromEntries(BN.vars[q].dom.map(d => [d, 0]));
  const rec = (i, asg, p) => {
    if (i === BN.order.length) {
      out[asg[q]] += p;
      return;
    }
    const v = BN.order[i];
    const V = BN.vars[v];
    const pr = V.cpt(...V.par.map(x => asg[x]));
    V.dom.forEach((d, j) => {
      if (ev[v] != null && ev[v] !== d) return;
      rec(i + 1, { ...asg, [v]: d }, p * pr[j]);
    });
  };
  rec(0, {}, 1);
  const z = Object.values(out).reduce((a, b) => a + b, 0);
  for (const k in out) out[k] /= z;
  return out;
}
const slotOf = ms => {
  const h = new Date(ms).getHours();
  return h < 11 ? 'morning' : h < 15 ? 'midday' : 'evening';
};
function reliability(plate) {
  const past = S.res.filter(
    r =>
      r.plate === plate &&
      (r.status === 'noshow' || r.status === 'completed' || r.status === 'arrived'),
  );
  if (past.some(r => r.status === 'noshow' || (r.arr ?? 0) > 15)) return 'poor';
  if (past.filter(r => Math.abs(r.arr ?? 99) <= 5).length >= 2) return 'good';
  return null;
}
/* Weather and exam day are evidence only for bookings today: they are what the administrator set for today.
   For any other day they stay unknown, and the network averages over them (its prior). */
function arrivalP(r) {
  const c = conditionsAt(r.start);
  return bnQuery('A', {
    W: c.weather,
    S: slotOf(r.start),
    E: c.exam == null ? null : c.exam ? 'yes' : 'no',
    R: reliability(r.plate),
  });
}

/* The arrival chances for each time of day under given conditions (what the dashboard's risk table shows).
   Returns [{ slot, p: { ontime, late, noshow } }]. */
function arrivalBySlot(weather, exam) {
  return SLOTS.map(slot => ({ slot, p: bnQuery('A', { W: weather, S: slot, E: exam ? 'yes' : 'no', R: null }) }));
}
/* How long a booking is held for a late driver before it counts as a no-show: 10 minutes, up to 30 when
   the chance of lateness is high (so a likely-late driver is not cancelled too early). */
const HOLD_BASE_MIN  = 10;
const HOLD_EXTRA_MIN = 20;
const holdForLateness = pLate => HOLD_BASE_MIN + Math.round(HOLD_EXTRA_MIN * pLate);
const LATE_EXTRA_MIN = 15;   // extra hold a driver gets once by telling staff they are late (r.holdExtra)
const holdMin = r => holdForLateness(arrivalP(r).late) + (r.holdExtra || 0);
