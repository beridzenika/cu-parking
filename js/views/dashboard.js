/* View: dashboard. A quick picture of the lot right now: free / occupied / reserved counts, today's
   occupancy forecast against what really happened, and the next bookings (everyone's for an admin,
   only your own for a user). */

/* ================= CONSTANTS ================= */

const UPCOMING_SHOWN = 6;     // how many next bookings the list shows
const SHOW_COUNTDOWN = 90;    // "in N min" appears only for bookings starting within this many minutes
const CHART_HOURS    = { first: 7, last: 22 };

/* ================= SMALL PIECES ================= */

/* Free / occupied / reserved bays at time `tm`: { f, o, r }. */
function countBays(tm) {
  const counts = { f: 0, o: 0, r: 0 };
  for (const sp of SPOTS) counts[spotStatus(sp.id, tm).st]++;
  return counts;
}

const kpiHTML = ([cls, label, value, note]) =>
  `<div class="kpi ${cls}"><span>${label}</span><b>${value}</b><small>${note}</small></div>`;

/* The date badge on the left of each upcoming booking. */
const dateBadgeHTML = r =>
  `<div class="dbadge"><b>${hm(r.start)}</b><small>${dlabel(r.start)}</small></div>`;

/* ================= UPCOMING BOOKINGS ================= */

/* Admin row: who, which bay, countdown, and the AI's chance that they are late or do not come. */
function upcomingAdminRow(r, tm) {
  const p = arrivalP(r);
  const minutesLate = Math.round((tm - r.start) / MIN);
  const status =
    minutesLate > 0
      ? `<span class="st late">+${minutesLate}′</span>`
      : -minutesLate <= SHOW_COUNTDOWN
        ? `<span class="st booked">${t('in_min', { m: -minutesLate })}</span>`
        : '';
  return `<div>${dateBadgeHTML(r)}<div class="ub">
    <div class="ut"><span class="plate">${esc(r.plate)}</span><b>${t('spot')} ${r.spot}</b>${status}</div>
    <small>${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)} · ${t('hold_until', { t: hm(r.start + holdMin(r) * MIN) })}</small>
    ${pBar(p)}</div></div>`;
}

/* User row: bay, time range and what it will cost. No AI numbers, no other people's data. */
function upcomingUserRow(r) {
  const cost = Booking.costOf(r, S.ses, calcFee);
  const price = cost.amount > 0 ? '≈ ' + gel(cost.amount) : t('bk_free');
  return `<div>${dateBadgeHTML(r)}<div class="ub">
    <div class="ut"><b>${t('spot')} ${r.spot}</b><span>${hm(r.start)}–${hm(r.end)} · ${price}</span></div></div></div>`;
}

function renderUpcoming(tm) {
  const admin = ROLE === 'admin';
  const upcoming = Access.visibleReservations(ROLE, ME, S.res)
    .filter(r => r.status === 'booked')
    .sort((a, b) => a.start - b.start)
    .slice(0, UPCOMING_SHOWN);
  $('#upcH').textContent = t(admin ? 'upc_h' : 'my_next_h');
  $('#upc').innerHTML = upcoming.length
    ? upcoming.map(r => (admin ? upcomingAdminRow(r, tm) : upcomingUserRow(r))).join('')
    : `<p class="note">${t('no_upc')}</p>`;
}

/* ================= THE VIEW ================= */

RV.dashboard = () => {
  const tm = now();
  const counts = countBays(tm);
  const entriesToday = S.ses.filter(s => s.entry >= dayStart(tm) && s.entry <= tm).length;

  $('#dashH').textContent = t('dash_h', { n: counts.f });
  $('#dashSub').textContent = t('dash_sub', {
    o: pct(counts.o / SPOTS.length),
    r: counts.r,
    rate: gel(rateAt(tm)),
  });
  $('#kpis').innerHTML = [
    ['f', t('st_f'), counts.f, t('of_n', { n: SPOTS.length })],
    ['o', t('st_o'), counts.o, pct(counts.o / SPOTS.length) + ' ' + t('occ_l')],
    ['r', t('st_r'), counts.r, t('held')],
    ['p', t('entries_today'), entriesToday, t('since_mid')],
  ].map(kpiHTML).join('');

  renderViewAt();
  $('#map-dash').innerHTML = lotHTML({ at: viewAtNow(), route: ROUTE });
  $$('.lg').forEach(e => (e.innerHTML = legendHTML()));

  // Forecast (model) against what has really happened today.
  const forecast = forecastDay(tm);
  chart($('#ch-dash'), {
    x: [CHART_HOURS.first, CHART_HOURS.last],
    y: [0, 1],
    series: [
      { pts: forecast, c: 'var(--blue)', area: 1 },
      { pts: actualToday(), c: 'var(--occ)', w: 2.5, dots: 1 },
    ],
    xt: [8, 10, 12, 14, 16, 18, 20, 22],
    xf: h => pad(h) + ':00',
    yt: [0, 0.5, 1],
    yf: pct,
    now: hourNow(),
    legend: [
      [t('fc_pred'), 'var(--blue)'],
      [t('fc_act'), 'var(--occ)'],
    ],
  });
  const { peak, quiet } = forecastExtremes(forecast, hourNow());
  $('#fcNote').innerHTML = t('fc_note', {
    peak: pad(peak[0]) + ':00',
    p: pct(peak[1]),
    quiet: pad(quiet[0]) + ':00',
    q: pct(quiet[1]),
  });

  renderUpcoming(tm);
  renderQuickCards();
  renderNotices();
};
