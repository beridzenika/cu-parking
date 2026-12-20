/* View: bookings. The "Reserve now" cards, the booking form (opens the confirmation dialog in
   js/views/booking.js), the list of bookings (everyone's for an admin, one's own for a user) and the
   optimizer panel (admin). Booking rules live in js/core/booking.js and js/core/schedule.js. */

/* ================= THE VIEW ================= */

RV.reservations = () => {
  nnStatus();
  camDraw(FORM_CAM);
  fillSel('#rfRole', ROLES, roleLab);
  fillSel('#rfNeeds', NEEDS, needLab);
  fillSel('#rfDay', dayChoices().map(([i]) => i), i => dayChoices()[i][1]);
  fillTimeSelect($('#rfTime'), +$('#rfDay').value || 0, { allowNow: $('#rfDay').value === '0' || !$('#rfDay').value });
  // Suggestions: an admin may book for any registered car; a user only sees their own plates.
  fillPlateList();
  if (ROLE === 'user') {
    $('#rfRole').value = ME.role;
    const pl = $('#rfPlate');
    if (!pl.dataset.filled && ME.plates.length) {
      pl.value = ME.plates[0];
      pl.dataset.filled = '1';
    }
  }
  renderQuickCards();
  renderNotices();
  resPreview();
  renderOpt();
  $$('#resFilter button').forEach(b => b.classList.toggle('on', b.dataset.rf === RF));
  const tm = now();
  $('#resH').textContent = t(ROLE === 'admin' ? 'res_list' : 'my_res');
  // Admins see every booking; a user sees only their own (the rule lives in js/auth/access.js).
  let list = Access.visibleReservations(ROLE, ME, S.res).sort((a, b) => a.start - b.start);
  if (RF === 'up')
    list = list.filter(r => (r.status === 'booked' || r.status === 'arrived') && r.end > tm - HOUR);
  // Admins get the full table (who, role, AI prediction, check-in); users a short one of their own bookings.
  $('#resTbl').innerHTML = !list.length
    ? `<tbody><tr><td class="note">${t('none')}</td></tr></tbody>`
    : ROLE === 'admin' ? resTableAdmin(list) : resTableUser(list);
};

/* The plate suggestions: an admin may book any registered car, a user only their own. */
function fillPlateList() {
  const known = ROLE === 'admin' ? Object.keys(S.veh) : ME.plates.filter(p => S.veh[p]);
  $('#plates').innerHTML = known.map(p => `<option value="${esc(p)}">${esc(S.veh[p].name)}</option>`).join('');
}

/* ================= BOOKINGS TABLES ================= */

const ARRIVAL_TOLERANCE = 5;   // minutes: arriving within this of the booked time counts as on time

/* How early or late a car arrived, as a coloured chip (blank while it has not arrived). */
function arrivalChipHTML(r) {
  if (r.arr == null) return '';
  const kind = r.arr > ARRIVAL_TOLERANCE ? 'late' : r.arr < -ARRIVAL_TOLERANCE ? 'early' : 'ontime';
  return `<span class="st ${kind}">${t('arr_' + kind, { m: Math.abs(r.arr) })}</span>`;
}

/* "Stay longer" buttons for a booking that is running or still to come (30 min / 1 h / 2 h). */
function extendButtonsHTML(r) {
  if (r.status !== 'booked' && r.status !== 'arrived') return '';
  const label = m => (m < 60 ? m + ' ' + t('m') : m / 60 + ' ' + t('h'));
  return `<div class="acts"><small class="note">${t('ext_label')}</small>` +
    EXTEND_CHOICES.map(m => `<button class="btn sm" type="button" data-extend="${r.id}:${m}">+${label(m)}</button>`).join('') +
    '</div>';
}

const predictionHTML = p =>
  `<small>${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)}</small>${pBar(p)}`;

