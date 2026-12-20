/* View: entry / exit gate (admin only). The console where a plate is read from a photo (js/views/camera.js),
   the rule base decides whether to admit the car (js/ai/knowledge.js), and a leaving car pays the fee.
   Payment is simulated. */

RV.gate = () => {
  const sel = $('#genFor');
  const v = sel.value;
  const tm = now();
  const up = S.res
    .filter(r => r.status === 'booked' && r.start < tm + 3 * HOUR)
    .sort((a, b) => a.start - b.start)
    .map(r => r.plate);
  const inside = Object.keys(S.veh).filter(p => activeSes(p));
  const group = (label, plates) =>
    plates.length ? `<optgroup label="${esc(label)}">${plates.map(p => `<option>${esc(p)}</option>`).join('')}</optgroup>` : '';
  sel.innerHTML =
    `<option value="">${t('gen_random')}</option>` +
    group(t('gen_booked'), up) +
    group(t('gen_inside'), inside);
  if (v) sel.value = v;
  $('#plates').innerHTML = Object.keys(S.veh)
    .map(p => `<option value="${esc(p)}">${esc(S.veh[p].name)}</option>`)
    .join('');
  nnStatus();
  camDraw(GATE_CAM);
  if (LASTOCR) renderOCR(LASTOCR);
  if (LASTGATE) $('#gateOut').innerHTML = LASTGATE();
  $('#map-gate').innerHTML = lotHTML({ route: ROUTE });
  $('#gateRoute').innerHTML = ROUTE
    ? t('route_note', { n: ROUTE.len - 1, e: ROUTE.explored })
    : t('route_none');
};
/* The network's state ("ready, 97 % accurate" / "training 3/12") and whether the Read button works,
   on every screen that has a reader: the gate console and the reservation form. */
const READERS = [['#nnStat', '#readBtn'], ['#rfNnStat', '#rfRead']];

function nnStatus() {
  const text = NN.ready
    ? t('nn_ready', { a: pct(NN.val) })
    : NN.training
      ? t('nn_training', { e: NN.ep, n: NN.EP })
      : t('nn_wait');
  for (const [statSel, buttonSel] of READERS) {
    const stat = $(statSel);
    if (!stat) continue;
    stat.textContent = text;
    setDisabled($(buttonSel), !NN.ready, 'nn_busy');
  }
}

/* ================= DECISIONS ================= */

/* The entry decision: admitted / confirm / denied, why, the bay, and the rules that fired. */
function gateEntryHTML(o) {
  if (o.err) return `<p class="warn">${t('err_' + o.err)}</p>`;
  const f = o.f;
  const arrival = o.res
    ? `<p>${t('booked_for', { t: hm(o.res.start) })} · ${t('arrived_at', { t: hm(o.tm) })} → ` +
      `<span class="st ${f.arrival}">${t('arr_' + f.arrival, { m: Math.abs(o.delta) })}</span></p>`
    : `<p class="note">${t('no_booking')}</p>` +
      (o.released ? `<p class="warn">${t('gate_released', { t: hm(o.released.start) })}</p>` : '');
  const reason = f.reason ? `<span class="note" style="margin:0">${t('why_' + f.reason)}</span>` : '';
  const bay =
    f.decision === 'admit'
      ? `<div class="bigspot"><b>${o.spot}</b><div>${typeLab(SP[o.spot].type)}<br><small class="note">${t('walk_v', { m: metres(o.spot, roleOf(o.plate)) })}</small></div></div>`
      : '';
  const confirm =
    f.decision === 'confirm'
      ? `<div class="acts"><button class="btn pri" type="button" data-confirm="${esc(o.plate)}">${t('confirm_admit')}</button></div>`
      : '';
  const search = o.route
    ? `<p class="note">${t('astar_vs', { a: o.route.explored, u: o.ucs.explored, n: o.route.len - 1 })}</p>`
    : '';
  const trace = o.fired.map(id => `<li><b>${id}</b><span>${t('rule_' + id)}</span></li>`).join('');
  return `<div class="decision">
    <div class="acts"><span class="plate">${esc(o.plate)}</span><span class="st ${f.decision}">${t('dec_' + f.decision)}</span>${reason}</div>
    ${bay}${arrival}${confirm}${search}
    <h3>${t('why')}</h3><ol class="trace">${trace}</ol></div>`;
}

