#!/usr/bin/env node
/* Make a seeder entry for an admin: node tools/hash-password.js <username> "<Full Name>" "<password>"
   Paste the printed object into ADMINS in js/auth/admin-seed.js. */
'use strict';
const crypto = require('node:crypto');
const { hashPassword } = require('../js/auth/sha256.js');

const [username, name, password] = process.argv.slice(2);
if (!username || !name || !password) {
  console.error('Usage: node tools/hash-password.js <username> "<Full Name>" "<password>"');
  process.exit(1);
}
const salt = crypto.randomBytes(8).toString('hex');
console.log(`{ username: '${username.toLowerCase()}', name: '${name}', salt: '${salt}', hash: '${hashPassword(password, salt)}' },`);
