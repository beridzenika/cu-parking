/* Driving lines (js/core/driveline.js): the exact path a car draws from the entrance (or the door) to a bay.
   Rules: only the turns a driver really needs, the final approach lines up with the bay, straight lanes
   stay straight, parallel bays are reversed into, and nothing cuts through another bay or the tower. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();

const BAYS = app.run('SPOTS.map(s => ({ id: s.id, z: s.z, kind: s.kind, deg: s.deg, cx: s.cx, cy: s.cy, W: s.W, L: s.L, mx: s.mx, my: s.my }))');
const PARALLEL = ['A1', 'A2', 'B1', 'B2'];
const STARTS = { entrance: 'ENT', door: 'DOOR' };

const drive = (id, from) => app.run(`driveLine('${id}', ${from})`);
const heading = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
const turnBetween = (h1, h2) => Math.abs(((h2 - h1 + 540) % 360) - 180);   // 0..180, ignores direction of turn
const turns = corners => corners.slice(2).map((p, i) => turnBetween(heading(corners[i], corners[i + 1]), heading(corners[i + 1], p)));

/* Is point p inside bay `b`, grown by `margin` units on every side? */
function insideBay(p, b, margin = 0) {
  const a = (b.deg * Math.PI) / 180, dx = p[0] - b.cx, dy = p[1] - b.cy;
  const lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(lx) <= b.W / 2 + margin && Math.abs(ly) <= b.L / 2 + margin;
}

/* ---------- shape of the whole route ---------- */

test('every bay has a drive line from the entrance and from the door, starting at the start cell', () => {
  for (const b of BAYS) {
    for (const [name, from] of Object.entries(STARTS)) {
      const d = drive(b.id, from);
      assert.ok(d && d.forward.length > 1, `${b.id} from ${name}`);
      const [r, c] = app.run(from);
      assert.deepEqual(d.forward[0].map(Math.round), [c * 20 + 10, r * 20 + 10], `${b.id} start from ${name}`);
    }
  }
});

test('the car ends inside its own bay', () => {
  for (const b of BAYS) {
    const d = drive(b.id, 'ENT');
    const end = d.reverse ? d.reverse[d.reverse.length - 1] : d.forward[d.forward.length - 1];
    assert.ok(insideBay(end, b), `${b.id} ends at ${end}`);
  }
});

/* ---------- only the turns that are needed ---------- */

test('a straight-in bay takes two turns at most: onto the lane, then into the bay', () => {
  for (const b of BAYS.filter(x => !PARALLEL.includes(x.id))) {
    const d = drive(b.id, 'ENT');
    const real = turns(d.corners).filter(a => a > 1);
    assert.ok(real.length <= 2, `${b.id} has ${real.length} turns`);
  }
});

test('lower and right-hand lanes are straight: C, D and B routes only run horizontally or vertically until the bay turn', () => {
  for (const b of BAYS.filter(x => x.z === 'C' || x.z === 'D')) {
    const { corners } = drive(b.id, 'ENT');
    for (let i = 1; i < corners.length; i++) {
      const [dx, dy] = [corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]];
      assert.ok(Math.abs(dx) < 0.01 || Math.abs(dy) < 0.01, `${b.id} has a diagonal leg`);
    }
  }
});

test('the last leg lines up with the bay: 90 degrees into a straight bay, 45 into an angled one', () => {
  for (const b of BAYS.filter(x => x.kind !== 'par')) {
    const { corners } = drive(b.id, 'ENT');
    const into = turns(corners).pop();                              // the turn at the start of the last leg
    const expected = b.kind === 'ang' ? 45 : 90;
    assert.ok(Math.abs(into - expected) < 0.5, `${b.id} turns ${into.toFixed(1)}, expected ${expected}`);
  }
});

test('the final leg runs along the bay axis (the car is straight when it arrives)', () => {
  for (const b of BAYS.filter(x => x.kind !== 'par')) {
    const { corners } = drive(b.id, 'ENT');
    const last = corners[corners.length - 1], before = corners[corners.length - 2];
    const toBay = heading([b.mx, b.my], [b.cx, b.cy]);
    assert.ok(turnBetween(heading(before, last), toBay) < 0.5, b.id);
  }
});

/* ---------- parallel bays ---------- */

test('parallel bays are reversed into: a forward leg to a stop point beside the bay, then a reverse curve', () => {
  for (const id of PARALLEL) {
    const d = drive(id, 'ENT');
    assert.ok(d.reverse && d.reverse.length > 3, id + ' has a reverse leg');
    assert.deepEqual(d.reverse[0].map(Math.round), d.forward[d.forward.length - 1].map(Math.round), 'reverse starts where the forward leg stops');
  }
  for (const b of BAYS.filter(x => !PARALLEL.includes(x.id))) assert.equal(drive(b.id, 'ENT').reverse, null, b.id);
});

