/* Walking from a parked car to the building (js/core/walkline.js).
   Staff and VIPs use the side doors beside the tower (between C13 and the building, and between the building
   and D1). Everyone else walks back out through the car entrance and round to the main door: 200 m more. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();

const IDS = app.run('SPOTS.map(s => s.id)');
const walk = (id, role) => app.run(`walkRoute('${id}', '${role}')`);
const len = pts => pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);

test('only staff and VIP use the side doors', () => {
  assert.deepEqual(app.run('SIDE_DOOR_ROLES'), ['staff', 'vip']);
  for (const id of IDS) {
    for (const role of ['staff', 'vip']) assert.equal(walk(id, role).via, 'side', `${id} ${role}`);
    for (const role of ['student', 'guest']) assert.equal(walk(id, role).via, 'around', `${id} ${role}`);
  }
});

test('an unknown role is treated like everyone else', () => {
  assert.equal(walk('C5', 'nonsense').via, 'around');
  assert.equal(app.run(`walkRoute('C5').via`), 'around');
});

test('walking out round the building adds exactly 200 m to the walk to the car entrance', () => {
  assert.equal(app.run('AROUND_EXTRA_M'), 200);
  for (const id of IDS) {
    const w = walk(id, 'student');
    assert.ok(Math.abs(w.metres - (len(w.points) / 10 + 200)) < 0.6, `${id}: ${w.metres}`);
  }
});

test('the walk round starts at the bay and ends at the car entrance in the top wall', () => {
  for (const id of IDS) {
    const w = walk(id, 'guest'), sp = app.run(`({ x: SP['${id}'].mx, y: SP['${id}'].my })`);
    assert.deepEqual(w.points[0].map(Math.round), [Math.round(sp.x), Math.round(sp.y)], id + ' start');
    assert.deepEqual(w.points[w.points.length - 1].map(Math.round), [490, 0], id + ' end');
  }
});

test('the side-door walk ends at the door on the tower wall and is short', () => {
  const doors = app.run('SIDE_DOORS').map(d => d.map(Math.round));
  for (const id of IDS) {
    const w = walk(id, 'staff'), end = w.points[w.points.length - 1].map(Math.round);
    assert.ok(doors.some(d => d[0] === end[0] && d[1] === end[1]), `${id} ends at ${end}`);
    assert.ok(w.metres < 120, `${id} walks ${w.metres} m`);
  }
});

test('bays next to a side door are the closest to it', () => {
  assert.ok(walk('C13', 'staff').metres < walk('C1', 'staff').metres);
  assert.ok(walk('D1', 'staff').metres < walk('D13', 'staff').metres);
  assert.ok(walk('C13', 'staff').metres < 15 && walk('D1', 'staff').metres < 15);
});

test('each person takes the nearer side door: C and A to the west one, D and B to the east one', () => {
  const [west, east] = app.run('SIDE_DOORS');
  const endOf = (id) => walk(id, 'staff').points.slice(-1)[0];
  for (const id of ['C1', 'C13', 'A1', 'A5']) assert.equal(Math.round(endOf(id)[0]), Math.round(west[0]), id);
  for (const id of ['D1', 'D13', 'B1', 'B6']) assert.equal(Math.round(endOf(id)[0]), Math.round(east[0]), id);
});

test('the side doors sit in the gaps between C13 and the tower, and the tower and D1', () => {
  const [west, east] = app.run('SIDE_DOORS');
  const c13 = app.run(`SP['C13'].cx + SP['C13'].W / 2`), d1 = app.run(`SP['D1'].cx - SP['D1'].W / 2`);
  assert.ok(west[0] > c13 && west[0] < 400, 'west door is right of C13, on the tower wall');
  assert.ok(east[0] < d1 && east[0] > 570, 'east door is left of D1, on the tower wall');
});

test('walks never cross another bay or the tower (people walk in the aisle and the gaps)', () => {
  const bays = app.run('SPOTS.map(s => ({ id: s.id, deg: s.deg, cx: s.cx, cy: s.cy, W: s.W, L: s.L }))');
  const inside = (p, b, m) => {
    const a = (b.deg * Math.PI) / 180, dx = p[0] - b.cx, dy = p[1] - b.cy;
    return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= b.W / 2 + m && Math.abs(-dx * Math.sin(a) + dy * Math.cos(a)) <= b.L / 2 + m;
  };
  for (const id of IDS) {
    for (const role of ['staff', 'student']) {
      const pts = walk(id, role).points, dense = [];
      pts.slice(1).forEach((p, i) => { for (let k = 0; k <= 10; k++) dense.push([pts[i][0] + ((p[0] - pts[i][0]) * k) / 10, pts[i][1] + ((p[1] - pts[i][1]) * k) / 10]); });
      for (const p of dense) {
        for (const b of bays.filter(o => o.id !== id)) assert.ok(!inside(p, b, 2), `${id} ${role} walks through ${b.id} at ${p.map(Math.round)}`);
        assert.ok(!(p[0] > 396 && p[0] < 574 && p[1] > 170), `${id} ${role} walks through the tower at ${p.map(Math.round)}`);
      }
    }
  }
});

test('metres(id, role) is the whole walk, rounded; no role means everyone else', () => {
  assert.equal(app.run(`metres('C13', 'staff')`), Math.round(walk('C13', 'staff').metres));
  assert.equal(app.run(`metres('C13')`), Math.round(walk('C13', 'guest').metres));
  assert.ok(app.run(`metres('C13')`) > 200);
});

test('every visible walking string exists in both languages', () => {
  const keys = ['walk_side', 'walk_around', 'walk_staff', 'walk_other', 'side_door'];
  for (const lang of ['en', 'ka']) for (const k of keys) assert.ok(app.run(`L.${lang}.${k}`), `${lang}.${k}`);
});
