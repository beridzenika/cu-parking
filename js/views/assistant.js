/* The chat assistant: a floating button at the bottom right opens a chat panel on every screen.
   The text is understood by js/ai/nlp.js (intent + entities); each intent has an action in ACT below.
   Replies come from the signed-in person's own point of view: a user can only ask about their own cars and
   bookings (rules in js/auth/access.js). Admins also get "how the message was understood" under the chat. */

/* ================= THE PANEL ================= */

const assistantOpen = () => !$('#assistantPanel').hidden;

/* Open or close the panel. Opening focuses the message box; closing returns focus to the button. */
function setAssistant(open) {
  $('#assistantPanel').hidden = !open;
  const fab = $('#assistantFab');
  fab.setAttribute('aria-expanded', String(open));
  fab.classList.toggle('open', open);
  if (open) {
    renderChat();
    $('#chatIn').focus();
  } else if (document.activeElement && $('#assistantPanel').contains(document.activeElement)) {
    fab.focus();
  }
}

function renderChat() {
  if (!S.chat.length) S.chat.push({ w: 'b', h: t('bot_hello') });
  const html = S.chat
    .map(m => `<div class="msg ${m.w}">${m.w === 'u' ? esc(m.x) : m.h}</div>`)
    .join('');
  const box = $('#msgs');
  // The panel is redrawn with every screen refresh: touch the messages (and jump to the newest) only when they changed.
  if (box.dataset.html !== html) {
    box.innerHTML = html;
    box.dataset.html = html;
    box.scrollTop = box.scrollHeight;
  }
  $('#chips').innerHTML = (L[S.lang].chips || L.en.chips)
    .map(c => `<button type="button" data-chip="${esc(c)}">${esc(c)}</button>`)
    .join('');
  $('#nlpDbg').innerHTML = nlpDbgHTML(LASTNLP);
}
/* Words as little chips (escaped: they come from what the person typed). */
const tokens = words => words.map(x => `<span>${esc(x)}</span>`).join('') || '—';

function nlpDbgHTML(n) {
  if (!n) return `<p class="note">${t('nlp_empty')}</p>`;
  const e = n.e;
  const ents = [
    e.plate && [t('plate'), `<span class="plate">${esc(e.plate)}</span>`],
    e.day != null && [t('date'), e.day ? t('tomorrow') : t('today')],
    e.time && [t('time'), pad(e.time.h) + ':' + pad(e.time.m)],
    e.dur && [t('hours'), e.dur],
    e.type && [t('type'), typeLab(e.type)],
    [t('lang'), e.lang === 'ka' ? 'ქართული' : 'English'],
  ].filter(Boolean);
  return `<div><h3>1 · ${t('nlp_tokens')}</h3><div class="toks">${tokens(n.cl.toks)}</div></div>
 <div><h3>2 · ${t('nlp_stems')}</h3><div class="toks">${tokens(n.cl.stems)}</div>
 <p class="note">${t('nlp_feats', { n: n.cl.nf, k: n.cl.known })}</p></div>
 <div><h3>3 · ${t('nlp_intent')}</h3><div class="bars">${n.cl.ranked
   .slice(0, 4)
   .map(
     ([c, p]) =>
       `<div><span>${t('in_' + c)}</span><div class="pbar"><i style="width:${p * 100}%;background:var(--blue)"></i></div><b class="num">${pct(p)}</b></div>`,
   )
   .join('')}</div></div>
 <div><h3>4 · ${t('nlp_ents')}</h3><dl class="kv" style="margin:0">${ents.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
 <div><h3>5 · ${t('nlp_action')}</h3><p style="margin:0"><b>${t('in_' + n.intent)}</b>${S.pend ? ' · ' + t('nlp_wait') : ''}</p></div>`;
}
/* A normal user's own plate is assumed when they do not name one. */
const defaultPlate = e => {
  if (!e.plate && ROLE === 'user' && ME.plates.length === 1) e.plate = ME.plates[0];
};
/* A button in a chat answer that opens the messages screen. */
const openMessagesButton = l =>
  ` <button class="btn sm" type="button" data-gomessages>${tl(l, 'open_messages')}</button>`;

