/* View: control room (admin only). What staff need to run the lot: who is parked and for how long, whose time
   is up, who booked but has not come yet, and who did not show. The classification is Board.build()
   (js/core/board.js); this file only draws it and routes the buttons (ask to move, message, release, gate). */

/* ================= SMALL PIECES ================= */

const driverName = plate => esc(S.veh[plate]?.name || '—');

const opsButton = (attr, value, label, cls = '') =>
  `<button class="btn sm ${cls}" type="button" data-${attr}="${esc(value)}">${label}</button>`;

/* The coloured chip that says where a parked car stands against its booked time. */
function insideChipHTML(c) {
  if (c.state === 'over') return `<span class="st over">${t('ops_over', { m: Math.round(c.overMs / MIN) })}</span>`;
  if (c.state === 'ending') return `<span class="st ending">${t('ops_ending', { m: Math.max(1, Math.round(c.leftMs / MIN)) })}</span>`;
  if (c.state === 'ok') return `<span class="st ok">${t('ops_left', { d: durTxt(c.leftMs) })}</span>`;
  return `<span class="st walkin">${t('ops_walkin')}</span>`;
}

/* The chip for a booking that has not arrived: how long until it starts, or how late it is. */
function expectedChipHTML(e) {
  if (e.state === 'late') return `<span class="st late">${t('ops_late', { m: -e.minutes })}</span>`;
  const when_ = e.minutes < 90 ? t('in_min', { m: e.minutes }) : when(e.res.start);
  return `<span class="st ${e.state === 'soon' ? 'soon' : 'booked'}">${when_}</span>`;
}

/* ================= TABLES ================= */

function insideRow(c) {
  const { session: s, res } = c;
  const role = s.role || roleOf(s.plate);
  const asked = s.asked ? `<small class="note">${t('ops_asked', { t: hm(s.asked) })}</small>` : '';
  const move = c.state === 'over' || c.state === 'ending' ? opsButton('askmove', s.plate, t('ops_ask_move'), 'pri') : '';
  return `<tr class="${c.state}">
    <td><button class="btn sm" type="button" data-spot="${s.spot}">${s.spot}</button></td>
    <td><span class="plate">${esc(s.plate)}</span><br><small class="note">${driverName(s.plate)} · ${roleLab(role)}</small></td>
    <td class="nw">${hm(s.entry)} · ${durTxt(now() - s.entry)}${res ? `<br><small class="note">${t('ops_until', { t: hm(res.end) })}</small>` : ''}</td>
    <td>${insideChipHTML(c)} ${asked}</td>
    <td class="num">${gel(calcFee(s.entry, now(), role).total)}</td>
    <td><div class="acts">${move}${opsButton('openthread', threadOfPlate(s.plate), t('ops_message'))}${opsButton('togateexit', s.plate, t('ops_exit'))}</div></td></tr>`;
}

function expectedRow(e) {
  const r = e.res, p = arrivalP(r);
  const release = e.state === 'late' ? opsButton('release', r.id, t('ops_release'), 'warn') : '';
  return `<tr class="${e.state}">
    <td><span class="plate">${esc(r.plate)}</span><br><small class="note">${driverName(r.plate)} · ${roleLab(r.role)}</small></td>
    <td class="nw">${when(r.start)}–${hm(r.end)}</td>
    <td>${spotCellHTML(r)}</td>
    <td>${expectedChipHTML(e)}<br><small class="note">${t('hold_until', { t: hm(e.holdUntil) })}</small></td>
    <td><small>${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)}</small>${pBar(p)}</td>
    <td><div class="acts">${opsButton('checkin', r.plate, t('to_gate'))}${opsButton('openthread', threadOfPlate(r.plate), t('ops_message'))}${release}</div></td></tr>`;
}

const noshowRow = r =>
  `<tr><td><span class="plate">${esc(r.plate)}</span><br><small class="note">${driverName(r.plate)}</small></td>
   <td class="nw">${when(r.start)}–${hm(r.end)}</td><td>${spotCellHTML(r)}</td>
   <td>${r.auto ? t('ops_auto') : t('ops_manual')}</td>
   <td>${opsButton('openthread', threadOfPlate(r.plate), t('ops_message'))}</td></tr>`;

const tableHTML = (heads, rows) => rows.length
  ? `<thead><tr>${heads.map(h => `<th>${t(h)}</th>`).join('')}<th></th></tr></thead><tbody>${rows.join('')}</tbody>`
  : `<tbody><tr><td class="note">${t('none')}</td></tr></tbody>`;

/* ================= THE VIEW ================= */

RV.ops = () => {
  const board = Board.build({ reservations: S.res, sessions: S.ses, nowMs: now(), holdMinOf: holdMin });
  const c = board.counts;
  const unread = Messages.unread(S.msgs, 'admin');
  $('#opsKpis').innerHTML = [
    ['o', t('ops_k_inside'), c.inside, t('of_n', { n: SPOTS.length })],
    [c.over ? 'bad' : '', t('ops_k_over'), c.over, t('ops_k_ending', { n: c.ending })],
    ['r', t('ops_k_expected'), c.expected, t('ops_k_late', { n: c.late })],
    ['p', t('ops_k_noshows'), c.noshows, t('since_mid')],
    [unread ? 'bad' : '', t('ops_k_msgs'), unread, t('nav_messages')],
  ].map(kpiHTML).join('');

  $('#opsInsideN').textContent = t('adm_cars_n', { n: c.inside });
  $('#opsInside').innerHTML = tableHTML(['spot', 'plate', 'since', 'ops_status', 'fee_so_far'], board.inside.map(insideRow));
  $('#opsExpected').innerHTML = tableHTML(['plate', 'time', 'spot', 'ops_status', 'prediction'], board.expected.map(expectedRow));
  $('#opsNoshows').innerHTML = tableHTML(['plate', 'time', 'spot', 'ops_how'], board.noshows.map(noshowRow));
};

/* ================= CLICKS (admin only: gated in js/app.js and again here) ================= */

function askDriverToMove(plate) {
  if (!allow('respond')) return;
  const out = askToMove(plate);
  render();
  toast(t(out.ok ? 'ops_asked_ok' : 'ops_err_' + out.reason, { p: plate }));
}

function releaseOne(id) {
  if (!allow('respond')) return;
  const out = releaseBooking(+id);
  render();
  toast(t(out.ok ? 'ops_released_ok' : 'ops_err_' + out.reason));
}

/* Clicks in the control room. Returns true when handled. */
function opsClick(btn) {
  const d = btn.dataset;
  if (d.askmove) askDriverToMove(d.askmove);
  else if (d.release) releaseOne(d.release);
  else if (d.togateexit) {
    setGatePlate(d.togateexit);
    location.hash = 'gate';
  } else return false;
  return true;
}
