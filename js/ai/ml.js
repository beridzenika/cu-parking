/* AI 5 · MACHINE LEARNING: a k-nearest-neighbours forecast of how full the lot will be.
   There is no real history, so ten weeks of plausible occupancy are generated (synthMean plus noise);
   the last two weeks are held out as a test set to measure the error against a naive average.
   Each example is (weekday, hour, rain, exam day) -> share of occupied bays. Rain and exam day are the
   conditions the administrator sets for today (see conditionsAt in state.js). */

/* ================= TRAINING DATA ================= */

const gauss = (x, m, s) => Math.exp(-((x - m) ** 2) / (2 * s * s));
const DOWF = [0.16, 1, 1, 0.97, 1, 0.82, 0.36];
const RAIN_BOOST = 0.08;    // more people drive when it rains or snows
const EXAM_BOOST = 0.12;    // exam days bring students who normally would not drive in
const EXAM_CHANCE = 0.12;   // share of generated weekdays that are exam days
function synthMean(dow, h, rain, exam = false) {
  let v = 0.05 + 0.74 * gauss(h, 11.5, 2.1) + 0.36 * gauss(h, 15.5, 2.2);
  v *= DOWF[dow];
  if (rain) v += RAIN_BOOST * DOWF[dow];
  if (exam) v += EXAM_BOOST * DOWF[dow];
  return clamp(v, 0, 1);
}
/* Exam days are rare (about one weekday in eight), so a mismatch must cost more than a different weekday;
   otherwise the nearest neighbours of an exam-day question would all be ordinary days. */
const EXAM_DISTANCE = 2;
/* Two weekdays (or two weekend days) are alike, so a different one costs less than a mismatch in rain: with
   only ~8 same-weekday examples per hour the rain and exam effects would otherwise drown in noise. */
const OTHER_DAY_DISTANCE = 0.3;
const isWE = d => d === 0 || d === 6;
const ML = { rows: [], k: 7, mae: null, base: null };
(function genHistory() {
  const r = mulberry(42);
  const d0 = dayStart(Date.now()) - 70 * DAY;
  for (let d = 0; d < 70; d++) {
    const day = new Date(d0 + d * DAY + 12 * HOUR);
    const dow = day.getDay();
    const rain = r() < 0.3;
    const exam = !isWE(dow) && r() < EXAM_CHANCE;
    for (let h = 7; h <= 22; h++)
      ML.rows.push({
        dow,
        h,
        rain,
        exam,
        occ: clamp(synthMean(dow, h, rain, exam) + (r() - 0.5) * 0.13, 0, 1),
        test: d >= 56,
      });
  }
})();
const mlDist = (a, b) =>
  (a.dow === b.dow ? 0 : isWE(a.dow) !== isWE(b.dow) ? 4 : OTHER_DAY_DISTANCE) +
  Math.abs(a.h - b.h) * 1.2 +
  (a.rain !== b.rain ? 0.8 : 0) +
  (a.exam !== b.exam ? EXAM_DISTANCE : 0);
function knn(q, k = ML.k, rows = ML.rows.filter(x => !x.test)) {
  const ds = rows.map(x => [mlDist(q, x), x.occ]).sort((a, b) => a[0] - b[0]);
  let s = 0;
  for (let i = 0; i < k; i++) s += ds[i][1];
  return s / k;
}
function mlEvaluate() {
  const tr = ML.rows.filter(x => !x.test);
  const te = ML.rows.filter(x => x.test);
  const mean = tr.reduce((a, x) => a + x.occ, 0) / tr.length;
  let e = 0;
  let b = 0;
  for (const x of te) {
    e += Math.abs(knn(x, ML.k, tr) - x.occ);
    b += Math.abs(mean - x.occ);
  }
  ML.mae = e / te.length;
  ML.base = b / te.length;
  ML.ntr = tr.length;
  ML.nte = te.length;
}
/* The forecast for the day of `ms`. Rain and exam day default to what the administrator set, which is only
   known for today: any other day is forecast as an ordinary dry day. */
function forecastDay(ms, rain = isRainy(conditionsAt(ms)), k = ML.k, exam = !!conditionsAt(ms).exam) {
  const dow = new Date(ms).getDay();
  const out = [];
  for (let h = 7; h <= 22; h++) out.push([h, knn({ dow, h, rain, exam }, k)]);
  return out;
}
const QUIET_LAST_HOUR = 20;   // the "quietest time" hint ignores the closing hours

/* The busiest and the quietest point of a day's forecast ([[hour, share], ...]); the quiet one is
   searched only from `fromHour` on, because the past hours of today are no use as advice. */
function forecastExtremes(forecast, fromHour) {
  const peak = forecast.reduce((a, b) => (b[1] > a[1] ? b : a));
  const rest = forecast.filter(p => p[0] >= Math.floor(fromHour) && p[0] <= QUIET_LAST_HOUR);
  const quiet = (rest.length ? rest : forecast).reduce((a, b) => (b[1] < a[1] ? b : a));
  return { peak, quiet };
}

function actualToday() {
  const d0 = dayStart(now());
  const n = now();
  const out = [];
  for (let h = 7; h <= 22; h++) {
    const tm = d0 + h * HOUR + 30 * MIN;
    if (tm > n) break;
    out.push([
      h,
      S.ses.filter(s => s.entry <= tm && (!s.exit || s.exit > tm)).length / SPOTS.length,
    ]);
  }
  const hn = new Date(n).getHours() + new Date(n).getMinutes() / 60;
  if (hn >= 7 && hn <= 22.9) out.push([hn, occNow()]);
  return out;
}
