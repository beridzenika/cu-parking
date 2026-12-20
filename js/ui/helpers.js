/* UI helpers shared by the screens: the page-level state (current view, route, selection, who is signed
   in), small HTML builders, the toast message and the modal dialog. */

/* ================= PAGE STATE ================= */

let VIEW = 'dashboard';
let ROUTE = null;
let SEL = null;
let RF = 'up';
let LASTNLP = null;
let LASTGATE = null;
let LASTOCR = null;
const RV = {};
/* Who is signed in ('user' or 'admin'), set by login.js. What each role may do is decided in js/auth/access.js. */
let ROLE = null;
let ME = null;       // the signed-in person: {email,name,role,plates} for users, {username,name} for admins
let VIEWAT = null;   // a later time the map is being shown at (null = now)
const can = action => Access.canDo(ROLE, action);

/* Guard for admin-only functions. The click handler already refuses these controls for everyone else,
   but the functions check again, so no other caller (a future button, the console) can skip the rule.
   Usage: `if (!allow('clock')) return;` */
function allow(action) {
  if (can(action)) return true;
  toast(t('adm_denied'));
  return false;
}
const ICON_DIS =
  '<svg width="9" height="9" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' +
  '<circle cx="8" cy="2.4" r="1.8"/><path d="M6.8 5h2.4v3.6h3.4l1.6 4.4-1.6.6-1.2-3.2H6.8z"/>' +
  '<path d="M5.2 7.2a4.4 4.4 0 1 0 6.2 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const legendHTML = () =>
  `<span><i class="sw f"></i>${t('st_f')}</span><span><i class="sw r"></i>${t('st_r')}</span>` +
  `<span><i class="sw o"></i>${t('st_o')}</span><span><i class="sw p"></i>${t('lg_route')}</span>` +
  `<span><b>VIP</b></span><span><b>EV</b>&nbsp;${t('ty_ev')}</span>` +
  `<span>${ICON_DIS.replace(/"9"/g, '"14"')}${t('ty_dis')}</span>`;
/* A stacked bar of on time / late / no-show chances (each a share 0..1), with a text alternative. */
const pBar = p => {
  const alt = [[t('p_on'), p.ontime], [t('p_late'), p.late], [t('p_noshow'), p.noshow]]
    .map(([label, share]) => label + ' ' + pct(share))
    .join(', ');
  return (
    `<div class="pbar" role="img" aria-label="${esc(alt)}">` +
    `<i style="width:${p.ontime * 100}%;background:var(--free)"></i>` +
    `<i style="width:${p.late * 100}%;background:var(--res)"></i>` +
    `<i style="width:${p.noshow * 100}%;background:var(--occ)"></i></div>`
  );
};
const opts = (arr, val, lab) =>
  arr
    .map(
      v =>
        `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(lab(v))}</option>`,
    )
    .join('');
function fillSel(sel, arr, lab) {
  const el = $(sel);
  const v = el.value;
  el.innerHTML = opts(arr, v || arr[0], lab);
  if (v && arr.map(String).includes(v)) el.value = v;
}
/* The days a person can pick: today and the next six, as [index, label]. */
function dayChoices() {
  const first = dayStart(now());
  return Array.from({ length: Booking.MAX_DAYS_AHEAD }, (_, i) => {
    const d = new Date(first + i * DAY + 12 * HOUR);
    const label = i < 2 ? dlabel(d.getTime()) : t('dow_' + d.getDay()) + ' ' + pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
    return [i, label];
  });
}

/* Fill a <select> with a day's quarter-hour start times. Times that have passed stay in the list but are
   disabled, so they cannot be chosen. Keeps the current choice while it is still allowed; `allowNow` adds a
   "Now" entry (today only). Returns the chosen value ('' when nothing is left today). */
