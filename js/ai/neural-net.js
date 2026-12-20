/* AI 6 · NEURAL NETWORK: a small multilayer perceptron (256-64-36), trained in the browser on generated
   character images, that reads licence plates from a photo: find the characters, classify each one,
   then check the Georgian plate format (AA-123-AA). */

const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NI = 256;
const NH = 64;
const NO = 36;
const TRAIN_PER_FONT = 8;     // drawings of each character in each font
const LEARN_RATE = 0.03;      // first epoch; multiplied by LR_DECAY every epoch
const LR_DECAY = 0.88;
const PAUSE_EVERY = 400;      // training steps between pauses that let the page breathe
const NN = { ready: false, training: false, ep: 0, EP: 14, loss: [], acc: [], val: 0, n: 0 };
/* Plate lettering is not one font, so the network sees several, in bold and in a lighter weight. Fonts the
   computer does not have fall back to its default, which only repeats a font (harmless). */
const FONTS = [
  '800 46px "Noto Sans"',
  '700 46px "Noto Sans Mono"',
  'bold 46px Arial, sans-serif',
  'bold 46px monospace',
  'bold 46px Verdana, sans-serif',
  'bold 46px "DejaVu Sans", sans-serif',
  'bold 46px Tahoma, sans-serif',
  'bold 46px "Courier New", monospace',
  '500 46px "Noto Sans"',
  '400 46px Arial, sans-serif',
  'bold 46px serif',
  'bold 46px Georgia, serif',
  'bold 46px "Trebuchet MS", sans-serif',
  '600 46px "Lucida Sans", sans-serif',
];
const CHAR_SQUEEZE = [0.55, 1.25];   // plate letters are often narrow: draw them from very narrow to a little wide
const sc = document.createElement('canvas');
sc.width = sc.height = 64;
const sg = sc.getContext('2d', { willReadFrequently: true });
function bbox(B, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (B[y * w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}
function toVec(B, w, bx) {
  const [x0, y0, x1, y1] = bx;
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const k = 13 / Math.max(bw, bh);
  const ox = (16 - bw * k) / 2;
  const oy = (16 - bh * k) / 2;
  const v = new Float32Array(NI);
  for (let Y = 0; Y < 16; Y++)
    for (let X = 0; X < 16; X++) {
      let s = 0;
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const sx = x0 + Math.floor((X + (b + 0.5) / 3 - ox) / k);
          const sy = y0 + Math.floor((Y + (a + 0.5) / 3 - oy) / k);
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && sx >= 0 && sx < w && B[sy * w + sx]) s++;
        }
      v[Y * 16 + X] = s / 9;
    }
  return v;
}
/* One training picture of a character. `hard` makes it look like a photo: blurred, noisy, and cut to black and
   white at a threshold that varies, as the reader's own cut (Otsu) varies from photo to photo. */
