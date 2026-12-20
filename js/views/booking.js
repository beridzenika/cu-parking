/* View: the booking dialog. Every way of booking opens this same two-step dialog:
     1. Review:  change the car, pick any day, start time and length, pick a spot (suggested one, other free
                 ones, or click the map), see the price and rules. Nothing is booked yet.
     2. Booked:  a clear "you are booked" screen with the spot, time and price, and a "show on map" button.
   Entry points: the "Reserve now" buttons, the booking form, a free bay on the map, and the chat assistant.
   The rules (no past starts, limits, cost totals) live in js/core/booking.js and js/core/schedule.js (unit-tested). */

/* ================= STATE ================= */

let LASTBOOKED = null;    // id of the booking made in this session; the list highlights it
const BK = {
  base: null,             // who/what is booked: { plate, name, role, owner, needs }
  startKey: 'now',        // 'now' | '30' | '60' | '120' | 'custom'
  start: null,            // used only when startKey is 'custom'
  hours: 2,
  spot: null,             // a chosen bay, or null to let the system pick the best free one
  type: 'all',            // spot-type filter in the dialog: 'all' | 'reg' | 'ev' | 'dis' | 'vip'
  stage: 'review',        // 'review' | 'done'
  res: null,              // the booking made, in the 'done' stage
};
const SPOT_CHIPS = 6;     // how many alternative bays are offered as buttons (the map shows all of them)

/* ================= SMALL HELPERS ================= */

const priceText = total => (total > 0 ? gel(total) : t('bk_free'));

/* The person's own details for a quick booking (users book their own car; admins use the form). */
function bookingBase() {
  if (ROLE !== 'user' || !ME || !ME.plates.length) return null;
  const plate = ME.plates[0];
  const v = S.veh[plate];
  return { plate, name: v ? v.name : ME.name, role: ME.role, owner: ME.email, needs: Booking.needsFor(v) };
}

/* The request as it stands right now ("now" is recomputed each time, so it never goes stale). */
function bkDraft() {
  const start = BK.startKey === 'custom' ? BK.start : Booking.startOptions(now()).find(o => o.key === BK.startKey).start;
  return { ...BK.base, start, end: start + BK.hours * HOUR };
}

/* A validation result as a translated sentence (shared with the booking form). */
function bkErrText(v) {
  const messages = {
    bad_plate: ['err_bad_plate'],
    past:      ['bk_err_past', { t: Booking.timeValue(v.earliest || now()) }],
    bad_range: ['bk_err_range'],
    too_short: ['bk_err_short'],
    too_long:  ['bk_err_long'],
    too_far:   ['bk_err_far'],
  };
  const [key, params] = messages[v.reason] || ['bk_err_range'];
  return t(key, params);
}

/* The bay cell of a booking list: a button that shows that bay on the map at the booking's time. */
function spotCellHTML(r) {
  const flag = r.blocked ? `<br><span class="st noshow">${t('pk_blocked')}</span>`
    : r.moved && r.status === 'booked' ? `<br><span class="st late">${t('pk_moved', { f: r.moved.from })}</span>` : '';
  return `<button class="btn sm" type="button" data-showbook="${r.id}" title="${esc(t('pk_show_map'))}">📍 ${r.spot}</button> <small class="note">${typeLab(SP[r.spot].type)}</small>${flag}`;
}

/* Cost of one booking for the list: paid, estimated or nothing. */
function costHTML(r) {
  const c = Booking.costOf(r, S.ses, calcFee);
  if (c.kind === 'none') return '—';
  if (c.kind === 'paid') return `<b>${gel(c.amount)}</b><br><small class="note">${t('bk_paid')}</small>`;
  return `<b>${c.amount > 0 ? '≈ ' + gel(c.amount) : t('bk_free')}</b><br><small class="note">${t('bk_est')}</small>`;
}

/* The one-line "paid so far / upcoming" summary above a user's bookings. */
function costSummary(list) {
  const s = Booking.summarize(list, S.ses, calcFee);
  return t('bk_sum', { a: gel(s.paid), b: gel(s.upcoming) });
}

/* The yellow "Reserve now" cards: show what a default booking would cost. */
function renderQuickCards() {
  const base = bookingBase();
  if (!base) return;
  const start = Booking.earliestStart(now());
  const fee = calcFee(start, start + 2 * HOUR, base.role);
  $$('.quicknote').forEach(el => { el.textContent = t('bk_quick_note', { h: 2, p: priceText(fee.total) }); });
}

