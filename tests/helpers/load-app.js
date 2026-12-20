/* Test helper: loads the app's classic <script> files into one Node `vm` context, the way the browser
   shares one global scope, so logic written as plain globals (tariffs, rules, operations, seed...) can be
   unit-tested without a DOM. Each call returns a fresh, isolated app with a controllable clock. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..', '..');

/* Same order as index.html, minus everything that needs the DOM (views, ui, login, app.js). */
const LOGIC_SCRIPTS = [
  'js/i18n/translations.js',
  'js/auth/directory.js',
  'js/auth/access.js',
  'js/core/utils.js',
  'js/core/lot.js',
  'js/core/state.js',
  'js/core/tariff.js',
  'js/core/schedule.js',
  'js/core/messages.js',
  'js/core/board.js',
  'js/core/driveline.js',
  'js/core/walkline.js',
  'js/ai/search.js',
  'js/ai/knowledge.js',
  'js/ai/uncertainty.js',
  'js/ai/optimization.js',
  'js/ai/ml.js',
  'js/ai/nlp.js',
  'js/core/operations.js',
  'js/core/seed.js',
  'js/core/booking.js',
  'js/core/contact.js',
];

const FAKE_NOW = Date.UTC(2026, 5, 10, 9, 0, 0);   // a Wednesday, 09:00 UTC

/* Builds a Date whose "now" is `app.clock.ms`, so tests control time exactly. */
function makeClockedDate(clock) {
  return class ClockedDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(clock.ms); }
    static now() { return clock.ms; }
  };
}

function loadApp({ now = FAKE_NOW, scripts = LOGIC_SCRIPTS, saved = null } = {}) {
  const clock = { ms: now };
  const sandbox = {
    console, Math, JSON, Object, Array, Set, Map, Number, String, Promise, Symbol, Infinity, NaN,
    Date: makeClockedDate(clock),
    navigator: { language: 'en' },
    localStorage: { getItem: () => saved, setItem(key, value) { this.written = value; }, removeItem() {} },
    setTimeout, clearTimeout,
  };
  const context = vm.createContext(sandbox);
  for (const file of scripts) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  }
  /* Objects and arrays are copied out as plain data: values made inside the vm have a different
     Array/Object prototype, which would make deepEqual fail for no real reason. */
  const run = code => {
    const value = vm.runInContext(code, context);
    return value && typeof value === 'object' ? JSON.parse(JSON.stringify(value)) : value;
  };
  /* Run code for its side effects only (nothing is copied out). */
  const exec = code => { vm.runInContext(code, context); };
  return {
    run,
    exec,
    clock,
    /* Fresh seeded demo day at the fake time, as the real app builds it on first load. */
    seed() { exec('seed(null)'); },
    /* Empty state (no demo data): the usual starting point for a rule test. */
    blank() { exec('S = baseState(); for (const [p, n, r, pm, ev] of VEH) S.veh[p] = { name: n, role: r, permit: !!pm, ev: !!ev };'); },
  };
}

module.exports = { loadApp, FAKE_NOW };