function charVec(ch, font, r, hard = false) {
  sg.setTransform(1, 0, 0, 1, 0, 0);
  sg.filter = 'none';
  sg.fillStyle = '#fff';
  sg.fillRect(0, 0, 64, 64);
  sg.translate(32 + (r() - 0.5) * 4, 33 + (r() - 0.5) * 4);
  sg.rotate((r() - 0.5) * 0.16);
  sg.transform(1, 0, (r() - 0.5) * 0.5, 1, 0, 0);   // lean: plates are photographed at an angle
  sg.scale(CHAR_SQUEEZE[0] + r() * (CHAR_SQUEEZE[1] - CHAR_SQUEEZE[0]), 0.9 + r() * 0.2);
  if (hard) sg.filter = `blur(${(0.4 + r() * 1.4).toFixed(2)}px)`;   // not supported everywhere: then it is simply sharp
  sg.font = font;
  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  sg.fillStyle = '#000';
  sg.fillText(ch, 0, 0);
  const bw = r() * 2.6;
  if (!hard && bw > 0.7) {
    sg.lineWidth = bw;
    sg.strokeStyle = '#000';
    sg.strokeText(ch, 0, 0);
  }
  sg.filter = 'none';
  const d = sg.getImageData(0, 0, 64, 64).data;
  const B = new Uint8Array(4096);
  const threshold = hard ? 100 + r() * 70 : 140;
  const noise = hard ? r() * 90 : 0;
  for (let i = 0; i < 4096; i++) B[i] = d[i * 4] + (r() - 0.5) * noise < threshold ? 1 : 0;
  const bx = bbox(B, 64, 64);
  return bx ? toVec(B, 64, bx) : null;
}
let W1;
let b1;
let W2;
let b2;
const hB = new Float32Array(NH);
const pB = new Float32Array(NO);
const dz = new Float32Array(NO);
const dh = new Float32Array(NH);
function nnInit() {
  const r = mulberry(3);
  const g = () => {
    let u = 0;
    while (!u) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };
  W1 = Float32Array.from({ length: NH * NI }, () => g() * Math.sqrt(2 / NI));
  b1 = new Float32Array(NH);
  W2 = Float32Array.from({ length: NO * NH }, () => g() * Math.sqrt(2 / NH));
  b2 = new Float32Array(NO);
}
function fwd(x) {
  for (let j = 0; j < NH; j++) {
    let s = b1[j];
    const o = j * NI;
    for (let i = 0; i < NI; i++) s += W1[o + i] * x[i];
    hB[j] = s > 0 ? s : 0;
  }
  let mx = -1e9;
  for (let k = 0; k < NO; k++) {
    let s = b2[k];
    const o = k * NH;
    for (let j = 0; j < NH; j++) s += W2[o + j] * hB[j];
    pB[k] = s;
    if (s > mx) mx = s;
  }
  let z = 0;
  for (let k = 0; k < NO; k++) {
    pB[k] = Math.exp(pB[k] - mx);
    z += pB[k];
  }
  for (let k = 0; k < NO; k++) pB[k] /= z;
  return pB;
}
function trainStep(x, y, lr) {
  fwd(x);
  const loss = -Math.log(pB[y] + 1e-9);
  for (let k = 0; k < NO; k++) dz[k] = pB[k] - (k === y ? 1 : 0);
  for (let j = 0; j < NH; j++) {
    let s = 0;
    for (let k = 0; k < NO; k++) s += W2[k * NH + j] * dz[k];
    dh[j] = hB[j] > 0 ? s : 0;
  }
  for (let k = 0; k < NO; k++) {
    const o = k * NH;
    const g = lr * dz[k];
    for (let j = 0; j < NH; j++) W2[o + j] -= g * hB[j];
    b2[k] -= g;
  }
  for (let j = 0; j < NH; j++) {
    if (!dh[j]) continue;
    const o = j * NI;
    const g = lr * dh[j];
    for (let i = 0; i < NI; i++) if (x[i]) W1[o + i] -= g * x[i];
    b1[j] -= g;
  }
  return loss;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ================= TRAINING DATA ================= */

/* Character images in every font, each drawn a few times with small random shifts, turns, widths and
   stroke thickness (so the network learns the letter, not one exact picture). Returns { tr, va } as
   lists of [vector, class]. Validation images are drawn separately and never trained on. */
function makeTrainingSet(r) {
  const tr = [];
  const va = [];
  for (let y = 0; y < NO; y++)
    for (const f of FONTS) {
      for (let a = 0; a < TRAIN_PER_FONT; a++) {
        const v = charVec(CH[y], f, r, a % 2 === 1);          // every second drawing looks like a photo
        v && tr.push([v, y]);
      }
      for (const hard of [false, true]) {
        const v = charVec(CH[y], f, r, hard);
        v && va.push([v, y]);
      }
    }
  return { tr, va };
}

/* One pass over the training data (shuffled) at learning rate `lr`; returns the mean loss.
   `pause` (optional) is awaited now and then so the page stays responsive while training. */
async function trainEpoch(tr, lr, r, pause) {
  for (let i = tr.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [tr[i], tr[j]] = [tr[j], tr[i]];
  }
  let loss = 0;
  for (let i = 0; i < tr.length; i++) {
    loss += trainStep(tr[i][0], tr[i][1], lr);
    if (pause && i % PAUSE_EVERY === PAUSE_EVERY - 1) await pause();
  }
  return loss / tr.length;
}

/* Share of the validation images the network names correctly. */
function nnAccuracy(va) {
  let ok = 0;
  for (const [v, y] of va) {
    const p = fwd(v);
    let a = 0;
    for (let k = 1; k < NO; k++) if (p[k] > p[a]) a = k;
    if (a === y) ok++;
  }
  return ok / va.length;
}

/* ================= TRAINING ================= */

async function nnTrain(onProg) {
  if (NN.training) return;
  NN.training = true;
  NN.ready = false;
  NN.ep = 0;
  NN.loss = [];
  NN.acc = [];
  onProg && onProg();
  try {
    await Promise.race([document.fonts.ready, sleep(2500)]);
    for (const f of FONTS)
      try {
        await document.fonts.load(f, 'A1');
      } catch (e) {}
  } catch (e) {}
  const r = mulberry(11);
  const { tr, va } = makeTrainingSet(r);
  NN.n = tr.length;
  nnInit();
  await sleep(0);
  for (let ep = 0; ep < NN.EP; ep++) {
    const loss = await trainEpoch(tr, LEARN_RATE * LR_DECAY ** ep, r, () => sleep(0));
    NN.ep = ep + 1;
    NN.loss.push(loss);
    NN.val = nnAccuracy(va);
    NN.acc.push(NN.val);
    onProg && onProg();
    await sleep(0);
  }
  NN.ready = true;
  NN.training = false;
  onProg && onProg();
}

/* ================= READING A PLATE ================= */

const SURE_P = 0.8; // how confident the unconstrained reading must be to overrule the position rule
/* True when a character is clearly the wrong kind for its slot (a digit where a letter belongs). Look-alikes
   (O/0, 1/I, 8/B...) never count: the position rule is exactly what settles those. */
function confidentViolation(chars) {
  const wantsLetter = i => i < 2 || i > 4;
  return chars.some((c, i) => c.free.p >= SURE_P && !couldBeKind(c.free.ch, wantsLetter(i)));
}

/* How sure we are of a character the position rule chose (`best`) given the unconstrained reading (`free`).
   When the rule only settled a look-alike (the network saw 0, the slot needs a letter: O), the network was sure
   of the shape, so trust the share within the allowed letters. An unrelated forced pick stays as unsure as it was. */
function settledConfidence(best, free) {
  if (best.ch === free.ch) return best.p;
  return areLookalikes(best.ch, free.ch) ? Math.min(best.pn, free.p) : best.p;
}

/* Best allowed character for a probability list `p` (from one look, or the mean of several looks). */
function classifyP(p, allowed) {
  let z = 0;
  for (let k = 0; k < NO; k++) if (!allowed || allowed(k)) z += p[k];
  const ranked = [...p]
    .map((x, k) => [k, x])
    .filter(([k]) => !allowed || allowed(k))
    .sort((a, b) => b[1] - a[1]);
  return {
    ch: CH[ranked[0][0]],
    p: ranked[0][1],
    pn: ranked[0][1] / z,
    alt: ranked.slice(1, 3).map(([k, x]) => [CH[k], x]),
  };
}
const classify = (v, allowed) => classifyP(fwd(v), allowed);

/* ================= SECOND LOOKS (retry when unsure) ================= */

const RETRY_P = 0.6;      // below this the first look is not trusted and the character is looked at again
const LOOK_EDGE_PAD = 2;  // extra empty pixels left and right in some looks: changes how the glyph is centred

/* The mask grown (grow > 0) or shrunk (grow < 0) by one pixel all round: the same glyph a little bolder or
   thinner, as a photo's blur or sharpness would make it. */
function thickness(M, w, h, grow) {
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      let on = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) on += M[(y + dy) * w + x + dx];
      out[y * w + x] = grow > 0 ? (on > 0 ? 1 : 0) : on === 9 ? 1 : 0;
    }
  return out;
}

