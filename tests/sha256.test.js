'use strict';
/* The browser has no sync hashing API we can rely on on file:// pages, so js/auth/sha256.js
   carries its own SHA-256. These tests prove it matches Node's reference implementation. */
const test = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const { sha256Hex, hashPassword } = require('../js/auth/sha256.js');

const reference = s => nodeCrypto.createHash('sha256').update(s, 'utf8').digest('hex');

test('matches known SHA-256 vectors', () => {
  assert.equal(sha256Hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
test('matches Node for lengths around the 64-byte block boundaries', () => {
  for (const n of [1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 1000])
    assert.equal(sha256Hex('x'.repeat(n)), reference('x'.repeat(n)), 'length ' + n);
});
test('hashes non-ASCII text (Georgian, emoji) as UTF-8', () => {
  for (const s of ['პაროლი', 'ñandú', 'p@ss🔒word'])
    assert.equal(sha256Hex(s), reference(s), s);
});
test('hashPassword is deterministic, salted and sensitive to every input', () => {
  const h = hashPassword('secret', 'salt1');
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, hashPassword('secret', 'salt1'));
  assert.notEqual(h, hashPassword('secret', 'salt2'));
  assert.notEqual(h, hashPassword('Secret', 'salt1'));
  assert.notEqual(h, hashPassword('secret', 'salt1', 5));
});
