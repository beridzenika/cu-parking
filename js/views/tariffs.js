/* View: tariffs (admin only). The price bands and role multipliers an admin can edit, a chart of the day,
   and a fee calculator. All money rules are in js/core/tariff.js. */

const CALC_DEFAULT_IN  = 9;      // the calculator starts with a 09:00 - 14:30 example
const CALC_DEFAULT_OUT = 14.5;

/* One editable table row per price band: from hour, to hour, price per hour, and a remove button. */
function bandRowHTML(band, i) {
  const input = (attrs, key, label) =>
    `<td><input type="number" ${attrs} value="${band[key]}" data-band="${i}" data-k="${key}" aria-label="${label}"></td>`;
  return `<tr>${input('min="0" max="23"', 'f', t('from'))}${input('min="1" max="24"', 't', t('to'))}` +
    `${input('min="0" step="0.1"', 'r', '₾')}` +
    `<td><button class="btn sm warn" type="button" data-delband="${i}" aria-label="${t('remove')}">×</button></td></tr>`;
}

const bandTableHTML = bands =>
  `<thead><tr><th>${t('from')}</th><th>${t('to')}</th><th>₾ / ${t('h')}</th><th></th></tr></thead>` +
  `<tbody>${bands.map(bandRowHTML).join('')}</tbody>`;

RV.tariffs = () => {
  const T = S.tariff,
    mx = Math.max(...T.bands.map(b => b.r), 0.01),
    hn = new Date(now()).getHours();
  $('#dayband').innerHTML = Array.from({ length: 24 }, (_, h) => {
    const b = T.bands.find(x => h >= x.f && h < x.t),
      r = b ? b.r : 0;
    return `<div class="${h === hn ? 'now' : ''}" style="height:${18 + (r / mx) * 74}px;opacity:${0.35 + (0.65 * r) / mx}" title="${pad(h)}:00 · ${r} ₾">${r}</div>`;
  }).join('');
  $('#dayband').style.alignItems = 'end';
  $('#hrs').innerHTML = Array.from({ length: 24 }, (_, h) => `<span>${pad(h)}</span>`).join('');
  $('#rateNow').textContent = t('rate_now', { r: gel(rateAt(now())) });
  // Not while the admin is typing in it: redrawing would take the cursor away.
  if (!$('#bandTbl').contains(document.activeElement)) $('#bandTbl').innerHTML = bandTableHTML(T.bands);
  const cov = new Array(24).fill(0);
  for (const b of T.bands) for (let h = b.f; h < b.t; h++) if (h >= 0 && h < 24) cov[h]++;
  const gaps = cov.map((v, h) => (v !== 1 ? h : -1)).filter(h => h >= 0);
  $('#bandWarn').textContent = gaps.length
    ? t('band_warn', { h: gaps.map(h => pad(h)).join(', ') })
    : '';
  if (!$('#mults').contains(document.activeElement))
    $('#mults').innerHTML = ROLES.map(
      r =>
        `<label><span>${roleLab(r)}</span><input type="number" min="0" step="0.1" value="${T.mult[r]}" data-mult="${r}"></label>`,
    ).join('');
  if (document.activeElement !== $('#freeMin')) $('#freeMin').value = T.free;
  renderCalculator();
};

/* The fee calculator: the same maths as the gate, for any two times and role. */
function renderCalculator() {
  fillSel('#cRole', ROLES, roleLab);
  if (!$('#cIn').value) {
    $('#cIn').value = localInput(dayStart(now()) + CALC_DEFAULT_IN * HOUR);
    $('#cOut').value = localInput(dayStart(now()) + CALC_DEFAULT_OUT * HOUR);
  }
  const from = new Date($('#cIn').value).getTime();
  const to = new Date($('#cOut').value).getTime();
  if (!(to > from)) {
    $('#calcOut').innerHTML = `<p class="warn">${t('calc_bad')}</p>`;
    return;
  }
  const role = $('#cRole').value;
  const stay = t('stay', { a: hm(from), b: hm(to), d: durTxt(to - from) });
  $('#calcOut').innerHTML = `<div class="decision"><p>${stay}</p>${feeTableHTML(calcFee(from, to, role), role)}</div>`;
}

/* ================= CLICKS AND INPUTS (admin only: gated in js/app.js) ================= */

/* Limits for what an admin may type, so a typo cannot produce a nonsense tariff. */
const MAX_RATE      = 1000;   // ₾ per hour
const MAX_GRACE_MIN = 120;

/* Clicks on the band table. Returns true when handled. */
function tariffClick(btn) {
  const adding = btn.id === 'addBand';
  const removing = !!btn.dataset.delband;
  if (!adding && !removing) return false;
  if (!allow('tariff')) return true;
  if (adding) S.tariff.bands.push({ f: 0, t: 1, r: 1 });
  else S.tariff.bands.splice(+btn.dataset.delband, 1);
  $('#bandTbl').innerHTML = '';   // forces the table to be rebuilt
  render();
  return true;
}

/* One edited cell: a band start/end/rate, a role multiplier, or the grace period. */
function applyTariffEdit(input) {
  const d = input.dataset;
  if (d.band != null) {
    const band = S.tariff.bands[+d.band];
    band[d.k] = clamp(parseFloat(input.value) || 0, 0, d.k === 'r' ? MAX_RATE : 24);
    S.tariff.bands.sort((a, b) => a.f - b.f);
    $('#bandTbl').innerHTML = '';
    input.blur();
  } else if (d.mult) {
    S.tariff.mult[d.mult] = Math.max(0, parseFloat(input.value) || 0);
  } else if (input.id === 'freeMin') {
    S.tariff.free = clamp(parseInt(input.value) || 0, 0, MAX_GRACE_MIN);
  }
}

function bindTariffs() {
  $('#v-tariffs').addEventListener('change', e => {
    if (!can('tariff')) return;     // the page is hidden from users, but the rule is enforced here too
    applyTariffEdit(e.target);
    render();
  });
}
