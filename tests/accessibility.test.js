/* Keyboard use, loading placeholders and disabled controls: the structure that makes the page usable without a
   mouse and tells the person what is happening. (Behaviour in a real browser is checked by hand; these tests pin
   the markup and the code paths so they cannot quietly regress.) */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8');
const page = read('index.html');

/* ---------- keyboard ---------- */

test('a file chooser is never `hidden` (a hidden input cannot be reached with Tab)', () => {
  const fileInputs = page.match(/<input[^>]*type="file"[^>]*>/g) || [];
  assert.ok(fileInputs.length >= 2, 'the gate and the form each have one');
  for (const tag of fileInputs) assert.doesNotMatch(tag, /\shidden(\s|>)/, tag);
  assert.match(read('css/components.css'), /\.filebtn:focus-within/, 'the label shows the focus ring');
});

test('there is a skip link, and the main area can take focus when a screen changes', () => {
  assert.match(page, /<button[^>]*data-skipmain/);
  assert.match(page, /<main id="main" tabindex="-1">/);
  assert.match(read('js/app.js'), /skipmain/);
  assert.match(read('js/ui/render.js'), /aria-current/, 'the current screen is marked in the navigation');
  assert.match(read('js/ui/render.js'), /\$\('#main'\)\.focus/, 'focus moves into a newly opened screen');
});

test('the navigation has a translated label', () => {
  assert.match(page, /<nav[^>]*id="nav"[^>]*data-i18n-aria="nav_label"/);
});

test('the dialog keeps Tab inside, names itself, and gives focus back when it closes', () => {
  const helpers = read('js/ui/helpers.js');
  assert.match(helpers, /function trapModalFocus/);
  assert.match(helpers, /aria-labelledby/);
  assert.match(helpers, /MODAL_OPENER\.focus\(\)/);
  assert.match(read('js/app.js'), /trapModalFocus\(e\)/, 'Tab is routed to the trap');
  assert.doesNotMatch(read('js/views/booking.js'), /\$\('#modal'\)\.hidden = false/, 'the booking dialog opens through showModal()');
});

test('the lot map is a group, not an image (an image would hide the bays that are buttons)', () => {
  assert.doesNotMatch(read('js/ui/map.js'), /<svg viewBox[^>]*role="img"/);
});

/* ---------- loading and disabled ---------- */

test('reading a plate paints a skeleton and switches the button off while it works', () => {
  const camera = read('js/views/camera.js');
  assert.match(camera, /async function readFromCamera/);
  assert.match(camera, /skeletonHTML\(/);
  assert.match(camera, /aria-busy/);
  assert.match(camera, /button\.disabled = true/);
});

test('the skeleton does not animate for people who asked for less motion', () => {
  assert.match(read('css/components.css'), /\.skel\s*\{[^}]*animation:\s*skel/);
  assert.match(read('css/tokens.css'), /prefers-reduced-motion[\s\S]*animation:\s*none/);
});

test('a disabled control says why', () => {
  const helpers = read('js/ui/helpers.js');
  assert.match(helpers, /function setDisabled\(el, off, reasonKey\)/);
  assert.match(read('js/views/gate.js'), /setDisabled\(\$\(buttonSel\)/, 'the readers wait for the network');
  assert.match(read('js/views/reservations.js'), /setDisabled\(\$\('#optBtn'\)/, 'the optimizer needs two bookings');
  assert.match(read('js/views/ai-lab.js'), /setDisabled\(\$\('\[data-nntrain\]'\)/, 'no second training run');
});

/* ---------- admin-only functions check for themselves ---------- */

test('every gate function that changes the lot starts with allow(\'gate\')', () => {
  const gate = read('js/views/gate.js');
  for (const name of ['generatePlatePhoto', 'readPlateFromPhoto', 'enterCar', 'openPayment', 'payAndLeave', 'admitTypedPlate', 'quoteTypedPlate']) {
    assert.match(gate, new RegExp(`function ${name}\\([^)]*\\) \\{\\n\\s*if \\(!allow\\('gate'\\)\\)`), name);
  }
});

/* ---------- nothing left over ---------- */

test('every translation key is used somewhere (no dead text to translate and maintain)', () => {
  const code = ['index.html', ...walk('js').filter(f => !f.endsWith('translations.js'))].map(read).join('\n');
  const translations = read('js/i18n/translations.js');
  const english = translations.slice(0, translations.search(/\n\s{2}ka:\s*\{/));
  const keys = [...english.matchAll(/^\s{4}([A-Za-z_0-9]+):/gm)].map(m => m[1]);
  /* A key built at run time, t('rs_' + status), is used when some prefix in the code starts it. */
  const prefixes = [...code.matchAll(/['"`]([a-z0-9_]+_)['"`]\s*\+|['"`]([a-z0-9_]+_)\$\{/g)].map(m => m[1] || m[2]);
  const unused = keys.filter(key =>
    !code.includes(`'${key}'`) && !code.includes(`"${key}"`) && !code.includes('`' + key + '`') &&
    !prefixes.some(p => key.startsWith(p)));
  assert.deepEqual(unused, []);
});

function walk(dir) {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}
