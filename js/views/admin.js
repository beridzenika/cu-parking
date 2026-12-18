/* View: administration (admin-only). Holds what used to sit on the public dashboard:
   today's revenue, the activity log, and the simulation controls.
   Access is enforced in js/ui/render.js go() and in the click handlers in js/app.js. */
RV.admin = () => {
  const tm = now(),
    d0 = dayStart(tm);

  // Money today: finished stays with their fee, plus entries since midnight.
  const paid = S.ses.filter(s => s.exit && s.exit >= d0 && s.exit <= tm);
  const revenue = paid.reduce((sum, s) => sum + (s.fee || 0), 0);
  const entries = S.ses.filter(s => s.entry >= d0 && s.entry <= tm).length;

  $('#admKpis').innerHTML = [
    ['', t('rev_today'), gel(revenue), t('n_paid', { n: paid.length })],
    ['p', t('entries_today'), entries, t('since_mid')],
    ['', t('adm_rate'), gel(rateAt(tm)), t('nav_tariffs')],
  ]
    .map(
      ([cls, label, value, note]) =>
        `<div class="kpi ${cls}"><span>${label}</span><b>${value}</b><small>${note}</small></div>`,
    )
    .join('');

  // Simulation controls reflect the current state.
  fillSel('#wSel', ['sunny', 'rain', 'snow'], w => t('w_' + w));
  $('#wSel').value = S.weather;
  $('#examChk').checked = S.exam;

  // Latest 14 events that have already happened on the simulated clock.
  $('#evs').innerHTML = S.ev
    .filter(e => e.t <= tm)
    .slice(0, 14)
    .map(e => `<li><time>${hm(e.t)}</time><span>${t('ev_' + e.k, e.p)}</span></li>`)
    .join('');

  renderCars(tm);
};

/* Every car currently inside: where it is, who it is, and what it owes so far. Sorted by bay. */
function renderCars(tm) {
  const inside = S.ses
    .filter(s => !s.exit)
    .sort((a, b) => a.spot.localeCompare(b.spot, undefined, { numeric: true }));
  $('#carsCount').textContent = t('adm_cars_n', { n: inside.length });
  if (!inside.length) {
    $('#carsTbl').innerHTML = `<tbody><tr><td class="note">${t('none')}</td></tr></tbody>`;
    return;
  }

  const over = new Map(Schedule.overstayers(S.res, S.ses, tm).map(o => [o.session, o.overMs]));
  const overChip = s =>
    over.has(s) ? ` <span class="st late">${t('adm_over', { m: Math.round(over.get(s) / MIN) })}</span>` : '';
  const row = s => {
    const role = s.role || roleOf(s.plate);
    return (
      `<tr><td><button class="btn sm" type="button" data-spot="${s.spot}">${s.spot}</button></td>` +
      `<td><span class="plate">${esc(s.plate)}</span></td><td>${esc(S.veh[s.plate]?.name || '—')}</td><td>${roleLab(role)}</td>` +
      `<td class="nw">${hm(s.entry)} · ${durTxt(tm - s.entry)}${overChip(s)}</td>` +
      `<td class="num">${gel(calcFee(s.entry, tm, role).total)}</td></tr>`
    );
  };
  $('#carsTbl').innerHTML =
    `<thead><tr><th>${t('spot')}</th><th>${t('plate')}</th><th>${t('adm_driver')}</th><th>${t('role')}</th>` +
    `<th>${t('since')}</th><th>${t('fee_so_far')}</th></tr></thead><tbody>${inside.map(row).join('')}</tbody>`;
}

/* ================= CLICKS AND INPUTS (admin only: gated in js/app.js) ================= */

/* Run the traffic simulator, then redraw. The route on the map belongs to the old picture, so it goes. */
function runSimulation() {
  if (!allow('simulate')) return;
  simulate();
  ROUTE = null;
  render();
  toast(t('sim_done', { t: hm(now()) }));
}

/* Back to a fresh demo day, keeping the language and theme. */
function resetDemo() {
  if (!allow('reset')) return;
  seed(S);
  ROUTE = null; SEL = null; LASTGATE = null; LASTOCR = null; LASTNLP = null;
  closeModal();
  applyI18n();
  render();
  toast(t('reset_done'));
}

function askResetDemo() {
  if (!allow('reset')) return;
  modal(`<h2>${t('reset_q')}</h2><p class="note" style="margin:0">${t('reset_p')}</p>
    <div class="acts"><button class="btn pri" type="button" data-doreset>${t('reset')}</button>
    <button class="btn" type="button" data-close>${t('cancel_btn')}</button></div>`);
}

/* Clicks on the administration page. Returns true when handled. */
function adminClick(btn) {
  if (btn.id === 'simBtn') runSimulation();
  else if (btn.id === 'resetBtn') askResetDemo();
  else if (btn.dataset.doreset != null) resetDemo();
  else return false;
  return true;
}

/* Weather and exam-day switches (they change the predictions). */
function bindAdmin() {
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
