/* AI 6 · NEURAL NETWORK: a small multilayer perceptron (256-64-36), trained in the browser on generated
   character images, that reads licence plates from a photo: find the characters, classify each one,
   then check the Georgian plate format (AA-123-AA). */

const CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  NI = 256,
  NH = 64,
  NO = 36;
const NN = { ready: false, training: false, ep: 0, EP: 14, loss: [], acc: [], val: 0, n: 0 };
const FONTS = [
  '800 46px "Noto Sans"',
  '700 46px "Noto Sans Mono"',
  'bold 46px Arial, sans-serif',
  'bold 46px monospace',
  'bold 46px Verdana, sans-serif',
];
const sc = document.createElement('canvas');
sc.width = sc.height = 64;
const sg = sc.getContext('2d', { willReadFrequently: true });
function bbox(B, w, h) {
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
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
  const [x0, y0, x1, y1] = bx,
    bw = x1 - x0 + 1,
    bh = y1 - y0 + 1,
    k = 13 / Math.max(bw, bh),
    ox = (16 - bw * k) / 2,
    oy = (16 - bh * k) / 2,
    v = new Float32Array(NI);
  for (let Y = 0; Y < 16; Y++)
    for (let X = 0; X < 16; X++) {
      let s = 0;
      for (let a = 0; a < 3; a++)
        for (let b = 0; b < 3; b++) {
          const sx = x0 + Math.floor((X + (b + 0.5) / 3 - ox) / k),
            sy = y0 + Math.floor((Y + (a + 0.5) / 3 - oy) / k);
          if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && B[sy * w + sx]) s++;
        }
      v[Y * 16 + X] = s / 9;
    }
  return v;
}
function charVec(ch, font, r) {
  sg.setTransform(1, 0, 0, 1, 0, 0);
  sg.fillStyle = '#fff';
  sg.fillRect(0, 0, 64, 64);
  sg.translate(32 + (r() - 0.5) * 4, 33 + (r() - 0.5) * 4);
  sg.rotate((r() - 0.5) * 0.16);
  sg.scale(0.75 + r() * 0.4, 0.9 + r() * 0.2);
  sg.font = font;
  sg.textAlign = 'center';
  sg.textBaseline = 'middle';
  sg.fillStyle = '#000';
  sg.fillText(ch, 0, 0);
  const bw = r() * 2.6;
  if (bw > 0.7) {
    sg.lineWidth = bw;
    sg.strokeStyle = '#000';
    sg.strokeText(ch, 0, 0);
  }
  const d = sg.getImageData(0, 0, 64, 64).data,
    B = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) B[i] = d[i * 4] < 140 ? 1 : 0;
  const bx = bbox(B, 64, 64);
  return bx ? toVec(B, 64, bx) : null;
}
let W1, b1, W2, b2;
const hB = new Float32Array(NH),
  pB = new Float32Array(NO),
  dz = new Float32Array(NO),
  dh = new Float32Array(NH);
