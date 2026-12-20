/* The page frame: the header, the floating assistant button and panel, and the responsive rules that
   stop content being clipped or left floating in empty space. (Looks are checked by eye in a browser;
   these tests pin the structure and the fixes so they cannot quietly regress.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const page = read('index.html');
const layout = read('css/layout.css');
const assistantCss = read('css/views/assistant.css');

/* The opening tag of the element with this id. */
const tagOf = id => (page.match(new RegExp(`<[a-z]+[^>]*\\sid="${id}"[^>]*>`)) || [])[0];
const attr = (tag, name) => (tag.match(new RegExp(`\\s${name}="([^"]*)"`)) || [])[1];

/* ---------- header ---------- */

test('the header has a brand, language, theme and one account menu (no clock)', () => {
  const header = page.slice(page.indexOf('<header class="top"'), page.indexOf('</header>'));
  for (const id of ['simChip', 'themeBtn', 'acctBtn', 'acctMenu', 'logoutBtn']) assert.match(header, new RegExp(`id="${id}"`), id);
  assert.match(header, /id="langBtn"/, 'one compact language button');
  assert.doesNotMatch(header, /class="seg"/);
  assert.doesNotMatch(header, /id="clk"/, 'the header does not show a time');
});

test('the account menu is a real disclosure: a labelled button that starts closed, with sign out inside the menu', () => {
  const button = tagOf('acctBtn');
  assert.equal(attr(button, 'aria-haspopup'), 'menu');
  assert.equal(attr(button, 'aria-expanded'), 'false');
  assert.equal(attr(button, 'aria-controls'), 'acctMenu');
  assert.equal(attr(button, 'type'), 'button');
  assert.ok(/\shidden(\s|>|=)/.test(tagOf('acctMenu')), 'the menu starts hidden');
  const menu = page.slice(page.indexOf('id="acctMenu"'), page.indexOf('</header>'));
  assert.match(menu, /id="logoutBtn"/);
});

test('the icon-only theme button has an accessible name', () => {
  assert.ok(attr(tagOf('themeBtn'), 'data-i18n-aria'), 'themeBtn needs data-i18n-aria');
});