const ACT = {
  avail(e, l) {
    const tm = now();
    const fr = SPOTS.filter(s => spotStatus(s.id, tm).st === 'f');
    const by = ty => fr.filter(s => s.type === ty).length;
    const ty = e.type || 'reg';
    const best = fr.filter(s => s.type === ty).sort((a, b) => WALK[a.id] - WALK[b.id])[0];
    let h = tl(l, 'bot_avail', {
      n: fr.length,
      t: SPOTS.length,
      reg: by('reg'),
      vip: by('vip'),
      ev: by('ev'),
      dis: by('dis'),
    });
    if (best) {
      ROUTE = routeTo(best.id);
      h += ' ' + tl(l, 'bot_nearest', { s: best.id, ty: tl(l, 'ty_' + ty), n: ROUTE.len - 1 });
    } else h += ' ' + tl(l, 'bot_none_type', { ty: tl(l, 'ty_' + ty) });
    return h;
  },
  reserve(e, l) {
    defaultPlate(e);
    if (!e.plate) {
      S.pend = { intent: 'reserve', e, lang: l };
      return tl(l, 'bot_ask_plate');
    }
    if (ROLE === 'user' && !Access.canBookPlate(ME, e.plate, DIRECTORY)) {
      S.pend = null;
      return tl(l, 'bot_plate_taken');
    }
    const v = S.veh[e.plate];
    const tm = now();
    const hh = e.time ? e.time.h : new Date(tm + HOUR).getHours();
    const mm = e.time ? e.time.m : 0;
    let day = e.day;
    if (day == null)
      day = hh * 60 + mm < new Date(tm).getHours() * 60 + new Date(tm).getMinutes() ? 1 : 0;
    const start = dayStart(tm) + day * DAY + hh * HOUR + mm * MIN;
    if (start < Booking.earliestStart(tm)) return tl(l, 'bot_past');
    const role = ROLE === 'user' ? ME.role : v?.role || 'guest';
    // Asking for "an accessible spot" in chat grants nothing to a user: needs come from the car's record.
    // An administrator may state one.
    const stated = e.type === 'ev' || e.type === 'dis' ? e.type : null;
    const needs = ROLE === 'user' || !stated ? Booking.needsFor(v) : stated;
    // Nothing is booked from chat alone: the same confirmation dialog opens with the details filled in.
    S.pend = null;
    openBooking({
      base: {
        plate: e.plate,
        name: v?.name || '',
        role,
        owner: ROLE === 'user' ? ME.email : undefined,
        needs,
      },
      start,
      hours: e.dur || 2,
      startKey: 'custom',
    });
    let h = tl(l, 'bk_chat_review');
    if (e.type === 'vip' && role !== 'vip') h += ' ' + tl(l, 'bot_vip_no');
    return h;
  },
  tariff(e, l) {
    const tm = now();
    const role = ROLE === 'user' ? ME.role : e.plate ? roleOf(e.plate) : 'guest';
    if (e.dur) {
      const f = calcFee(tm, tm + e.dur * HOUR, role);
      return tl(l, 'bot_tariff_calc', { d: e.dur, r: tl(l, 'role_' + role), f: gel(f.total) });
    }
    return tl(l, 'bot_tariff', {
      r: gel(rateAt(tm)),
      b: S.tariff.bands.map(b => `${pad(b.f)}–${pad(b.t)}: ${b.r} ₾`).join(' · '),
      m: S.tariff.free,
    });
  },
  forecast(e, l) {
    const tm = now();
    if (e.time) {
      let day = e.day ?? (e.time.h < new Date(tm).getHours() ? 1 : 0);
      const ms = dayStart(tm) + day * DAY + e.time.h * HOUR;
      const c = conditionsAt(ms);
      const v = knn({ dow: new Date(ms).getDay(), h: e.time.h, rain: isRainy(c), exam: !!c.exam });
      return tl(l, 'bot_fc_at', {
        w: when(ms, l),
        p: pct(v),
        f: Math.round((1 - v) * SPOTS.length),
      });
    }
    const ms = e.day ? tm + DAY : tm;
    const { peak, quiet } = forecastExtremes(forecastDay(ms), e.day ? 7 : hourNow());
    return tl(l, 'bot_fc_day', {
      d: dlabel(ms, l),
      pk: pad(peak[0]) + ':00',
      pp: pct(peak[1]),
      q: pad(quiet[0]) + ':00',
      qp: pct(quiet[1]),
    });
  },
  findcar(e, l) {
    defaultPlate(e);
    if (!e.plate) {
      S.pend = { intent: 'findcar', e, lang: l };
      return tl(l, 'bot_ask_plate');
    }
    S.pend = null;
    if (!Access.canLocateCar(ROLE, ME, e.plate)) return tl(l, 'bot_car_denied');
    const s = activeSes(e.plate);
    if (!s) return tl(l, 'bot_car_none', { p: e.plate });
    ROUTE = routeTo(s.spot, DOOR);
    return (
      tl(l, 'bot_car', {
        p: e.plate,
        s: s.spot,
        n: ROUTE.len - 1,
        m: metres(s.spot, roleOf(s.plate)),
        t: hm(s.entry),
      }) +
      ` <button class="btn sm" type="button" data-showroute="${s.spot}">${tl(l, 'show_route')}</button>`
    );
  },
  cancel(e, l) {
    defaultPlate(e);
    if (!e.plate) {
      S.pend = { intent: 'cancel', e, lang: l };
      return tl(l, 'bot_ask_plate');
    }
    S.pend = null;
    const r = S.res
      .filter(x => x.plate === e.plate && x.status === 'booked' && Access.canCancel(ROLE, ME, x))
      .sort((a, b) => a.start - b.start)[0];
    if (!r) return tl(l, 'bot_cancel_none', { p: e.plate });
    cancelReservation(r.id);
    return tl(l, 'bot_cancel', { p: r.plate, w: when(r.start, l), s: r.spot });
  },
  /* "Talk to staff": the person's own words go to the administrators' inbox (a call centre by message). */
  staff(e, l) {
    if (ROLE === 'admin') return tl(l, 'bot_staff_admin') + openMessagesButton(l);
    defaultPlate(e);
    const sent = driverSays(ME, e.text, e.plate || ME.plates[0] || null);
    if (!sent.ok) return tl(l, 'bot_staff_' + (sent.reason === 'too_many' ? 'wait' : 'bad'));
    return tl(l, 'bot_staff_sent') + openMessagesButton(l);
  },
  /* "I am late": hold the booking a little longer, once, and tell staff. */
  late(e, l) {
    if (ROLE === 'admin') return tl(l, 'bot_staff_admin') + openMessagesButton(l);
    defaultPlate(e);
    const out = reportLate(ME, e.plate || ME.plates[0]);
    return out.ok ? tl(l, 'bot_late_ok', { t: hm(out.until) }) : tl(l, 'late_err_' + out.reason);
  },
  help(e, l) {
    return tl(l, 'bot_help');
  },
};
function chatHandle(text) {
  const e = entities(text);
  const cl = nbClassify(text);
  let intent = cl.ranked[0][0];
  const conf = cl.ranked[0][1];
  const plateOnly =
    e.plate &&
    text.replace(/[A-Za-z]{2}[-\s]?\d{3}[-\s]?[A-Za-z]{2}/, '').replace(/[^\p{L}]/gu, '').length <
      4;
  if (
    !KA.test(text) &&
    !/[a-z]{3,}/i.test(text.replace(/[A-Za-z]{2}[-\s]?\d{3}[-\s]?[A-Za-z]{2}/, ''))
  )
    e.lang = S.pend?.lang || S.lang;
  if (S.pend && e.plate && (plateOnly || conf < 0.6)) {
    intent = S.pend.intent;
    for (const k in S.pend.e) if (e[k] == null && k !== 'lang') e[k] = S.pend.e[k];
    e.lang = S.pend.lang;
  } else if (!cl.known || conf < 0.35) intent = 'unknown';
  if (S.pend && intent !== S.pend.intent) S.pend = null;
  e.text = text;   // the staff intent forwards what the person actually wrote
  const reply = ACT[intent] ? ACT[intent](e, e.lang) : tl(e.lang, 'bot_unknown');
  LASTNLP = { text, cl, e, intent };
  return reply;
}

/* ================= CLICKS AND INPUTS ================= */

const MAX_CHAT_MESSAGES = 40;   // older messages are dropped so the saved state stays small

function sendChat(text) {
  S.chat.push({ w: 'u', x: text });
  S.chat.push({ w: 'b', h: chatHandle(text) });
  if (S.chat.length > MAX_CHAT_MESSAGES) S.chat.splice(0, S.chat.length - MAX_CHAT_MESSAGES);
  render();
}

/* Clicks on the floating button, the panel's close button and the suggestion chips. Returns true when handled. */
function chatClick(btn) {
  if (btn.id === 'assistantFab') setAssistant(!assistantOpen());
  else if (btn.dataset.assistantclose != null) setAssistant(false);
  else if (btn.dataset.chip) sendChat(btn.dataset.chip);
  else if (btn.dataset.gomessages != null) { setAssistant(false); location.hash = 'messages'; }
  else return false;
  return true;
}

function bindChat() {
  $('#chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const text = $('#chatIn').value.trim();
    if (!text) return;
    sendChat(text);
    $('#chatIn').value = '';
  });
}
