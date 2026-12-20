/* View: AI lab (admin only). A live demo of each of the seven AI methods: change a parameter and only
   that card recomputes. The state of the sliders lives in AIS; the methods themselves are in js/ai/. */

/* ================= STATE ================= */

const AIS = {
  from: 'ent',
  to: 'A4',
  kb: { role: 'student', permit: false, ev: false, res: 'none', occ: 0.75, conf: 0.95 },
  bn: { W: 'rain', S: 'morning', E: 'no', R: '' },
  ml: { k: 7, dow: 1, rain: false, exam: false },
  nlp: 'დამიჯავშნე VIP ადგილი ხვალ 10 საათზე WW-350-PL',
};
/* ================= CARDS ================= */

/* One card per method: its name, where it is used, how it works, a live demo and a tip. */
function aiCard(n, key, body) {
  return `<article class="card aic">
    <header><span class="n">${n}</span><h2>${t('ai_' + key)}</h2></header>
    <dl><dt>${t('where')}</dt><dd>${t('aiw_' + key)}</dd><dt>${t('how')}</dt><dd>${t('aih_' + key)}</dd></dl>
    <div class="demo">${body}</div><div class="tip">${t('ait_' + key)}</div></article>`;
}

/* A <select> bound to one lab parameter (see onAiInput). */
const aiSelect = (id, values, current, label) =>
  `<select data-ai="${id}">${opts(values, current, label)}</select>`;

const aiLabeled = (text, control) => `<label><span>${text}</span>${control}</label>`;

const aiCheckbox = (id, checked, text) =>
  `<label class="chk"><input type="checkbox" data-ai="${id}"${checked ? ' checked' : ''}><span>${text}</span></label>`;

const aiSlider = (id, text, valueId, shown, { min, max, step, value }) =>
  `<label><span>${text} <b id="${valueId}">${shown}</b></span>` +
  `<input type="range" min="${min}" max="${max}" step="${step}" value="${value}" data-ai="${id}"></label>`;

function aiSearchCard() {
  const spots = SPOTS.map(s => s.id);
  return `<div class="row2">
    ${aiLabeled(t('from'), aiSelect('from', ['ent', 'door'], AIS.from, x => t('from_' + x)))}
    ${aiLabeled(t('to_spot'), aiSelect('to', spots, AIS.to, x => x + ' · ' + typeLab(SP[x].type)))}
    </div><div id="aiSearch"></div>`;
}

function aiKbCard() {
  const k = AIS.kb;
  const unit = { min: 0, max: 1, step: 0.05 };
  return `<div class="row2">
    ${aiLabeled(t('role'), aiSelect('kb.role', ROLES, k.role, roleLab))}
    ${aiLabeled(t('booking'), aiSelect('kb.res', ['none', 'early', 'ontime', 'late', 'taken'], k.res, x => t('kbres_' + x)))}
    </div>
    <div class="acts">${aiCheckbox('kb.permit', k.permit, t('need_dis'))}${aiCheckbox('kb.ev', k.ev, t('need_ev'))}</div>
    <div class="row2">
    ${aiSlider('kb.occ', t('occ_l'), 'kbOccV', pct(k.occ), { ...unit, value: k.occ })}
    ${aiSlider('kb.conf', t('ocr_conf'), 'kbConfV', pct(k.conf), { ...unit, value: k.conf })}
    </div><div id="aiKb"></div>`;
}

function aiBnCard() {
  const b = AIS.bn;
  return `<div class="row2">
    ${aiLabeled(t('weather'), aiSelect('bn.W', ['sunny', 'rain', 'snow'], b.W, x => t('w_' + x)))}
    ${aiLabeled(t('slot'), aiSelect('bn.S', SLOTS, b.S, x => t('slot_' + x)))}
    ${aiLabeled(t('exam_day'), aiSelect('bn.E', ['no', 'yes'], b.E, x => t(x)))}
    ${aiLabeled(t('reliab'), aiSelect('bn.R', ['', 'good', 'poor'], b.R, x => t('rel_' + (x || 'none'))))}
    </div><p class="note" style="margin:0" id="aiBnToday"></p><div id="aiBn"></div>`;
}

const aiOptCard = () =>
  `<div data-opt-out>${optSummaryHTML()}</div>
   <div class="fig" style="min-height:150px"><svg id="ch-opt2"></svg></div>
   <div class="acts"><button class="btn pri" type="button" data-runopt>${t('opt_run')}</button></div>`;