/* Vectors of one character as seen with normal, bolder and thinner strokes, each with and without extra side
   margin. Averaging what the network says about all of them steadies shaky characters. */
function lookVectors(M, w, h, bx) {
  const looks = [];
  for (const grow of [0, 1, -1]) {
    const m = grow ? thickness(M, w, h, grow) : M;
    const b = grow ? bbox(m, w, h) : bx;
    if (!b) continue;
    looks.push(toVec(m, w, b));
    looks.push(toVec(m, w, [b[0] - LOOK_EDGE_PAD, b[1], b[2] + LOOK_EDGE_PAD, b[3]]));
  }
  return looks;
}

/* Mean network output over several looks. */
function meanProbs(vectors) {
  const sum = new Float32Array(NO);
  for (const v of vectors) {
    const p = fwd(v);
    for (let k = 0; k < NO; k++) sum[k] += p[k] / vectors.length;
  }
  return sum;
}

function otsu(gray) {
  const h = new Array(256).fill(0);
  for (const v of gray) h[v]++;
  const n = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * h[i];
  let sB = 0;
  let wB = 0;
  let best = 0;
  let thr = 128;
  for (let i = 0; i < 256; i++) {
    wB += h[i];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += i * h[i];
    const mB = sB / wB;
    const mF = (sum - sB) / wF;
    const b = wB * wF * (mB - mF) ** 2;
    if (b > best) {
      best = b;
      thr = i;
    }
  }
  return thr;
}
function components(B, w, h) {
  const lab = new Int32Array(w * h);
  const comps = [];
  const st = [];
  let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (!B[i] || lab[i]) continue;
    id++;
    const c = { id, x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    st.push(i);
    lab[i] = id;
    while (st.length) {
      const p = st.pop();
      const x = p % w;
      const y = (p - x) / w;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (B[q] && !lab[q]) {
            lab[q] = id;
            st.push(q);
          }
        }
    }
    comps.push(c);
  }
  return { lab, comps };
}
function readPlate(src, rect) {
  const H = 96;
  const W = clamp(Math.round((rect.w * H) / rect.h), 40, 720);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const gray = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++)
    gray[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) | 0;
  const thr = otsu(gray);
  const seg = inv => {
    const B = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) B[i] = gray[i] < thr !== inv ? 1 : 0;
    const { lab, comps } = components(B, W, H);
    let cand = comps.filter(c => {
      const w = c.x1 - c.x0 + 1;
      const h = c.y1 - c.y0 + 1;
      const fill = c.n / (w * h);
      return (
        h >= 0.28 * H &&
        h <= 0.97 * H &&
        w <= 0.3 * W &&
        h / w >= 0.45 &&
        c.n >= 15 &&
        c.x0 > 0 &&
        c.y0 > 0 &&
        c.x1 < W - 1 &&
        c.y1 < H - 1 &&
        !(fill > 0.85 && h / w < 2.5)
      );
    });
    if (cand.length) {
      const hs = cand.map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b);
      const med = hs[hs.length >> 1];
      cand = cand.filter(c => {
        const h = c.y1 - c.y0 + 1;
        return h >= 0.75 * med && h <= 1.3 * med;
      });
    }
    cand = readingOrder(cand); // one line left to right, or two lines top to bottom
    return { B, lab, cand };
  };
  const sa = seg(false);
  const sb = seg(true);
  const score = x => (x.cand.length ? -Math.abs(x.cand.length - 7) : -99);
  let { B, lab, cand } = score(sa) >= score(sb) ? sa : sb;
  if (cand.length && cand.length < 7) {
    const wd = cand.map(c => c.x1 - c.x0 + 1).sort((a, b) => a - b);
    const mw = wd[wd.length >> 1];
    const out = [];
    for (const c of cand) {
      const w = c.x1 - c.x0 + 1;
      const k = Math.round(w / mw);
      if (k < 2 || w < 1.5 * mw) {
        out.push(c);
        continue;
      }
      const col = x => {
        let n = 0;
        for (let y = c.y0; y <= c.y1; y++) if (lab[y * W + x] === c.id) n++;
        return n;
      };
      let x0 = c.x0;
      for (let i = 1; i <= k; i++) {
        let cut = c.x1;
        if (i < k) {
          const tgt = c.x0 + Math.round((w * i) / k);
          const r = Math.round((w / k) * 0.2);
          let best = 1e9;
          for (let x = tgt - r; x <= tgt + r; x++) {
            const v = col(x);
            if (v < best) {
              best = v;
              cut = x;
            }
          }
        }
        out.push({ id: c.id, x0, x1: cut, y0: c.y0, y1: c.y1, split: 1 });
        x0 = cut + 1;
      }
    }
    cand = out;
  }
  if (cand.length > 9) cand = cand.slice(0, 9);
  const seven = cand.length === 7;
  const isL = k => k >= 10;
  const isD = k => k < 10;
  const chars = cand.map((c, i) => {
    const M = new Uint8Array(W * H);
    for (let y = c.y0; y <= c.y1; y++)
      for (let x = c.x0; x <= c.x1; x++) if (lab[y * W + x] === c.id) M[y * W + x] = 1;
    const bx = bbox(M, W, H) || [c.x0, c.y0, c.x1, c.y1];
    c.x0 = bx[0];
    c.y0 = bx[1];
    c.x1 = bx[2];
    c.y1 = bx[3];
    const v = toVec(M, W, bx);
    const allowed = seven ? (i < 2 || i > 4 ? isL : isD) : null;
    let p = fwd(v);
    if (classifyP(p, allowed).p < RETRY_P) p = meanProbs(lookVectors(M, W, H, bx));   // unsure: look again
    const best = classifyP(p, allowed);
    const free = classifyP(p, null);
    return { ...best, p: settledConfidence(best, free), free, v, box: [c.x0, c.y0, c.x1, c.y1] };
  });
  /* The position rule fixes look-alikes (A vs 4) when the network is unsure. When it is SURE a character is the
     wrong kind (a clear digit where a letter belongs), the photo is not a plate: show what it really says
     instead of forcing a bad guess such as 1AA6487 -> II466BT. */
  const wrongShape = seven && confidentViolation(chars);
  const shown = wrongShape ? chars.map(c => ({ ...c, ...c.free })) : chars;
  const raw = shown.map(c => c.ch).join('');
  const plate = seven && !wrongShape ? raw.slice(0, 2) + '-' + raw.slice(2, 5) + '-' + raw.slice(5) : raw;
  const conf = shown.length ? Math.min(...shown.map(c => c.p)) : 0;
  let issue = null;
  if (shown.length && !seven) issue = plateIssue(raw);
  else if (wrongShape) issue = plateIssue(raw);
  return { plate, chars: shown, conf, seven, issue, W, H, B, thr };
}
