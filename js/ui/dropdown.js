/* Dropdowns. Every <select> in the page is dressed up as a button with a list under it.
   Why: the browser's own list is drawn by the browser, so it cannot be styled, cannot show disabled
   options clearly, and in responsive/zoomed views it can open far away from its box. This list is part of
   the page, so it always opens right under (or above) its button and greys out options that are not allowed.
   The real <select> stays in the page (hidden), so the rest of the code still reads `.value`, listens for
   `change` and refills it with innerHTML exactly as before. */

/* ================= CONSTANTS ================= */

const DD_GAP        = 4;     // px between the button and the list
const DD_MAX_HEIGHT = 280;   // px; longer lists scroll
const DD_MIN_ROOM   = 160;   // px; with less room below than this the list opens upwards instead

/* ================= STATE ================= */

let DD_OPEN = null;          // the wrapper whose list is open, or null

/* ================= BUILDING ================= */

/* Wrap one <select> (once). */
function enhanceSelect(select) {
  if (select.dataset.dd) return;
  select.dataset.dd = '1';
  const wrap = document.createElement('div');
  wrap.className = 'dd';
  wrap.style.cssText = select.style.cssText;       // keep inline sizing such as flex:1;min-width:150px
  select.style.cssText = '';
  select.parentNode.insertBefore(wrap, select);
  wrap.append(select);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'dd-btn';
  button.setAttribute('aria-haspopup', 'listbox');
  button.setAttribute('aria-expanded', 'false');
  const list = document.createElement('ul');
  list.className = 'dd-list';
  list.setAttribute('role', 'listbox');
  list.hidden = true;
  wrap.append(button, list);

  select.classList.add('dd-native');
  select.inert = true;            // the hidden real select must never be reached by a click or by focus
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');
  refreshDropdown(select);
}

/* Copy the select's options, selection and state into the button and the list. */
function refreshDropdown(select) {
  const wrap = select.closest('.dd');
  if (!wrap) return;
  const button = $('.dd-btn', wrap);
  const list = $('.dd-list', wrap);
  const chosen = select.selectedOptions[0];
  button.textContent = chosen ? chosen.textContent : '';
  button.disabled = select.disabled;
  const label = select.getAttribute('aria-label') || (select.closest('label') && $('span', select.closest('label')));
  if (label) button.setAttribute('aria-label', (label.textContent || label) + (chosen ? ': ' + chosen.textContent : ''));
  list.innerHTML = [...select.options].map(o =>
    `<li role="option" data-value="${esc(o.value)}" aria-selected="${o === chosen}"` +
    `${o.disabled ? ' aria-disabled="true"' : ''}>${esc(o.textContent)}</li>`).join('');
  if (DD_OPEN !== wrap) list.hidden = true;
}

/* Wrap every select not yet wrapped (also those that appear later, such as in dialogs). */
function enhanceAllSelects(root = document) {
  $$('select:not([data-dd])', root).forEach(enhanceSelect);
}

/* Re-read all selects: code sets `.value` directly, which does not announce itself. */
function syncDropdowns() {
  enhanceAllSelects();
  $$('select[data-dd]').forEach(refreshDropdown);
}

/* ================= OPENING AND CLOSING ================= */

function closeDropdown() {
  if (!DD_OPEN) return;
  const wrap = DD_OPEN;
  DD_OPEN = null;
  $('.dd-list', wrap).hidden = true;
  $('.dd-btn', wrap).setAttribute('aria-expanded', 'false');
}

function openDropdown(wrap) {
  closeDropdown();
  const button = $('.dd-btn', wrap);
  const list = $('.dd-list', wrap);
  DD_OPEN = wrap;
  list.hidden = false;
  button.setAttribute('aria-expanded', 'true');
  placeList(button, list);
  const selected = $('[aria-selected="true"]', list) || $('li:not([aria-disabled])', list);
  if (selected) {
    selected.scrollIntoView({ block: 'nearest' });
    markActive(list, selected);
  }
}

