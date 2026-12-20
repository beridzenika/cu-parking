/* View: parking spots. The map (optionally at a later time, filtered by type or status) and the details
   of the selected bay. */
RV.lot = () => {
  renderViewAt();
  const at = viewAtNow();
  fillSel('#fType', ['all', ...TYPES], x => (x === 'all' ? t('all') : typeLab(x)));
  fillSel('#fSt', ['all', 'f', 'o', 'r'], x => (x === 'all' ? t('all') : t('st_' + x)));
  const ft = $('#fType').value,
    fs = $('#fSt').value;
  $('#map-lot').innerHTML = lotHTML({
    at,
    route: ROUTE && ROUTE.spot === SEL ? ROUTE : null,
    sel: SEL,
    filter: (sp, st) => (ft === 'all' || sp.type === ft) && (fs === 'all' || st === fs),
  });
  $$('.lg').forEach(e => (e.innerHTML = legendHTML()));
  $('#spotInfo').innerHTML = spotInfoHTML(SEL);
  $('#typeStats').innerHTML = TYPES.map(typeStatHTML).join('');
};
/* One line of "free / total" per bay type, with a bar. */
function typeStatHTML(type) {
  const all = SPOTS.filter(s => s.type === type);
  const free = all.filter(s => spotStatus(s.id).st === 'f').length;
  return (
    `<div><span>${typeLab(type)}</span>` +
    `<div class="pbar"><i style="width:${(free / all.length) * 100}%;background:var(--free)"></i></div>` +
    `<b class="num">${free} / ${all.length}</b></div>`
  );
}

/* ================= SPOT DETAILS ================= */

/* Who is parked on the bay: only an admin, or the owner of that car/booking, may see this. */
function carRowsHTML(session, tm) {
  const fee = calcFee(session.entry, tm, session.role || roleOf(session.plate));
  return `<dt>${t('car')}</dt><dd><span class="plate">${esc(session.plate)}</span></dd>
    <dt>${t('since')}</dt><dd>${hm(session.entry)} · ${durTxt(tm - session.entry)}</dd>
    <dt>${t('fee_so_far')}</dt><dd>${gel(fee.total)}</dd>`;
}

/* The bay's upcoming bookings: all for an admin (with plates), only your own for a user. */
function bookingRowsHTML(bookings, admin) {
  const lines = bookings.map(
    r => (admin ? `<span class="plate">${esc(r.plate)}</span> ` : '') + `${when(r.start)}–${hm(r.end)}`,
  );
  return `<dt>${t(admin ? 'bookings' : 'your_booking')}</dt><dd>${lines.length ? lines.join('<br>') : t('none')}</dd>`;
}

/* Spot details. Everyone sees the bay's type, walking distance and status. Only an admin sees who is parked
   there, since when, the fee, and every booking; a user sees only their own car/booking on the bay. */
function spotInfoHTML(id) {
  if (!id) return `<h2>${t('spot_none_h')}</h2><p class="note">${t('spot_none')}</p>`;
  const tm = now();
  const admin = ROLE === 'admin';
  const sp = SP[id];
  const status = spotStatus(id, viewAtNow());
  const session = status.st === 'o' ? status.s : null;
  const upcoming = S.res
    .filter(r => r.spot === id && r.status === 'booked' && r.end > tm)
    .sort((a, b) => a.start - b.start);
  const visible = admin ? upcoming : upcoming.filter(r => Access.ownsReservation(ME, r));
  const seeCar = session && (admin || Access.ownsReservation(ME, session));
  const offer = ROLE === 'user' ? spotOffer(id) : { button: '', note: '' };   // "Reserve this spot" sits beside "Show route"
  const shown = ROUTE && ROUTE.spot === id;
  const routeNote = shown
    ? `<p class="note">${t('route_note', { n: ROUTE.len - 1, e: ROUTE.explored })}${ROUTE.drive.reverse ? ' ' + t('route_rev') : ''}</p>`
    : '';

  return `<div class="ch"><h2>${t('spot')} ${id}</h2><span class="st ${status.st}">${t('st_' + status.st)}</span></div>
    <dl class="kv"><dt>${t('type')}</dt><dd>${typeLab(sp.type)}</dd>
    <dt>${t('walk')}</dt><dd>${t('walk_v', { m: metres(id) })}</dd>
    ${seeCar ? carRowsHTML(session, tm) : ''}${bookingRowsHTML(visible, admin)}</dl>
    <div class="acts spotacts"><button class="btn" type="button" data-route="${id}">${t('show_route')}</button>${offer.button}</div>
    ${offer.note}${routeNote}`;
}

/* ================= CLICKS AND INPUTS ================= */

/* Clicks on bays and route buttons. Returns true when handled.
   Picking a bay (on any map, or from the admin cars table) also draws its route: no second click needed. */
function lotClick(btn) {
  const d = btn.dataset;
  if (d.spot) {
    SEL = d.spot;
    ROUTE = routeTo(d.spot);
    if (VIEW !== 'lot') location.hash = 'lot';
    else render();
  } else if (d.route) {
    ROUTE = routeTo(d.route);
    render();
  } else if (d.showroute) {
    ROUTE = routeTo(d.showroute, DOOR);
    location.hash = 'lot';
    SEL = d.showroute;
  } else return false;
  return true;
}

function bindLot() {
  $('#fType').addEventListener('change', render);
  $('#fSt').addEventListener('change', render);
}
