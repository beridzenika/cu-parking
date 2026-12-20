/* Contact and care: everything that keeps a driver and staff in touch about a booking or a stay.
   - automatic reminders (time is nearly up / over, the bay is being held, the booking was released);
   - staff asking a driver to move, releasing a booking early;
   - a driver telling staff they are late (a little extra hold time, once) or extending a stay;
   - cancelling a booking.
   No DOM here: the screens call these and show the result. Who may call which is decided in js/auth/access.js
   and checked by the screens; the checks that protect the data (status, overlap, length) are done here. */

/* ================= RULES ================= */

const ENDING_WARNING   = Board.ENDING_SOON;          // warn a driver this long before their time ends
const EXTEND_CHOICES   = Object.freeze([30, 60, 120]);   // minutes a stay may be extended by
const NOT_REGISTERED   = 'plate:';                   // thread prefix for a car no directory person owns

/* ================= THREADS ================= */

/* Whose conversation a car belongs to: its owner's e-mail from the directory, else a thread named after the plate
   (only staff can read that one). */
function threadOfPlate(plate) {
  const owner = DIRECTORY.find(person => (person.plates || []).includes(plate));
  return owner ? owner.email : NOT_REGISTERED + plate;
}

/* Post a message into the app's list (S.msgs). Returns Messages.add()'s result. */
function postMessage(fields) {
  S.msgs = S.msgs || [];
  const out = Messages.add(S.msgs, S.seq, { at: now(), ...fields });
  if (out.ok) S.seq++;
  return out;
}

/* One automatic message to the owner of `plate`. */
const remind = (plate, kind, key, p = {}) =>
  postMessage({ thread: threadOfPlate(plate), from: 'system', kind, key, p, plate });

/* ================= AUTOMATIC REMINDERS (run from tick) ================= */

/* Each reminder is sent once per booking: a flag on the booking remembers it. Flags are not cleared when the
   simulated clock moves back, so going back and forth never sends the same warning twice. */
function remindDrivers(tm) {
  for (const r of S.res) {
    if (r.status === 'arrived') remindStay(r, tm);
    else if (r.status === 'booked') remindWaiting(r, tm);
    else if (r.status === 'noshow' && r.auto) remindReleased(r);
  }
}

function remindStay(r, tm) {
  if (!S.ses.some(s => !s.exit && s.plate === r.plate)) return;
  const left = r.end - tm;
  /* Overdue means strictly past the end, like Board.insideState and Schedule.overstayers. */
  if (left < 0 && !r.warnOver) {
    r.warnOver = true;
    remind(r.plate, 'overdue', 'msg_overdue', { spot: r.spot, t: hm(r.end) });
    logEv('over', { plate: r.plate, spot: r.spot });
  } else if (left >= 0 && left <= ENDING_WARNING && !r.warnEnding) {
    r.warnEnding = true;
    remind(r.plate, 'ending', 'msg_ending', { spot: r.spot, t: hm(r.end) });
  }
}

function remindWaiting(r, tm) {
  if (r.start > tm || r.warnWaiting || r.end <= tm) return;
  r.warnWaiting = true;
  remind(r.plate, 'waiting', 'msg_waiting', { spot: r.spot, until: hm(r.start + holdMin(r) * MIN) });
}

function remindReleased(r) {
  if (r.warnReleased) return;
  r.warnReleased = true;
  remind(r.plate, 'released', 'msg_released', { spot: r.spot, start: hm(r.start) });
}

/* ================= STAFF ACTIONS ================= */

/* Ask the driver of a parked car to come and move it (their time is up, or the bay is needed). */
function askToMove(plate0) {
  const plate = normPlate(plate0);
  if (!plate) return { ok: false, reason: 'bad_plate' };
  const stay = activeSes(plate);
  if (!stay) return { ok: false, reason: 'not_inside' };
  stay.asked = now();
  logEv('ask', { plate, spot: stay.spot });
  return postMessage({
    thread: threadOfPlate(plate), from: 'admin', kind: 'move', key: 'msg_move_ask', p: { spot: stay.spot }, plate,
  });
}

