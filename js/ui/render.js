/* Rendering and routing: theme, language, the header, and the hash routes between screens.
   render() is the one way to redraw: it keeps the books up to date (tick), draws the header and the
   current view, and saves. */

/* ================= THEME AND LANGUAGE ================= */

function effTheme() {
  return (
    S.theme ||
    document.documentElement.dataset.theme ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
  );
}
function applyI18n() {
  document.documentElement.lang = S.lang;
  $$('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  $$('[data-i18n-aria]').forEach(el => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
  $('#chatIn').placeholder = t('chat_ph');
}
function renderTop() {
  $('#langCode').textContent = S.lang === 'ka' ? 'KA' : 'EN';
  const dk = effTheme() === 'dark';
  $('#themeLbl').textContent = dk ? t('light') : t('dark');
  $('#themeIc').innerHTML = dk
    ? '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>'
    : '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
  document.documentElement.style.setProperty('--toph', $('#top').offsetHeight + 'px');
  renderClockExtras();
  renderAccount();
  renderMsgBadge();
}
/* Redraw everything without saving: used when the data came from another tab (saving it back would only
   make the tabs answer each other forever). */
function draw() {
  tick();
  renderTop();
  try {
    RV[VIEW]();
    if (assistantOpen()) renderChat();
    syncDropdowns();
  } catch (e) {
    console.error(e);
  }
}
function render() {
  draw();
  save();
}
let SHOWN_VIEW = null;   // the screen drawn last, so focus moves only when the screen really changes

function go() {
  const h = location.hash.slice(1);
  VIEW = Access.canView(ROLE, h) ? h : 'dashboard';
  if (h && h !== VIEW) history.replaceState(null, '', '#' + VIEW);
  if (h === 'assistant') setAssistant(true);   // the old #assistant link now opens the floating panel
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + VIEW));
  $$('#nav a').forEach(a => {
    const here = a.dataset.v === VIEW;
    a.classList.toggle('on', here);
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  render();
  // A keyboard or screen-reader user who followed a link must land in the new screen, not stay on the link.
  if (SHOWN_VIEW && SHOWN_VIEW !== VIEW) $('#main').focus({ preventScroll: true });
  SHOWN_VIEW = VIEW;
}
