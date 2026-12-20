/* The lot map: draws the courtyard, the bays (coloured by status), routes and the cells A* explored, as SVG.
   Pure string building from the app state; the views put the result into the page. */

/* ================= THE BACKGROUND (the same until the language changes) ================= */

const GREENS = ['#2e6638', '#3b7845'];
const treeFill = random => GREENS[random() < 0.5 ? 0 : 1];

/* A row of tree crowns along the top wall. The seeded random makes the same "random" trees every time,
   so the map does not shimmer when it is redrawn. The wall slopes on the left, so trees follow it. */
function treesSVG() {
  const random = mulberry(5);
  let svg = '';
  for (let x = 4; x < 960; x += 22) {
    if (x > 440 && x < 530) continue;                       // keep the entrance gap clear
    const deepStrip = x >= 625 && x < 955;                  // the right-hand strip is deeper
    const y = deepStrip ? 26 + random() * 22 : 6 + random() * 10 + drop(x);
    if (drop(x) > 16) {
      svg += `<circle cx="${x + random() * 8}" cy="${4 + random() * drop(x) * 0.6}" r="${13 + random() * 7}" fill="${treeFill(random)}"/>`;
    }
    svg += `<circle cx="${x + random() * 8}" cy="${y}" r="${(deepStrip ? 18 : 13) + random() * 7}" fill="${treeFill(random)}"/>`;
  }
  return svg;
}

/* Asphalt, kerb lines, lane markings, the building edge and its round tower. */
const GROUND_SVG = (() => {
  const D = LOWER_SHIFT;
  const wall = 294 - D;
  const towerTop = 210 - D;
  return [
    /* Light grey like real asphalt in daylight (it was near black, which looked nothing like the lot). */
    `<path d="M10 73L465 28V0H515V28H630V73H958V${wall}H10Z" fill="#9a9ea6"/>`,
    `<path d="M10 73L465 28M515 28H630V73H958V${wall}" fill="none" stroke="#f1f2f4" stroke-width="2.5"/>`,
    `<path d="M40 ${168 - D / 2}H930M490 6V${168 - D / 2}" fill="none" stroke="rgb(255 255 255/.75)" stroke-width="2" stroke-dasharray="12 9"/>`,
    `<path d="M0 ${wall}H1020V${wall + 36}H0Z" fill="#c4674c"/><path d="M0 ${wall + 17}H1020" stroke="#a24f39" stroke-width="2"/>`,
    `<path d="M395 ${wall}V${232 - D}Q395 ${towerTop} 418 ${towerTop}H552Q575 ${towerTop} 575 ${232 - D}V${wall}Z" fill="#c96c50" stroke="#a24f39" stroke-width="2"/>`,
    `<path d="M485 ${252 - D}L418 ${212 - D}M485 ${252 - D}L552 ${212 - D}M485 ${252 - D}V${212 - D}" stroke="#a24f39" stroke-width="1.5"/>`,
    `<path d="M485 ${252 - D}L397 ${262 - D}M485 ${252 - D}L573 ${262 - D}" stroke="#a24f39" stroke-width="1.5"/>`,
    `<rect x="470" y="${196 - D}" width="30" height="16" rx="4" fill="#ffa000"/>`,
    `<text x="485" y="${208 - D}" text-anchor="middle" font-size="10" font-weight="800" fill="#14161a">CU</text>`,
  ].join('');
})();

/* Words on the map (translated, so this part depends on the language). */
function captionsSVG() {
  const building = `font-size="11" font-weight="700" fill="#fff" opacity=".85"`;
  const BLD_Y = 324 - LOWER_SHIFT;                           // the label sits on the building strip
  const gate = `text-anchor="middle" font-size="9" font-weight="800" fill="#fff"`;
  const door = ([x, y]) =>
    `<rect x="${x - 4}" y="${y - 9}" width="8" height="18" rx="2" fill="#ffd54f" stroke="#a24f39" stroke-width="1.5">` +
    `<title>${esc(t('side_door'))}</title></rect>`;
  return (
    SIDE_DOORS.map(door).join('') +
    `<text x="200" y="${BLD_Y}" ${building}>${esc(t('bld'))}</text>` +
    `<text x="660" y="${BLD_Y}" ${building}>${esc(t('bld'))}</text>` +
    `<rect x="525" y="34" width="66" height="32" rx="4" fill="#336699" stroke="#fff" stroke-width="1.5"/>` +
    `<text x="558" y="47" ${gate}>${esc(t('in'))} ↓</text><text x="558" y="60" ${gate}>${esc(t('out'))} ↑</text>`
  );
}

/* Everything behind the bays. Cached per language: it never changes otherwise. */
const lotBaseCache = {};
function lotBase() {
  if (!lotBaseCache[S.lang]) lotBaseCache[S.lang] = treesSVG() + GROUND_SVG + captionsSVG();
  return lotBaseCache[S.lang];
}

/* ================= ROUTE AND EXPLORED CELLS ================= */

/* Cells the search looked at but did not use (only drawn in the AI lab). */
function exploredHTML(route) {
  let svg = '';
  for (const key of route.closed) {
    if (route.cells.has(key)) continue;
    const r = Math.floor(key / GW);
    const c = key % GW;
    svg += `<rect class="xp" x="${c * CS + 2}" y="${r * CS + 2}" width="${CS - 4}" height="${CS - 4}" rx="3"/>`;
  }
  return svg;
}

/* "x,y x,y ..." for an SVG polyline. */
const pointsAttr = pts => pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');

