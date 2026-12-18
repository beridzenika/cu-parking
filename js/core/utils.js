/* Shared helpers used by every other file: DOM shortcuts, HTML escaping, time and money formatting,
   plate format, random numbers and translation lookup. Nothing here depends on the app's screens. */

/* ================= DOM ================= */

const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/* ================= TIME ================= */

const MIN = 6e4,
  HOUR = 36e5,
  DAY = 864e5;
const pad = n => String(n).padStart(2, '0');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const pct = x => Math.round(x * 100) + '%';
function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let q = Math.imul(a ^ (a >>> 15), 1 | a);
    q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q;
    return ((q ^ (q >>> 14)) >>> 0) / 4294967296;
  };
}
let S = null;
const tl = (lang, k, p) => {
  let s = (L[lang] && L[lang][k]) ?? L.en[k] ?? k;
  if (p) s = s.replace(/\{(\w+)\}/g, (m, x) => esc(p[x] ?? ''));
  return s;
};
const t = (k, p) => tl(S.lang, k, p);
const now = () => Date.now() + S.offset;
const hm = ms => {
  const d = new Date(ms);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const dayKey = ms => {
  const d = new Date(ms);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};
const sameDay = (a, b) => dayKey(a) === dayKey(b);
function dlabel(ms, lang = S.lang) {
  const n = now();
  if (sameDay(ms, n)) return tl(lang, 'today');
  if (sameDay(ms, n + DAY)) return tl(lang, 'tomorrow');
  if (sameDay(ms, n - DAY)) return tl(lang, 'yesterday');
  const d = new Date(ms);
  return pad(d.getDate()) + '.' + pad(d.getMonth() + 1);
}
const when = (ms, lang) => dlabel(ms, lang) + ' ' + hm(ms);
/* ================= MONEY AND LANGUAGE ================= */

const gel = x => (Math.round(x * 100) / 100).toFixed(2) + ' ₾';
const dayStart = ms => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
/* The letters for an avatar: first letter of the first and the last word ("Nino Beridze" -> "NB"),
   in any alphabet; "?" when there is no name. */
function initialsOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  // Georgian has no everyday capitals: upper-casing would produce the rare Mtavruli forms, so leave them be.
  const letter = word => {
    const ch = [...word][0];
    return /[\u10D0-\u10FF]/.test(ch) ? ch : ch.toUpperCase();
  };
  return letter(words[0]) + (words.length > 1 ? letter(words[words.length - 1]) : '');
}

const PLATE_RE = /^[A-Z]{2}-\d{3}-[A-Z]{2}$/;
function normPlate(s) {
  const m = String(s || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .match(/^([A-Z]{2})(\d{3})([A-Z]{2})$/);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
}
function randPlate(r) {
  const A = 'ABCDEFGHIJKLMNOPRSTUVWXYZ',
    l = () => A[(r() * A.length) | 0];
  return l() + l() + '-' + String(100 + ((r() * 900) | 0)) + '-' + l() + l();
}
const ROLES = ['student', 'staff', 'guest', 'vip'],
  NEEDS = ['none', 'dis', 'ev'],
  TYPES = ['reg', 'vip', 'dis', 'ev'];
