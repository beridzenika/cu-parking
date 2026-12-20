/* Demo data: builds a believable day so the app opens mid-use: cars that came and went following the
   typical occupancy curve, a few bookings (past, now and tomorrow) and the activity log that goes with them.
   Same random seed every time, so a reset gives the same shape of day. Nothing is dated after "now". */

function seed(keep) {
  S = baseState();
  if (keep) {
    S.lang = keep.lang;
    S.theme = keep.theme;
  }
  for (const [p, n, r, pm, ev] of VEH) S.veh[p] = { name: n, role: r, permit: !!pm, ev: !!ev };
  const N = Date.now();
  const rng = mulberry(7);
  const dow = new Date(N).getDay();
  const d0 = dayStart(N);
  const freeOf = ty =>
    SPOTS.filter(sp => sp.type === ty && !S.ses.some(s => s.spot === sp.id && !s.exit));
  // Nobody can have arrived after "now", so jittered arrival times are capped at N.
  const park = (plate, ty, arrival, role) => {
    const fr = freeOf(ty);
    if (!fr.length) return;
    const sp = fr[(rng() * fr.length) | 0];
    const at = Math.min(arrival, N);
    S.ses.push({ id: S.seq++, plate, spot: sp.id, entry: at, role });
    logEv('in', { plate, spot: sp.id }, at);
  };
  let tm = d0 + 7 * HOUR;
  while (tm < N) {
    const h = new Date(tm).getHours() + new Date(tm).getMinutes() / 60;
    const target = Math.round(synthMean(dow, h, false) * SPOTS.length * 0.9);
    const act = S.ses.filter(s => !s.exit);
    let add = target - act.length;
    while (add-- > 0)
      park(randPlate(rng), 'reg', tm + ((rng() * 15 * MIN) | 0), rng() < 0.7 ? 'student' : 'guest');
    let rem = act.length - target - 1;
    while (rem-- > 0 && act.length) {
      const s = act.splice((rng() * act.length) | 0, 1)[0];
      s.exit = Math.max(s.entry + 20 * MIN, tm + ((rng() * 15 * MIN) | 0));
      s.exit = Math.min(s.exit, N);   // left no later than now (entry is never after N either)
      s.fee = calcFee(s.entry, s.exit, s.role).total;
      s.paid = true;
      logEv('out', { plate: s.plate, spot: s.spot, fee: gel(s.fee) }, s.exit);
    }
    tm += 15 * MIN;
  }
  if (N > d0 + 8 * HOUR) {
    park('LK-552-MM', 'reg', Math.max(d0 + 8 * HOUR, N - 3 * HOUR), 'staff');
    park('TK-208-EV', 'ev', Math.max(d0 + 8 * HOUR, N - 90 * MIN), 'student');
  }
  const inside = plate => S.ses.find(x => x.plate === plate && !x.exit);
  const mk = (plate, start, hrs, x = {}) => {
    const v = S.veh[plate];
    const r = {
      id: S.seq++,
      plate,
      name: v?.name || '',
      role: v?.role || 'guest',
      needs: v?.permit ? 'dis' : v?.ev ? 'ev' : 'none',
      start,
      end: start + hrs * HOUR,
      status: 'booked',
      spot: null,
      created: N - DAY,
      ...x,
    };
    S.res.push(r);
    return r;
  };
  const y = d0 - DAY;
  mk('SA-415-BA', y + 10 * HOUR, 2, { status: 'noshow', spot: 'C6' });
  mk('MN-860-TT', y + 11 * HOUR, 3, { status: 'completed', arr: 25, spot: 'C9' });
  mk('ZX-901-QA', y - DAY + 9 * HOUR, 4, { status: 'completed', arr: 2, spot: 'C4' });
  mk('ZX-901-QA', y + 9 * HOUR, 4, { status: 'completed', arr: -3, spot: 'C5' });
  mk('GG-104-ST', y - 2 * DAY + 12 * HOUR, 2, { status: 'completed', arr: 1, spot: 'D5' });
  mk('GG-104-ST', y + 12 * HOUR, 2, { status: 'completed', arr: -2, spot: 'D6' });
  /* One driver is past their booked time, so the control room has an overstay to show from the first minute. */
  const overstayer = inside('TK-208-EV');
  if (overstayer) {
    const booked = mk('TK-208-EV', overstayer.entry - 10 * MIN, 1, { status: 'arrived', arr: 10, spot: overstayer.spot });
    booked.end = Math.min(booked.end, N - 20 * MIN);
    overstayer.resId = booked.id;
  }
  const nn = Math.round(N / (5 * MIN)) * 5 * MIN;
  for (const [p, mins, h] of [
    ['GG-104-ST', -8, 2],
    ['VV-777-IP', 20, 3],
    ['RS-273-NL', 25, 4],
    ['DP-318-AA', 45, 2],
    ['EV-220-EC', 60, 3],
    ['ZX-901-QA', 90, 2],
    ['SA-415-BA', 120, 2],
    ['KT-640-BR', 180, 2],
  ])
    mk(p, nn + mins * MIN, h);
  mk('MN-860-TT', d0 + DAY + 10 * HOUR, 3);
  mk('WW-350-PL', d0 + DAY + 9.5 * HOUR, 4);
  for (const r of S.res.filter(r => r.status === 'booked')) {
    const f = resFacts(r);
    const opts = SPOTS.filter(sp => f.allowed.has(sp.type) && canHold(sp.id, r, r.id));
    r.spot = opts.length ? opts[(rng() * opts.length) | 0].id : null;
    if (r.spot)
      logEv(
        'res',
        { plate: r.plate, spot: r.spot, when: when(r.start, 'en') },
        r.created + ((rng() * 6 * HOUR) | 0),
      );
  }
  S.res = S.res.filter(r => r.spot);
  S.chat = [];
  save();
}
