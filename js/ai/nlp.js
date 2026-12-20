/* AI 7 · NLP: understand a typed sentence in English or Georgian. Tokenise, stem, add character trigrams,
   classify the intent with Naive Bayes (trained from the examples below), then pull out the entities
   (plate, day, time, length, spot type) with regular expressions. */

/* ================= TRAINING EXAMPLES ================= */

const NLP_DATA = {
  avail: [
    'are there free spots',
    'is there any parking available',
    'how many free places are left',
    'any free vip spot',
    'free parking now',
    'is the lot full',
    'how many spaces are left',
    'available spots',
    'can i park now',
    'is an ev charging spot free',
    'free accessible spot',
    'არის თავისუფალი ადგილი',
    'რამდენი თავისუფალი ადგილია',
    'ავტოსადგომი სავსეა',
    'სად შემიძლია მანქანის დაყენება',
    'თავისუფალი VIP ადგილი არის',
    'დარჩა ადგილები',
    'ახლა შემიძლია გავაჩერო',
    'თავისუფალი ელექტრო ადგილი',
    'ადგილი თუ არის',
  ],
  reserve: [
    'book a spot tomorrow at 10',
    'reserve parking at 9:30',
    'i want to reserve a place',
    'make a reservation for 2 hours',
    'book vip parking at 14:00',
    'can you reserve a spot for me',
    'reserve a space today at 16',
    'book parking',
    'i need a booking for tomorrow morning',
    'დამიჯავშნე ადგილი ხვალ 10 საათზე',
    'მინდა ადგილის დაჯავშნა',
    'დაჯავშნე პარკინგი 2 საათით',
    'ჯავშანი ხვალისთვის',
    'დამიჯავშნე VIP ადგილი',
    'დაჯავშნა დღეს 16:00-ზე',
    'ადგილის დაჯავშნა მინდა',
    'დამიტოვე ადგილი ხვალ',
  ],
  tariff: [
    'how much does parking cost',
    'what is the price per hour',
    'tariff',
    'how much will i pay for 3 hours',
    'parking fee',
    'is it cheaper in the evening',
    'price list',
    'what are the rates',
    'cost of parking',
    'რა ღირს პარკირება',
    'რა არის ტარიფი',
    'საათში რამდენია',
    'რამდენს გადავიხდი 3 საათში',
    'ფასი რამდენია',
    'საღამოს უფრო იაფია',
    'პარკირების საფასური',
    'რა ჯდება',
  ],
  forecast: [
    'will it be busy at 12',
    'how crowded will it be tomorrow',
    'occupancy forecast',
    'when is the lot least busy',
    'will there be space at 11',
    'predict occupancy',
    'best time to come',
    'when is it quiet',
    '12 საათზე დატვირთული იქნება',
    'ხვალ რამდენად დატვირთული იქნება',
    'დატვირთვის პროგნოზი',
    'როდის არის ნაკლები მანქანა',
    'როდის ჯობია მოსვლა',
    'იქნება ადგილი 11-ზე',
    'როდის იქნება ცარიელი',
  ],
  findcar: [
    'where is my car',
    'where did i park',
    'find my vehicle',
    'which spot is my car in',
    'locate my car',
    'how do i get to my car',
    'სად არის ჩემი მანქანა',
    'სად დავაყენე მანქანა',
    'მოძებნე ჩემი ავტომობილი',
    'რომელ ადგილზე დგას ჩემი მანქანა',
    'როგორ მივიდე ჩემს მანქანასთან',
  ],
  cancel: [
    'cancel my reservation',
    'i want to cancel the booking',
    'delete reservation',
    'i will not come cancel it',
    'remove my booking',
    'გააუქმე ჩემი ჯავშანი',
    'ჯავშნის გაუქმება მინდა',
    'წაშალე ჯავშანი',
    'ვერ მოვალ გააუქმე',
  ],
  staff: [
    'let me talk to a person',
    'call the administrator',
    'contact the staff',
    'i need a human operator',
    'i have a problem with my parking',
    'speak to the admin',
    'there is a problem please call me',
    'message the administrator',
    'someone blocked my car',
    'my car is blocked in',
    'someone is parked in my spot',
    'მინდა ადმინისტრატორთან დაკავშირება',
    'დამირეკეთ',
    'გადამიყვანე ოპერატორთან',
    'მჭირდება ადამიანი',
    'პრობლემა მაქვს პარკირებასთან',
    'მივწერო ადმინს',
    'ვიღაცამ მანქანა გადამიკეტა',
    'ჩემს ადგილას სხვა დგას',
  ],
  late: [
    'i am running late',
    'i will be late for my booking',
    'i am stuck in traffic',
    'please hold my spot',
    'i will arrive in 20 minutes',
    'please wait for me i am late',
    'i am going to be late',
    'დავაგვიანებ',
    'ცოტა დამაგვიანდება',
    'დამიტოვე ადგილი ვაგვიანებ',
    'საცობში ვარ',
    'არ გააუქმოთ ჯავშანი მოვდივარ',
    'ჯავშანზე დავიგვიანე',
  ],
  help: [
    'hello',
    'hi',
    'help',
    'what can you do',
    'good morning',
    'thanks',
    'thank you',
    'გამარჯობა',
    'დახმარება',
    'რა შეგიძლია',
    'მადლობა',
    'დილა მშვიდობისა',
    'სალამი',
  ],
};
const KA = /[ა-ჿ]/;
function stem(w) {
  if (KA.test(w))
    return w.length > 4
      ? w.replace(/(ებისთვის|ისთვის|ების|ებს|ები|ით|ზე|ში|ის|ს|ა|ე|ი|ო)$/, '')
      : w;
  return w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w;
}
function feats(text) {
  const s = text
    .toLowerCase()
    .replace(/[a-z]{2}[-\s]?\d{3}[-\s]?[a-z]{2}/g, ' ')
    .replace(/\d+/g, ' ');
  const toks = s.split(/[^a-zა-ჿ]+/).filter(Boolean);
  const stems = [];
  const f = [];
  for (const w of toks) {
    const st = stem(w);
    stems.push(st);
    f.push('w:' + st);
    if (KA.test(w)) {
      const p = '^' + w + '$';
      for (let i = 0; i + 3 <= p.length; i++) f.push('g:' + p.slice(i, i + 3));
    }
  }
  return { toks, stems, f };
}
const NB = { cnt: {}, tot: {}, prior: {}, vocab: new Set(), n: 0 };
(function trainNB() {
  const I = Object.keys(NLP_DATA);
  let N = 0;
  for (const c of I) N += NLP_DATA[c].length;
  for (const c of I) {
    NB.cnt[c] = {};
    NB.tot[c] = 0;
    NB.prior[c] = Math.log(NLP_DATA[c].length / N);
    for (const s of NLP_DATA[c])
      for (const f of feats(s).f) {
        NB.cnt[c][f] = (NB.cnt[c][f] || 0) + 1;
        NB.tot[c]++;
        NB.vocab.add(f);
      }
  }
  NB.n = N;
})();
function nbClassify(text) {
  const { f, toks, stems } = feats(text);
  const V = NB.vocab.size;
  const known = f.filter(x => NB.vocab.has(x));
  const sc = {};
  for (const c in NB.cnt) {
    let s = NB.prior[c];
    for (const x of known) s += Math.log(((NB.cnt[c][x] || 0) + 1) / (NB.tot[c] + V));
    sc[c] = s;
  }
  const mx = Math.max(...Object.values(sc));
  let z = 0;
  for (const c in sc) {
    sc[c] = Math.exp(sc[c] - mx);
    z += sc[c];
  }
  for (const c in sc) sc[c] /= z;
  const ranked = Object.entries(sc).sort((a, b) => b[1] - a[1]);
  return { ranked, toks, stems, nf: f.length, known: known.length };
}
function entities(text) {
  const e = {};
  const lo = text.toLowerCase();
  const pm = text.match(/([A-Za-z]{2})[-\s]?(\d{3})[-\s]?([A-Za-z]{2})/);
  if (pm) e.plate = (pm[1] + '-' + pm[2] + '-' + pm[3]).toUpperCase();
  let rest = pm ? text.replace(pm[0], ' ') : text;
  let m;
  if ((m = rest.match(/(\d+(?:[.,]\d+)?)\s*(?:hours?|hrs?|h\b|საათით|საათში|საათის|სთ)/i))) {
    e.dur = parseFloat(m[1].replace(',', '.'));
    rest = rest.replace(m[0], ' ');
  }
  let h = null;
  let mi = 0;
  if ((m = rest.match(/(\d{1,2})[:.](\d{2})\s*(am|pm)?/i))) {
    h = +m[1];
    mi = +m[2];
    // "7:30 pm" is 19:30, "12:15 am" is 00:15; without am/pm the hour is already a 24-hour one.
    if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  } else if ((m = rest.match(/(\d{1,2})\s*(am|pm)/i))) {
    h = (+m[1] % 12) + (m[2].toLowerCase() === 'pm' ? 12 : 0);
  } else if ((m = rest.match(/(?:at|around|by|after)\s+(\d{1,2})(?!\d)/i))) {
    h = +m[1];
    if (h < 7) h += 12;
  } else if ((m = rest.match(/(\d{1,2})\s*(?:საათზე|საათისთვის|-?ზე|-?მდე)/))) {
    h = +m[1];
    if (h < 7) h += 12;
  }
  if (h != null && h < 24 && mi < 60) e.time = { h, m: mi };
  if (/tomorrow|ხვალ/i.test(lo)) e.day = 1;
  else if (/today|დღეს|tonight/i.test(lo)) e.day = 0;
  if (/\bvip\b|ვიპ/i.test(lo)) e.type = 'vip';
  else if (/\bev\b|electric|charg|ელექტრ|დამტენ/i.test(lo)) e.type = 'ev';
  else if (/disab|accessib|wheelchair|შშმ|შეზღუდულ/i.test(lo)) e.type = 'dis';
  e.lang = KA.test(text) ? 'ka' : 'en';
  return e;
}
