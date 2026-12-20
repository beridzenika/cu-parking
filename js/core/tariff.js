/* Tariffs: what a stay costs. Charged minute by minute across the time-of-day bands (so a stay that
   crosses 13:00 pays two different rates), then multiplied by the driver's role (student, staff...).
   The prices themselves live in the app state (S.tariff) and are edited on the admin Tariffs page. */

/* ================= RULES ================= */

const MAX_BILLED_DAYS = 7;     // billing stops after a week: a forgotten car cannot freeze the page in a loop
const PRICE_STEP      = 0.1;   // totals are rounded UP to this (10 tetri)
const FLOAT_NOISE     = 1e-9;  // subtracted before rounding so 1.0000000001 does not become 1.1
const MAX_RATE        = 1000;  // ₾ per hour: the most an admin may type, so a typo cannot make a nonsense tariff

/* ================= EDITING ================= */

/* A band after one of its numbers (`key`: f = from hour, t = to hour, r = price per hour) was edited.
   Always a usable band: inside the day, at least one hour long, a price from 0 to MAX_RATE. When start and end
   collide, the one that was not edited gives way. */
function editBand(band, key, value) {
  const number = Number.isFinite(value) ? value : 0;
  const next = { ...band };
  if (key === 'r') next.r = clamp(number, 0, MAX_RATE);
  else if (key === 'f') next.f = clamp(Math.round(number), 0, band.t - 1);
  else if (key === 't') next.t = clamp(Math.round(number), band.f + 1, 24);
  return next;
}

/* ================= FEE ================= */

/* Fee for a stay from `a` to `b` (ms) by a driver of `role`.
   Returns { mins, parts: [{f,t,r,m,amt}], sub, mult, total, free }:
   `parts` lists only the bands the stay touched; `sub` is the price before the role multiplier. */
function calcFee(a, b, role) {
  const tariff = S.tariff;
  const mins = Math.max(0, Math.round((b - a) / MIN));
  const mult = tariff.mult[role] ?? 1;

  // Inside the grace period nothing is charged.
  if (mins <= tariff.free) return { mins, parts: [], sub: 0, mult, total: 0, free: true };

  const parts = tariff.bands.map(band => ({ ...band, m: 0, amt: 0 }));
  const billedMins = Math.min(mins, MAX_BILLED_DAYS * 1440);
  for (let i = 0; i < billedMins; i++) {
    const hour = new Date(a + i * MIN).getHours();
    const part = parts.find(p => hour >= p.f && hour < p.t);
    if (part) {
      part.m++;
      part.amt += part.r / 60;
    }
  }

  const sub = parts.reduce((sum, p) => sum + p.amt, 0);
  const steps = Math.ceil((sub * mult) / PRICE_STEP - FLOAT_NOISE);
  // Math.max(0, ...) also turns the -0 that a multiplier of 0 (staff) would produce into a plain 0.
  const total = Math.max(0, steps) * PRICE_STEP;
  return { mins, parts: parts.filter(p => p.m), sub, mult, total: roundMoney(total) };
}

/* The hourly rate in force at time `ms` (0 if no band covers that hour). */
function rateAt(ms) {
  const hour = new Date(ms).getHours();
  return S.tariff.bands.find(band => hour >= band.f && hour < band.t)?.r ?? 0;
}

/* Two decimals is all money ever needs; this removes 0.30000000000000004-style noise. */
const roundMoney = x => Math.round(x * 100) / 100;

/* "2 h 05 min" for a length of time in ms; from 24 h on the days come first ("1 d 2 h 05 min"). */
const MINUTES_PER_DAY = 1440;
function durTxt(ms) {
  const total = Math.max(0, Math.round(ms / MIN));
  const days  = Math.floor(total / MINUTES_PER_DAY);
  const hours = Math.floor((total % MINUTES_PER_DAY) / 60);
  const clock = hours + ' ' + t('h') + ' ' + pad(total % 60) + ' ' + t('m');
  return days ? days + ' ' + t('d_short') + ' ' + clock : clock;
}