test('the sidebar sticks below the real header height, not a hard-coded 70px', () => {
  const nav = layout.slice(layout.indexOf('nav.side {'), layout.indexOf('nav.side a {'));
  assert.match(nav, /top:\s*var\(--toph/);
  assert.doesNotMatch(nav, /70px/);
});

test('the header stays on one row (no wrapping into three rows on a phone)', () => {
  const top = layout.slice(layout.indexOf('.top {'), layout.indexOf('}', layout.indexOf('.top {')));
  assert.match(top, /flex-wrap:\s*nowrap/);
});

/* ---------- floating assistant ---------- */

test('the assistant is a floating button that opens a chat panel; there is no assistant screen any more', () => {
  const fab = tagOf('assistantFab');
  assert.ok(fab && fab.startsWith('<button'), 'a <button id="assistantFab">');
  assert.equal(attr(fab, 'aria-controls'), 'assistantPanel');
  assert.equal(attr(fab, 'aria-expanded'), 'false');
  assert.ok(attr(fab, 'data-i18n-aria'), 'the floating button needs an accessible name');
  const panel = tagOf('assistantPanel');
  assert.equal(attr(panel, 'role'), 'dialog');
  assert.ok(attr(panel, 'aria-labelledby'));
  assert.ok(/\shidden(\s|>|=)/.test(panel), 'the panel starts closed');
  assert.doesNotMatch(page, /id="v-assistant"/);
  assert.doesNotMatch(page, /href="#assistant"/);
});

test('the chat (messages, chips, form) and the admin-only NLP explanation live inside the panel', () => {
  const panel = page.slice(page.indexOf('id="assistantPanel"'));
  for (const id of ['msgs', 'chips', 'chatForm', 'chatIn', 'nlpCard', 'nlpDbg']) assert.match(panel, new RegExp(`id="${id}"`), id);
  assert.ok(/\sdata-admin(\s|>|=)/.test(tagOf('nlpCard')), 'the NLP explanation is admin-only');
});

test('the floating button is fixed bottom-right, clear of phone safe areas, and below dialogs (z-index 50)', () => {
  const fab = assistantCss.slice(assistantCss.indexOf('.fab {'), assistantCss.indexOf('}', assistantCss.indexOf('.fab {')));
  assert.match(fab, /position:\s*fixed/);
  assert.match(fab, /right:/);
  assert.match(fab, /bottom:/);
  assert.match(assistantCss, /env\(safe-area-inset-bottom/);
  const z = Number(/z-index:\s*(\d+)/.exec(fab)[1]);
  assert.ok(z < 50 && z > 30, 'above the header (30), below modal dialogs (50): ' + z);
});

test('on a phone the chat panel becomes a full-screen sheet', () => {
  assert.match(assistantCss, /@media \(max-width: 600px\)[\s\S]*\.apanel[\s\S]*inset:\s*0/);
});

test('page content leaves room for the floating button so it never hides the last lines', () => {
  const main = layout.slice(layout.indexOf('main {'), layout.indexOf('}', layout.indexOf('main {')));
  assert.match(main, /padding:[^;]*\b(8\d|9\d|1\d\d)px/, 'bottom padding of at least 80px');
});

/* ---------- responsive fixes ---------- */

test('the map can shrink to a phone instead of forcing a wide sideways scroll', () => {
  const map = read('css/map.css');
  const min = Number(/\.lot\s*\{[^}]*min-width:\s*(\d+)px/.exec(map)[1]);
  assert.ok(min <= 560, 'min-width is ' + min);
});

test('wide screens centre the content instead of leaving an empty strip on the right', () => {
  const main = layout.slice(layout.indexOf('main {'), layout.indexOf('}', layout.indexOf('main {')));
  assert.match(main, /margin-inline:\s*auto|margin:\s*0 auto/);
});

test('there are breakpoints for tablets and phones', () => {
  assert.match(layout, /@media \(max-width: 900px\)/);
  assert.match(layout, /@media \(max-width: 700px\)/);
  assert.match(layout, /@media \(max-width: 400px\)/);
});

/* ---------- header, clock panel, map, footer (second round) ---------- */
test('the brand never shrinks or truncates; only its subtitle gives way', () => {
  const css = read('css/layout.css');
  assert.match(css, /\.brand\s*\{[^}]*flex:\s*none/);
  assert.doesNotMatch(css, /\.brand b[^{]*\{[^}]*text-overflow/);
});
test('the admin is marked by more than a word (avatar ring)', () => {
  assert.match(read('css/layout.css'), /body\[data-role='admin'\] \.avatar/);
});
test('the lot map asphalt is light grey, and the lower bays sit closer to the upper ones', () => {
  const map = read('js/ui/map.js');
  assert.doesNotMatch(map, /fill="#383b40"/);
  const lot = read('js/core/lot.js');
  assert.match(lot, /LOWER_SHIFT/);
});
test('the sidebar background is drawn by the page grid, so it can never overlap the footer', () => {
  const css = read('css/layout.css');
  assert.match(css, /\.app\s*\{[^}]*linear-gradient/);
  assert.match(css, /\.foot\s*\{[^}]*position:\s*relative/);
});

/* ---------- fourth round ---------- */
test('dropdowns are part of the page: styled list, disabled options greyed, loaded before the app', () => {
  const css = read('css/components.css'), page = read('index.html');
  assert.match(css, /\.dd-list\s*\{[^}]*position:\s*fixed/);
  assert.match(css, /\.dd-list li\[aria-disabled\]/);
  assert.ok(page.indexOf('js/ui/dropdown.js') > page.indexOf('js/ui/helpers.js'));
  assert.ok(page.indexOf('js/ui/dropdown.js') < page.indexOf('js/app.js'));
});
test('the reservations page has no second "Reserve now" card above its own form', () => {
  const page = read('index.html');
  assert.doesNotMatch(page.slice(page.indexOf('id="v-reservations"'), page.indexOf('id="v-gate"')), /id="quickRes"/);
});
test('start times are chosen from lists (past ones disabled), never from a free time field', () => {
  const page = read('index.html');
  assert.match(page, /<select id="rfTime"/);
  assert.doesNotMatch(page, /type="time"/);
  assert.doesNotMatch(read('js/views/timetravel.js'), /type="time"/);
});

/* ---------- third round: spacing and shared controls ---------- */
test('every <select> button has the same arrow with room on the right', () => {
  const css = read('css/components.css');
  assert.match(css, /\.dd-btn\s*\{[^}]*padding:\s*0 (3\d|4\d)px 0/);
  assert.match(css, /\.dd-btn\s*\{[^}]*linear-gradient/);
});
test('the reservations page keeps its notices above the two-column grid', () => {
  const html = read('index.html');
  const page = html.slice(html.indexOf('id="v-reservations"'), html.indexOf('id="resForm"'));
  assert.match(page, /<div class="notices"><\/div>\s*<div class="grid g2 start">/);
});
test('an empty notices list takes no room, and the map-time banner hides when empty', () => {
  assert.match(read('css/components.css'), /\.notices:empty\s*\{[^}]*display:\s*none/);
  assert.match(read('css/views/timetravel.css'), /\.vanote:empty\s*\{[^}]*display:\s*none/);
});

test('a click on our dropdown is not passed on to the hidden real select through its <label>', () => {
  const src = read('js/ui/dropdown.js');
  assert.match(src, /function dropdownClick[\s\S]*?e\.preventDefault\(\)/, 'click default action cancelled');
  assert.match(src, /select\.inert = true/, 'the real select is inert');
});

test('the reservation form can read a plate from a photo (same network as the gate), for users and admins', () => {
  const page = read('index.html');
  const form = page.slice(page.indexOf('id="resForm"'), page.indexOf('id="optCard"'));
  for (const id of ['rfUpl', 'rfRead', 'rfCam', 'rfOcr']) assert.match(form, new RegExp(`id="${id}"`), id);
  assert.doesNotMatch(form.slice(form.indexOf('platescan'), form.indexOf('</details>')), /data-admin/, 'not admin-only');
  assert.match(read('js/views/reservations.js'), /readFromCamera\(FORM_CAM/);
  assert.match(read('js/views/gate.js'), /readFromCamera\(GATE_CAM/);
});