function resRowAdmin(r) {
  const p = r.status === 'booked' ? arrivalP(r) : null;
  const needs = r.needs !== 'none' ? ' · ' + needLab(r.needs) : '';
  const actions =
    r.status === 'booked'
      ? `<div class="acts"><button class="btn sm" type="button" data-checkin="${esc(r.plate)}">${t('to_gate')}</button>` +
        `<button class="btn sm warn" type="button" data-cancel="${r.id}">${t('cancel')}</button></div>`
      : '';
  return `<tr>
    <td><span class="plate">${esc(r.plate)}</span><br><small class="note">${esc(r.name || '')}</small></td>
    <td>${roleLab(r.role)}${needs}</td>
    <td class="nw">${when(r.start)}–${hm(r.end)}</td>
    <td>${spotCellHTML(r)}</td>
    <td><span class="st ${r.status}">${t('rs_' + r.status)}</span></td>
    <td>${p ? predictionHTML(p) : ''}</td>
    <td>${arrivalChipHTML(r)}</td>
    <td>${actions}${extendButtonsHTML(r)}</td></tr>`;
}

function resTableAdmin(list) {
  const heads = ['plate', 'role', 'time', 'spot', 'status', 'prediction', 'arrival'];
  return `<thead><tr>${heads.map(h => `<th>${t(h)}</th>`).join('')}<th></th></tr></thead>
    <tbody>${list.map(resRowAdmin).join('')}</tbody>`;
}

/* Short table for users: time, spot, status, price and a cancel button. No names, roles or AI numbers. */
function resRowUser(r) {
  const cancel =
    r.status === 'booked'
      ? `<button class="btn sm warn" type="button" data-cancel="${r.id}">${t('cancel')}</button>`
      : '';
  return `<tr${r.id === LASTBOOKED ? ' class="new"' : ''}>
    <td class="nw">${when(r.start)}–${hm(r.end)}<br><small class="note">${esc(r.plate)}</small></td>
    <td>${spotCellHTML(r)}</td>
    <td><span class="st ${r.status}">${t('rs_' + r.status)}</span></td>
    <td>${costHTML(r)}</td><td>${cancel}${extendButtonsHTML(r)}</td></tr>`;
}

function resTableUser(list) {
  const mine = Access.visibleReservations(ROLE, ME, S.res);
  return `<caption class="note">${costSummary(mine)}</caption>
    <thead><tr><th>${t('time')}</th><th>${t('spot')}</th><th>${t('status')}</th><th>${t('bk_col_price')}</th><th></th></tr></thead>
    <tbody>${list.map(resRowUser).join('')}</tbody>`;
}

/* ================= BOOKING FORM ================= */