function aiMlCard() {
  const m = AIS.ml;
  return `<div class="row2">
    <label><span>k = <b id="mlKV">${m.k}</b></span><input type="range" min="1" max="30" value="${m.k}" data-ai="ml.k"></label>
    ${aiLabeled(t('weekday'), aiSelect('ml.dow', [1, 2, 3, 4, 5, 6, 0], m.dow, x => t('dow_' + x)))}
    </div><div class="acts">${aiCheckbox('ml.rain', m.rain, t('w_rain'))}${aiCheckbox('ml.exam', m.exam, t('ml_exam'))}</div>
    <div class="fig" style="min-height:200px"><svg id="ch-ml"></svg></div><div id="aiMl"></div>
    <span class="tag sim" style="justify-self:start">${t('ml_synth')}</span>`;
}

const aiNnCard = () =>
  `<div id="aiNnStat"></div><div class="fig" style="min-height:170px"><svg id="ch-nn"></svg></div>
   <div class="acts"><button class="btn" type="button" data-nntest>${t('nn_test')}</button>
   <button class="btn" type="button" data-nntrain>${t('nn_retrain')}</button></div><div id="aiNn"></div>`;

/* Both buttons wait for the network: it can only be tested once trained, and retraining twice at once is pointless. */
function aiNnButtons() {
  setDisabled($('[data-nntest]'), !NN.ready, 'nn_busy');
  setDisabled($('[data-nntrain]'), NN.training, 'nn_busy');
}

const aiNlpCard = () =>
  `<label><span>${t('nlp_try')}</span><input data-ai="nlp" value="${esc(AIS.nlp)}"></label>
   <div id="aiNlp" class="dbg"></div>
   <p class="note" style="margin:0">${t('nlp_stats', { n: NB.n, v: NB.vocab.size, c: Object.keys(NB.cnt).length })}</p>`;

/* A "label: value" figure in a row of stats. */
const aiStat = (label, value) => `<span>${label}: <b>${value}</b></span>`;

/* ================= THE VIEW ================= */

