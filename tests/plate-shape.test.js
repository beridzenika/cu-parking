/* Tests for the "confident wrong kind of character" rule used by the plate reader (js/ai/neural-net.js).
   That file needs a canvas, so only its pure helper is extracted and run here. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read_ = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = read_('js/ai/neural-net.js');
const utils = read_('js/core/utils.js');
const pick = (re, from = src) => from.match(re)[0];
const ctx = {};
vm.createContext(ctx);
vm.runInContext(
  [
    "const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';",
    pick(/const LOOKALIKES[\s\S]*?\n};\n/, utils),
    pick(/function couldBeKind[\s\S]*?\n}\n/, utils),
    pick(/const areLookalikes.*;/, utils),
    pick(/function settledConfidence[\s\S]*?\n}\n/),
    pick(/const SURE_P.*;/),
    pick(/function confidentViolation[\s\S]*?\n}\n/),
  ].join('\n'),
  ctx
);
vm.runInContext('this.confidentViolation = confidentViolation; this.couldBeKind = couldBeKind; this.settledConfidence = settledConfidence;', ctx);
const read = (text, p) => [...text].map(ch => ({ free: { ch, p } }));

test('a sure reading in the right shape is no violation', () => {
  assert.equal(ctx.confidentViolation(read('AB123CD', 0.99)), false);
});
test('a sure digit where a letter belongs is a violation (1AA6487)', () => {
  assert.equal(ctx.confidentViolation(read('1AA6487', 0.95)), true);
});
test('an unsure wrong-kind reading is left to the position rule (A vs 4)', () => {
  assert.equal(ctx.confidentViolation(read('1AA6487', 0.5)), false);
});

test('a sure clear digit with no letter look-alike is a violation even at 0.84 (the 7 of 1AA6487)', () => {
  assert.equal(ctx.confidentViolation(read('1AA6487', 0.84)), true);
});
test('O read as a sure 0 is no violation: the position rule settles it (QE-010-TO)', () => {
  assert.equal(ctx.confidentViolation(read('0E010T0', 0.99)), false);
});
test('couldBeKind: a character fits a kind when it is that kind or looks like one of it', () => {
  assert.equal(ctx.couldBeKind('A', true), true);      // a letter, wanted a letter
  assert.equal(ctx.couldBeKind('0', true), true);      // 0 looks like O
  assert.equal(ctx.couldBeKind('Q', false), true);     // Q looks like 0
  assert.equal(ctx.couldBeKind('7', true), false);     // nothing letter-like
  assert.equal(ctx.couldBeKind('K', false), false);    // nothing digit-like
});

test('settledConfidence: same character keeps its own probability', () => {
  assert.equal(ctx.settledConfidence({ ch: 'T', p: 0.7, pn: 0.9 }, { ch: 'T', p: 0.7 }), 0.7);
});
test('settledConfidence: a look-alike settled by position (0 -> O) is as sure as the shape was, within the slot', () => {
  assert.equal(ctx.settledConfidence({ ch: 'O', p: 0.02, pn: 0.95 }, { ch: '0', p: 0.98 }), 0.95);
  assert.equal(ctx.settledConfidence({ ch: 'O', p: 0.02, pn: 0.95 }, { ch: '0', p: 0.5 }), 0.5);
});
test('settledConfidence: an unrelated forced character stays unsure (a 7 forced into a letter)', () => {
  assert.equal(ctx.settledConfidence({ ch: 'T', p: 0.05, pn: 0.9 }, { ch: '7', p: 0.7 }), 0.05);
});

/* The gate's plate field must forget the reader's confidence whenever a plate is set from somewhere else. */
const gateSrc = read_('js/views/gate.js');
test('setting the gate plate from elsewhere (a booking check-in) clears the old photo confidence', () => {
  const field = { value: '', dataset: { conf: '0.12' } };
  const c = { $: () => field };
  vm.createContext(c);
  vm.runInContext(pick(/function setGatePlate[\s\S]*?\n}\n/, gateSrc) + '\nsetGatePlate("AB-123-CD");', c);
  assert.equal(field.value, 'AB-123-CD');
  assert.equal(field.dataset.conf, '');
});
