/* App state: the demo cars, saving to localStorage, the activity log and the live status of every bay.
   `S` (declared in utils.js) is the one object everything reads; it is plain JSON so it can be saved. */

/* ================= CONSTANTS ================= */

const KEY           = 'cuParking.v2';   // storage key; bump the version when the saved shape changes
const STATE_VERSION = 2;
const MAX_EVENTS    = 80;               // the activity log keeps only the newest events

/* The demo cars: [plate, owner, role, disability permit?, electric?]. Registered cars, so the gate knows them. */
const VEH = [
  ['GG-104-ST', 'Nino Beridze', 'student'],
  ['LK-552-MM', 'Giorgi Kapanadze', 'staff'],
  ['VV-777-IP', 'Visiting delegation', 'vip'],
  ['EV-220-EC', 'Ana Lomidze', 'staff', 0, 1],
  ['DP-318-AA', 'Levan Gelashvili', 'student', 1],
  ['ZX-901-QA', 'Mariam Tsiklauri', 'student'],
  ['KT-640-BR', 'Dato Maisuradze', 'guest'],
  ['RS-273-NL', 'Tamar Japaridze', 'staff'],
  ['SA-415-BA', 'Saba Abashidze', 'student'],
  ['MN-860-TT', 'Elene Chikovani', 'student'],
  ['WW-350-PL', 'Irakli Natsvlishvili', 'vip'],
  ['TK-208-EV', 'Keti Dolidze', 'student', 0, 1],
];
function baseState() {
  return {
    v: STATE_VERSION,
    lang: (navigator.language || '').toLowerCase().startsWith('ka') ? 'ka' : 'en',
    theme: null,
    offset: 0,
    weather: 'sunny',
    exam: false,
    veh: {},
    res: [],
    ses: [],
    ev: [],
    seq: 1,
    tariff: {
      bands: [
        { f: 0, t: 8, r: 0.5 },
        { f: 8, t: 13, r: 3 },
        { f: 13, t: 18, r: 2 },
        { f: 18, t: 24, r: 1 },
      ],
      mult: { student: 0.5, staff: 0, guest: 1, vip: 1.5 },
      free: 15,
    },
    chat: [],
    pend: null,
    opt: null,
  };
}

/* ================= SAVING AND LOADING ================= */

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) {
    // Storage full or blocked: the app keeps working from memory, it just will not survive a reload.
  }
}

/* Is `saved` a state this version can run? A damaged or old save must never crash the app,
   so every part the code indexes into is checked, and anything else starts a fresh demo day. */
function isUsableState(saved) {
  return (
    !!saved &&
    saved.v === STATE_VERSION &&
    ['res', 'ses', 'ev', 'chat'].every(key => Array.isArray(saved[key])) &&
    !!saved.veh && typeof saved.veh === 'object' &&
    !!saved.tariff && Array.isArray(saved.tariff.bands) && !!saved.tariff.mult
  );
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (!isUsableState(saved)) return null;
    /* The simulated clock is a demo tool, not saved data: a saved offset made everyone (users too) see a
       wrong time after a reload with nothing on screen to explain it. Every start is real time. */
    saved.offset = 0;
    return saved;
  } catch (e) {
    return null;   // unreadable JSON or blocked storage
  }
}

/* ================= ACTIVITY LOG ================= */

/* Newest first. `at` lets the seeder and the no-show check stamp an event with the time it really happened. */
function logEv(k, p, at) {
  S.ev.unshift({ t: at ?? now(), k, p });
  S.ev.sort((a, b) => b.t - a.t);
  if (S.ev.length > MAX_EVENTS) S.ev.length = MAX_EVENTS;
}

/* ================= BAY STATUS ================= */

const activeSes = plate => S.ses.find(s => s.plate === plate && !s.exit);

/* Status of one bay at time `at` (default: now): { st: 'o' | 'r' | 'f', s?: stay, r?: booking }.
   Now is the live picture; a later time uses bookings and expected departures (rules in schedule.js). */
const spotStatus = (id, at) => Schedule.statusAt(id, at || now(), now(), S.res, S.ses);

const occupiedCount = () => S.ses.filter(s => !s.exit).length;
const occNow = () => occupiedCount() / SPOTS.length;
const roleOf = plate => S.veh[plate]?.role || 'guest';