function nnInit() {
  const r = mulberry(3),
    g = () => {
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
    const o = k * NH,
      g = lr * dz[k];
    for (let j = 0; j < NH; j++) W2[o + j] -= g * hB[j];
    b2[k] -= g;
  }
  for (let j = 0; j < NH; j++) {
    if (!dh[j]) continue;
    const o = j * NI,
      g = lr * dh[j];
    for (let i = 0; i < NI; i++) if (x[i]) W1[o + i] -= g * x[i];
    b1[j] -= g;
  }
  return loss;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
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
  const r = mulberry(11),
    tr = [],
    va = [];
  for (let y = 0; y < NO; y++)
    for (const f of FONTS) {
      for (let a = 0; a < 7; a++) {
        const v = charVec(CH[y], f, r);
        v && tr.push([v, y]);
      }
      const v = charVec(CH[y], f, r);
      v && va.push([v, y]);
    }
  NN.n = tr.length;
  nnInit();
  await sleep(0);
  for (let ep = 0; ep < NN.EP; ep++) {
    for (let i = tr.length - 1; i > 0; i--) {
      const j = (r() * (i + 1)) | 0;
      [tr[i], tr[j]] = [tr[j], tr[i]];
    }
    const lr = 0.03 * 0.88 ** ep;
    let L0 = 0;
    for (let i = 0; i < tr.length; i++) {
      L0 += trainStep(tr[i][0], tr[i][1], lr);
      if (i % 400 === 399) await sleep(0);
    }
    let ok = 0;
    for (const [v, y] of va) {
      const p = fwd(v);
      let a = 0;
      for (let k = 1; k < NO; k++) if (p[k] > p[a]) a = k;
      if (a === y) ok++;
    }
    NN.ep = ep + 1;
    NN.loss.push(L0 / tr.length);
    NN.acc.push(ok / va.length);
    NN.val = ok / va.length;
    onProg && onProg();
    await sleep(0);
  }
  NN.ready = true;
  NN.training = false;
  onProg && onProg();
}
function classify(v, allowed) {
  const p = fwd(v);
  let a = -1,
    z = 0;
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
function otsu(gray) {
  const h = new Array(256).fill(0);
  for (const v of gray) h[v]++;
  const n = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * h[i];
  let sB = 0,
    wB = 0,
    best = 0,
    thr = 128;
  for (let i = 0; i < 256; i++) {
    wB += h[i];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += i * h[i];
    const mB = sB / wB,
      mF = (sum - sB) / wF,
      b = wB * wF * (mB - mF) ** 2;
    if (b > best) {
      best = b;
      thr = i;
    }
  }
  return thr;
}
function components(B, w, h) {
  const lab = new Int32Array(w * h),
    comps = [],
    st = [];
  let id = 0;
  for (let i = 0; i < w * h; i++) {
    if (!B[i] || lab[i]) continue;
    id++;
    const c = { id, x0: w, y0: h, x1: 0, y1: 0, n: 0 };
    st.push(i);
    lab[i] = id;
    while (st.length) {
      const p = st.pop(),
        x = p % w,
        y = (p - x) / w;
      c.n++;
      if (x < c.x0) c.x0 = x;
      if (x > c.x1) c.x1 = x;
      if (y < c.y0) c.y0 = y;
      if (y > c.y1) c.y1 = y;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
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
  const H = 96,
    W = clamp(Math.round((rect.w * H) / rect.h), 40, 720);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.drawImage(src, rect.x, rect.y, rect.w, rect.h, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data,
    gray = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++)
    gray[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) | 0;
  const thr = otsu(gray);
  const seg = inv => {
    const B = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) B[i] = gray[i] < thr !== inv ? 1 : 0;
    const { lab, comps } = components(B, W, H);
    let cand = comps.filter(c => {
      const w = c.x1 - c.x0 + 1,
        h = c.y1 - c.y0 + 1,
        fill = c.n / (w * h);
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
      const hs = cand.map(c => c.y1 - c.y0 + 1).sort((a, b) => a - b),
        med = hs[hs.length >> 1];
      cand = cand.filter(c => {
        const h = c.y1 - c.y0 + 1;
        return h >= 0.75 * med && h <= 1.3 * med;
      });
    }
    cand.sort((a, b) => a.x0 - b.x0);
    return { B, lab, cand };
  };
  const sa = seg(false),
    sb = seg(true),
    score = x => (x.cand.length ? -Math.abs(x.cand.length - 7) : -99);
  let { B, lab, cand } = score(sa) >= score(sb) ? sa : sb;
  if (cand.length && cand.length < 7) {
    const wd = cand.map(c => c.x1 - c.x0 + 1).sort((a, b) => a - b),
      mw = wd[wd.length >> 1],
      out = [];
    for (const c of cand) {
      const w = c.x1 - c.x0 + 1,
        k = Math.round(w / mw);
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
          const tgt = c.x0 + Math.round((w * i) / k),
            r = Math.round((w / k) * 0.2);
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
  const seven = cand.length === 7,
    isL = k => k >= 10,
    isD = k => k < 10;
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
    return { ...classify(v, allowed), v, box: [c.x0, c.y0, c.x1, c.y1] };
  });
  const raw = chars.map(c => c.ch).join('');
  const plate = seven ? raw.slice(0, 2) + '-' + raw.slice(2, 5) + '-' + raw.slice(5) : raw;
  const conf = chars.length ? Math.min(...chars.map(c => c.p)) : 0;
  return { plate, chars, conf, seven, W, H, B, thr };
}