function resDraft() {
  const day = +$('#rfDay').value || 0;
  const time = $('#rfTime').value;
  const dur = clamp(parseFloat($('#rfDur').value) || 2, 0.5, 12);
  // "Now" follows the clock, so it can never become a past time while the form sits open.
  const start = time === 'now' ? Booking.earliestStart(now()) : Booking.atDayTime(day, time || '09:00', now());
  const plate = normPlate($('#rfPlate').value);
  const isUser = ROLE === 'user';
  return {
    plate,
    name: S.veh[plate]?.name || '',
    role: isUser ? ME.role : $('#rfRole').value,                            // a user cannot pick a higher role (e.g. VIP)
    owner: isUser ? ME.email : undefined,
    needs: isUser ? Booking.needsFor(S.veh[plate]) : $('#rfNeeds').value,   // ...nor claim a special need
    start,
    end: start + dur * HOUR,
  };
}
/* A plate that is not AB-123-CD is allowed, but the person must tick "yes, it is correct" first. */
function showOddPlateNotice(plate) {
  const odd = !!plate && plateNeedsConfirm(plate);
  $('#rfOddWrap').hidden = !odd;
  if (odd) $('#rfOddText').innerHTML = t('plate_odd_ok', { p: plate });   // t() escapes the plate
}
function resPreview() {
  const d = resDraft();
  const f = resFacts(d);
  const adm = ROLE === 'admin';
  const p = adm ? arrivalP(d) : null;
  const sp = bestSpotFor(d);
  const rel = adm && d.plate ? reliability(d.plate) : null;
  const fee = calcFee(d.start, d.end, d.role);
  const ck = Booking.validate(d, now());
  $('#rfErr').textContent = d.plate && !ck.ok ? bkErrText(ck) : ''; // problems show right under the form, not in a toast
  showOddPlateNotice(d.plate);
  // The rule base and the arrival model are admin-only: for anyone else they are never put in the page at all
  // (a `hidden` attribute would leave them readable in the page source).
  const adminLines = adm
    ? `<div>${t('kb_allowed')}:<b>${[...f.allowed].map(typeLab).join(', ')}</b>${f.prefer ? ' · ' + t('kb_prefer') + ': <b>' + typeLab(f.prefer) + '</b>' : ''}</div>`
    : '';
  const adminModel = adm
    ? `<div class="pl"><span>${t('p_on')} ${pct(p.ontime)} · ${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)}</span></div>${pBar(p)}` +
      `<div class="note" style="margin:0">${t('rel_' + (rel || 'none'))} · ${t('hold_v', { m: holdForLateness(p.late) })}</div>`
    : '';
  $('#rfPred').innerHTML =
    `${adminLines}
 <div>${sp ? t('suggest_spot', { s: sp, m: metres(sp, d.role) }) : `<span class="warn">${t('no_spot')}</span>`}</div>
 ${adminModel}
 <div class="pl"><span>${t('bk_price')}: <b>${priceText(fee.total)}</b></span></div>`;
}

/* Bookings the optimizer could rearrange right now (the same filter optimize() starts from). */
const optimizableCount = () => S.res.filter(r => r.status === 'booked' && r.start > now() - OPT_RECENT_START).length;

/* What the last optimizer run did (or what is waiting to be optimized). Also used by the AI lab's card, which
   must not depend on the Reservations screen having been drawn first. */
function optSummaryHTML() {
  const o = S.opt;
  return o
    ? `<div class="optnums">` +
      `<div><span>${t('opt_cost')}</span><b>${Math.round(o.start)} → ${Math.round(o.best)}</b></div>` +
      `<div><span>${t('opt_moved')}</span><b>${o.moved} / ${o.n}</b></div>` +
      `<div><span>${t('opt_conf')}</span><b>${o.startConf} → ${o.endConf}</b></div></div>`
    : `<p class="note">${t('opt_none', { n: optimizableCount() })}</p>`;
}

function renderOpt() {
  const o = S.opt;
  const n = optimizableCount();
  $('#optOut').innerHTML = optSummaryHTML();
  $('#optFig').style.display = o ? '' : 'none';
  setDisabled($('#optBtn'), n < OPT_MIN_BOOKINGS, 'opt_need_two');
  const tr = o ? o.trace : [];
  chart($('#ch-opt'), {
    x: [0, Math.max(1, tr.length - 1)],
    y: [0, Math.max(10, ...tr) * 1.05],
    series: [{ pts: tr.map((v, i) => [i, v]), c: 'var(--blue)', area: 1 }],
    xt: [],
    xf: x => x,
    yt: o ? [0, Math.round(Math.max(...tr) / 2), Math.round(Math.max(...tr))] : [0],
    yf: y => Math.round(y),
    legend: [[t('opt_curve'), 'var(--blue)']],
  });
  $$('[data-opt-out]').forEach(e => (e.innerHTML = $('#optOut').innerHTML));
}

/* ================= CLICKS AND INPUTS ================= */

/* Cancel a booking. A user may cancel only their own (the rule lives in js/auth/access.js). */
function cancelBooking(id) {
  const res = S.res.find(x => x.id === +id);
  if (!res) return;
  if (!Access.canCancel(ROLE, ME, res)) return toast(t('not_yours'));
  const done = cancelReservation(res.id);
  render();
  toast(t(done.ok ? 'cancelled' : 'cancel_status'));
}

