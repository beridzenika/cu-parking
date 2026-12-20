/* View: administration (admin-only). Holds what used to sit on the public dashboard:
   today's revenue, the activity log, and the simulation tools. (Cars in the lot live in the control room,
   the weather / exam-day conditions on the dashboard.)
   Access is enforced in js/ui/render.js go() and in the click handlers in js/app.js. */
RV.admin = () => {
  const tm = now();
  const d0 = dayStart(tm);

  // Money today: finished stays with their fee, plus entries since midnight.
  const paid = S.ses.filter(s => s.exit && s.exit >= d0 && s.exit <= tm);
  const revenue = paid.reduce((sum, s) => sum + (s.fee || 0), 0);
  const entries = S.ses.filter(s => s.entry >= d0 && s.entry <= tm).length;

  $('#admKpis').innerHTML = [
    ['', t('rev_today'), gel(revenue), t('n_paid', { n: paid.length })],
    ['p', t('entries_today'), entries, t('since_mid')],
    ['', t('adm_rate'), gel(rateAt(tm)), t('nav_tariffs')],
  ].map(kpiHTML).join('');

  // Latest 14 events that have already happened on the simulated clock.
  $('#evs').innerHTML = S.ev
    .filter(e => e.t <= tm)
    .slice(0, 14)
    .map(e => `<li><time>${hm(e.t)}</time><span>${t('ev_' + e.k, e.p)}</span></li>`)
    .join('');
};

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
