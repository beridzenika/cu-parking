/* View: time. Two separate things live here:
   1. The SIMULATED CLOCK (admins only): move the whole app forward or back, never before real time.
      Controls: one panel on the dashboard (the header only shows a chip while the clock is ahead).
      They call shiftClock / setClockTo / clockToReal.
   2. "Show the map at…" (everyone): look at the map at a later time (within the bookable week)
      WITHOUT moving the clock.
   The rules (clamping at real time, map-at-a-time) live in js/core/schedule.js and are unit-tested. */

/* ================= SIMULATED CLOCK ================= */

/* What changed: refresh every screen (this also redraws the panel). */
const afterClockChange = render;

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

/* ---------- header badge and the dashboard panel ---------- */

/* "-1 d", "+1 h", "-15'" for a step in minutes. */
function stepLabel(minutes) {
  const sign = minutes < 0 ? '−' : '+', n = Math.abs(minutes);
  if (n % 1440 === 0) return `${sign}${n / 1440} ${t('d_short')}`;
  if (n % 60 === 0) return `${sign}${n / 60} ${t('h')}`;
  return `${sign}${n}′`;
}

/* The panel's markup is fixed (index.html) so typing in the date field is never wiped by a redraw;
   this only refreshes its labels, numbers and which buttons are enabled. */
function renderTimePanel() {
  const panel = $('#timebar');
  if (ROLE !== 'admin' || !panel) return;
  const atReal = S.offset === 0, cur = now(), d = new Date(cur);
  $$('#timebar [data-clock]').forEach(b => {
    const minutes = +b.dataset.clock;
    b.textContent = stepLabel(minutes);
    b.disabled = minutes < 0 && atReal;               // the clock never goes before real time
  });
  $('#timebar [data-clockreal]').disabled = atReal;
  $('#ttTime').textContent = hm(cur);
  $('#ttDate').textContent = `${t('dow_' + d.getDay())} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
  $('#ttState').textContent = atReal ? t('tt_real_now', { t: hm(Date.now()) }) : t('tt_ahead', { d: durTxt(S.offset) });
  const input = $('#ttIn');
  input.min = localInput(Date.now());
  if (document.activeElement !== input) input.value = localInput(cur);
}

/* While the clock is ahead of real time, the admin sees a chip in the header (a click goes to the controls).
   At real time there is nothing to show, and nobody else ever sees it. */
function renderClockExtras() {
  const chip = $('#simChip');
  chip.hidden = !(ROLE === 'admin' && S.offset > 0);
  chip.textContent = t('simulated') + ' ' + t('tt_ahead_short', { d: durTxt(S.offset) });
  chip.title = t('tt_open');
  renderTimePanel();
}

/* ================= SHOW THE LOT AT A LATER TIME (everyone) ================= */

/* The chosen time, or null when it is now or has already passed (the clock may have caught up). */
const viewAtNow = () => (VIEWAT && VIEWAT > now() ? VIEWAT : null);

function setViewAt(minutes) {
  VIEWAT = +minutes > 0 ? Booking.earliestStart(now()) + minutes * MIN : null;
  render();
}

/* The bar's fixed markup: shortcut chips, a day and a time. It is built once per place it appears
   (the dashboard and the parking-spots page) so a redraw never wipes a half-made choice. */
const VIEWAT_BAR = `<div class="viewat"><div class="seg" data-vachips></div>
  <select class="vaDay"></select><select class="vaTime"></select></div><div class="vanote" role="status"></div>`;

const VIEWAT_SHORTCUTS = [[0, 'pk_now'], [60, null], [120, null], [240, null]];   // minutes ahead

/* Fill every bar with the current choice. */
function renderViewAt() {
  const at = viewAtNow(), base = Booking.earliestStart(now());
  const minutesAhead = at ? Math.round((at - base) / MIN) : 0;
  const chips = VIEWAT_SHORTCUTS.map(([m, key]) => {
    const label = key ? t(key) : '+' + m / 60 + ' ' + t('h');
    return `<button type="button" class="${m === minutesAhead ? 'on' : ''}" data-viewat="${m}" aria-pressed="${m === minutesAhead}">${label}</button>`;
  }).join('');

  $$('[data-viewatbar]').forEach(bar => {
    if (!bar.firstElementChild) bar.innerHTML = VIEWAT_BAR;
    $('[data-vachips]', bar).innerHTML = chips;
    const day = $('.vaDay', bar), time = $('.vaTime', bar);
    const dayHtml = dayChoices().map(([i, label]) => `<option value="${i}">${label}</option>`).join('');
    if (day.dataset.sig !== dayHtml) { day.innerHTML = dayHtml; day.dataset.sig = dayHtml; }
    day.value = at ? Math.round((dayStart(at) - dayStart(now())) / DAY) : 0;
    day.setAttribute('aria-label', t('pk_pick_day'));
    time.setAttribute('aria-label', t('pk_pick_time'));
    fillTimeSelect(time, +day.value);
    if (at) time.value = Booking.timeValue(at);
    $('.vanote', bar).innerHTML = at
      ? `<span>${t('pk_showing', { w: when(at) })}</span> <button class="btn sm" type="button" data-viewat="0">${t('pk_back_now')}</button>` : '';
  });
}

/* A day or time was changed. A new day keeps the time when it is still allowed, else takes the first open one. */
function onViewAtChange(bar, changed) {
  const day = +$('.vaDay', bar).value, time = $('.vaTime', bar);
  if (changed.classList.contains('vaDay')) fillTimeSelect(time, day);
  VIEWAT = Booking.viewTime(day, time.value, now());
  if (!VIEWAT && time.value) toast(t('pk_invalid'));
  render();
}

/* ================= CLICKS AND INPUTS ================= */

/* Handle clicks on time controls. Returns true when handled. */
function timeClick(btn) {
  const d = btn.dataset;
  if (d.clock) { shiftClock(+d.clock * MIN); return true; }
  if (btn.id === 'simChip') { showTimePanel(); return true; }
  if (d.clockreal != null) { clockToReal(); return true; }
  if (d.clockgo != null) { setClockTo(new Date($('#ttIn').value).getTime()); return true; }
  if (d.viewat != null) { setViewAt(d.viewat); return true; }
  return false;
}

/* The header chip (admin): jump to the time controls on the dashboard. */
function showTimePanel() {
  if (!allow('clock')) return;
  if (VIEW !== 'dashboard') { location.hash = 'dashboard'; go(); }
  $('#timebar').scrollIntoView({ behavior: 'smooth', block: 'center' });
  $('#timebar [data-clockgo]').focus({ preventScroll: true });
}

function bindTimeTravel() {
  document.addEventListener('change', e => {
    const bar = e.target.closest('[data-viewatbar]');
    if (bar && e.target.matches('.vaDay, .vaTime')) onViewAtChange(bar, e.target);
  });
}