/* Things that happened to a person's booking (moved to another bay, blocked) until they press OK. */
function renderNotices() {
  const mine = ROLE === 'user' ? (S.notices || []).filter(n => {
    const r = S.res.find(x => x.id === n.resId);
    return r && Access.ownsReservation(ME, r);
  }) : [];
  const html = mine.map(n => {
    const r = S.res.find(x => x.id === n.resId);
    return `<div class="notice" role="status"><span>${t('nt_' + n.kind, { w: when(r.start), from: n.from, to: n.to, spot: n.spot })}</span>`
      + `<button class="btn sm" type="button" data-notice="${n.id}">${t('ok')}</button></div>`;
  }).join('');
  $$('.notices').forEach(el => { el.innerHTML = unreadBannerHTML() + html; });
}

/* "You have N new messages" with a link, for a driver (replies and reminders) and for staff (driver messages). */
function unreadBannerHTML() {
  const side = ROLE === 'admin' ? 'admin' : 'user';
  const n = Messages.unread(Access.visibleMessages(ROLE, ME, S.msgs), side);
  if (!n) return '';
  return `<div class="notice" role="status"><span>${t(ROLE === 'admin' ? 'nt_unread_admin' : 'nt_unread', { n })}</span>` +
    `<a class="btn sm" href="#messages">${t('nt_open')}</a></div>`;
}

/* ================= THE MAP: RESERVE A BAY ================= */

/* What to show in a bay's popup for a normal user: a reserve button, or the reason it cannot be booked.
   When the map is showing a later time, the booking would start then. */
function spotOffer(id) {
  const none = { button: '', note: '' };
  const base = bookingBase();
  if (!base) return none;
  const at = viewAtNow();
  const start = at || Booking.earliestStart(now());
  const draft = { ...base, start, end: start + 2 * HOUR };
  const status = spotStatus(id, at);
  const why = status.st === 'o' ? 'occ' : spotCheck(id, draft);
  if (!why) return { button: `<button class="btn pri" type="button" data-reservespot="${id}">${t('bk_reserve_spot')}</button>`, note: '' };
  return { button: '', note: `<p class="lerr" role="status">${t('bk_cant_' + why, { s: id, ty: typeLab(SP[id].type) })}</p>` };
}

/* ================= THE DIALOG ================= */

function openBooking({ base = bookingBase(), start = null, hours = 2, spot = null, startKey = 'now' } = {}) {
  if (!base || !base.plate) { toast(t('err_bad_plate')); location.hash = 'reservations'; return; }
  fillPlateList();
  Object.assign(BK, { base, startKey: start == null ? 'now' : startKey, start, hours, spot, type: 'all', stage: 'review', res: null });
  showModal();
  renderBooking('[data-bkconfirm]');
}

const chip = (attr, value, label, on) =>
  `<button type="button" class="${on ? 'on' : ''}" data-${attr}="${value}" aria-pressed="${on}">${label}</button>`;

function renderBooking(focus) {
  $('#mbox').classList.add('wide');
  $('#mbox').dataset.kind = 'bk';
  $('#mbox').innerHTML = BK.stage === 'done' ? doneHTML() : reviewHTML();
  syncDropdowns();
  let target = focus && $('#mbox ' + focus);
  if (target && target.matches('select')) target = $('.dd-btn', target.closest('.dd'));
  focusModal(target);
}

/* "Spot type" buttons. A type the person may not book stays visible but locked, with the reason. */
function typeChipsHTML(allowed, free) {
  const reasons = { vip: 'bk_lock_vip', dis: 'bk_lock_dis', ev: 'bk_lock_ev' };
  const chips = [chip('bktype', 'all', t('all'), BK.type === 'all')];
  for (const ty of TYPES) {
    if (allowed.has(ty)) chips.push(chip('bktype', ty, `${typeLab(ty)} · ${free.filter(id => SP[id].type === ty).length}`, BK.type === ty));
    else chips.push(`<button type="button" class="locked" disabled title="${esc(t(reasons[ty]))}">🔒 ${typeLab(ty)}</button>`);
  }
  const locked = TYPES.filter(ty => !allowed.has(ty)).map(ty => `${typeLab(ty)}: ${t(reasons[ty])}`);
  return `<div class="seg" role="group">${chips.join('')}</div>${locked.length ? `<p class="note" style="margin:6px 0 0">🔒 ${locked.join(' · ')}</p>` : ''}`;
}