/* Fixed position next to the button, so a scrolling dialog cannot clip the list. */
function placeList(button, list) {
  const box = button.getBoundingClientRect();
  const roomBelow = innerHeight - box.bottom - DD_GAP - 8;
  const up = roomBelow < DD_MIN_ROOM && box.top > roomBelow;
  const room = Math.max(120, (up ? box.top : roomBelow) - DD_GAP - 8);
  list.style.minWidth = box.width + 'px';
  list.style.maxHeight = Math.min(DD_MAX_HEIGHT, room) + 'px';
  list.style.left = Math.max(8, Math.min(box.left, innerWidth - list.offsetWidth - 8)) + 'px';
  list.style.top = up ? '' : box.bottom + DD_GAP + 'px';
  list.style.bottom = up ? innerHeight - box.top + DD_GAP + 'px' : '';
}

const markActive = (list, item) => {
  $$('li.active', list).forEach(li => li.classList.remove('active'));
  item.classList.add('active');
};

/* Choose an option: set the real select and tell the rest of the code, as a native choice would. */
function chooseOption(wrap, item) {
  if (item.getAttribute('aria-disabled')) return;
  const select = $('select', wrap);
  if (select.value !== item.dataset.value) {
    select.value = item.dataset.value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.dispatchEvent(new Event('input', { bubbles: true }));
  }
  refreshDropdown(select);
  closeDropdown();
  $('.dd-btn', wrap).focus();
}

/* ================= EVENTS ================= */

function moveActive(list, step) {
  const items = $$('li:not([aria-disabled])', list);
  if (!items.length) return;
  const at = items.findIndex(li => li.classList.contains('active'));
  const next = items[Math.max(0, Math.min(items.length - 1, at + step))];
  markActive(list, next);
  next.scrollIntoView({ block: 'nearest' });
}

function dropdownClick(e) {
  const wrap = e.target.closest('.dd');
  if (!wrap) { closeDropdown(); return false; }
  /* Most selects sit inside a <label>, and a click anywhere in a label is passed on to its first form control:
     the hidden real <select>. That opened the browser's own (ugly) list right after ours. Cancelling the
     click's default action stops that hand-over. */
  e.preventDefault();
  const item = e.target.closest('li');
  if (item) { chooseOption(wrap, item); return true; }
  if (e.target.closest('.dd-btn')) {
    DD_OPEN === wrap ? closeDropdown() : openDropdown(wrap);
    return true;
  }
  return false;
}

function dropdownKey(e) {
  const wrap = e.target.closest && e.target.closest('.dd');
  if (!wrap) return;
  const list = $('.dd-list', wrap);
  const isOpen = DD_OPEN === wrap;
  if (e.key === 'Escape' && isOpen) { e.stopPropagation(); closeDropdown(); return; }
  if (!e.target.closest('.dd-btn')) return;
  if (!isOpen && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
    e.preventDefault();
    openDropdown(wrap);
  } else if (isOpen && e.key === 'ArrowDown') { e.preventDefault(); moveActive(list, 1); }
  else if (isOpen && e.key === 'ArrowUp')     { e.preventDefault(); moveActive(list, -1); }
  else if (isOpen && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    const active = $('li.active', list);
    if (active) chooseOption(wrap, active);
  } else if (isOpen && e.key === 'Tab') closeDropdown();
}

function bindDropdowns() {
  document.addEventListener('click', e => { if (dropdownClick(e)) e.stopPropagation(); }, true);
  document.addEventListener('keydown', dropdownKey, true);
  window.addEventListener('resize', closeDropdown);
  document.addEventListener('scroll', e => { if (DD_OPEN && !e.target.closest?.('.dd-list')) closeDropdown(); }, true);

  // Selects that are refilled or added later: refresh on the next frame (one pass for a burst of changes).
  let queued = false;
  new MutationObserver(records => {
    if (records.every(r => r.target.closest && r.target.closest('.dd-list, .dd-btn'))) return;   // our own redraw
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; syncDropdowns(); });
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  syncDropdowns();
}
