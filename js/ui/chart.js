/* Line charts drawn as SVG at the element's real pixel size, and redrawn when it is resized.
   Used for the occupancy forecast, the optimizer cost curve and the AI lab. See chart() for the options. */

/* ================= RESIZE HANDLING ================= */

const CHS = new Map();
const RO = new ResizeObserver(es => {
  for (const e of es) {
    const f = CHS.get(e.target);
    f && f();
  }
});
function chart(svg, o) {
  if (!svg) return;
  const draw = () => {
    const W = svg.clientWidth;
    const H = svg.clientHeight;
    if (!W || !H) return;
    const pl = 42;
    const pr = 12;
    const pt = o.legend ? 30 : 10;
    const pb = 24;
    const X = x => pl + ((x - o.x[0]) / (o.x[1] - o.x[0])) * (W - pl - pr);
    const Y = y => pt + (1 - (y - o.y[0]) / (o.y[1] - o.y[0])) * (H - pt - pb);
    const narrow = W < 520;
    let s = '';
    for (const y of o.yt)
      s +=
        `<line x1="${pl}" x2="${W - pr}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--line)"/>` +
        `<text x="${pl - 6}" y="${Y(y) + 4}" text-anchor="end" font-size="11" fill="var(--mute)">${o.yf(y)}</text>`;
    o.xt.forEach((x, i) => {
      if (narrow && i % 2) return;
      s += `<text x="${X(x)}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--mute)">${o.xf(x)}</text>`;
    });
    if (o.now != null && o.now >= o.x[0] && o.now <= o.x[1])
      s += `<line x1="${X(o.now)}" x2="${X(o.now)}" y1="${pt}" y2="${H - pb}" stroke="var(--accent)" stroke-width="2" stroke-dasharray="4 3"/>`;
    for (const se of o.series) {
      if (!se.pts.length) continue;
      const d = se.pts
        .map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1))
        .join('');
      if (se.area)
        s += `<path d="${d}L${X(se.pts.at(-1)[0])} ${Y(o.y[0])}L${X(se.pts[0][0])} ${Y(o.y[0])}Z" fill="${se.c}" opacity=".13"/>`;
      s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="${se.w || 2}" stroke-linejoin="round" stroke-linecap="round"${se.dash ? ' stroke-dasharray="5 4"' : ''}/>`;
      if (se.dots)
        s += `<circle cx="${X(se.pts.at(-1)[0])}" cy="${Y(se.pts.at(-1)[1])}" r="4.5" fill="${se.c}"/>`;
    }
    if (o.legend) {
      let lx = pl;
      for (const [n, c] of o.legend) {
        s += `<rect x="${lx}" y="9" width="14" height="4" rx="2" fill="${c}"/><text x="${lx + 19}" y="15" font-size="12" fill="var(--mute)">${esc(n)}</text>`;
        lx += 32 + n.length * 6.4;
      }
    }
    svg.innerHTML = s;
  };
  CHS.set(svg, draw);
  RO.observe(svg);
  draw();
}