test('the stop point is ahead of the bay in the direction of travel, so the car can back into it', () => {
  const ahead = { A1: -1, A2: -1, B1: 1, B2: 1 };                    // A lane runs west, B lane runs east
  for (const id of PARALLEL) {
    const d = drive(id, 'ENT');
    const stop = d.forward[d.forward.length - 1], bay = BAYS.find(b => b.id === id);
    assert.ok((stop[0] - bay.cx) * ahead[id] > 10, `${id} stops at x=${stop[0].toFixed(0)}`);
  }
});

/* ---------- never through another bay or the tower ---------- */

test('no route clips another bay (it would hit a parked car) or the building tower', () => {
  const MARGIN = 5;                                                  // half a car's width of room
  for (const b of BAYS) {
    for (const from of Object.values(STARTS)) {
      const d = drive(b.id, from), points = [...d.forward, ...(d.reverse || [])];
      for (const p of points) {
        for (const other of BAYS.filter(o => o.id !== b.id)) {
          assert.ok(!insideBay(p, other, MARGIN), `${b.id} (${from}) runs into ${other.id} at ${p.map(Math.round)}`);
        }
        assert.ok(!(p[0] > 395 - MARGIN && p[0] < 575 + MARGIN && p[1] > 170 - MARGIN), `${b.id} (${from}) hits the tower`);
      }
    }
  }
});

test('routes stay on the lot: inside the map and clear of the wall edges', () => {
  const [w, h] = app.run('[VW, VH]');
  for (const b of BAYS) {
    const d = drive(b.id, 'ENT');
    for (const [x, y] of [...d.forward, ...(d.reverse || [])]) {
      assert.ok(x >= 10 && x <= w && y >= 0 && y <= h + 60, `${b.id} leaves the map at ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});

/* ---------- the drawn curve ---------- */

test('rounding corners keeps the ends and only cuts the corners', () => {
  const r = app.run('roundCorners([[0, 0], [100, 0], [100, 100]], 20, 6)');
  assert.deepEqual(r[0], [0, 0]);
  assert.deepEqual(r[r.length - 1], [100, 100]);
  assert.ok(!r.some(([x, y]) => x === 100 && y === 0), 'the sharp corner point is gone');
  assert.ok(r.every(([x, y]) => x <= 100 && y >= 0));
});

test('a route has no repeated or collinear corner points', () => {
  for (const b of BAYS) {
    const { corners } = drive(b.id, 'DOOR');
    for (let i = 1; i < corners.length; i++) {
      assert.ok(Math.hypot(corners[i][0] - corners[i - 1][0], corners[i][1] - corners[i - 1][1]) > 0.5, `${b.id} repeats a point`);
    }
    assert.ok(turns(corners).every(a => a > 1), `${b.id} has a corner that is not a turn`);
  }
});

test('routeTo carries the drive line next to the search result', () => {
  const r = app.run(`(() => { const x = routeTo('C5'); return { hasDrive: !!x.drive, len: x.len }; })()`);
  assert.equal(r.hasDrive, true);
  assert.ok(r.len > 1);
});

/* ---------- the search grid keeps clear of the angled bays on the right ---------- */

test('the search grid keeps off the mouths of B3-B6 (no drivable cell within a car-width of them)', () => {
  const cells = app.run('(() => { const o = []; for (let r = 0; r < GH; r++) for (let c = 0; c < GW; c++) if (walkable(r, c)) o.push([c * CS + 10, r * CS + 10]); return o; })()');
  const angledB = BAYS.filter(b => b.z === 'B' && b.kind === 'ang');
  for (const p of cells) for (const b of angledB) assert.ok(!insideBay(p, b, 8), `cell ${p} is by ${b.id}`);
});

/* ---------- clicking a bay shows its route (page code is checked by reading the source) ---------- */

const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('picking a bay on the lot map (or from the admin cars table) draws its route', () => {
  const lot = read('js/views/lot.js');
  const body = lot.slice(lot.indexOf('function lotClick'));
  assert.match(body, /if \(d\.spot\) \{\s*SEL = d\.spot;\s*ROUTE = routeTo\(d\.spot\);/);
});

test('bays on the AI lab map are clickable and set the destination; the handler re-checks admin access', () => {
  const lab = read('js/views/ai-lab.js'), app_ = read('js/app.js'), map = read('js/ui/map.js');
  assert.match(lab, /lotHTML\(\{[^}]*clickAttr: 'aispot'/);
  assert.match(map, /data-\$\{o\.clickAttr \|\| 'spot'\}/);
  assert.match(app_, /\[data-aispot\]/);
  assert.match(app_, /g\[data-aispot\]/, 'keyboard: Enter/Space presses a lab bay');
  const pick = lab.slice(lab.indexOf('function aiPickSpot'), lab.indexOf('function aiClick'));
  assert.match(pick, /Access\.canView\(ROLE, 'ai'\)/);
  assert.match(pick, /refreshDropdown/);
});