/* Staff write to a driver (free text, or a prepared sentence by `key`). */
function staffReply(thread, content) {
  const prepared = content && content.key ? { key: content.key, p: content.p || {} } : { text: content };
  return postMessage({ thread, from: 'admin', kind: 'reply', ...prepared });
}

/* Free a booking whose start has passed without waiting for the hold time to end (the driver called to say
   they are not coming, or the bay is needed). A manual release is final: the clock moving back does not undo it. */
function releaseBooking(id) {
  const r = S.res.find(x => x.id === id);
  if (!r) return { ok: false, reason: 'not_found' };
  if (r.status !== 'booked') return { ok: false, reason: 'status' };
  if (r.start > now()) return { ok: false, reason: 'not_due' };
  r.status = 'noshow';
  r.warnReleased = true;   // the driver is told below, so the automatic message must not repeat it
  logEv('release', { plate: r.plate, spot: r.spot });
  remind(r.plate, 'released', 'msg_released', { spot: r.spot, start: hm(r.start) });
  return { ok: true, res: r };
}

/* ================= DRIVER ACTIONS ================= */

/* A driver writes to staff. `person` is { email, plates }; `plate` is the car the message is about (optional). */
function driverSays(person, text, plate = null) {
  if (!person || typeof person.email !== 'string') return { ok: false, reason: 'bad_thread' };
  return postMessage({ thread: person.email, from: 'user', kind: 'help', text, plate });
}

/* "I am running late": the booking is held a little longer (once), and staff are told. */
function reportLate(person, plate0) {
  const plate = normPlate(plate0);
  if (!person || !plate || !(person.plates || []).includes(plate)) return { ok: false, reason: 'not_yours' };
  const live = r => r.plate === plate && r.end > now();
  // A live booking wins over an older released one of the same car: that one is not what the driver is late for.
  const res = S.res.find(r => live(r) && r.status === 'booked') || S.res.find(r => live(r) && r.status === 'noshow');
  if (!res) return { ok: false, reason: 'no_booking' };
  if (res.status === 'noshow') return { ok: false, reason: 'released' };
  if (res.holdExtra) return { ok: false, reason: 'already' };
  res.holdExtra = LATE_EXTRA_MIN;
  res.warnWaiting = false;   // the next "we are holding your bay" message shows the new, longer hold
  const out = postMessage({
    thread: person.email, from: 'user', kind: 'late', key: 'msg_late_user', p: { spot: res.spot, t: hm(res.start) }, plate,
  });
  return out.ok ? { ok: true, until: res.start + holdMin(res) * MIN } : out;
}

/* Stay longer: add 30 / 60 / 120 minutes. An overdue stay is extended from now. The bay and the car must be
   free for the extra time, and the whole booking may not become longer than the longest allowed. */
function extendBooking(id, addMin) {
  const r = S.res.find(x => x.id === id);
  if (!r) return { ok: false, reason: 'not_found' };
  if (r.status !== 'booked' && r.status !== 'arrived') return { ok: false, reason: 'status' };
  if (!EXTEND_CHOICES.includes(addMin)) return { ok: false, reason: 'bad_minutes' };
  const newEnd = Math.max(r.end, now()) + addMin * MIN;
  if (newEnd - r.start > Booking.MAX_STAY) return { ok: false, reason: 'too_long' };
  const problem = Schedule.extensionProblem(r, newEnd, S.res);
  if (problem) return { ok: false, reason: problem };
  r.end = newEnd;
  delete r.warnEnding;
  delete r.warnOver;
  logEv('extend', { plate: r.plate, spot: r.spot, until: hm(newEnd) });
  return { ok: true, res: r };
}

/* ================= CANCELLING ================= */

/* Cancel a booking that has not been used yet. A booking that was used, finished or already cancelled stays as
   it is: it is history (and a car may be parked on it right now). */
function cancelReservation(id) {
  const r = S.res.find(x => x.id === id);
  if (!r) return { ok: false, reason: 'not_found' };
  if (r.status !== 'booked') return { ok: false, reason: 'status' };
  r.status = 'cancelled';
  logEv('cancel', { plate: r.plate, spot: r.spot });
  return { ok: true, res: r };
}