/* The fee breakdown: one line per tariff band the stay touched, the role multiplier, and the total.
   Shared by the exit receipt and the admin's fee calculator. */
function feeTableHTML(fee, role) {
  const rows = fee.free
    ? `<tr><td>${t('within_free', { m: S.tariff.free })}</td><td class="num">0.00 ₾</td></tr>`
    : fee.parts
        .map(p => `<tr><td>${pad(p.f)}:00–${pad(p.t % 24)}:00 · ${p.r} ₾/${t('h')} × ${p.m} ${t('m')}</td><td class="num">${gel(p.amt)}</td></tr>`)
        .join('') + `<tr><td>${t('role_mult', { r: roleLab(role) })}</td><td class="num">× ${fee.mult}</td></tr>`;
  return `<table class="fee">${rows}<tr><td>${t('total')}</td><td class="num">${gel(fee.total)}</td></tr></table>`;
}

/* The exit quote: the stay, the fee breakdown and the (simulated) pay button. */
function gateExitHTML(q) {
  if (q.err) return `<p class="warn">${t('err_' + q.err)}</p>`;
  return `<div class="decision">
    <div class="acts"><span class="plate">${esc(q.plate)}</span><span class="st o">${t('spot')} ${q.s.spot}</span></div>
    <p>${t('stay', { a: hm(q.s.entry), b: hm(q.tm), d: durTxt(q.tm - q.s.entry) })}</p>
    ${feeTableHTML(q.fee, q.role)}
    <div class="acts"><button class="btn pri" type="button" data-pay="${esc(q.plate)}">${t('pay_sim')}</button><span class="tag sim">${t('simulated')}</span></div></div>`;
}

/* ================= CLICKS AND INPUTS (admin only: gated in js/app.js) ================= */

const GATE_DEFAULT_CONFIDENCE = null;   // typed plates have no reader confidence; the rules then skip R11

/* Put a plate in the gate field. Its photo confidence no longer applies, so it is forgotten (the field's own
   typing handler does the same). */
function setGatePlate(plate) {
  const field = $('#gPlate');
  field.value = plate;
  field.dataset.conf = '';
}

/* A made-up camera photo of a plate (the chosen one, or a random one) to read. */
function generatePlatePhoto() {
  if (!allow('gate')) return;
  const plate = $('#genFor').value || randPlate(Math.random);
  const image = makePlateImage(plate);
  GATE_CAM.src = image.c;
  GATE_CAM.rect = image.rect;
  camDraw(GATE_CAM);
  $('#ocrOut').innerHTML = '';
  LASTOCR = null;
  toast(t('gen_done'));
}

/* Run the plate-reading network on the photo (or the part the admin cropped). */
async function readPlateFromPhoto() {
  if (!allow('gate')) return;
  const result = await readFromCamera(GATE_CAM, '#ocrOut', '#readBtn');
  if (!result) return;
  LASTOCR = result;
  if (result.chars.length) {
    $('#gPlate').value = result.plate;
    $('#gPlate').dataset.conf = result.conf;
  }
}

/* A car arrives. Its route (if admitted) is drawn on the map; the decision is shown in the console. */
function enterCar(plate, confidence, forced) {
  if (!allow('gate')) return { err: 'denied' };
  const outcome = doEntry(plate, confidence, forced);
  if (outcome.route) ROUTE = outcome.route;
  LASTGATE = () => gateEntryHTML(outcome);
  return outcome;
}

