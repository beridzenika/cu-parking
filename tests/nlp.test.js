/* The language understanding: intent classification and entity extraction, English and Georgian (js/ai/nlp.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app');

const app = loadApp();
app.blank();
const entities = text => app.run(`entities(${JSON.stringify(text)})`);
const intentOf = text => app.run(`(() => { const c = nbClassify(${JSON.stringify(text)}); return { intent: c.ranked[0][0], p: c.ranked[0][1], known: c.known }; })()`);

test('a plate is found in any case and spacing, and written in the standard form', () => {
  assert.equal(entities('where is gg-104-st').plate, 'GG-104-ST');
  assert.equal(entities('book for GG 104 ST at 10').plate, 'GG-104-ST');
  assert.equal(entities('GG104ST').plate, 'GG-104-ST');
  assert.equal(entities('hello there').plate, undefined);
});

test('times: 24-hour, am/pm, and "at N" (small hours mean afternoon: parking is a daytime thing)', () => {
  assert.deepEqual(entities('reserve at 9:30').time, { h: 9, m: 30 });
  assert.deepEqual(entities('reserve at 14.15').time, { h: 14, m: 15 });
  assert.deepEqual(entities('reserve 3pm').time, { h: 15, m: 0 });
  assert.deepEqual(entities('reserve 12am').time, { h: 0, m: 0 });
  assert.deepEqual(entities('book tomorrow at 10').time, { h: 10, m: 0 });
  assert.deepEqual(entities('book at 4').time, { h: 16, m: 0 });
});

test('impossible times are ignored instead of producing a broken booking', () => {
  assert.equal(entities('at 25:00').time, undefined);
  assert.equal(entities('at 10:75').time, undefined);
});

test('the plate digits are not mistaken for a time or a length', () => {
  const e = entities('book GG-104-ST for 2 hours');
  assert.equal(e.dur, 2);
  assert.equal(e.time, undefined);
});

test('lengths: hours, decimals with comma or dot, and Georgian', () => {
  assert.equal(entities('for 3 hours').dur, 3);
  assert.equal(entities('for 1,5 h').dur, 1.5);
  assert.equal(entities('2 საათით').dur, 2);
});

test('day, spot type and language', () => {
  assert.equal(entities('tomorrow').day, 1);
  assert.equal(entities('ხვალ').day, 1);
  assert.equal(entities('today please').day, 0);
  assert.equal(entities('hello').day, undefined);
  assert.equal(entities('a vip spot').type, 'vip');
  assert.equal(entities('somewhere to charge my car').type, 'ev');
  assert.equal(entities('wheelchair access').type, 'dis');
  assert.equal(entities('hello').lang, 'en');
  assert.equal(entities('გამარჯობა').lang, 'ka');
});

test('intents: the main requests are understood in both languages', () => {
  const cases = [
    ['are there any free spots', 'avail'], ['თავისუფალი ადგილი არის', 'avail'],
    ['book a spot tomorrow at 10', 'reserve'], ['დამიჯავშნე ადგილი ხვალ', 'reserve'],
    ['how much does parking cost', 'tariff'], ['რა ღირს პარკირება', 'tariff'],
    ['will it be busy at 12', 'forecast'], ['where is my car', 'findcar'],
    ['cancel my reservation', 'cancel'], ['გააუქმე ჩემი ჯავშანი', 'cancel'],
  ];
  for (const [text, intent] of cases) assert.equal(intentOf(text).intent, intent, text);
});

test('the classifier knows when it knows nothing (so the assistant can say "I did not understand")', () => {
  assert.equal(intentOf('qwxzv plmk').known, 0);   // `known` counts the words the model has seen before
});

test('every training example is classified as its own intent (the model fits its data)', () => {
  const wrong = app.run(`(() => { const bad = [];
    for (const [intent, examples] of Object.entries(NLP_DATA))
      for (const text of examples) if (nbClassify(text).ranked[0][0] !== intent) bad.push(text);
    return bad; })()`);
  assert.deepEqual(wrong, []);
});

/* ---------- talking to staff and being late ---------- */
test('"talk to staff" and "I am late" are understood in both languages', () => {
  const intent = text => app.run(`nbClassify(${JSON.stringify(text)}).ranked[0][0]`);
  assert.equal(intent('I need to speak to a person, someone blocked my car'), 'staff');
  assert.equal(intent('call the administrator'), 'staff');
  assert.equal(intent('მინდა ადმინისტრატორთან დაკავშირება'), 'staff');
  assert.equal(intent('I am running late'), 'late');
  assert.equal(intent('I am stuck in traffic'), 'late');
  assert.equal(intent('ცოტა დამაგვიანდება'), 'late');
});

test('times: "7:30 pm" and "12:15 am" use the am/pm that follows the minutes', () => {
  assert.deepEqual(entities('book at 7:30 pm').time, { h: 19, m: 30 });
  assert.deepEqual(entities('book at 7.30pm').time, { h: 19, m: 30 });
  assert.deepEqual(entities('book at 12:15 am').time, { h: 0, m: 15 });
  assert.deepEqual(entities('book at 12:15 pm').time, { h: 12, m: 15 });
  assert.deepEqual(entities('book at 7:30 am').time, { h: 7, m: 30 });
});