/* ---------- the pickers ---------- */

/* Day and start time as two lists. Times that have passed are listed but disabled. A start that is not on the
   quarter hour (the "Now" shortcut, 10:23) is added to its list so the current choice is always shown. */
function startPickHTML(startMs) {
  const dayIndex = clamp(Math.round((dayStart(startMs) - dayStart(now())) / DAY), 0, Booking.MAX_DAYS_AHEAD - 1);
  const days = dayChoices().map(([i, label]) => `<option value="${i}"${i === dayIndex ? ' selected' : ''}>${label}</option>`).join('');
  const current = Booking.timeValue(startMs);
  const slots = Booking.timeSlots(dayIndex, now());
  if (!slots.some(s => s.value === current)) {
    slots.push({ value: current, past: false });
    slots.sort((a, b) => (a.value < b.value ? -1 : 1));
  }
  const times = slots.map(s =>
    `<option value="${s.value}"${s.past ? ' disabled' : ''}${s.value === current ? ' selected' : ''}>${s.value}</option>`).join('');
  return `<div class="bkpick"><select id="bkDay" aria-label="${esc(t('date'))}">${days}</select>`
    + `<select id="bkTime" aria-label="${esc(t('start'))}">${times}</select></div>`;
}

/* Any stay length in half-hour steps (the shortcut buttons stay for the usual ones). */
function hoursPickHTML() {
  const options = Booking.durationOptions();
  if (!options.includes(BK.hours)) options.push(BK.hours), options.sort((a, b) => a - b);
  return `<select id="bkHours" aria-label="${esc(t('hours'))}">` + options.map(h =>
    `<option value="${h}"${h === BK.hours ? ' selected' : ''}>${t('bk_dur', { h })}</option>`).join('') + '</select>';
}

/* The car: type or pick another plate. */
const plateFieldHTML = plate =>
  `<label class="bkplate"><span>${t('plate')}</span><input id="bkPlate" list="plates" maxlength="14" autocomplete="off" value="${esc(plate)}"></label>` +
  (plateNeedsConfirm(plate) ? `<p class="warn">${t('plate_odd_short')}</p>` : '');

