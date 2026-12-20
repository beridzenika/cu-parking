/* AI 1 · SEARCH: finds the driving route from the entrance (or a walking route from the door) to a bay.
   A* with a Manhattan-distance heuristic; the same function with the heuristic switched off is
   uniform-cost search, so the lab can show how many fewer cells A* has to look at. */

function astar(start, goal, useH = true) {
  const key = (r, c) => r * GW + c;
  const h = (r, c) => (useH ? Math.abs(r - goal[0]) + Math.abs(c - goal[1]) : 0);
  const g = new Map([[key(...start), 0]]);
  const prev = new Map();
  const open = [[h(...start), 0, start]];
  const closed = new Set();
  let order = 0;
  while (open.length) {
    open.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const [, , cur] = open.shift();
    const ck = key(...cur);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur[0] === goal[0] && cur[1] === goal[1]) {
      const path = [cur];
      let k = ck;
      while (prev.has(k)) {
        const p = prev.get(k);
        path.unshift(p);
        k = key(...p);
      }
      return { path, explored: closed.size, closed };
    }
    for (const [a, b] of [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ]) {
      const nr = cur[0] + a;
      const nc = cur[1] + b;
      if (!walkable(nr, nc)) continue;
      const nk = key(nr, nc);
      const ng = g.get(ck) + 1;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        prev.set(nk, cur);
        open.push([ng + h(nr, nc), ++order, [nr, nc]]);
      }
    }
  }
  return null;
}
function routeTo(spotId, from = ENT, useH = true) {
  const sp = SP[spotId];
  const res = astar(from, sp.acc, useH);
  if (!res) return null;
  return {
    spot: spotId,
    path: res.path,
    cells: new Set(res.path.map(([r, c]) => r * GW + c)),
    explored: res.explored,
    closed: res.closed,
    drive: driveLine(spotId, from),     // the line that is drawn (js/core/driveline.js)
    len: res.path.length,
  };
}
