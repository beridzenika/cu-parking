/* The gate camera: the photo shown on the gate page (uploaded, or a made-up plate photo), the crop
   rectangle the admin drags on it, and the drawing of what the plate-reading network saw.
   Reading itself is in js/ai/neural-net.js; this file only handles the pictures and the pointer. */

/* ================= THE PHOTO ================= */

const CAM = { src: null, rect: null, drag: null };
function camDraw() {
  const c = $('#cam'),
    g = c.getContext('2d');
  if (!CAM.src) {
    c.width = 640;
    c.height = 240;
    g.fillStyle = getComputedStyle(document.body).getPropertyValue('--sunk') || '#eee';
    g.fillRect(0, 0, 640, 240);
    g.fillStyle = '#888';
    g.font = '600 18px "Noto Sans", "Noto Sans Georgian", sans-serif';
    g.textAlign = 'center';
    g.fillText(t('cam_empty'), 320, 126);
    return;
  }
  const s = CAM.src;
  if (c.width !== s.width || c.height !== s.height) {
    c.width = s.width;
    c.height = s.height;
  }
  g.drawImage(s, 0, 0);
  const r = CAM.rect;
  if (r) {
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(0, 0, c.width, r.y);
    g.fillRect(0, r.y + r.h, c.width, c.height - r.y - r.h);
    g.fillRect(0, r.y, r.x, r.h);
    g.fillRect(r.x + r.w, r.y, c.width - r.x - r.w, r.h);
    g.strokeStyle = '#ffa000';
    g.lineWidth = Math.max(2, c.width / 220);
    g.strokeRect(r.x, r.y, r.w, r.h);
  }
}
function camPt(e) {
  const c = $('#cam'),
    b = c.getBoundingClientRect();
  return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height];
}
function makePlateImage(text) {
  const r = Math.random,
    W = 760,
    H = 300,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#5d6672');
  grd.addColorStop(1, '#2c3138');
  g.fillStyle = grd;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1d2126';
  g.fillRect(0, H * 0.72, W, H * 0.28);
  g.save();
  g.translate(W / 2 + (r() - 0.5) * 30, H / 2 + (r() - 0.5) * 16);
  g.rotate((r() - 0.5) * 0.05);
  const pw = 520,
    ph = 112;
  g.fillStyle = '#000';
  g.beginPath();
  g.roundRect(-pw / 2 - 4, -ph / 2 - 4, pw + 8, ph + 8, 12);
  g.fill();
  g.fillStyle = '#fdfdfb';
  g.beginPath();
  g.roundRect(-pw / 2, -ph / 2, pw, ph, 9);
  g.fill();
  g.fillStyle = '#1a49b0';
  g.fillRect(-pw / 2 + 4, -ph / 2 + 4, 52, ph - 8);
  g.fillStyle = '#fff';
  g.fillRect(-pw / 2 + 12, -ph / 2 + 14, 36, 24);
  g.fillStyle = '#d5202b';
  g.fillRect(-pw / 2 + 27, -ph / 2 + 14, 6, 24);
  g.fillRect(-pw / 2 + 12, -ph / 2 + 23, 36, 6);
  g.fillStyle = '#fff';
  g.font = '800 22px "Noto Sans", sans-serif';
  g.textAlign = 'center';
  g.fillText('GE', -pw / 2 + 30, ph / 2 - 16);
  g.fillStyle = '#111';
  g.font = '800 84px "Noto Sans", Arial, sans-serif';
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  const gap = 7,
    ws = [...text].map(ch => g.measureText(ch).width),
    tw = ws.reduce((a, b) => a + b, 0) + gap * (text.length - 1),
    k = Math.min(1, (pw - 96) / tw);
  g.save();
  g.translate(28 - (tw * k) / 2, 4);
  g.scale(k, 1);
  let x = 0;
  [...text].forEach((ch, i) => {
    g.fillText(ch, x, 0);
    x += ws[i] + gap;
  });
  g.restore();
  g.restore();
  const id = g.getImageData(0, 0, W, H),
    d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 28;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(id, 0, 0);
  const cx = W / 2,
    cy = H / 2;
  return { c, rect: { x: cx - pw / 2 - 30, y: cy - ph / 2 - 22, w: pw + 60, h: ph + 44 } };
}
function renderOCR(o) {
  if (!o.chars.length) {
    $('#ocrOut').innerHTML = `<p class="warn">${t('ocr_none')}</p>`;
    return;
  }
  const lowConfidence = o.conf < MIN_PLATE_CONF;
  // One tile per character: its 16x16 input (drawn afterwards), the letter read and how sure the network was.
  const tiles = o.chars
    .map(
      (c, i) =>
        `<div class="${c.p < MIN_PLATE_CONF ? 'lo' : ''}"><canvas width="16" height="16" data-vec="${i}"></canvas>` +
        `<b>${esc(c.ch)}</b><small>${pct(c.p)}</small></div>`,
    )
    .join('');
  $('#ocrOut').innerHTML =
    `<div class="ocr"><canvas id="ocrDbg"></canvas><div class="chars">${tiles}</div>
 <p>${t('ocr_result')}: <span class="plate">${esc(o.plate)}</span> · ${t('ocr_conf')} ${pct(o.conf)}${o.seven ? ' · ' + t('ocr_format') : ''}</p>` +
    `${lowConfidence ? `<p class="warn">${t('ocr_low')}</p>` : ''}</div>`;
  const dc = $('#ocrDbg');
  dc.width = o.W;
  dc.height = o.H;
  const g = dc.getContext('2d'),
    im = g.createImageData(o.W, o.H);
  for (let i = 0; i < o.W * o.H; i++) {
    const v = o.B[i] ? 0 : 255;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  g.strokeStyle = '#336699';
  g.lineWidth = 2;
  g.font = 'bold 14px "Noto Sans", sans-serif';
  g.fillStyle = '#d5202b';
  for (const c of o.chars) {
    const [x0, y0, x1, y1] = c.box;
    g.strokeRect(x0 - 1, y0 - 1, x1 - x0 + 3, y1 - y0 + 3);
  }
  $$('[data-vec]').forEach(cv => drawVec(cv, o.chars[+cv.dataset.vec].v));
}
function drawVec(cv, v) {
  const g = cv.getContext('2d'),
    im = g.createImageData(16, 16);
  for (let i = 0; i < 256; i++) {
    const x = (v[i] * 255) | 0;
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = x;
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}

/* ================= UPLOAD AND CROP ================= */

/* A photo uploaded from disk becomes the camera image (shrunk so the network stays fast). */
const UPLOAD_MAX_SIDE = 1400;

function loadUploadedPhoto(file) {
  const image = new Image();
  image.onload = () => {
    const k = Math.min(1, UPLOAD_MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    CAM.src = canvas;
    CAM.rect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
    camDraw();
    URL.revokeObjectURL(image.src);
    toast(t('crop_hint'));
  };
  image.onerror = () => toast(t('img_bad'));
  image.src = URL.createObjectURL(file);
}

/* Dragging on the photo draws the crop rectangle the network reads. */
const MIN_CROP = { w: 20, h: 10 };   // smaller than this counts as a click: use the whole photo

function bindCamera() {
  $('#upl').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    loadUploadedPhoto(file);
    e.target.value = '';
  });
  const cam = $('#cam');
  cam.addEventListener('pointerdown', e => {
    if (!CAM.src) return;
    cam.setPointerCapture(e.pointerId);
    CAM.drag = camPt(e);
  });
  cam.addEventListener('pointermove', e => {
    if (!CAM.drag) return;
    const [x0, y0] = CAM.drag;
    const [x, y] = camPt(e);
    CAM.rect = { x: Math.max(0, Math.min(x0, x)), y: Math.max(0, Math.min(y0, y)), w: Math.abs(x - x0), h: Math.abs(y - y0) };
    camDraw();
  });
  cam.addEventListener('pointerup', () => {
    CAM.drag = null;
    if (CAM.rect && (CAM.rect.w < MIN_CROP.w || CAM.rect.h < MIN_CROP.h))
      CAM.rect = { x: 0, y: 0, w: CAM.src.width, h: CAM.src.height };
    camDraw();
  });
}