RV.ai = () => {
  $('#aiCards').innerHTML = [
    aiCard(1, 'search', aiSearchCard()),
    aiCard(2, 'kb', aiKbCard()),
    aiCard(3, 'unc', aiBnCard()),
    aiCard(4, 'opt', aiOptCard()),
    aiCard(5, 'ml', aiMlCard()),
    aiCard(6, 'nn', aiNnCard()),
    aiCard(7, 'nlp', aiNlpCard()),
  ].join('');
  aiSearch();
  aiKb();
  aiBn();
  aiMl();
  aiNn();
  aiNlp();
  const o = S.opt;
  const tr = o ? o.trace : [];
  chart($('#ch-opt2'), {
    x: [0, Math.max(1, tr.length - 1)],
    y: [0, Math.max(10, ...tr) * 1.05],
    series: [{ pts: tr.map((v, i) => [i, v]), c: 'var(--blue)', area: 1 }],
    xt: [],
    xf: x => x,
    yt: o ? [0, Math.round(Math.max(...tr))] : [0],
    yf: y => Math.round(y),
  });
  const RS = [
    ['rs_logic', 'real'],
    ['rs_ai', 'real'],
    ['rs_ocr', 'real'],
    ['rs_clock', 'sim'],
    ['rs_traffic', 'sim'],
    ['rs_pay', 'sim'],
    ['rs_cam', 'sim'],
    ['rs_hist', 'sim'],
    ['rs_store', 'sim'],
  ];
  const row = ([key, kind]) =>
    `<tr><td><b>${t(key)}</b></td><td><span class="tag ${kind}">${t(kind === 'real' ? 'real' : 'simulated')}</span></td><td>${t(key + '_n')}</td></tr>`;
  $('#rsTbl').innerHTML = `<thead><tr><th>${t('rs_part')}</th><th>${t('status')}</th><th>${t('rs_note')}</th></tr></thead>
    <tbody>${RS.map(row).join('')}</tbody>`;
};
function aiSearch() {
  const from = AIS.from === 'door' ? DOOR : ENT;
  const a = routeTo(AIS.to, from, true);
  const u = routeTo(AIS.to, from, false);
  $('#aiSearch').innerHTML = `<div class="stats">${aiStat(t('path_len'), a.len - 1)}
    ${aiStat('A* ' + t('expanded'), a.explored)}${aiStat('UCS ' + t('expanded'), u.explored)}</div>
    <div class="lotwrap"><div class="lot">${lotHTML({ route: a, explored: true, sel: AIS.to, clickAttr: 'aispot' })}</div></div>
    <p class="note" style="margin:0">${t('search_lg')} ${t('route_rev')} ${t('search_pick')}</p>`;
}
function aiKb() {
  const k = AIS.kb;
  const delta = { none: null, early: -25, ontime: 2, late: 12, taken: 3 }[k.res];
  const hasRes = k.res !== 'none';
  const { f, fired } = infer({
    known: true,
    role: k.role,
    permit: k.permit,
    ev: k.ev,
    hasRes,
    delta,
    resFree: k.res !== 'taken',
    occ: k.occ,
    conf: k.conf,
  });
  const preferred = f.prefer ? ` · ${t('kb_prefer')}: <b>${typeLab(f.prefer)}</b>` : '';
  const arrival = f.arrival
    ? ` · <span class="st ${f.arrival}">${t('arr_' + f.arrival, { m: Math.abs(delta) })}</span>`
    : '';
  const bay = hasRes ? ' · ' + t(f.useRes ? 'kb_use_res' : 'kb_other_spot') : '';
  const reason = f.reason ? `<span class="note" style="margin:0">${t('why_' + f.reason)}</span>` : '';
  const rules = RULES.map(
    r => `<li class="${fired.includes(r.id) ? 'on' : ''}"><span>${r.id}</span><span>${t('rule_' + r.id)}</span></li>`,
  ).join('');
  $('#aiKb').innerHTML = `<div class="acts"><span class="st ${f.decision}">${t('dec_' + f.decision)}</span>${reason}</div>
    <p style="margin:0">${t('kb_allowed')}: <b>${[...f.allowed].map(typeLab).join(', ')}</b>${preferred}${arrival}${bay}</p>
    <ol class="rules">${rules}</ol>
    <p class="note" style="margin:0">${t('kb_order', { o: fired.join(' → ') })}</p>`;
}
function aiBn() {
  const b = AIS.bn;
  const ev = { W: b.W, S: b.S, E: b.E, R: b.R || null };
  const A = bnQuery('A', ev);
  const T = bnQuery('T', ev);
  const inv = bnQuery('T', { ...ev, A: 'late' });
  $('#aiBnToday').textContent = t('bn_today', { w: t('w_' + S.weather), e: t(S.exam ? 'yes' : 'no') });
  const BAR_COLORS = ['var(--free)', 'var(--res)', 'var(--occ)'];
  const bar = (label, share, color) =>
    `<div><span>${label}</span><div class="pbar"><i style="width:${share * 100}%;background:${color}"></i></div><b class="num">${pct(share)}</b></div>`;
  const arrival = ['ontime', 'late', 'noshow'].map((x, i) => bar(t('a_' + x), A[x], BAR_COLORS[i])).join('');
  $('#aiBn').innerHTML = `<div class="bars">${arrival}${bar(t('t_heavy'), T.heavy, 'var(--blue)')}</div>
    <p style="margin:0">${t('bn_inv', { a: pct(T.heavy), b: pct(inv.heavy) })}</p>
    <p style="margin:0">${t('bn_hold', { m: holdForLateness(A.late) })}</p>`;
}
function aiMl() {
  const m = AIS.ml;
  const tr = ML.rows.filter(x => !x.test);
  const te = ML.rows.filter(x => x.test);
  let e = 0;
  for (const x of te) e += Math.abs(knn(x, m.k, tr) - x.occ);
  const mae = e / te.length;
  const pred = [];
  const truth = [];
  for (let h = 7; h <= 22; h++) {
    pred.push([h, knn({ dow: m.dow, h, rain: m.rain, exam: m.exam }, m.k)]);
    truth.push([h, synthMean(m.dow, h, m.rain, m.exam)]);
  }
  chart($('#ch-ml'), {
    x: [7, 22],
    y: [0, 1],
    series: [
      { pts: truth, c: 'var(--mute)', dash: 1 },
      { pts: pred, c: 'var(--blue)', w: 2.5, area: 1 },
    ],
    xt: [8, 11, 14, 17, 20],
    xf: h => pad(h) + ':00',
    yt: [0, 0.5, 1],
    yf: pct,
    legend: [
      [t('ml_pred'), 'var(--blue)'],
      [t('ml_true'), 'var(--mute)'],
    ],
  });
  $('#aiMl').innerHTML = `<div class="stats">${aiStat(t('ml_train'), tr.length)}${aiStat(t('ml_test'), te.length)}
    ${aiStat('MAE', pct(mae))}${aiStat(t('ml_base'), pct(ML.base))}</div>`;
}
function aiNn() {
  const s = $('#aiNnStat');
  if (!s) return;
  aiNnButtons();
  const params = (NI * NH + NH + NH * NO + NO).toLocaleString();
  const waiting = NN.training && !NN.acc.length;     // no epoch finished yet: nothing to show but a placeholder
  s.setAttribute('aria-busy', String(NN.training));
  s.innerHTML = waiting
    ? skeletonHTML(t('nn_training', { e: NN.ep, n: NN.EP }), ['', 'short'])
    : `<div class="stats">${aiStat(t('nn_arch'), `${NI} → ${NH} → ${NO}`)}${aiStat(t('nn_params'), params)}
    ${aiStat(t('nn_samples'), NN.n || '…')}${aiStat(t('nn_epoch'), NN.ep + '/' + NN.EP)}
    ${aiStat(t('nn_val'), NN.acc.length ? pct(NN.val) : '…')}</div>`;
  const mxL = Math.max(...NN.loss, 1);
  chart($('#ch-nn'), {
    x: [1, NN.EP],
    y: [0, 1],
    series: [
      { pts: NN.loss.map((v, i) => [i + 1, v / mxL]), c: 'var(--occ)' },
      { pts: NN.acc.map((v, i) => [i + 1, v]), c: 'var(--free)', w: 2.5 },
    ],
    xt: [1, 4, 7, 10, 14],
    xf: x => x,
    yt: [0, 0.5, 1],
    yf: pct,
    legend: [
      [t('nn_loss'), 'var(--occ)'],
      [t('nn_acc'), 'var(--free)'],
    ],
  });
}
function aiNnTest() {
  if (!NN.ready) return;
  const r = Math.random;
  const ch = CH[(r() * NO) | 0];
  const f = FONTS[(r() * FONTS.length) | 0];
  const v = charVec(ch, f, r);
  const c = classify(v);
  const alternatives = c.alt.map(([a, p]) => a + ' ' + pct(p)).join(', ');
  $('#aiNn').innerHTML = `<div class="nnin"><canvas width="16" height="16" id="nnTestCv"></canvas><div>
    <p style="margin:0">${t('nn_true')}: <b>${ch}</b> · ${t('nn_pred')}: <b>${c.ch}</b> (${pct(c.p)})</p>
    <p class="note" style="margin:4px 0 0">${t('nn_alt')}: ${alternatives}</p></div></div>`;
  drawVec($('#nnTestCv'), v);
}
function aiNlp() {
  const el = $('#aiNlp');
  if (!el) return;
  const cl = nbClassify(AIS.nlp);
  const e = entities(AIS.nlp);
  el.innerHTML = nlpDbgHTML({ cl, e, intent: cl.ranked[0][0] });
}