/* The car's line (js/core/driveline.js) with a dot where it starts. A parallel bay adds a dashed
   reverse curve: the car stops just ahead of the bay and backs in. */
function routeHTML(route) {
  const { forward, reverse } = route.drive;
  const [x0, y0] = forward[0];
  return `<polyline class="rt" points="${pointsAttr(forward)}"/>` +
    (reverse ? `<polyline class="rt rev" points="${pointsAttr(reverse)}"/>` : '') +
    `<circle cx="${x0}" cy="${y0}" r="6" fill="#ffa000" stroke="#fff" stroke-width="2"/>`;
}

/* The walk from the bay to the building: a dotted line, with a "+200 m" tag at the car entrance when the
   walk goes out that way. */
function walkHTML(w) {
  const line = `<polyline class="wk" points="${pointsAttr(roundCorners(w.points, WALK_CORNER_REACH))}"/>`;
  if (w.via === 'side') return line;
  const [x, y] = w.points[w.points.length - 1];
  return line +
    `<g class="wkbadge"><rect x="${x + 8}" y="${y + 6}" width="76" height="16" rx="8"/>` +
    `<text x="${x + 46}" y="${y + 17.5}">${esc(t('walk_extra', { x: AROUND_EXTRA_M }))}</text></g>`;
}

/* ================= ONE BAY ================= */

const bayTag = sp => (sp.type === 'vip' ? 'VIP' : sp.type === 'ev' ? 'EV' : '');

/* The text on a bay: its id, plus a VIP / EV tag or the accessibility icon. */
function bayLabelHTML(sp) {
  const tag = bayTag(sp);
  if (sp.kind !== 'par') {
    return (tag ? `<text class="tg" x="${sp.cx}" y="${sp.cy - 8}">${tag}</text>` : '') +
      `<text x="${sp.cx}" y="${sp.cy + (tag ? 6 : 3.5)}">${sp.id}</text>`;
  }
  const badge =
    sp.type === 'dis' ? `<use href="#icDis" x="${sp.cx - 26}" y="${sp.cy - 7}" width="13" height="13"/>`
    : tag ? `<text class="tg" x="${sp.cx - 18}" y="${sp.cy + 3.5}">${tag}</text>` : '';
  const label = badge + `<text x="${sp.cx + (sp.type !== 'reg' ? 8 : 0)}" y="${sp.cy + 3.5}">${sp.id}</text>`;
  // Parallel bays on the sloped wall are drawn rotated, so their text is turned back upright.
  return sp.z === 'A'
    ? `<g transform="rotate(${sp.deg - 90} ${sp.cx.toFixed(1)} ${sp.cy.toFixed(1)})">${label}</g>`
    : label;
}

/* Hover/screen-reader text. Plates are shown only to admins; users only learn which bay is theirs. */
function bayTip(sp, status, mine) {
  const record = status.st === 'o' ? status.s : status.st === 'r' ? status.r : null;
  const who = ROLE === 'admin' && record ? ' · ' + record.plate : '';
  return `${sp.id} · ${t('ty_' + sp.type)} · ${t('st_' + status.st)}${who}${mine ? ' · ' + t('mine_tip') : ''}`;
}

function bayHTML(sp, o, route) {
  const status = spotStatus(sp.id, o.at);
  const pickable = !o.pick || o.pick.has(sp.id);
  const dim = (o.filter && !o.filter(sp, status.st)) || !pickable;
  const record = status.st === 'o' ? status.s : status.st === 'r' ? status.r : null;
  const mine = ROLE === 'user' && !!record && Access.ownsReservation(ME, record);

  const classes = ['bay', status.st];
  if (o.pick && pickable) classes.push('pick');
  if (dim) classes.push('dim');
  if (route && route.spot === sp.id) classes.push('tgt');
  if (o.sel === sp.id) classes.push('sel');
  if (mine) classes.push('mine');

  // In a picking map only the pickable bays are buttons; elsewhere every bay opens its details.
  const action = o.pick
    ? pickable ? `data-pick="${sp.id}" tabindex="0" role="button"` : 'role="img"'
    : `data-${o.clickAttr || 'spot'}="${sp.id}" tabindex="0" role="button"`;
  const tip = esc(bayTip(sp, status, mine));
  const shape = `<rect x="${-sp.W / 2}" y="${-sp.L / 2}" width="${sp.W}" height="${sp.L}" rx="3"` +
    ` transform="translate(${sp.cx.toFixed(1)} ${sp.cy.toFixed(1)}) rotate(${sp.deg})"/>`;
  return `<g class="${classes.join(' ')}" ${action} aria-label="${tip}"><title>${tip}</title>${shape}${bayLabelHTML(sp)}</g>`;
}

/* ================= THE WHOLE MAP ================= */

/* Options `o`: at (a later time), route, explored (draw the search area), sel (selected bay),
   filter(sp, status) (dim others), pick (Set of bays that can be clicked in the booking dialog),
   walks (walking routes from walkRoute() to draw), clickAttr (the data-attribute a bay click carries; default "spot" opens the bay's details). */
function lotHTML(o = {}) {
  const route = o.route;
  let svg = `<svg viewBox="0 0 ${VW} ${VH}" role="group" aria-label="${esc(t('map_h'))}">` + lotBase();
  if (o.explored && route && route.closed) svg += exploredHTML(route);
  if (route && route.drive) svg += routeHTML(route);
  for (const w of o.walks || []) svg += walkHTML(w);
  for (const sp of SPOTS) svg += bayHTML(sp, o, route);
  return svg + '</svg>';
}