function openPayment(plate) {
  if (!allow('gate')) return;
  const quote = exitQuote(plate);
  if (quote.err) return;
  modal(`<span class="tag sim" style="justify-self:start">${t('simulated')}</span>
    <h2>${t('pay_h')}</h2>
    <p style="margin:0"><span class="plate">${esc(quote.plate)}</span> · <b style="font-size:24px">${gel(quote.fee.total)}</b></p>
    <div class="seg" id="payM">
      <button type="button" class="on" data-m="card">${t('pm_card')}</button>
      <button type="button" data-m="cash">${t('pm_cash')}</button>
      <button type="button" data-m="acct">${t('pm_acct')}</button>
    </div>
    <p class="note" style="margin:0">${t('pay_note')}</p>
    <div class="acts">
      <button class="btn pri" type="button" data-dopay="${esc(quote.plate)}">${t('pay_confirm')}</button>
      <button class="btn" type="button" data-close>${t('cancel_btn')}</button>
    </div>`);
}

function payAndLeave(plate) {
  if (!allow('gate')) return;
  const quote = exitQuote(plate);
  if (!quote.err) {
    const method = $('#payM .on')?.dataset.m || 'card';
    doExit(quote, method);
    if (ROUTE && ROUTE.spot === quote.s.spot) ROUTE = null;
    LASTGATE = () =>
      `<div class="decision"><p><span class="plate">${esc(quote.plate)}</span> <span class="st completed">${t('paid_out')}</span></p>` +
      `<p>${t('receipt', { f: gel(quote.s.fee), m: t('pm_' + method), t: hm(quote.s.exit) })}</p></div>`;
  }
  closeModal();
  render();
  toast(t('paid_out'));
}

/* "Are you sure?" for a plate that is not AB-123-CD (a foreign, older or custom plate): the admin confirms, the
   gate never refuses it for its format alone. */
function oddPlateHTML(plate) {
  return `<div class="decision"><p class="warn" role="alert">${t('plate_odd')}</p>
    <div class="acts"><span class="plate">${esc(plate)}</span>
    <button class="btn pri" type="button" data-oddok>${t('gate_odd_btn', { p: plate })}</button></div></div>`;
}

/* The "Admit" button: read the typed plate (and the reader's confidence, if the plate came from a photo).
   `sure` is true when the admin has already answered "are you sure?" for an unusual plate. */
function admitTypedPlate(sure = false) {
  if (!allow('gate')) return;
  const field = $('#gPlate');
  if (!sure && plateNeedsConfirm(field.value)) {
    LASTGATE = () => oddPlateHTML(normPlate(field.value));
    render();
    return;
  }
  const conf = field.dataset.conf;
  const outcome = enterCar(field.value, conf != null && conf !== '' ? +conf : GATE_DEFAULT_CONFIDENCE);
  if (outcome.f && outcome.f.decision === 'admit') {
    toast(t('admitted', { p: outcome.plate, s: outcome.spot }));
  }
  render();
}

/* The "Exit" button: show what the car owes. Nothing changes until it is paid. */
function quoteTypedPlate() {
  if (!allow('gate')) return;
  const quote = exitQuote($('#gPlate').value);
  if (!quote.err) ROUTE = null;
  LASTGATE = () => gateExitHTML(quote);
  render();
}

/* Clicks in the gate console. Returns true when handled. */
function gateClick(btn) {
  const d = btn.dataset;
  if (btn.id === 'genPlate') generatePlatePhoto();
  else if (btn.id === 'readBtn') readPlateFromPhoto();
  else if (btn.id === 'inBtn') admitTypedPlate();
  else if (d.oddok != null) admitTypedPlate(true);
  else if (d.confirm) { enterCar(d.confirm, 1, true); render(); }
  else if (btn.id === 'outBtn') quoteTypedPlate();
  else if (d.pay) openPayment(d.pay);
  else if (d.m) $$('#payM button').forEach(x => x.classList.toggle('on', x === btn));
  else if (d.dopay) payAndLeave(d.dopay);
  else return false;
  return true;
}

/* A typed plate has no reader confidence any more, so the one from the last photo is forgotten. */
function bindGate() {
  $('#gPlate').addEventListener('input', e => { e.target.dataset.conf = ''; });
  bindCamera(GATE_CAM, '#upl');
}