function reviewHTML() {
  const d = bkDraft();
  const check = Booking.validate(d, now());
  const problem = check.ok ? bookingProblem(d) : null;                       // conflict | inside | limit
  const allowed = resFacts(d).allowed;
  const free = check.ok ? availableSpots(d) : [];                           // every allowed, free bay, best first
  const shown = free.filter(id => BK.type === 'all' || SP[id].type === BK.type);
  const why = BK.spot ? spotCheck(BK.spot, d) : null;                       // the chosen bay no longer fits
  const spot = BK.spot ? (why ? null : BK.spot) : shown[0] || null;         // chosen, or the suggested best
  const fee = calcFee(d.start, d.end, d.role);

  const startChips = Booking.startOptions(now()).map(o => chip('bkstart', o.key, t('bk_s_' + o.key), BK.startKey === o.key));
  if (BK.startKey === 'custom') startChips.unshift(chip('bkstart', 'custom', when(d.start), true));
  const durChips = Booking.DURATIONS.map(h => chip('bkdur', h, t('bk_dur', { h }), BK.hours === h));

  const problems = [];
  if (!check.ok) problems.push(bkErrText(check));
  else if (problem) problems.push(t('bk_prob_' + problem));
  if (why) problems.push(t('bk_cant_' + why, { s: BK.spot, ty: typeLab(SP[BK.spot].type) }));
  else if (check.ok && !problem && !shown.length) problems.push(t('bk_no_spot'));
  const canConfirm = check.ok && !problem && !!spot;

  // The suggested bay and the next best ones, as buttons; the map below shows all of them.
  const chosen = BK.spot || null;
  const spotChips = shown.slice(0, SPOT_CHIPS).map((id, i) => {
    const label = `${id} · ${metres(id, BK.base && BK.base.role)} m${i === 0 && !chosen ? ' · ' + t('pk_best') : ''}`;
    return chip('bkspot', id, label, id === spot);
  }).join('');
  const more = shown.length > SPOT_CHIPS ? `<span class="note">${t('pk_more', { n: shown.length - SPOT_CHIPS })}</span>` : '';

  return `<h2>${t('bk_title')}</h2>
  <div class="bkgrid"><div class="bkcol">
   ${plateFieldHTML(d.plate)}
   <div class="bkrow"><span>${t('bk_start')}</span><div class="seg" role="group">${startChips.join('')}</div>${startPickHTML(d.start)}</div>
   <div class="bkrow"><span>${t('bk_duration')}</span><div class="bkdur"><div class="seg" role="group">${durChips.join('')}</div>${hoursPickHTML()}</div></div>
   <div class="bkrow"><span>${t('bk_type')}</span>${typeChipsHTML(allowed, free)}</div>
   <div class="bkrow"><span>${t('bk_choose')}</span><div class="seg wrap" role="group">${spotChips}</div>${more}</div>
   ${summaryHTML(d, spot, fee)}
  </div>
  <div class="bkcol"><div class="lotwrap bkmap"><div class="lot" id="bkMap">${check.ok ? lotHTML({ at: d.start, pick: new Set(shown), sel: spot }) : ''}</div></div>
   <p class="note" style="margin:6px 0 0">${t('pk_map_hint', { w: when(d.start) })}</p></div></div>
  ${problems.map(p => `<p class="lerr" role="alert">${p}</p>`).join('')}
  ${why ? `<div class="acts"><button class="btn sm" type="button" data-bkauto>${t('bk_choose_auto')}</button></div>` : ''}
  <p class="note bkpay">${t('bk_pay_note')}</p>
  <div class="acts"><button class="btn pri big" type="button" data-bkconfirm${canConfirm ? '' : ' disabled'}>${t('bk_confirm')} · ${priceText(fee.total)}</button>
  <button class="btn" type="button" data-close>${t('bk_notnow')}</button></div>`;
}

/* The facts of a booking, used both before and after confirming. */
function summaryHTML(d, spot, fee) {
  const spotLine = spot
    ? `<b>${spot}</b> · ${typeLab(SP[spot].type)} · ${t('walk_v', { m: metres(spot, d.role) })}${BK.spot || BK.stage === 'done' ? '' : `<br><small class="note">${t('bk_auto')}</small>`}`
    : '—';
  return `<dl class="kv bksum"><dt>${t('bk_spot')}</dt><dd>${spotLine}</dd>
  <dt>${t('bk_when')}</dt><dd>${when(d.start)}–${hm(d.end)} · ${durTxt(d.end - d.start)}</dd>
  <dt>${t('bk_car')}</dt><dd><span class="plate">${esc(d.plate)}</span></dd>
  <dt>${t('bk_price')}</dt><dd class="bkprice">${priceText(fee.total)}</dd></dl>`;
}

function doneHTML() {
  const r = BK.res;
  const fee = calcFee(r.start, r.end, r.role);
  return `<div class="bkdone"><span class="bkcheck" aria-hidden="true">✓</span><h2>${t('bk_done_h')}</h2>
  <p>${t('bk_done_p', { s: r.spot, p: r.plate, w: when(r.start) })}</p></div>
  ${summaryHTML(r, r.spot, fee)}
  <div class="acts"><button class="btn pri" type="button" data-showbook="${r.id}">${t('pk_show_map')}</button>
  <button class="btn" type="button" data-bkbooks>${t('bk_mybooks')}</button><button class="btn" type="button" data-close>${t('bk_close')}</button></div>`;
}

/* Book it, re-checking everything first: time may have passed and someone may have taken the bay. */
function confirmBooking() {
  const d = bkDraft();
  if (!Booking.validate(d, now()).ok) { renderBooking(); return; }
  const chosen = BK.spot || (availableSpots(d).find(id => BK.type === 'all' || SP[id].type === BK.type)) || null;
  const out = reserve(d, chosen);
  if (!out.ok) { toast(t('bk_failed')); renderBooking(); return; }
  Object.assign(BK, { stage: 'done', res: out.res });
  LASTBOOKED = out.res.id;
  render();                              // refresh the screen behind the dialog (lists, map, counters)
  renderBooking('[data-showbook]');
}

