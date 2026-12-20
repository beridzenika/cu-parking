/* Cameras: a photo on a canvas (uploaded, or a made-up plate photo), the crop rectangle dragged on it, and
   the drawing of what the plate-reading network saw. There are two: the gate console's and the one on the
   reservation form (so a booking can start from a photo of the car). Both work the same way.
   Reading itself is in js/ai/neural-net.js; this file only handles the pictures and the pointer. */

/* ================= THE PHOTO ================= */

/* One camera = which canvas it draws on, the photo (src), the crop rectangle and the drag in progress. */
const newCamera = (canvasSel, emptyKey) => ({ canvasSel, emptyKey, src: null, rect: null, drag: null });
const GATE_CAM = newCamera('#cam', 'cam_empty');          // gate: upload or generate a test plate
const FORM_CAM = newCamera('#rfCam', 'cam_empty_form');   // form: upload only

function camDraw(cam) {
  const c = $(cam.canvasSel);
  const g = c.getContext('2d');
  if (!cam.src) {
    c.width = 640;
    c.height = 240;
    g.fillStyle = getComputedStyle(document.body).getPropertyValue('--sunk') || '#eee';
    g.fillRect(0, 0, 640, 240);
    g.fillStyle = '#888';
    g.font = '600 18px "Noto Sans", "Noto Sans Georgian", sans-serif';
    g.textAlign = 'center';
    g.fillText(t(cam.emptyKey), 320, 126);
    return;
  }
  const s = cam.src;
  if (c.width !== s.width || c.height !== s.height) {
    c.width = s.width;
    c.height = s.height;
  }
  g.drawImage(s, 0, 0);
  const r = cam.rect;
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
function camPt(cam, e) {
  const c = $(cam.canvasSel);
  const b = c.getBoundingClientRect();
  return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height];
}
function makePlateImage(text) {
  const r = Math.random;
  const W = 760;
  const H = 300;
  const c = document.createElement('canvas');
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
  const pw = 520;
  const ph = 112;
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
  const gap = 7;
  const ws = [...text].map(ch => g.measureText(ch).width);
  const tw = ws.reduce((a, b) => a + b, 0) + gap * (text.length - 1);
  const k = Math.min(1, (pw - 96) / tw);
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
  const id = g.getImageData(0, 0, W, H);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() - 0.5) * 28;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(id, 0, 0);
  const cx = W / 2;
  const cy = H / 2;
  return { c, rect: { x: cx - pw / 2 - 30, y: cy - ph / 2 - 22, w: pw + 60, h: ph + 44 } };
}
function renderOCR(o, outSel = '#ocrOut') {
  const out = $(outSel);
  if (!o.chars.length) {
    out.innerHTML = `<p class="warn">${t('ocr_none')}</p>`;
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
  out.innerHTML =
    `<div class="ocr"><canvas class="ocrdbg"></canvas><div class="chars">${tiles}</div>
 <p>${t('ocr_result')}: <span class="plate">${esc(o.plate)}</span> · ${t('ocr_conf')} ${pct(o.conf)}${o.seven && !o.issue ? ' · ' + t('ocr_format') : ''}</p>` +
    `${o.issue ? `<p class="warn" role="alert">${plateIssueText(o)}</p>` : ''}` +
    `${lowConfidence ? `<p class="warn">${t('ocr_low')}</p>` : ''}</div>`;
  const dc = $('.ocrdbg', out);
  dc.width = o.W;
  dc.height = o.H;
  const g = dc.getContext('2d');
  const im = g.createImageData(o.W, o.H);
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
  $$('[data-vec]', out).forEach(cv => drawVec(cv, o.chars[+cv.dataset.vec].v));
}
/* The format problem as a sentence: what the photo gave, and what a plate must look like. */
function plateIssueText(o) {
  const params = { t: o.issue.text, n: o.issue.text.length, p: o.plate };   // t() escapes them
  return t(o.issue.kind === 'length' ? 'ocr_bad_length' : 'ocr_bad_shape', params);
}
function drawVec(cv, v) {
  const g = cv.getContext('2d');
  const im = g.createImageData(16, 16);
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

function loadUploadedPhoto(cam, file) {
  const image = new Image();
  image.onload = () => {
    const k = Math.min(1, UPLOAD_MAX_SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * k);
    canvas.height = Math.round(image.height * k);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    cam.src = canvas;
    cam.rect = { x: 0, y: 0, w: canvas.width, h: canvas.height };
    camDraw(cam);
    URL.revokeObjectURL(image.src);
    toast(t('crop_hint'));
  };
  image.onerror = () => toast(t('img_bad'));
  image.src = URL.createObjectURL(file);
}

/* Dragging on the photo draws the crop rectangle the network reads. */
const MIN_CROP = { w: 20, h: 10 };   // smaller than this counts as a click: use the whole photo

function bindCamera(cam, uploadSel) {
  $(uploadSel).addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    loadUploadedPhoto(cam, file);
    e.target.value = '';
  });
  const canvas = $(cam.canvasSel);
  canvas.addEventListener('pointerdown', e => {
    if (!cam.src) return;
    canvas.setPointerCapture(e.pointerId);
    cam.drag = camPt(cam, e);
  });
  canvas.addEventListener('pointermove', e => {
    if (!cam.drag) return;
    cam.rect = dragRect(cam.drag, camPt(cam, e), cam.src.width, cam.src.height);
    camDraw(cam);
  });
  canvas.addEventListener('pointerup', () => {
    cam.drag = null;
    if (cam.rect && (cam.rect.w < MIN_CROP.w || cam.rect.h < MIN_CROP.h))
      cam.rect = { x: 0, y: 0, w: cam.src.width, h: cam.src.height };
    camDraw(cam);
  });
}

/* ================= READING ================= */

/* Run the plate-reading network on a camera's photo (or the part that was cropped) and draw what it saw.
   Reading takes a moment and blocks the page, so a skeleton is painted first and the button is off meanwhile
   (a second press could not do anything useful). Resolves to the result, or null when there is nothing to read. */
async function readFromCamera(cam, outSel, buttonSel) {
  if (!cam.src) { toast(t('cam_need')); return null; }
  if (!NN.ready) { toast(t('nn_wait')); return null; }
  const out = $(outSel);
  const button = $(buttonSel);
  const area = cam.rect || { x: 0, y: 0, w: cam.src.width, h: cam.src.height };
  out.innerHTML = skeletonHTML(t('reading_plate'));
  out.setAttribute('aria-busy', 'true');
  button.disabled = true;
  await nextPaint();
  try {
    const result = readPlate(cam.src, area);
    renderOCR(result, outSel);
    return result;
  } finally {
    out.removeAttribute('aria-busy');
    nnStatus();                                   // puts the button back to what the network's state allows
  }
}