/* ================= CLICKS AND INPUTS (admin only: gated in js/app.js) ================= */

/* Clicking a bay on the search map makes it the destination (same as choosing it in the "to" list). */
function aiPickSpot(id) {
  if (!Access.canView(ROLE, 'ai') || !SP[id]) return;      // the lab is admin-only: checked here too
  AIS.to = id;
  const list = $('#v-ai select[data-ai="to"]');
  if (list) {
    list.value = id;
    refreshDropdown(list);                                  // the styled list does not notice `.value`
  }
  aiSearch();
}

/* Clicks on the lab's bays and on the neural-network panel. Returns true when handled. */
function aiClick(btn) {
  const d = btn.dataset;
  if (d.aispot) aiPickSpot(d.aispot);
  else if (d.nntest != null) aiNnTest();
  else if (d.nntrain != null) nnTrain(() => { aiNn(); nnStatus(); });
  else return false;
  return true;
}

/* A slider, box or field in the lab changes one parameter; only that method is recomputed. */
function onAiInput(e) {
  const key = e.target.dataset.ai;
  if (!key) return;
  const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (key === 'from' || key === 'to') {
    AIS[key] = value;
    aiSearch();
  } else if (key === 'nlp') {
    AIS.nlp = value;
    aiNlp();
  } else {
    const [group, field] = key.split('.');
    AIS[group][field] = e.target.type === 'range' || field === 'dow' ? +value : value;
    if (group === 'kb') {
      $('#kbOccV').textContent = pct(AIS.kb.occ);
      $('#kbConfV').textContent = pct(AIS.kb.conf);
      aiKb();
    }
    if (group === 'bn') aiBn();
    if (group === 'ml') {
      $('#mlKV').textContent = AIS.ml.k;
      aiMl();
    }
  }
}

function bindAiLab() {
  $('#v-ai').addEventListener('input', onAiInput);
}
