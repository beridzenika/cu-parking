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

/* ================= CONDITIONS AND ARRIVAL RISK ================= */

const WEATHERS = ['sunny', 'rain', 'snow'];

/* Where the weather and exam day come from: the administrator sets them here, for today. They feed the
   forecast (machine learning) and the arrival chances (Bayesian network); the line under the controls shows
   what they change right now compared with an ordinary dry day. */
function renderConditions(tm) {
  fillSel('#wSel', WEATHERS, w => t('w_' + w));
  $('#wSel').value = S.weather;
  $('#examChk').checked = S.exam;
  const peakOf = (rain, exam) => forecastExtremes(forecastDay(tm, rain, ML.k, exam), 0).peak[1];
  const lateNow = (weather, exam) => bnQuery('A', { W: weather, S: slotOf(tm), E: exam ? 'yes' : 'no', R: null }).late;
  $('#condEffect').textContent = t('cond_effect', {
    peak: pct(peakOf(isRainy(conditionsAt(tm)), S.exam)),
    base: pct(peakOf(false, false)),
    late: pct(lateNow(S.weather, S.exam)),
    lateBase: pct(lateNow('sunny', false)),
  });
}

/* The chance a driver is late / does not come, for every time of day under today's exam setting, one column
   per kind of weather. The column that is in force now is highlighted. */
function renderRisk() {
  const bySlot = WEATHERS.map(w => arrivalBySlot(w, S.exam));
  const head = WEATHERS.map(w => `<th class="${w === S.weather ? 'now' : ''}">${t('w_' + w)}</th>`).join('');
  const rows = SLOTS.map((slot, i) => {
    const cells = WEATHERS.map((w, j) => {
      const p = bySlot[j][i].p;
      return `<td class="${w === S.weather ? 'now' : ''}">${pct(p.late)} / ${pct(p.noshow)}</td>`;
    }).join('');
    return `<tr><th>${t('slot_' + slot)}</th>${cells}</tr>`;
  }).join('');
  $('#riskTbl').innerHTML = `<thead><tr><th></th>${head}</tr></thead><tbody>${rows}</tbody>`;
  $('#riskNote').textContent = t('risk_note', { e: t(S.exam ? 'yes' : 'no') });
}

/* Everyone sees one short line when today is not an ordinary day, so a higher forecast is explained. */
function renderConditionsHint(tm) {
  const c = conditionsAt(tm);
  const parts = [];
  if (isRainy(c)) parts.push(t('w_' + c.weather));
  if (c.exam) parts.push(t('exam_day'));
  $('#fcNote').insertAdjacentHTML('beforeend', parts.length ? ' ' + t('cond_hint', { c: parts.join(' · ') }) : '');
}

/* Admin-only switches: the check is repeated here, not only in the hidden card. */
function bindConditions() {
  $('#wSel').addEventListener('change', e => {
    if (!can('conditions')) return;
    S.weather = e.target.value;
    render();
  });
  $('#examChk').addEventListener('change', e => {
    if (!can('conditions')) return;
    S.exam = e.target.checked;
    render();
  });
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

  renderConditionsHint(tm);
  if (ROLE === 'admin') {
    renderConditions(tm);
    renderRisk();
  }
  renderUpcoming(tm);
  renderQuickCards();
  renderNotices();
};
