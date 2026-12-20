#!/usr/bin/env node
/* Make a seeder entry for an admin: node tools/hash-password.js <username> "<Full Name>" "<password>"
   Paste the printed object into ADMINS in js/auth/admin-seed.js. */
'use strict';
const crypto = require('node:crypto');
const { hashPassword } = require('../js/auth/sha256.js');

const SALT_BYTES = 8;

/* One line for ADMINS. JSON.stringify quotes the strings, so a name such as D'Arcy cannot break the file. */
function adminEntry(username, name, password) {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const entry = { username: username.toLowerCase(), name, salt, hash: hashPassword(password, salt) };
  return `${JSON.stringify(entry)},`;
}

if (require.main === module) {
  const [username, name, password] = process.argv.slice(2);
  if (!username || !name || !password) {
    console.error('Usage: node tools/hash-password.js <username> "<Full Name>" "<password>"');
    process.exit(1);
  }
  console.log(adminEntry(username, name, password));
}

module.exports = { adminEntry };
