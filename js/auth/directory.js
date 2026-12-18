/* Seeder for sign-in: the users (students and staff) allowed to log in with the plates of their own cars, and the fixed one-time code.
   Prototype only: no email is sent, every login code is SEED_CODE. A real deployment replaces this
   file with the university's identity system and a server that mails a random code. */
(function (root) {
  'use strict';
  const DIRECTORY = Object.freeze([
    { email: 'nino.beridze@cu.edu.ge',     name: 'Nino Beridze',     role: 'student', plates: ['GG-104-ST'] },
    { email: 'levan.gelashvili@cu.edu.ge', name: 'Levan Gelashvili', role: 'student', plates: ['DP-318-AA'] },
    { email: 'mariam.tsiklauri@cu.edu.ge', name: 'Mariam Tsiklauri', role: 'student', plates: ['ZX-901-QA'] },
    { email: 'giorgi.kapanadze@cu.edu.ge', name: 'Giorgi Kapanadze', role: 'staff',   plates: ['LK-552-MM'] },
    { email: 'ana.lomidze@cu.edu.ge',      name: 'Ana Lomidze',      role: 'staff',   plates: ['EV-220-EC'] },
  ].map(u => Object.freeze(u)));
  const SEED_CODE = '1111';
  if (typeof module !== 'undefined' && module.exports) module.exports = { DIRECTORY, SEED_CODE };
  else { root.DIRECTORY = DIRECTORY; root.SEED_CODE = SEED_CODE; }
})(typeof window !== 'undefined' ? window : globalThis);
