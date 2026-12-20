/* App entry point: the global event wiring and start-up. Loaded last.
   Each screen owns its own clicks and inputs (bookingClick, gateClick, lotClick...: see js/views/);
   this file only asks them, in turn, who handles a click, after the admin-only check. */

/* ================= CLICKS ================= */

/* The control a click landed on, as { id, data } for Access.adminActionFor(). */
const controlOf = btn => ({ id: btn.id, data: btn.dataset });

function toggleTheme() {
  S.theme = effTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = S.theme;
  render();
  RO.disconnect();                              // charts measure themselves, so re-attach them
  for (const svg of CHS.keys()) RO.observe(svg);
}

/* Clicks that belong to no single screen. Returns true when handled. */
function appClick(btn) {
  const d = btn.dataset;
  if (btn.id === 'langBtn') {
    S.lang = S.lang === 'ka' ? 'en' : 'ka';
    applyI18n();
    render();
  } else if (btn.id === 'themeBtn') toggleTheme();
  else if (btn.id === 'acctBtn') setAccountMenu(!accountMenuOpen());
  else if (d.close != null) closeModal();
  else if (d.skipmain != null) $('#main').focus();
  else return false;
  return true;
}

/* In order. Each takes the clicked control and returns true if it handled it. */
const CLICK_HANDLERS = [
  bookingClick, timeClick, appClick, adminClick, lotClick, reservationClick,
  gateClick, chatClick, tariffClick, aiClick, opsClick, messagesClick,
];

function onClick(ev) {
  if (accountMenuOpen() && !ev.target.closest('#who')) setAccountMenu(false);   // a click elsewhere closes the menu
  const btn = ev.target.closest('button,[data-spot],[data-pick],[data-aispot]');
  if (!btn) return;
  // Admin-only controls are refused here for everyone else, even if one were forced into the page.
  const needed = Access.adminActionFor(controlOf(btn));
  if (needed && !can(needed)) return toast(t('adm_denied'));
  CLICK_HANDLERS.some(handle => handle(btn));
}

/* ================= WIRING ================= */

/* Escape closes the top-most layer only: a dialog first, then the account menu, then the assistant. */
function closeOneLayer() {
  if (!$('#modal').hidden) closeModal();
  else if (accountMenuOpen()) {
    setAccountMenu(false);
    $('#acctBtn').focus();
  } else if (assistantOpen()) setAssistant(false);
}

function onKeydown(e) {
  if (e.key === 'Escape') closeOneLayer();
  if (e.key === 'Tab' && !$('#modal').hidden) trapModalFocus(e);
  // Bays on the map are focusable SVG groups: Enter or Space presses them like a button.
  const bay = e.target.closest && e.target.closest('g[data-spot],g[data-pick],g[data-aispot]');
  if (bay && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    bay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
}

/* Live updates: when another tab (say the driver's, while staff have the inbox open) saves new data, take it
   over and redraw. A toast tells you when it brought new messages. */
function onStorage(e) {
  if (e.key !== KEY || !e.newValue || !ROLE) return;
  const unreadBefore = Messages.unread(Access.visibleMessages(ROLE, ME, S.msgs), ROLE === 'admin' ? 'admin' : 'user');
  if (!adoptSaved(e.newValue)) return;
  draw();
  const unreadAfter = Messages.unread(Access.visibleMessages(ROLE, ME, S.msgs), ROLE === 'admin' ? 'admin' : 'user');
  if (unreadAfter > unreadBefore && VIEW !== 'messages') toast(t('msg_new'));
}

function bind() {
  window.addEventListener('storage', onStorage);
  window.addEventListener('hashchange', go);
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  bindTimeTravel();
  bindLot();
  bindReservationForm();
  bindGate();
  bindTariffs();
  bindConditions();
  bindMessages();
  bindChat();
  bindAiLab();
  bindBooking();
  bindDropdowns();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', renderTop);
  window.addEventListener('resize', () =>
    document.documentElement.style.setProperty('--toph', $('#top').offsetHeight + 'px'),
  );
}

/* ================= START ================= */
S = load();
if (!S) seed(null);
if (S.theme) document.documentElement.dataset.theme = S.theme;
/* Keep the chosen theme even if the page that hosts the app rewrites data-theme. */
new MutationObserver(() => {
  const r = document.documentElement;
  if (S.theme && r.dataset.theme !== S.theme) {
    r.dataset.theme = S.theme;
    renderTop();
  }
}).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
/* The app only starts after sign-in succeeds (see views/login.js). */
function startApp() {
  $('#app').hidden = false;
  mlEvaluate();
  applyI18n();
  bind();
  go();
  setInterval(() => {
    if (document.hidden) return;
    const m = new Date(now()).getMinutes();
    if (m !== renderTop.m) {
      renderTop.m = m;
      if (VIEW === 'dashboard' || VIEW === 'lot' || VIEW === 'ops') render();
      else renderTop();
    }
  }, 5000);
  nnTrain(() => {
    nnStatus();
    if (VIEW === 'ai') aiNn();
  });
}
applyI18n();
initLogin(startApp);
