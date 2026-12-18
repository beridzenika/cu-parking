/* Seeder for administrator sign-in. Only salted hashes are stored here, never the passwords.
   The prototype's admin password is written in the README. Add admins with:
     node tools/hash-password.js <username> "<Full Name>" "<password>"
   A real deployment replaces this with the university's identity system. */
(function (root) {
  'use strict';
  const ADMINS = Object.freeze([
    { username: 'admin', name: 'System Administrator', salt: 'f47a833ca9cfe4e3', hash: '25faa76401806fdc1eb3663ef387ea04ec193491e1c9e54a655989ca2d28b4ac' },
  ].map(a => Object.freeze(a)));
  if (typeof module !== 'undefined' && module.exports) module.exports = { ADMINS };
  else root.ADMINS = ADMINS;
})(typeof window !== 'undefined' ? window : globalThis);
