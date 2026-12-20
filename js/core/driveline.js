/* Driving lines: the exact path a car draws on the map from the entrance (or the door) to a bay.
   The grid search (js/ai/search.js) decides that a bay is reachable and how far it is; this file turns
   that into a path a real driver would take, with no DOM so it can be tested in Node.

   How a car moves:
   - it drives down the entrance, joins ONE straight lane (the same lane for every bay of that side),
     follows it to the bay, then turns once, by exactly the angle the bay needs (90 or 45 degrees);
   - parallel bays (A1, A2, B1, B2) are reversed into: the car stops just ahead of the bay and backs in
     along an S-curve (drawn dashed);
   - the lanes keep clear of every bay mouth and of the tower, so the line never cuts through a place
     where a parked car could be. */

/* ================= CONSTANTS ================= */

/* Lane heights. The lower lane sits below B3-B6's mouths (they reach y 136) and above the building
   tower (which starts at y 170), so one straight line serves B, C and D. */
const LANE_LOW_Y = 150;
/* The A lane is measured in the A zone's own tilted frame (see TILT in lot.js): level with the bays there. */
const LANE_A_Y = 98;
const CORNER_REACH = 18;       // a turn starts this far before the corner, so every turn is a smooth curve
const CURVE_STEPS = 8;         // line pieces per curve
const PARALLEL_TRAVEL = 40;    // how far past the bay a car stops before backing in
const REVERSE_SWING = 22;      // how long the ends of the reverse curve stay level with the lane

/* ================= SMALL VECTOR HELPERS ================= */

const vecSub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const vecAdd = (a, b) => [a[0] + b[0], a[1] + b[1]];
const vecScale = (a, k) => [a[0] * k, a[1] * k];
const vecLen = a => Math.hypot(a[0], a[1]);
const vecUnit = a => vecScale(a, 1 / vecLen(a));
const vecDot = (a, b) => a[0] * b[0] + a[1] * b[1];
const vecCross = (a, b) => a[0] * b[1] - a[1] * b[0];

/* Where the line (p1, direction d1) meets the line (p2, direction d2). */
function lineMeets(p1, d1, p2, d2) {
  const s = vecCross(vecSub(p2, p1), d2) / vecCross(d1, d2);
  return vecAdd(p1, vecScale(d1, s));
}

/* ================= CURVES ================= */

/* A point on a Bezier curve of any degree (de Casteljau: keep blending neighbours until one is left). */
function bezierPoint(control, t) {
  let pts = control;
  while (pts.length > 1) {
    const prev = pts;
    pts = prev.slice(1).map((q, i) => vecAdd(prev[i], vecScale(vecSub(q, prev[i]), t)));
  }
  return pts[0];
}
const sampleBezier = (control, steps) => Array.from({ length: steps + 1 }, (_, i) => bezierPoint(control, i / steps));

/* Replaces each corner of a polyline by a smooth curve that starts `reach` before it. The reach shrinks
   on short legs so neighbouring curves never overlap. The first and last points stay where they are. */
function roundCorners(points, reach = CORNER_REACH, steps = CURVE_STEPS) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [prev, corner, next] = [points[i - 1], points[i], points[i + 1]];
    const back = vecSub(prev, corner);
    const ahead = vecSub(next, corner);
    const r = Math.min(reach, vecLen(back) / 2, vecLen(ahead) / 2);
    const from = vecAdd(corner, vecScale(vecUnit(back), r));
    const to = vecAdd(corner, vecScale(vecUnit(ahead), r));
    out.push(...sampleBezier([from, corner, to], steps));
  }
  out.push(points[points.length - 1]);
  return out;
}

/* ================= LANES ================= */

/* The lane a bay is served from: a point on it and the direction of travel away from the entrance.
   C and A cars head west, D and B cars head east. */
function laneFor(sp) {
  if (sp.z === 'A') {
    const [x, y] = tilted(465, LANE_A_Y);                  // the same tilt as the bays beside it
    return { p: [x, y], d: [-Math.cos(TILT), Math.sin(TILT)] };
  }
  return { p: [490, LANE_LOW_Y], d: [sp.z === 'B' || sp.z === 'D' ? 1 : -1, 0] };
}

/* Drops the points that add nothing: repeats, and points on a straight stretch. */
function dropRedundant(points) {
  const kept = [points[0]];
  for (const p of points.slice(1)) {
    if (vecLen(vecSub(p, kept[kept.length - 1])) > 0.5) kept.push(p);
  }
  return kept.filter((p, i) => {
    if (i === 0 || i === kept.length - 1) return true;
    return Math.abs(vecCross(vecSub(p, kept[i - 1]), vecSub(kept[i + 1], p))) > 1;
  });
}

/* ================= THE ROUTE ================= */

const cellCentre = ([r, c]) => [c * CS + 10, r * CS + 10];

/* Straight-in bays: along the lane to where the bay's own axis crosses it, then straight in along that axis.
   The turn there is exactly the angle between the lane and the bay (90 for C and D, 45 for A3-A8 and B3-B6). */
function straightInCorners(sp, lane, start) {
  const bayCentre = [sp.cx, sp.cy];
  const axis = vecUnit(vecSub(bayCentre, [sp.mx, sp.my]));    // from the bay's mouth into the bay
  const joinLane = lineMeets(start, [0, 1], lane.p, lane.d);  // straight down (or up) onto the lane
  const turn = lineMeets([sp.mx, sp.my], axis, lane.p, lane.d);
  return { corners: dropRedundant([start, joinLane, turn, bayCentre]), reverse: null };
}

/* Parallel bays: stop `PARALLEL_TRAVEL` ahead of the bay's middle, then reverse in along an S-curve whose
   ends are level with the lane, as a driver straightens the car at both ends. */
function parallelCorners(sp, lane, start) {
  const bayCentre = [sp.cx, sp.cy];
  const along = vecDot(vecSub(bayCentre, lane.p), lane.d);
  const stop = vecAdd(vecAdd(lane.p, vecScale(lane.d, along)), vecScale(lane.d, PARALLEL_TRAVEL));
  const joinLane = lineMeets(start, [0, 1], lane.p, lane.d);
  const swing = vecScale(lane.d, REVERSE_SWING);
  const reverse = sampleBezier(
    [stop, vecSub(stop, swing), vecAdd(bayCentre, swing), bayCentre],
    CURVE_STEPS * 2,
  );
  return { corners: dropRedundant([start, joinLane, stop]), reverse };
}

/* The drawn route to a bay from `from` (a grid cell: ENT for a car, DOOR for someone on foot).
   Returns { corners, forward, reverse }:
   corners  the straight legs (before rounding), used by tests and for the turn angles
   forward  the line to drive, corners smoothed
   reverse  the dashed backing-in curve of a parallel bay, or null */
function driveLine(spotId, from = ENT) {
  const sp = SP[spotId];
  const lane = laneFor(sp);
  const start = cellCentre(from);
  const { corners, reverse } = sp.kind === 'par' ? parallelCorners(sp, lane, start) : straightInCorners(sp, lane, start);
  return { corners, forward: roundCorners(corners), reverse };
}
