/* View: time. Two separate things live here:
   1. The SIMULATED CLOCK (admins only): move the whole app forward or back, never before real time.
      Controls: the header clock (opens a dialog), a bar on the dashboard, and the Administration page.
      All of them call shiftClock / setClockTo / clockToReal, so there is one code path.
   2. "Show the lot at…" (everyone): look at the map at a later time WITHOUT moving the clock.
   The rules (clamping at real time, map-at-a-time) live in js/core/schedule.js and are unit-tested. */

/* ================= SIMULATED CLOCK ================= */

/* What changed: refresh every screen, and the dialog if it is open. */
function afterClockChange() {
  render();
  if ($('#mbox').dataset.kind === 'tt' && !$('#modal').hidden) renderTimeTravel();
}

/* Move the clock by `deltaMs` (negative = back). It stops at real time. */
function shiftClock(deltaMs) {
  if (!allow('clock')) return;
  const before = S.offset;
  S.offset = Schedule.shiftOffset(S.offset, deltaMs);
  if (deltaMs < 0 && before === 0) { toast(t('tt_invalid')); return; }
  afterClockChange();
  toast(t('tt_moved', { t: when(now()) }));
}

/* Jump to a date and time (not before real time). */
function setClockTo(targetMs) {
  if (!allow('clock')) return;
  if (!Number.isFinite(targetMs) || targetMs < Date.now() - MIN) { toast(t('tt_invalid')); return; }
  S.offset = Schedule.offsetForTarget(targetMs, Date.now());
  afterClockChange();
  toast(t('tt_moved', { t: when(now()) }));
}

function clockToReal() {
  if (!allow('clock')) return;
  S.offset = 0;
  afterClockChange();
  toast(t('tt_moved', { t: when(now()) }));
}

/* A value for <input type="datetime-local"> in local time. */
function localInput(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/* ---------- the dialog ---------- */
function openTimeTravel() {
  if (!allow('clock')) return;
  renderTimeTravel();
  $('#modal').hidden = false;
}

function renderTimeTravel() {
  const cur = now(), d = new Date(cur), atReal = S.offset === 0;
  const step = (label, minutes) =>
    `<button class="btn sm" type="button" data-clock="${minutes}"${minutes < 0 && atReal ? ' disabled' : ''}>${label}</button>`;

  $('#mbox').classList.remove('wide');
  $('#mbox').dataset.kind = 'tt';
  $('#mbox').innerHTML = `<h2>${t('tt_title')}</h2>
  <p class="ttnow"><b>${hm(cur)}</b> <span>${t('dow_' + d.getDay())} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}</span></p>
  <p class="note" style="margin:0">${atReal ? t('tt_real_now') : t('tt_ahead', { d: durTxt(S.offset) })}</p>
  <div class="ttgrid"><div>${step('−1 ' + t('tt_day'), -1440)}${step('−1 ' + t('h'), -60)}${step('−15′', -15)}</div>
  <div>${step('+15′', 15)}${step('+1 ' + t('h'), 60)}${step('+1 ' + t('tt_day'), 1440)}</div></div>
  <label><span>${t('tt_pick')}</span><input type="datetime-local" id="ttIn" min="${localInput(Date.now())}" value="${localInput(cur)}"></label>
  <div class="acts"><button class="btn pri" type="button" data-clockgo>${t('tt_go')}</button>
  <button class="btn" type="button" data-clockreal${atReal ? ' disabled' : ''}>${t('tt_back_real')}</button>
  <button class="btn" type="button" data-close>${t('tt_done')}</button></div>
  <p class="note" style="margin:0">${t('tt_note')}</p>`;
  $('#mbox [data-clock="15"]').focus();
}

/* ---------- header badge and dashboard bar ---------- */
function renderClockExtras() {
  const admin = ROLE === 'admin', ahead = $('#clkAhead');
  ahead.hidden = S.offset <= 0;
  ahead.textContent = S.offset > 0 ? t('tt_ahead_short', { d: durTxt(S.offset) }) : '';
  $('#clockBtn').disabled = !admin;                       // users see the time, only admins can change it
  $('#clockBtn').title = admin ? t('tt_open') : '';

  const bar = $('#timebar');
  if (!admin || !bar) return;
  const atReal = S.offset === 0;
  const b = (label, minutes) => `<button class="btn sm" type="button" data-clock="${minutes}"${minutes < 0 && atReal ? ' disabled' : ''}>${label}</button>`;
  bar.innerHTML = `<span class="tag sim">${t('tt_bar')}</span>${b('−1 ' + t('h'), -60)}${b('−15′', -15)}<b>${hm(now())}</b>${b('+15′', 15)}${b('+1 ' + t('h'), 60)}`
    + `<button class="btn sm" type="button" data-clockreal${atReal ? ' disabled' : ''}>${t('tt_back_real')}</button>`
    + `<button class="btn sm" type="button" data-ttopen>${t('tt_more')}</button>`;
}

/* ================= SHOW THE LOT AT A LATER TIME (everyone) ================= */

/* The chosen time, or null when it is now or has already passed (the clock may have caught up). */
const viewAtNow = () => (VIEWAT && VIEWAT > now() ? VIEWAT : null);

function setViewAt(minutes) {
  VIEWAT = +minutes > 0 ? Booking.earliestStart(now()) + minutes * MIN : null;
  render();
}

/* Chips "Now / +1 h / +2 h / +4 h", the date picker and the banner on the parking-spots page. */
function renderViewAt() {
  const at = viewAtNow(), minutesAhead = at ? Math.round((at - Booking.earliestStart(now())) / MIN) : 0;
  const options = [[0, t('pk_now')], [60, '+1 ' + t('h')], [120, '+2 ' + t('h')], [240, '+4 ' + t('h')]];
  $('#viewAt').innerHTML = options.map(([m, label]) =>
    `<button type="button" class="${m === minutesAhead ? 'on' : ''}" data-viewat="${m}" aria-pressed="${m === minutesAhead}">${label}</button>`).join('');
  const input = $('#viewAtIn');
  input.min = localInput(now());
  input.value = at ? localInput(at) : '';
  $('#viewAtNote').innerHTML = at
    ? `${t('pk_showing', { w: when(at) })} <button class="btn sm" type="button" data-viewat="0">${t('pk_back_now')}</button>` : '';
}

/* ================= CLICKS AND INPUTS ================= */

/* Handle clicks on time controls. Returns true when handled. */
function timeClick(btn) {
  const d = btn.dataset;
  if (d.clock) { shiftClock(+d.clock * MIN); return true; }
  if (btn.id === 'clockBtn' || d.ttopen != null) { openTimeTravel(); return true; }
  if (d.clockreal != null) { clockToReal(); return true; }
  if (d.clockgo != null) { setClockTo(new Date($('#ttIn').value).getTime()); return true; }
  if (d.viewat != null) { setViewAt(d.viewat); return true; }
  return false;
}

function bindTimeTravel() {
  $('#viewAtIn').addEventListener('change', e => {
    const ms = new Date(e.target.value).getTime();
    VIEWAT = Number.isFinite(ms) && ms > now() ? ms : null;
    render();
  });
}
