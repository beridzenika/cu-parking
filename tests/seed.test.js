/* The generated demo day must obey the same rules the app enforces on real bookings. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

/* Several clock times, so the checks are not tied to one lucky hour. */
const TIMES = [[2026, 5, 10, 6], [2026, 5, 10, 9], [2026, 5, 10, 13], [2026, 5, 13, 11], [2026, 5, 14, 22]]
  .map(([y, m, d, h]) => new Date(y, m, d, h, 7).getTime());

for (const when of TIMES) {
  const label = new Date(when).toISOString();

  test(`seed ${label}: no bay holds two cars, and no car is inside twice`, () => {
    const app = loadApp({ now: when });
    app.seed();
    const open = app.run('S.ses.filter(s => !s.exit)');
    assert.equal(new Set(open.map(s => s.spot)).size, open.length, 'one car per bay');
    assert.equal(new Set(open.map(s => s.plate)).size, open.length, 'one place per car');
  });

  test(`seed ${label}: live bookings never overlap on a bay (with the 30 min buffer)`, () => {
    const app = loadApp({ now: when });
    app.seed();
    const live = app.run(`S.res.filter(r => r.status === 'booked' || r.status === 'arrived')`);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        if (live[i].spot !== live[j].spot) continue;
        assert.equal(app.run(`Schedule.overlaps(${JSON.stringify(live[i])}, ${JSON.stringify(live[j])}, Schedule.BUFFER)`), false,
          `bay ${live[i].spot}: bookings ${live[i].id} and ${live[j].id}`);
      }
    }
  });

  test(`seed ${label}: every upcoming booking has a bay its owner is allowed to use`, () => {
    const app = loadApp({ now: when });
    app.seed();
    for (const r of app.run(`S.res.filter(r => r.status === 'booked')`)) {
      const allowed = app.run(`[...resFacts(${JSON.stringify(r)}).allowed]`);
      assert.ok(allowed.includes(app.run(`SP['${r.spot}'].type`)), `booking ${r.id} on ${r.spot}`);
    }
  });

  test(`seed ${label}: the clock is real time, the log is newest-first and nothing is in the future`, () => {
    const app = loadApp({ now: when });
    app.seed();
    assert.equal(app.run('S.offset'), 0);
    const times = app.run('S.ev.map(e => e.t)');
    assert.deepEqual(times, [...times].sort((a, b) => b - a));
    assert.ok(app.run('S.ses').every(s => s.entry <= when && (!s.exit || s.exit <= when)));
  });
}

test('a reset keeps the chosen language and theme but clears the clock and bookings', () => {
  const app = loadApp();
  app.seed();
  app.exec(`S.offset = 3600000; S.lang = 'ka'; S.theme = 'dark'; seed(S)`);
  assert.equal(app.run('S.offset'), 0);
  assert.equal(app.run('S.lang'), 'ka');
  assert.equal(app.run('S.theme'), 'dark');
});

/* ---------- saving and loading ---------- */

test('load returns a saved state that has every part the code needs, with the clock clamped', () => {
  const first = loadApp();
  first.seed();
  first.exec('S.offset = -5000');                       // an old save with a negative offset
  const saved = first.run('JSON.stringify(S)');
  const app = loadApp({ saved });
  assert.equal(app.run('load().res.length'), first.run('S.res.length'));
  assert.equal(app.run('load().offset'), 0);
});

test('load refuses damaged or old saves instead of crashing later', () => {
  const good = JSON.parse((() => { const a = loadApp(); a.seed(); return a.run('JSON.stringify(S)'); })());
  const broken = {
    'not json': '{oops',
    'null': 'null',
    'old version': JSON.stringify({ ...good, v: 1 }),
    'no sessions': JSON.stringify({ ...good, ses: undefined }),
    'no tariff': JSON.stringify({ ...good, tariff: undefined }),
    'tariff without bands': JSON.stringify({ ...good, tariff: { mult: {} } }),
    'bookings not a list': JSON.stringify({ ...good, res: {} }),
  };
  for (const [name, saved] of Object.entries(broken)) {
    assert.equal(loadApp({ saved }).run('load()'), null, name);
  }
});

test('the activity log keeps only the newest 80 events', () => {
  const app = loadApp();
  app.blank();
  app.exec(`for (let i = 0; i < 200; i++) logEv('res', {}, now() + i)`);
  assert.equal(app.run('S.ev.length'), 80);
  assert.equal(app.run('S.ev[0].t'), app.clock.ms + 199);
});

test('spotStatus: free, reserved from 30 min before a booking, occupied while a car is parked', () => {
  const app = loadApp();
  app.blank();
  const T = app.clock.ms;
  app.exec(`S.res.push({ id: 1, plate: 'GG-104-ST', spot: 'C1', status: 'booked', start: ${T + 20 * 6e4}, end: ${T + 36e5} })`);
  assert.equal(app.run(`spotStatus('C1').st`), 'r');
  assert.equal(app.run(`spotStatus('C2').st`), 'f');
  app.exec(`S.ses.push({ id: 2, plate: 'LK-552-MM', spot: 'C2', entry: ${T - 6e4} })`);
  assert.equal(app.run(`spotStatus('C2').st`), 'o');
  // Later: the car at C2 is a walk-in, expected to leave after 2 h.
  assert.equal(app.run(`spotStatus('C2', ${T + 3 * 36e5}).st`), 'f');
});
