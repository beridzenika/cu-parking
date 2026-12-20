/* tools/hash-password.js: the line it prints must be valid JS even for awkward names,
   and must never contain the password itself. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { adminEntry } = require('../tools/hash-password.js');
const { hashPassword } = require('../js/auth/sha256.js');

const parse = line => new Function(`return ${line.trim().replace(/,$/, '')}`)();

test('adminEntry: a name with quotes or backslashes still gives a valid object', () => {
  const entry = parse(adminEntry('Ops', `D'Arcy "Dee" \\ O'Neil`, 'pw-123456'));
  assert.equal(entry.username, 'ops');
  assert.equal(entry.name, `D'Arcy "Dee" \\ O'Neil`);
});

test('adminEntry: the hash matches the salt and password, and the password is not printed', () => {
  const line = adminEntry('ops', 'Ops', 'pw-123456');
  const entry = parse(line);
  assert.equal(entry.hash, hashPassword('pw-123456', entry.salt));
  assert.ok(!line.includes('pw-123456'));
});

test('adminEntry: every call uses a fresh salt', () => {
  assert.notEqual(parse(adminEntry('a', 'A', 'x')).salt, parse(adminEntry('a', 'A', 'x')).salt);
});
