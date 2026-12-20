/* Walking from a parked car to the building, with no DOM so it can be tested in Node.

   Two ways in:
   - SIDE DOORS (staff and VIP): two doors in the tower's side walls, in the gaps between C13 and the
     building and between the building and D1. A short walk from any bay.
   - ROUND (everyone else): back out through the car entrance in the top wall, then AROUND_EXTRA_M more
     metres on the street to the main door. */

/* ================= CONSTANTS ================= */

const SIDE_DOOR_ROLES = ['staff', 'vip'];
const AROUND_EXTRA_M = 200;          // street walk from the car entrance to the main door
const UNITS_PER_M = 10;              // one grid cell (20 units) is 2 m
const AISLE_WALK_Y = 188;            // people walk just in front of the C and D bays...
const LANE_WALK_Y = 160;             // ...and, from the A and B bays, along the open lane above the tower
const DOOR_Y = 212;                  // height of the doors on the tower walls
const WALK_CORNER_REACH = 8;         // walking turns are tighter than a car's

/* Each door is where a gap meets the tower wall. `gapX` is the middle of the gap people walk down. */
const SIDE_DOORS = [[TOWER_LEFT, DOOR_Y], [TOWER_RIGHT, DOOR_Y]];
const GAP_X = [
  (SP.C13.cx + SP.C13.W / 2 + TOWER_LEFT) / 2,
  (TOWER_RIGHT + SP.D1.cx - SP.D1.W / 2) / 2,
];

/* Whole metres, for showing. No role is treated like everyone else. */
const metres = (id, role) => Math.round(walkRoute(id, role).metres);

/* ================= THE TWO WALKS ================= */

const pathMetres = points =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0) / UNITS_PER_M;

/* Along the aisle (or lane) to the gap, down the gap, onto the door. */
function sideDoorPoints(sp, doorIndex) {
  const rowY = sp.z === 'C' || sp.z === 'D' ? AISLE_WALK_Y : LANE_WALK_Y;
  const [doorX, doorY] = SIDE_DOORS[doorIndex];
  const gapX = GAP_X[doorIndex];
  return dropRedundant([[sp.mx, sp.my], [sp.mx, rowY], [gapX, rowY], [gapX, doorY], [doorX, doorY]]);
}

/* Back along the car's own lane (the drive line reversed) up to the street. */
function aroundPoints(sp) {
  const { corners } = driveLine(sp.id, ENT);                  // [entrance, lane join, ..., bay]
  const mouth = [sp.mx, sp.my];
  const toStreet = [cellCentre(ENT)[0], 0];
  if (sp.kind === 'par') {                                    // beside the lane: step across to it first
    const [join, stop] = [corners[1], corners[2]];
    const along = vecUnit(vecSub(stop, join));
    const foot = vecAdd(join, vecScale(along, vecDot(vecSub(mouth, join), along)));
    return dropRedundant([mouth, foot, join, corners[0], toStreet]);
  }
  return dropRedundant([mouth, ...corners.slice(0, -1).reverse(), toStreet]);
}

/* How this role gets from `spotId` to the building: { via, points, metres, door? }.
   `points` are the straight legs (round them for drawing with roundCorners). */
function walkRoute(spotId, role) {
  const sp = SP[spotId];
  if (SIDE_DOOR_ROLES.includes(role)) {
    const options = SIDE_DOORS.map((door, i) => ({ via: 'side', door, points: sideDoorPoints(sp, i) }));
    const best = options.reduce((a, b) => (pathMetres(a.points) <= pathMetres(b.points) ? a : b));
    return { ...best, metres: pathMetres(best.points) };
  }
  const points = aroundPoints(sp);
  return { via: 'around', points, metres: pathMetres(points) + AROUND_EXTRA_M };
}