/* Show a booking on the map: the lot as it will be at the booking's time, with the bay highlighted and routed. */
function showBookingOnMap(r) {
  VIEWAT = r.start > now() ? r.start : null;
  SEL = r.spot;
  ROUTE = routeTo(r.spot);
  closeModal();
  if (location.hash === '#lot') render(); else location.hash = 'lot';
}

/* ================= CHANGES INSIDE THE DIALOG ================= */

/* Another car: the booking rules follow the car (a user may only book their own; its record sets the needs). */
function changeBookingPlate(raw) {
  const plate = normPlate(raw);
  const user = ROLE === 'user';
  if (!plate) { toast(t('err_bad_plate')); renderBooking(); return; }                       // puts the old plate back
  if (user && !Access.canBookPlate(ME, plate, DIRECTORY)) { toast(t('bot_plate_taken')); renderBooking(); return; }
  const vehicle = S.veh[plate];
  BK.base = {
    ...BK.base, plate, name: vehicle ? vehicle.name : '',
    role: user ? ME.role : vehicle ? vehicle.role : BK.base.role,
    needs: user ? Booking.needsFor(vehicle) : vehicle ? Booking.needsFor(vehicle) : BK.base.needs,
  };
  BK.spot = null;                                                                           // the old bay may not suit this car
  renderBooking('#bkPlate');
}

/* A new day keeps the time when it is still allowed, else takes the first open one (09:00 if possible). */
function changeBookingStart(dayChanged) {
  const day = +$('#bkDay').value;
  let time = $('#bkTime').value;
  if (dayChanged) {
    const open = Booking.timeSlots(day, now()).filter(s => !s.past);
    if (!open.some(s => s.value === time)) time = (open.find(s => s.value === '09:00') || open[0] || {}).value || '';
  }
  const start = Booking.atDayTime(day, time, now());
  if (start !== null) Object.assign(BK, { startKey: 'custom', start });
  renderBooking('#bkTime');
}

function bookingChange(el) {
  if (BK.stage !== 'review') return;
  if (el.id === 'bkDay' || el.id === 'bkTime') changeBookingStart(el.id === 'bkDay');
  else if (el.id === 'bkHours') { BK.hours = +el.value; renderBooking('#bkHours'); }
  else if (el.id === 'bkPlate') changeBookingPlate(el.value);
}

function bindBooking() {
  document.addEventListener('change', e => {
    if (e.target.closest && e.target.closest('#mbox')) bookingChange(e.target);
  });
}

/* Handle a click on any booking-related control. Returns true when it was one of ours. */
function bookingClick(btn) {
  const d = btn.dataset;
  const again = sel => renderBooking(sel);
  if (d.bookopen != null)   { openBooking(); return true; }
  if (d.reservespot)        { const at = viewAtNow(); openBooking(at ? { spot: d.reservespot, start: at, startKey: 'custom' } : { spot: d.reservespot }); return true; }
  if (d.bkstart)            { if (d.bkstart !== 'custom') BK.startKey = d.bkstart; again(`[data-bkstart="${d.bkstart}"]`); return true; }
  if (d.bkdur)              { BK.hours = +d.bkdur; again(`[data-bkdur="${d.bkdur}"]`); return true; }
  if (d.bktype)             { BK.type = d.bktype; if (BK.spot && BK.type !== 'all' && SP[BK.spot].type !== BK.type) BK.spot = null; again(`[data-bktype="${d.bktype}"]`); return true; }
  if (d.bkspot || d.pick)   { BK.spot = d.bkspot || d.pick; again(`[data-bkspot="${BK.spot}"]`); return true; }
  if (d.bkauto != null)     { BK.spot = null; again('[data-bkconfirm]'); return true; }
  if (d.bkconfirm != null)  { confirmBooking(); return true; }
  if (d.bkbooks != null)    { closeModal(); location.hash = 'reservations'; return true; }
  if (d.showbook) {
    const r = S.res.find(x => x.id === +d.showbook);
    if (r && (ROLE === 'admin' || Access.ownsReservation(ME, r))) showBookingOnMap(r);
    return true;
  }
  if (d.notice) { S.notices = (S.notices || []).filter(n => n.id !== +d.notice); render(); return true; }
  return false;
}
