/* Lot geometry: the 40 bays of the CU courtyard lot (position, size, angle, type), the grid of cells a
   car can drive on (used by the route search) and each bay's walking distance to the building door.
   Coordinates are SVG units of the map (see js/ui/map.js); one grid cell is CS units wide.

   Layout, simplified from the campus map:
   Tree-side wall (top): 1 accessible + 1 parallel + 6 angled "\" ; by the entrance: 2 parallel + 4 angled "/"
   Building side (bottom): 13 perpendicular | round tower | 13 perpendicular. Entrance from the street in the middle of the tree-side wall, opposite the tower. */
const CS = 20;
/* The aisle between the tree-side bays and the building bays was wider than in the real lot, so the whole
   building side sits LOWER_SHIFT units higher. It is two grid cells, so the route grid stays aligned. */
const LOWER_SHIFT = 2 * CS;
const VW = 970;
const VH = 330 - LOWER_SHIFT;
const GW = Math.ceil(VW / CS);
const GH = Math.ceil(VH / CS);
/* The tree-side wall left of the entrance slopes from (10,73) up to (465,28), so both end walls are the same height. */
const TILT = Math.atan(45 / 455);
const drop = x => (Math.max(0, 465 - x) * 45) / 455;
const tilted = (x, y) => [
  465 + (x - 465) * Math.cos(TILT) + (y - 28) * Math.sin(TILT),
  28 - (x - 465) * Math.sin(TILT) + (y - 28) * Math.cos(TILT),
];
function walkable(r, c) {
  if (r < 0 || c < 0 || r >= GH || c >= GW) return false;
  const x = c * CS + 10;
  const y = r * CS + 10;
  const aisle =
    x >= 20 &&
    x <= 945 &&
    y >= 95 + drop(x) &&
    y <= 225 - LOWER_SHIFT &&
    !(x >= 385 && x <= 585 && y >= 195 - LOWER_SHIFT) &&
    !(x >= 630 && x <= 955 && y < 140);
  return aisle || (x >= 465 && x <= 515 && y <= 95);
}
/* The building tower in the middle of the lower row: its walls (x) and the top edge (y). The bays end beside it. */
const TOWER_LEFT = 395;
const TOWER_RIGHT = 575;
const TOWER_TOP = 210 - LOWER_SHIFT;
const ENT = [0, 24];
const DOOR = [9 - LOWER_SHIFT / CS, 24];
const SPOTS = [];
const SP = {};
function addSpot(id, z, type, kind, cx, cy, W, L, deg, mx, my) {
  if (z === 'A') {
    [cx, cy] = tilted(cx, cy);
    [mx, my] = tilted(mx, my);
    deg -= (TILT * 180) / Math.PI;
  }
  const sp = { id, z, type, kind, cx, cy, W, L, deg, mx, my };
  let best = 1e9;
  for (let r = 0; r < GH; r++)
    for (let c = 0; c < GW; c++)
      if (walkable(r, c)) {
        const d = (c * CS + 10 - mx) ** 2 + (r * CS + 10 - my) ** 2;
        if (d < best) {
          best = d;
          sp.acc = [r, c];
        }
      }
  SPOTS.push(sp);
  SP[id] = sp;
}
{
  const R = Math.SQRT1_2;
  addSpot('A1', 'A', 'dis', 'par', 58, 49, 30, 68, 90, 58, 64);
  addSpot('A2', 'A', 'reg', 'par', 130, 49, 30, 68, 90, 130, 64);
  for (let i = 0; i < 6; i++) {
    const x0 = 186 + i * 40;
    addSpot(
      'A' + (i + 3),
      'A',
      'reg',
      'ang',
      x0 + 28 * R,
      41 + 28 * R,
      28,
      56,
      -45,
      x0 + 56 * R,
      41 + 56 * R,
    );
  }
  addSpot('B1', 'B', 'ev', 'par', 676, 94, 30, 64, 90, 676, 109);
  addSpot('B2', 'B', 'ev', 'par', 744, 94, 30, 64, 90, 744, 109);
  for (let i = 0; i < 4; i++) {
    const x0 = 826 + i * 38;
    addSpot(
      'B' + (i + 3),
      'B',
      'reg',
      'ang',
      x0 - 28 * R,
      86 + 28 * R,
      28,
      56,
      45,
      x0 - 56 * R,
      86 + 56 * R,
    );
  }
  for (let i = 0; i < 13; i++) {
    const id = 'C' + (i + 1);
    const x = 33 + i * 27;
    addSpot(id, 'C', i >= 11 ? 'vip' : 'reg', 'perp', x, 264 - LOWER_SHIFT, 26, 52, 180, x, 238 - LOWER_SHIFT);
  }
  for (let i = 0; i < 13; i++) {
    const id = 'D' + (i + 1);
    const x = 611 + i * 27;
    addSpot(id, 'D', i <= 1 ? 'vip' : 'reg', 'perp', x, 264 - LOWER_SHIFT, 26, 52, 180, x, 238 - LOWER_SHIFT);
  }
}
const WALK = {};
{
  const dist = new Map();
  const q = [DOOR];
  dist.set(DOOR[0] * GW + DOOR[1], 0);
  while (q.length) {
    const [r, c] = q.shift();
    const d = dist.get(r * GW + c);
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nr = r + a;
      const nc = c + b;
      if (walkable(nr, nc) && !dist.has(nr * GW + nc)) {
        dist.set(nr * GW + nc, d + 1);
        q.push([nr, nc]);
      }
    }
  }
  for (const sp of SPOTS) WALK[sp.id] = dist.get(sp.acc[0] * GW + sp.acc[1]) + 1;
}

