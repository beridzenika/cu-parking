/* View: messages. One screen, two sides of the same conversation. A driver sees their own thread with staff
   (staff replies, reminders such as "your time is up") and can write or say they are late. Staff see a list of
   every conversation, open one, and answer with free text or a prepared sentence. Reading rules are in
   js/auth/access.js (visibleMessages); the list, limits and unread counts are in js/core/messages.js. */

/* The thread staff have open. Drivers have exactly one, so it is not needed for them. */
let MSG_THREAD = null;

const QUICK_REPLIES = ['qr_ok', 'qr_move', 'qr_wait', 'qr_call'];   // prepared staff sentences (translation keys)

/* ================= SMALL PIECES ================= */

const myThread = () => (ROLE === 'user' && ME ? ME.email : MSG_THREAD);
const readerSide = () => (ROLE === 'admin' ? 'admin' : 'user');

/* A person's name for a thread: the directory entry for an e-mail, the car's owner for a plate thread. */
function threadTitle(thread, plate) {
  const person = DIRECTORY.find(u => u.email === thread);
  if (person) return esc(person.name) + (plate ? ' · ' + esc(plate) : '');
  const carPlate = thread.startsWith(NOT_REGISTERED) ? thread.slice(NOT_REGISTERED.length) : plate;
  return esc(carPlate || thread) + (S.veh[carPlate] ? ' · ' + esc(S.veh[carPlate].name) : '');
}

/* What a message says, in the reader's language: prepared sentences by key, written text as typed (escaped). */
const messageText = m => (m.key ? t(m.key, m.p) : esc(m.text));

/* Who wrote it, from the reader's side: "You" for their own, "Staff" / "System" for the others. */
function senderLabel(m) {
  if (m.from === 'system') return t('msg_system');
  const mine = (ROLE === 'admin') === (m.from === 'admin');
  if (mine) return t('msg_you');
  return m.from === 'admin' ? t('msg_staff') : threadTitle(m.thread, m.plate);
}

function bubbleHTML(m) {
  const mine = ROLE === 'admin' ? m.from === 'admin' : m.from === 'user';
  return `<div class="bubble ${mine ? 'mine' : 'theirs'} ${m.from}"><small>${senderLabel(m)} · ${when(m.at)}</small>` +
    `<p>${messageText(m)}</p></div>`;
}

/* ================= STAFF: LIST OF CONVERSATIONS ================= */

function threadsHTML() {
  const list = Messages.threads(S.msgs);
  if (!list.length) return `<p class="note">${t('msg_none_threads')}</p>`;
  return list.map(th => {
    const unread = th.unreadAdmin ? `<b class="badge">${th.unreadAdmin}</b>` : '';
    const preview = th.last.key ? t(th.last.key, th.last.p) : esc(th.last.text);
    return `<button type="button" class="thread ${th.thread === MSG_THREAD ? 'on' : ''}" data-openthread="${esc(th.thread)}">` +
      `<span><b>${threadTitle(th.thread, th.plate)}</b>${unread}</span><small>${preview}</small></button>`;
  }).join('');
}

/* ================= THE VIEW ================= */

RV.messages = () => {
  const admin = ROLE === 'admin';
  const all = Access.visibleMessages(ROLE, ME, S.msgs);
  const threadList = Messages.threads(all);
  if (admin && (!MSG_THREAD || !threadList.some(x => x.thread === MSG_THREAD))) MSG_THREAD = threadList[0]?.thread || null;
  const thread = myThread();
  const open = admin ? !!MSG_THREAD : true;

  $('#msgSub').textContent = t(admin ? 'msg_sub_admin' : 'msg_sub_user');
  $('#msgThreads').innerHTML = admin ? threadsHTML() : '';
  $('#msgWrap').classList.toggle('staff', admin);

  const convo = open ? Messages.inThread(all, thread) : [];
  $('#convoH').innerHTML = admin ? (open ? threadTitle(thread) : t('msg_pick')) : t('msg_staff');
  $('#convoNote').textContent = admin ? '' : t('msg_note_user');
  $('#bubbles').innerHTML = convo.length ? convo.map(bubbleHTML).join('') : `<p class="note">${t('msg_empty')}</p>`;
  $('#bubbles').scrollTop = $('#bubbles').scrollHeight;
  $('#msgForm').hidden = !open;
  $('#msgIn').placeholder = t(admin ? 'msg_ph_admin' : 'msg_ph_user');

  $('#quickRep').innerHTML = admin && open
    ? QUICK_REPLIES.map(k => `<button type="button" class="btn sm" data-quickreply="${k}">${t(k)}</button>`).join('')
    : (!admin ? `<button type="button" class="btn sm" data-imlate>${t('msg_late_btn')}</button>` : '');

  if (open && Messages.markRead(S.msgs, thread, readerSide())) save();   // so other tabs and a reload know
  renderMsgBadge();
};

/* The unread count next to "Messages" in the side navigation (staff: unread driver messages; driver: unread replies). */
function renderMsgBadge() {
  const badge = $('#msgBadge');
  if (!badge || !ROLE) return;
  const n = Messages.unread(Access.visibleMessages(ROLE, ME, S.msgs), readerSide());
  badge.hidden = n === 0 || VIEW === 'messages';
  badge.textContent = n;
}

/* ================= CLICKS AND FORMS ================= */

/* A driver writes to staff; staff write to the open thread. Returns the Messages.add() result. */
function sendFromForm(text) {
  if (ROLE === 'admin') {
    if (!allow('respond')) return { ok: false, reason: 'denied' };
    return MSG_THREAD ? staffReply(MSG_THREAD, text) : { ok: false, reason: 'bad_thread' };
  }
  return driverSays(ME, text, ME.plates[0] || null);
}

function submitMessage(e) {
  e.preventDefault();
  const field = $('#msgIn');
  const out = sendFromForm(field.value);
  $('#msgErr').textContent = out.ok ? '' : t('msg_err_' + out.reason);
  if (!out.ok) return;
  field.value = '';
  render();
}

/* "I am running late": the first car of the driver, the booking is held longer (once). */
function sayImLate() {
  const out = reportLate(ME, ME.plates[0]);
  $('#msgErr').textContent = out.ok ? '' : t('late_err_' + out.reason);
  if (out.ok) toast(t('late_ok', { t: hm(out.until) }));
  render();
}

function messagesClick(btn) {
  const d = btn.dataset;
  if (d.openthread) {
    if (!allow('respond')) return true;
    MSG_THREAD = d.openthread;
    if (VIEW === 'messages') render();
    else location.hash = 'messages';
  } else if (d.quickreply) {
    if (allow('respond') && MSG_THREAD) staffReply(MSG_THREAD, { key: d.quickreply });
    render();
  } else if (d.imlate != null) sayImLate();
  else return false;
  return true;
}

function bindMessages() {
  $('#msgForm').addEventListener('submit', submitMessage);
}
