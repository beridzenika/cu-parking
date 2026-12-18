/* The lot: geometry, route search and walking distances (js/core/lot.js, js/ai/search.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();

test('the lot has 40 bays with unique ids and known types', () => {
  const spots = app.run('SPOTS.map(s => ({ id: s.id, type: s.type }))');
  assert.equal(spots.length, 40);
  assert.equal(new Set(spots.map(s => s.id)).size, 40);
  assert.ok(spots.every(s => ['reg', 'vip', 'dis', 'ev'].includes(s.type)));
});

test('every bay has a walking distance and a drivable access cell', () => {
  for (const { id } of app.run('SPOTS.map(s => ({ id: s.id }))')) {
    assert.ok(app.run(`WALK['${id}']`) > 0, id);
    assert.equal(app.run(`walkable(...SP['${id}'].acc)`), true, id);
  }
});

test('A* reaches every bay from the entrance with a connected path', () => {
  for (const { id } of app.run('SPOTS.map(s => ({ id: s.id }))')) {
    const route = app.run(`(() => { const r = routeTo('${id}'); return r && { path: r.path, len: r.len }; })()`);
    assert.ok(route, 'no route to ' + id);
    for (let i = 1; i < route.path.length; i++) {
      const [r0, c0] = route.path[i - 1], [r1, c1] = route.path[i];
      assert.equal(Math.abs(r0 - r1) + Math.abs(c0 - c1), 1, 'steps are one cell');
    }
  }
});

test('A* finds a path as short as uniform-cost search but looks at fewer cells', () => {
  const r = app.run(`(() => { const a = routeTo('C13'), u = routeTo('C13', ENT, false); return { a: a.len, u: u.len, ea: a.explored, eu: u.explored }; })()`);
  assert.equal(r.a, r.u);
  assert.ok(r.ea < r.eu);
});

test('there is no route to a blocked goal', () => {
  assert.equal(app.run('astar([0, 24], [0, 0])'), null);
});
