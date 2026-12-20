/* Shared helpers used by every other file: DOM shortcuts, HTML escaping, time and money formatting,
   plate format, random numbers and translation lookup. Nothing here depends on the app's screens. */

/* ================= DOM ================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
/* ================= TIME ================= */

const MIN = 6e4;
const HOUR = 36e5;
const DAY = 864e5;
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

/* A plate as the app stores it. Georgian plates (AB-123-CD) are the usual case and keep their dashes. Guests can
   be foreign and people can have custom or older plates (GG-101-G, MY-CAR), so any 3 to 10 letters and digits
   (in any alphabet) are accepted, upper-cased with spaces and dashes dropped ("abc 1234" and "ABC-1234" are the
   same car). Anything else (symbols, markup, too short or long) is not a plate: null. */
const PLATE_RE = /^[A-Z]{2}-\d{3}-[A-Z]{2}$/;
const PLATE_LENGTH = { min: 3, max: 10 };
const PLATE_TEXT_RE = /^[\p{L}\p{N}]+(?:[ -]+[\p{L}\p{N}]+)*$/u;
function normPlate(s) {
  if (typeof s !== 'string') return null;
  const text = s.trim();
  if (!PLATE_TEXT_RE.test(text)) return null;
  const plain = text.replace(/[ -]/g, '').toUpperCase();
  if (plain.length < PLATE_LENGTH.min || plain.length > PLATE_LENGTH.max) return null;
  const georgian = plain.match(/^([A-Z]{2})(\d{3})([A-Z]{2})$/);
  return georgian ? georgian[1] + '-' + georgian[2] + '-' + georgian[3] : plain;
}
/* Is this stored plate in the usual Georgian format? Others are allowed, but the person is asked to confirm. */
const isStandardPlate = plate => PLATE_RE.test(plate || '');
/* What is wrong with text read from a plate photo, compared with AB-123-CD (two letters, three digits, two
   letters)? Null when it fits. Otherwise { kind, text, shape }: kind is 'length' (not 7 characters) or 'shape'
   (7 characters in the wrong order, e.g. 1AA1111), and shape spells each character as L (letter) or D (digit). */
const PLATE_SHAPE = 'LLDDDLL';
function plateIssue(text) {
  const raw = String(text || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const shape = [...raw].map(ch => (/\d/.test(ch) ? 'D' : 'L')).join('');
  if (raw.length !== PLATE_SHAPE.length) return { kind: 'length', text: raw, shape };
  return shape === PLATE_SHAPE ? null : { kind: 'shape', text: raw, shape };
}

/* Letters and digits a plate photo cannot tell apart by shape. On a Georgian plate the position says which kind
   to expect (letters in slots 1-2 and 6-7, digits in 3-5), so an O that looks like a 0 is not evidence of a
   foreign plate. */
const LOOKALIKES = {
  0: 'OQD', 1: 'I', 2: 'Z', 4: 'A', 5: 'S', 6: 'G', 8: 'B',
  O: '0',   Q: '0', D: '0', I: '1', Z: '2', A: '4', S: '5', G: '6', B: '8',
};
const areLookalikes = (a, b) => (LOOKALIKES[a] || '').includes(b);
/* Could `ch` be of the wanted kind (a letter or a digit): is it that kind, or does it look like one of it? */
function couldBeKind(ch, wantLetter) {
  const isLetter = c => /[A-Z]/.test(c);
  return isLetter(ch) === wantLetter || [...(LOOKALIKES[ch] || '')].some(c => isLetter(c) === wantLetter);
}

/* Orders character boxes {x0,y0,x1,y1} the way a person reads them. Most plates are one line (left to right),
   but some are written on two lines (AB- over 123-CD): when the boxes fall into two clearly separate rows,
   the top row comes first. A row break is a vertical gap of at least half a character height between the
   box centres; smaller wobble (a tilted photo) stays one line. */
const ROW_GAP = 0.5;
function readingOrder(boxes) {
  const byX = list => [...list].sort((a, b) => a.x0 - b.x0);
  if (boxes.length < 2) return byX(boxes);
  const cy = b => (b.y0 + b.y1) / 2;
  const hs = boxes.map(b => b.y1 - b.y0 + 1).sort((a, b) => a - b);
  const tall = hs[hs.length >> 1];
  const rows = [...boxes].sort((a, b) => cy(a) - cy(b));
  let cut = -1;
  let widest = 0;
  for (let i = 1; i < rows.length; i++) {
    const gap = cy(rows[i]) - cy(rows[i - 1]);
    if (gap > widest) [widest, cut] = [gap, i];
  }
  if (widest < ROW_GAP * tall) return byX(boxes);
  return [...byX(rows.slice(0, cut)), ...byX(rows.slice(cut))];
}

/* The crop rectangle for a drag from point a to point b on a photo of w x h pixels. Both points are first pulled
   inside the photo, so dragging past an edge shortens the rectangle instead of leaving it hanging outside. */
function dragRect(a, b, w, h) {
  const [x0, x1] = [a[0], b[0]].map(v => clamp(v, 0, w)).sort((p, q) => p - q);
  const [y0, y1] = [a[1], b[1]].map(v => clamp(v, 0, h)).sort((p, q) => p - q);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function randPlate(r) {
  const A = 'ABCDEFGHIJKLMNOPRSTUVWXYZ';
  const l = () => A[(r() * A.length) | 0];
  return l() + l() + '-' + String(100 + ((r() * 900) | 0)) + '-' + l() + l();
}
const ROLES = ['student', 'staff', 'guest', 'vip'];
const NEEDS = ['none', 'dis', 'ev'];
const TYPES = ['reg', 'vip', 'dis', 'ev'];
