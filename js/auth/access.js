/* Role-based access rules: which screens and actions each role may use, and whose data they may see.
   Everything here is a pure function (no DOM), so it is unit-tested in Node.

   The principle: a normal person sees the map (free / reserved / occupied) and their OWN bookings and
   cars, nothing more. Administrators see and manage everything. The UI hides things, but the checks
   that matter run here, before the action happens. */
(function (root) {
  'use strict';

  const ROLES = Object.freeze(['user', 'admin']);

  /* ---------- screens ---------- */

  /* Screens every signed-in person may open. (The assistant is not a screen: it is a floating panel
     available to everyone, opened from the button at the bottom right.) */
  const PUBLIC_VIEWS = Object.freeze(['dashboard', 'lot', 'reservations', 'messages']);

  /* Screens only an administrator may open: the control room, money, the gate console, the AI internals,
     administration. (The messages screen is public: a driver sees their own conversation, staff see all.) */
  const ADMIN_VIEWS = Object.freeze(['ops', 'admin', 'tariffs', 'gate', 'ai']);

  /* ---------- actions ---------- */

  /* Things only an administrator may do. */
  const ADMIN_ACTIONS = Object.freeze([
    'tariff',      // change bands, multipliers, grace period
    'clock',       // move the simulated clock
    'simulate',    // run simulated traffic
    'conditions',  // set weather / exam day
    'optimize',    // re-arrange everyone's bookings
    'gate',        // register entries/exits, read plates, take payment
    'respond',     // answer drivers, ask a driver to move, release a booking early
    'reset',       // wipe and regenerate the demo data
  ]);

  /* Which controls on the page stand for an admin action: by element id, or by data-attribute name.
     The click handler asks adminActionFor() before running anything, so hiding a button is never the
     only defence. A new admin-only control must be listed here (a test checks the table). */
  const ADMIN_CONTROLS = Object.freeze({
    optimize: { ids: ['optBtn'],                                   data: ['runopt'] },
    gate:     { ids: ['inBtn', 'outBtn', 'readBtn', 'genPlate'],   data: ['confirm', 'pay', 'dopay', 'togateexit', 'checkin'] },
    respond:  { ids: [],                                           data: ['askmove', 'release', 'quickreply', 'openthread'] },
    clock:    { ids: ['simChip'],                                  data: ['clock', 'clockreal', 'clockgo'] },
    simulate: { ids: ['simBtn'],                                   data: [] },
    reset:    { ids: ['resetBtn'],                                 data: ['doreset'] },
    tariff:   { ids: ['addBand'],                                  data: ['delband'] },
  });

  const isRole = role => ROLES.includes(role);
  const isAdmin = role => role === 'admin';

  /* May `role` open `view`? Unknown roles and unknown screens are always refused. */
  function canView(role, view) {
    if (!isRole(role) || typeof view !== 'string') return false;
    if (!PUBLIC_VIEWS.includes(view) && !ADMIN_VIEWS.includes(view)) return false;
    return isAdmin(role) || !ADMIN_VIEWS.includes(view);
  }

  /* May `role` perform `action`? Only known actions are ever allowed. */
  const canDo = (role, action) => isAdmin(role) && ADMIN_ACTIONS.includes(action);

  /* The admin action a clicked control stands for, or null for an ordinary control.
     `control` is { id, data } where data holds the element's data-* attributes (any value counts). */
  function adminActionFor(control) {
    if (!control) return null;
    const data = control.data || {};
    for (const [action, { ids, data: names }] of Object.entries(ADMIN_CONTROLS)) {
      if (ids.includes(control.id) || names.some(name => data[name] !== undefined)) return action;
    }
    return null;
  }

  /* The screens `role` may open, in the order given. */
  const viewsFor = (role, allViews) => allViews.filter(v => canView(role, v));

  /* ---------- whose data ---------- */
  /* A "person" is { email, plates: [...] } (see directory.js). */

  const platesOf = person => (person && Array.isArray(person.plates) ? person.plates : []);

  /* A booking is yours if it is for one of your registered cars, or you made it yourself. */
  function ownsReservation(person, res) {
    if (!person || !res) return false;
    if (typeof person.email === 'string' && res.owner === person.email) return true;
    return platesOf(person).includes(res.plate);
  }

  /* The bookings `role` may see: all for admins, only your own for a user, none otherwise. */
  function visibleReservations(role, person, list) {
    if (isAdmin(role)) return list.slice();
    if (role === 'user' && person) return list.filter(r => ownsReservation(person, r));
    return [];
  }

  /* Users may cancel only their own bookings; admins any. */
  const canCancel = (role, person, res) => isAdmin(role) || (role === 'user' && ownsReservation(person, res));

  /* A person may book any car except one registered to somebody else in the directory.
     (Guests' cars that belong to nobody are fine.) */
  function canBookPlate(person, plate, directory) {
    if (!person) return false;
    const owner = directory.find(u => platesOf(u).includes(plate));
    return !owner || owner.email === person.email;
  }

  /* Changing a booking (cancel, extend) is allowed on the same terms: your own, or any for an admin. */
  const canChange = canCancel;

  /* The messages `role` may read: all for staff, only the driver's own thread for a user (a thread is named by
     the driver's e-mail), none otherwise. */
  function visibleMessages(role, person, list) {
    if (isAdmin(role)) return list.slice();
    if (role === 'user' && person && typeof person.email === 'string') return list.filter(m => m.thread === person.email);
    return [];
  }

  /* "Where is my car?": users may look up only their own cars; admins any. */
  const canLocateCar = (role, person, plate) => isAdmin(role) || (role === 'user' && platesOf(person).includes(plate));

  const api = {
    ROLES, PUBLIC_VIEWS, ADMIN_VIEWS, ADMIN_ACTIONS,
    canView, canDo, viewsFor, adminActionFor,
    ownsReservation, visibleReservations, canCancel, canChange, visibleMessages, canBookPlate, canLocateCar,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Access = api;
})(typeof window !== 'undefined' ? window : globalThis);