/* Stay longer. `spec` is "bookingId:minutes". Same terms as cancelling: your own booking, or any for an admin. */
function extendOne(spec) {
  const [id, minutes] = spec.split(':').map(Number);
  const res = S.res.find(x => x.id === id);
  if (!res) return;
  if (!Access.canChange(ROLE, ME, res)) return toast(t('not_yours'));
  const out = extendBooking(id, minutes);
  render();
  toast(out.ok ? t('ext_ok', { t: hm(out.res.end) }) : t('ext_err_' + out.reason));
}

/* Re-arrange every upcoming booking to cut walking and clashes (admin only). */
function runOptimizer() {
  if (!allow('optimize')) return;
  const result = optimize();
  render();
  toast(
    result
      ? t('opt_done', { a: Math.round(result.start), b: Math.round(result.best), m: result.moved })
      : t('opt_few'),
  );
}

/* Clicks in the bookings list and optimizer panel. Returns true when handled. */
function reservationClick(btn) {
  const d = btn.dataset;
  if (d.cancel) cancelBooking(d.cancel);
  else if (d.extend) extendOne(d.extend);
  else if (d.checkin) {
    setGatePlate(d.checkin);
    location.hash = 'gate';
  } else if (d.rf) {
    RF = d.rf;
    render();
  } else if (btn.id === 'rfRead') readPlateIntoForm();
  else if (btn.id === 'optBtn' || d.runopt != null) runOptimizer();
  else return false;
  return true;
}

/* Read the plate from the photo on the form, and put it in the plate field as if it had been typed
   (that also fills the role and needs of a known car and refreshes the preview). */
async function readPlateIntoForm() {
  const result = await readFromCamera(FORM_CAM, '#rfOcr', '#rfRead');
  if (!result || !result.chars.length) return;
  const plate = normPlate(result.plate);
  if (!plate) { toast(t('ocr_not_plate')); return; }            // nothing usable was read
  const field = $('#rfPlate');
  field.value = plate;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  // An unusual format is filled in anyway (it may be a foreign plate); the form then asks the person to confirm.
  toast(t(plateNeedsConfirm(plate) ? 'scan_filled_odd' : 'scan_filled', { p: plate }));
}

/* Typing a known plate fills the role and needs from its record; the preview follows every change. */
function bindReservationForm() {
  const form = $('#resForm');
  bindCamera(FORM_CAM, '#rfUpl');
  form.addEventListener('input', e => {
    if (e.target.id === 'rfPlate') {
      $('#rfOdd').checked = false;                    // a confirmation belongs to one plate: a new one asks again
      const vehicle = S.veh[normPlate(e.target.value)];
      if (vehicle) {
        $('#rfRole').value = vehicle.role;
        $('#rfNeeds').value = Booking.needsFor(vehicle);
      }
    }
    resPreview();
  });
  form.addEventListener('change', e => {
    if (e.target.id === 'rfDay') fillTimeSelect($('#rfTime'), +e.target.value, { allowNow: e.target.value === '0' });
    resPreview();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const draft = resDraft();
    const check = Booking.validate(draft, now());
    if (!check.ok) {
      $('#rfErr').textContent = bkErrText(check);
      return;
    }
    if (plateNeedsConfirm(draft.plate) && !$('#rfOdd').checked) {
      $('#rfErr').textContent = t('plate_odd_need');
      $('#rfOdd').focus();
      return;
    }
    if (ROLE === 'user' && !Access.canBookPlate(ME, draft.plate, DIRECTORY)) {
      toast(t('bot_plate_taken'));
      return;
    }
    // Nothing is booked yet: the confirmation dialog opens first (js/views/booking.js).
    openBooking({
      base: { plate: draft.plate, name: draft.name, role: draft.role, owner: draft.owner, needs: draft.needs },
      start: draft.start,
      hours: (draft.end - draft.start) / HOUR,
      startKey: $('#rfTime').value === 'now' ? 'now' : 'custom',
    });
  });
}