function fillTimeSelect(select, dayIndex, { allowNow = false, fallback = '09:00' } = {}) {
  const previous = select.value;
  const slots = Booking.timeSlots(dayIndex, now());
  const option = (value, label, off) => `<option value="${value}"${off ? ' disabled' : ''}>${label}</option>`;
  const html = (allowNow ? option('now', t('pk_now')) : '') + slots.map(s => option(s.value, s.value, s.past)).join('');
  if (select.dataset.sig !== html) {          // untouched lists are not rewritten (an open dropdown would jump)
    select.innerHTML = html;
    select.dataset.sig = html;
  }
  const open = value => [...select.options].some(o => o.value === value && !o.disabled);
  const firstOpen = (slots.find(s => !s.past) || {}).value || '';
  select.value = open(previous) ? previous : allowNow ? 'now' : open(fallback) ? fallback : firstOpen;
  return select.value;
}

function toast(msg) {
  const e = $('#toast');
  e.textContent = msg;
  e.classList.add('on');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => e.classList.remove('on'), 2800);
}
/* ================= WAITING ================= */

/* Grey shimmering bars that hold the place of a result still being worked out (see .skel in components.css).
   `label` is what a screen reader announces; `shapes` is one class per bar ('' = a normal line). */
const skeletonHTML = (label, shapes = ['tall', '', 'short']) =>
  `<div class="skels" role="status" aria-label="${esc(label)}">` +
  shapes.map(shape => `<span class="skel ${shape}"></span>`).join('') + '</div>';

/* Switch a control off and say why in a tooltip (a greyed-out button with no reason is a puzzle). */
function setDisabled(el, off, reasonKey) {
  el.disabled = off;
  if (off) el.title = t(reasonKey);
  else el.removeAttribute('title');
}

/* Let the browser paint (so a skeleton shows) before a long synchronous job starts. */
const nextPaint = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));

/* ================= THE DIALOG ================= */

/* Keyboard rules for the dialog: focus moves into it when it opens, Tab stays inside it, and focus goes back to
   the control that opened it when it closes (otherwise a keyboard user is dropped at the top of the page). */
let MODAL_OPENER = null;
const FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]),textarea:not([disabled]),.dd-btn:not([disabled])';
const isShown = el => el.offsetParent !== null;

/* Show the dialog box. Call before filling it, so the opener is the control that was focused. */
function showModal() {
  if ($('#modal').hidden) MODAL_OPENER = document.activeElement;
  $('#modal').hidden = false;
}

/* Name the dialog after its heading (for screen readers) and focus `target`, else its first button. */
function focusModal(target) {
  const heading = $('#mbox h2');
  if (heading) {
    heading.id = 'mboxH';
    $('#mbox').setAttribute('aria-labelledby', 'mboxH');
  }
  (target || $('#mbox button') || $('#mbox')).focus();
}

function modal(html) {
  $('#mbox').classList.remove('wide');
  $('#mbox').dataset.kind = '';
  showModal();
  $('#mbox').innerHTML = html;
  focusModal();
}
function closeModal() {
  $('#modal').hidden = true;
  $('#mbox').classList.remove('wide');
  $('#mbox').dataset.kind = '';
  if (MODAL_OPENER && MODAL_OPENER.isConnected) MODAL_OPENER.focus();
  MODAL_OPENER = null;
}

/* Tab / Shift+Tab wrap around inside the open dialog. */
function trapModalFocus(e) {
  const items = $$(FOCUSABLE, $('#mbox')).filter(isShown);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
const hourNow = () => {
  const d = new Date(now());
  return d.getHours() + d.getMinutes() / 60;
};
const roleLab = r => t('role_' + r);
const needLab = n => t('need_' + n);
const typeLab = x => t('ty_' + x);

/* On phones, tables with class .stack show each cell with its column name. */
new MutationObserver(() => {
  for (const c of document.querySelectorAll('.stack td:not([data-l])')) {
    let i = 0;
    let p = c;
    while ((p = p.previousElementSibling)) i += p.colSpan;
    c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || '';
  }
}).observe(document, { childList: true, subtree: true });
