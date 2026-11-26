// Penggambar kartu cetak (2D canvas) — dicetak ke lembar kertas 3D.
import { clamp, hexToRgb, shade, rgba, loadAvatar, loadGiftImage } from './util.js';

export const CARD_W = 1024;
export const CARD_H = 1536;

let counter = 0;

export async function ensureFonts() {
  const specs = ['500 40px Poppins', '600 40px Poppins', '700 40px Poppins', '800 40px Poppins', '700 40px "Playfair Display"', '900 40px "Playfair Display"', '700 40px Caveat', '500 40px Caveat'];
  try {
    await Promise.all(specs.map((s) => document.fonts.load(s, 'AaBb123')));
    await document.fonts.ready;
  } catch { /* lanjut dengan font cadangan */ }
}

/* ---------------------------------------------------------------- helpers */
function setSpacing(g, px) {
  if ('letterSpacing' in g) g.letterSpacing = px + 'px';
}

function fitFont(g, text, maxW, family, weight, start, min) {
  let size = start;
  g.font = `${weight} ${size}px ${family}`;
  while (g.measureText(text).width > maxW && size > min) {
    size -= 2;
    g.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function wrap(g, text, maxW, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (g.measureText(t).width <= maxW || !cur) cur = t;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (g.measureText(last + '…').width > maxW && last.length > 1) last = last.slice(0, -1);
    lines[maxLines - 1] = last + '…';
  }
  return lines;
}

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function heart(g, cx, cy, s, fill) {
  g.save(); g.translate(cx, cy); g.scale(s / 40, s / 40);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-30, -6, -22, -30, -8, -26);
  g.bezierCurveTo(-3, -25, 0, -20, 0, -17);
  g.bezierCurveTo(0, -20, 3, -25, 8, -26);
  g.bezierCurveTo(22, -30, 30, -6, 0, 14);
  g.closePath();
  g.fillStyle = fill; g.fill();
  g.restore();
}

function star(g, cx, cy, r, fill, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = rot + (i * Math.PI) / 5;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath(); g.fillStyle = fill; g.fill();
}

function goldGrad(g, x0, y0, x1, y1) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, '#fff0a8'); gr.addColorStop(0.28, '#f6c744'); gr.addColorStop(0.55, '#c98a14'); gr.addColorStop(0.8, '#f2c24a'); gr.addColorStop(1, '#a96d0a');
  return gr;
}

function circleImage(g, img, cx, cy, r) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (img) {
    const iw = img.naturalWidth || img.width || 200, ih = img.naturalHeight || img.height || 200;
    const s = Math.max((r * 2) / iw, (r * 2) / ih);
    g.drawImage(img, cx - (iw * s) / 2, cy - (ih * s) / 2, iw * s, ih * s);
  } else {
    const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, '#ffe08a'); gr.addColorStop(1, '#e0861a');
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    star(g, cx, cy + 6, r * 0.62, 'rgba(255,255,255,.92)');
  }
  g.restore();
}

function ribbon(g, cx, cy, w, h, color) {
  const tail = h * 0.62, notch = h * 0.3, fold = h * 0.36;
  const dark = shade(color, -0.22), light = shade(color, 0.12);
  // ekor kiri & kanan (lipatan belakang)
  for (const sd of [-1, 1]) {
    const x0 = cx + sd * (w / 2 - fold * 0.2);
    const x1 = cx + sd * (w / 2 + tail);
    g.beginPath();
    g.moveTo(x0, cy - h * 0.3);
    g.lineTo(x1, cy - h * 0.3 + h * 0.0);
    g.lineTo(x1 - sd * notch, cy + h * 0.2);
    g.lineTo(x1, cy + h * 0.7);
    g.lineTo(x0, cy + h * 0.7);
    g.closePath();
    g.fillStyle = dark; g.fill();
    // lipatan segitiga
    g.beginPath();
    g.moveTo(cx + sd * (w / 2), cy + h * 0.5);
    g.lineTo(cx + sd * (w / 2 - fold), cy + h * 0.5);
    g.lineTo(cx + sd * (w / 2 - fold * 0.2), cy + h * 0.7);
    g.closePath();
    g.fillStyle = shade(color, -0.4); g.fill();
  }
  // badan utama
  const gr = g.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  gr.addColorStop(0, light); gr.addColorStop(0.5, color); gr.addColorStop(1, shade(color, -0.12));
  rrect(g, cx - w / 2, cy - h / 2, w, h, 6);
  g.fillStyle = gr; g.fill();
  g.fillStyle = 'rgba(255,255,255,.22)';
  g.fillRect(cx - w / 2, cy - h / 2 + 4, w, 3);
  g.strokeStyle = rgba('#000', 0.18); g.lineWidth = 2; rrect(g, cx - w / 2, cy - h / 2, w, h, 6); g.stroke();
}

function crown(g, cx, baseY, w, h) {
  g.save();
  g.shadowColor = 'rgba(80,45,0,.45)'; g.shadowBlur = 14; g.shadowOffsetY = 8;
  g.beginPath();
  g.moveTo(cx - w / 2, baseY);
  g.lineTo(cx - w / 2 - 6, baseY - h * 0.92);
  g.lineTo(cx - w * 0.24, baseY - h * 0.5);
  g.lineTo(cx - w * 0.12, baseY - h * 1.0);
  g.lineTo(cx, baseY - h * 0.55);
  g.lineTo(cx + w * 0.12, baseY - h * 1.0);
  g.lineTo(cx + w * 0.24, baseY - h * 0.5);
  g.lineTo(cx + w / 2 + 6, baseY - h * 0.92);
  g.lineTo(cx + w / 2, baseY);
  g.closePath();
  g.fillStyle = goldGrad(g, cx - w / 2, baseY - h, cx + w / 2, baseY); g.fill();
  g.restore();
  g.strokeStyle = '#8c5a08'; g.lineWidth = 3; g.stroke();
  // pita dasar
  rrect(g, cx - w / 2 - 6, baseY - 10, w + 12, 40, 12);
  g.fillStyle = goldGrad(g, cx - w / 2, baseY, cx + w / 2, baseY + 40); g.fill();
  g.strokeStyle = '#8c5a08'; g.lineWidth = 3; g.stroke();
  // bola di puncak
  for (const [px, py] of [[-w / 2 - 6, -h * 0.92], [-w * 0.12, -h * 1.0], [w * 0.12, -h * 1.0], [w / 2 + 6, -h * 0.92]]) {
    const gr = g.createRadialGradient(cx + px - 3, baseY + py - 4, 1, cx + px, baseY + py, 14);
    gr.addColorStop(0, '#fff6c8'); gr.addColorStop(1, '#d99a1c');
    g.fillStyle = gr; g.beginPath(); g.arc(cx + px, baseY + py - 6, 13, 0, 7); g.fill();
    g.strokeStyle = '#8c5a08'; g.lineWidth = 2; g.stroke();
  }
  // permata
  const gems = ['#e5313b', '#3c8dff', '#e5313b'];
  [-w * 0.28, 0, w * 0.28].forEach((px, i) => {
    const gr = g.createRadialGradient(cx + px - 4, baseY + 6, 1, cx + px, baseY + 10, 13);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, gems[i]); gr.addColorStop(1, shade(gems[i], -0.3));
    g.fillStyle = gr; g.beginPath(); g.arc(cx + px, baseY + 10, 12, 0, 7); g.fill();
  });
}

function leaf(g, len, wid) {
  const gr = g.createLinearGradient(0, 0, 0, -len);
  gr.addColorStop(0, '#b87810'); gr.addColorStop(0.45, '#f4c443'); gr.addColorStop(1, '#fff0a0');
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(wid, -len * 0.45, 0, -len);
  g.quadraticCurveTo(-wid, -len * 0.45, 0, 0);
  g.fillStyle = gr; g.fill();
  g.strokeStyle = 'rgba(112,66,4,.7)'; g.lineWidth = 2.2; g.stroke();
  g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -len * 0.86);
  g.strokeStyle = 'rgba(112,66,4,.5)'; g.lineWidth = 1.6; g.stroke();
}

function wreathBranch(g, cx, cy, R, mirror) {
  g.save();
  if (mirror) { g.translate(cx, 0); g.scale(-1, 1); g.translate(-cx, 0); }
  const N = 14, a0 = (112 * Math.PI) / 180, a1 = (262 * Math.PI) / 180;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const a = a0 + (a1 - a0) * t;
    const px = cx + Math.cos(a) * R, py = cy + Math.sin(a) * R;
    const dir = Math.atan2(Math.cos(a), -Math.sin(a));
    const len = 66 + 40 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1));
    const wid = len * 0.34;
    for (const off of [0.75, -0.75]) {
      g.save();
      g.translate(px, py);
      g.rotate(dir + Math.PI / 2 + off * (off > 0 ? 0.95 : 1.0));
      g.shadowColor = 'rgba(90,55,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
      leaf(g, len, wid);
      g.restore();
    }
  }
  // ranting
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = a0 + ((a1 - a0) * i) / 40;
    const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.strokeStyle = '#a86a0c'; g.lineWidth = 7; g.lineCap = 'round'; g.stroke();
  g.restore();
}

function divider(g, cx, y, w, color) {
  g.save();
  g.strokeStyle = color; g.lineWidth = 3;
  g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx - 24, y); g.moveTo(cx + 24, y); g.lineTo(cx + w / 2, y); g.stroke();
  g.fillStyle = color;
  g.beginPath(); g.moveTo(cx, y - 11); g.lineTo(cx + 11, y); g.lineTo(cx, y + 11); g.lineTo(cx - 11, y); g.closePath(); g.fill();
  g.restore();
}

function giftChip(g, img, gift, x, y) {
  if (!gift) return;
  g.save();
  const label = `×${gift.count || 1}`;
  g.font = '800 38px Poppins';
  const tw = g.measureText(label).width;
  const w = (img ? 94 : 24) + tw + 42, h = 86;
  g.shadowColor = 'rgba(0,0,0,.22)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
  rrect(g, x - w / 2, y - h / 2, w, h, 43);
  g.fillStyle = '#fff'; g.fill();
  g.strokeStyle = 'rgba(201,138,20,.35)'; g.lineWidth = 3; g.stroke();
  g.shadowColor = 'transparent';
  let tx = x - w / 2 + 20;
  if (img) {
    g.drawImage(img, tx, y - 35, 70, 70);
    tx += 78;
  }
  g.fillStyle = '#2a211c'; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillText(label, tx, y + 2);
  g.restore();
}

/* ---------------------------------------------------------------- gaya kartu */
function drawBadge(g, job, A, accent) {
  const cx = CARD_W / 2;
  const name = job.user ? job.user.name : job.title || '';
  // pendar emas lembut di belakang
  const halo = g.createRadialGradient(cx, 610, 80, cx, 610, 470);
  halo.addColorStop(0, 'rgba(255,224,130,.55)'); halo.addColorStop(1, 'rgba(255,224,130,0)');
  g.fillStyle = halo; g.fillRect(0, 140, CARD_W, 960);

  // sinar halus
  g.save(); g.translate(cx, 610);
  for (let i = 0; i < 16; i++) {
    g.rotate((Math.PI * 2) / 16);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-26, -440); g.lineTo(26, -440); g.closePath();
    g.fillStyle = 'rgba(255,214,110,.10)'; g.fill();
  }
  g.restore();

  wreathBranch(g, cx, 610, 292, false);
  wreathBranch(g, cx, 610, 292, true);

  // avatar
  g.save();
  g.shadowColor = 'rgba(60,35,0,.5)'; g.shadowBlur = 26; g.shadowOffsetY = 14;
  g.beginPath(); g.arc(cx, 610, 214, 0, 7); g.fillStyle = goldGrad(g, cx - 214, 400, cx + 214, 820); g.fill();
  g.restore();
  g.beginPath(); g.arc(cx, 610, 200, 0, 7); g.fillStyle = '#fff6dc'; g.fill();
  circleImage(g, A.avatar, cx, 610, 186);
  g.beginPath(); g.arc(cx, 610, 186, 0, 7); g.strokeStyle = 'rgba(120,70,0,.55)'; g.lineWidth = 3; g.stroke();
  // kilap kaca
  const gl = g.createLinearGradient(cx - 150, 450, cx + 40, 700);
  gl.addColorStop(0, 'rgba(255,255,255,.28)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.save(); g.beginPath(); g.arc(cx, 610, 186, 0, 7); g.clip(); g.fillStyle = gl; g.fillRect(cx - 190, 420, 380, 380); g.restore();

  crown(g, cx, 330, 236, 126);

  // pita judul
  const titleText = String(job.title || 'TOP 1').toUpperCase();
  ribbon(g, cx, 392, 330, 78, accent);
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  setSpacing(g, 4);
  const ts = fitFont(g, titleText, 300, 'Poppins', 800, 54, 26);
  g.font = `800 ${ts}px Poppins`;
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 5; g.shadowOffsetY = 3;
  g.fillStyle = '#fff'; g.fillText(titleText, cx, 394);
  g.restore();
  star(g, cx - 188, 392, 13, '#ffe08a'); star(g, cx + 188, 392, 13, '#ffe08a');

  // pita nama
  const ny = 1010;
  ribbon(g, cx, ny, 640, 112, accent);
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  setSpacing(g, 0);
  const nsize = fitFont(g, name, 520, '"Playfair Display"', 700, 84, 36);
  g.font = `700 ${nsize}px "Playfair Display"`;
  const nw = g.measureText(name).width;
  const hs = nsize * 0.46;
  const total = nw + hs * 1.3;
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
  g.fillStyle = '#fff';
  g.textAlign = 'left';
  g.fillText(name, cx - total / 2, ny + 4);
  g.shadowColor = 'transparent';
  heart(g, cx - total / 2 + nw + hs * 0.85, ny + 4, hs * 1.15, '#ffd6e0');
  g.restore();

  // subjudul
  g.save();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#3d2f27';
  g.font = '600 44px Poppins';
  const lines = wrap(g, job.subtitle || '', 760, 2);
  lines.forEach((l, i) => g.fillText(l, cx, 1138 + i * 58));
  g.restore();

  divider(g, cx, lines.length > 1 ? 1262 : 1204, 420, '#c98a14');
  if (A.gift && job.gift) giftChip(g, A.gift, job.gift, cx, 1318);
  else {
    g.save(); g.textAlign = 'center'; setSpacing(g, 6);
    g.font = '600 26px Poppins'; g.fillStyle = rgba('#3d2f27', 0.5);
    g.fillText('PRINTED LIVE', cx, 1330);
    g.restore();
  }
  // nomor
  g.save(); g.textAlign = 'right'; g.font = '700 30px Poppins'; g.fillStyle = rgba('#3d2f27', 0.4);
  g.fillText('#' + String(counter).padStart(4, '0'), CARD_W - 70, 120);
  g.restore();
  return 0.9;
}

function drawSimple(g, job, A, accent) {
  const cx = CARD_W / 2;
  const name = job.user ? job.user.name : '';
  g.save(); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  setSpacing(g, 10);
  const t = String(job.title || 'HELLO').toUpperCase();
  const ts = fitFont(g, t, 780, 'Poppins', 800, 64, 28);
  g.font = `800 ${ts}px Poppins`; g.fillStyle = accent;
  g.fillText(t, cx, 210);
  g.restore();
  g.fillStyle = accent; g.fillRect(cx - 330, 248, 660, 5); g.fillRect(cx - 330, 264, 660, 2);

  const cy = 650, R = 245;
  // halo putus-putus
  g.save(); g.setLineDash([3, 22]); g.lineCap = 'round'; g.lineWidth = 8; g.strokeStyle = rgba(accent, 0.55);
  g.beginPath(); g.arc(cx, cy, R + 46, 0, 7); g.stroke(); g.restore();
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 16;
  g.beginPath(); g.arc(cx, cy, R + 14, 0, 7); g.fillStyle = '#fff'; g.fill();
  g.restore();
  g.beginPath(); g.arc(cx, cy, R + 14, 0, 7); g.lineWidth = 9; g.strokeStyle = accent; g.stroke();
  circleImage(g, A.avatar, cx, cy, R - 4);

  if (name) {
    g.save(); g.textAlign = 'center'; setSpacing(g, 0);
    const ns = fitFont(g, name, 800, '"Playfair Display"', 900, 118, 54);
    g.font = `900 ${ns}px "Playfair Display"`; g.fillStyle = '#231a16';
    g.fillText(name, cx, 1052);
    const w = Math.min(g.measureText(name).width, 800);
    g.lineWidth = 8; g.lineCap = 'round'; g.strokeStyle = accent;
    g.beginPath(); g.moveTo(cx - w / 2, 1086); g.quadraticCurveTo(cx, 1110, cx + w / 2, 1082); g.stroke();
    g.restore();
  }
  g.save(); g.textAlign = 'center'; g.fillStyle = '#4a3d35'; g.font = '600 48px Poppins';
  const lines = wrap(g, job.subtitle || '', 780, 3);
  lines.forEach((l, i) => g.fillText(l, cx, (name ? 1176 : 1010) + i * 62));
  g.restore();
  divider(g, cx, 1352, 460, accent);
  if (A.gift && job.gift) giftChip(g, A.gift, job.gift, cx, 1290);
  g.save(); g.textAlign = 'right'; g.font = '700 30px Poppins'; g.fillStyle = rgba('#3d2f27', 0.4);
  g.fillText('#' + String(counter).padStart(4, '0'), CARD_W - 70, 120); g.restore();
  return 0.92;
}

function drawTicket(g, job, A, accent) {
  const x0 = 90, y0 = 150, x1 = CARD_W - 90, y1 = 1390, r = 44, sy = 800, nr = 36;
  const cx = CARD_W / 2;
  const path = () => {
    g.beginPath();
    g.moveTo(x0 + r, y0); g.lineTo(x1 - r, y0); g.arcTo(x1, y0, x1, y0 + r, r);
    g.lineTo(x1, sy - nr); g.arc(x1, sy, nr, -Math.PI / 2, Math.PI / 2, true);
    g.lineTo(x1, y1 - r); g.arcTo(x1, y1, x1 - r, y1, r);
    g.lineTo(x0 + r, y1); g.arcTo(x0, y1, x0, y1 - r, r);
    g.lineTo(x0, sy + nr); g.arc(x0, sy, nr, Math.PI / 2, -Math.PI / 2, true);
    g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r);
    g.closePath();
  };
  g.save();
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 28; g.shadowOffsetY = 16;
  path(); g.fillStyle = '#fff8ec'; g.fill();
  g.restore();
  g.save(); path(); g.clip();
  const top = g.createLinearGradient(0, y0, 0, sy);
  top.addColorStop(0, shade(accent, 0.1)); top.addColorStop(1, shade(accent, -0.18));
  g.fillStyle = top; g.fillRect(x0, y0, x1 - x0, sy - y0);
  // pola
  g.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(x0 + i * 120, y0 + 40, 90, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0, y0 + 26, x1 - x0, 4); g.fillRect(x0, sy - 30, x1 - x0, 4);
  g.restore();

  g.save(); g.textAlign = 'center'; setSpacing(g, 12);
  g.font = '700 30px Poppins'; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillText('ADMIT ONE', cx, y0 + 92);
  setSpacing(g, 3);
  const t = String(job.title || 'THANKS').toUpperCase();
  const ts = fitFont(g, t, 700, 'Poppins', 800, 96, 36);
  g.font = `800 ${ts}px Poppins`; g.fillStyle = '#fff';
  g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  g.fillText(t, cx, y0 + 215);
  g.restore();

  const cy = 520;
  g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 24; g.shadowOffsetY = 12;
  g.beginPath(); g.arc(cx, cy, 150, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore();
  circleImage(g, A.avatar, cx, cy, 138);

  // perforasi
  g.save(); g.setLineDash([14, 12]); g.strokeStyle = 'rgba(70,50,35,.45)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x0 + nr + 8, sy); g.lineTo(x1 - nr - 8, sy); g.stroke(); g.restore();

  const name = job.user ? job.user.name : '';
  g.save(); g.textAlign = 'center';
  if (name) {
    setSpacing(g, 0);
    const ns = fitFont(g, name, 700, '"Playfair Display"', 700, 96, 44);
    g.font = `700 ${ns}px "Playfair Display"`; g.fillStyle = '#2a1f19';
    g.fillText(name, cx, sy + 150);
  }
  g.font = '600 42px Poppins'; g.fillStyle = '#5a4a40';
  const lines = wrap(g, job.subtitle || '', 700, 2);
  lines.forEach((l, i) => g.fillText(l, cx, sy + (name ? 222 : 150) + i * 56));
  g.restore();

  // barcode
  let bx = x0 + 120;
  const by = 1226, bh = 96;
  g.fillStyle = '#2a1f19';
  let seed = counter * 9301 + 49297;
  while (bx < x1 - 120) {
    seed = (seed * 9301 + 49297) % 233280;
    const w = 3 + Math.floor((seed / 233280) * 8);
    g.fillRect(bx, by, w, bh);
    bx += w + 3 + ((seed >> 3) % 6);
  }
  g.save(); g.textAlign = 'center'; setSpacing(g, 6); g.font = '600 24px Poppins'; g.fillStyle = 'rgba(42,31,25,.7)';
  g.fillText('No. ' + String(counter).padStart(6, '0'), cx, by + bh + 36); g.restore();
  if (A.gift && job.gift) giftChip(g, A.gift, job.gift, cx, sy - 90);
  return 0.93;
}

/* ---- Gaya tambahan: surat tulisan tangan, kartu mawar, polaroid ---- */
function paperLines(g, y0, y1, step, color) {
  g.save(); g.strokeStyle = color; g.lineWidth = 3;
  for (let y = y0; y < y1; y += step) { g.beginPath(); g.moveTo(70, y); g.lineTo(CARD_W - 70, y); g.stroke(); }
  g.restore();
}

function drawNote(g, job, A, accent) {
  const cx = CARD_W / 2;
  g.fillStyle = '#fbf7ea'; g.fillRect(0, 0, CARD_W, CARD_H);
  paperLines(g, 330, 1330, 86, 'rgba(70,110,170,.35)');
  g.fillStyle = 'rgba(220,70,80,.55)'; g.fillRect(150, 0, 4, CARD_H);
  g.fillStyle = 'rgba(0,0,0,.08)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(70, 160 + i * 250, 22, 0, 7); g.fill(); }
  if (A.avatar) { circleImage(g, A.avatar, 250, 190, 74); g.lineWidth = 8; g.strokeStyle = accent; g.beginPath(); g.arc(250, 190, 78, 0, 7); g.stroke(); }
  g.textAlign = 'left'; g.fillStyle = '#2a3a63';
  const name = job.user ? job.user.name : '';
  g.font = '700 70px Caveat'; g.fillText(job.title || (name ? `Pesan dari ${name}` : 'Pesan'), 350, 205, 600);
  g.font = '500 66px Caveat'; g.fillStyle = '#1f2d57';
  const lines = wrap(g, job.subtitle || '', 780, 10);
  lines.forEach((l, i) => g.fillText(l, 180, 395 + i * 86));
  if (A.gift && job.gift) giftChip(g, A.gift, job.gift, cx, 1390);
  g.font = '700 54px Caveat'; g.fillStyle = accent; g.textAlign = 'right'; g.fillText('— ' + (name || 'RFPROJECT') + ' ♥', CARD_W - 90, 1440);
  return 0.95;
}

function roseShape(g, cx, cy, R) {
  const cols = ['#ff5c7a', '#f23b60', '#d92350', '#b8123f', '#8f0a2f'];
  // daun & tangkai
  g.save(); g.fillStyle = '#2f8f4e';
  g.fillRect(cx - 9, cy + R * 0.7, 18, R * 0.95);
  for (const s of [-1, 1]) { g.save(); g.translate(cx, cy + R * 1.2); g.rotate(s * 0.9); g.beginPath(); g.ellipse(s * 60, -10, 70, 26, 0, 0, 7); g.fillStyle = '#3ca860'; g.fill(); g.restore(); }
  g.restore();
  cols.forEach((c, layer) => {
    const n = 5 - Math.min(2, layer >> 1), r = R * (1 - layer * 0.18);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + layer * 0.7;
      g.save(); g.translate(cx + Math.cos(a) * r * 0.32, cy + Math.sin(a) * r * 0.32); g.rotate(a);
      const gr = g.createRadialGradient(r * 0.2, 0, 4, r * 0.3, 0, r * 0.75); gr.addColorStop(0, shade(c, 0.16)); gr.addColorStop(1, shade(c, -0.22));
      g.fillStyle = gr; g.beginPath(); g.ellipse(r * 0.3, 0, r * 0.62, r * 0.46, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 3; g.stroke(); g.restore();
    }
  });
  g.fillStyle = '#7a0826'; g.beginPath(); g.arc(cx, cy, R * 0.12, 0, 7); g.fill();
}

function drawRose(g, job, A, accent) {
  const cx = CARD_W / 2;
  const gr = g.createLinearGradient(0, 0, 0, CARD_H); gr.addColorStop(0, '#fff1f4'); gr.addColorStop(1, '#ffd9e2');
  g.fillStyle = gr; g.fillRect(0, 0, CARD_W, CARD_H);
  g.strokeStyle = '#e0517a'; g.lineWidth = 8; rrect(g, 46, 46, CARD_W - 92, CARD_H - 92, 40); g.stroke();
  g.lineWidth = 2; rrect(g, 70, 70, CARD_W - 140, CARD_H - 140, 30); g.stroke();
  for (let i = 0; i < 14; i++) heart(g, 120 + ((i * 197) % 800), 130 + ((i * 331) % 1200), 20 + (i % 3) * 10, 'rgba(255,92,138,.22)');
  g.textAlign = 'center'; setSpacing(g, 6); g.fillStyle = '#b8123f';
  const t = String(job.title || 'MAWAR UNTUKMU').toUpperCase();
  const ts = fitFont(g, t, 800, '"Playfair Display"', 900, 74, 36); g.font = `900 ${ts}px "Playfair Display"`; g.fillText(t, cx, 210);
  setSpacing(g, 0);
  roseShape(g, cx, 580, 230);
  if (A.avatar) { circleImage(g, A.avatar, cx - 300, 1020, 82); g.lineWidth = 8; g.strokeStyle = '#e0517a'; g.beginPath(); g.arc(cx - 300, 1020, 86, 0, 7); g.stroke(); }
  const name = job.user ? job.user.name : '';
  g.textAlign = 'left'; g.fillStyle = '#5a1230';
  const ns = fitFont(g, name, 560, '"Playfair Display"', 900, 84, 40); g.font = `900 ${ns}px "Playfair Display"`; g.fillText(name, cx - 190, 1040);
  g.textAlign = 'center'; g.font = '700 60px Caveat'; g.fillStyle = '#8f1c48';
  wrap(g, job.subtitle || 'Terima kasih sudah memberi mawar!', 760, 3).forEach((l, i) => g.fillText(l, cx, 1200 + i * 64));
  if (A.gift && job.gift) giftChip(g, A.gift, job.gift, cx, 1370);
  return 0.94;
}

function drawPolaroid(g, job, A, accent) {
  const cx = CARD_W / 2;
  g.fillStyle = '#e9dfcc'; g.fillRect(0, 0, CARD_W, CARD_H);
  g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % CARD_W, (i * 211) % CARD_H, 3, 3);
  g.save(); g.translate(cx, 760); g.rotate(-0.035);
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 40; g.shadowOffsetY = 20;
  g.fillStyle = '#fffdf8'; g.fillRect(-400, -560, 800, 1060); g.shadowColor = 'transparent';
  if (A.avatar) { g.save(); g.beginPath(); g.rect(-360, -520, 720, 720); g.clip(); const iw = A.avatar.naturalWidth || A.avatar.width || 200, ih = A.avatar.naturalHeight || A.avatar.height || 200; const k = Math.max(720 / iw, 720 / ih); g.drawImage(A.avatar, -iw * k / 2, -160 - ih * k / 2, iw * k, ih * k); g.restore(); }
  else { g.fillStyle = '#ccc'; g.fillRect(-360, -520, 720, 720); }
  g.textAlign = 'center'; g.fillStyle = '#2b2118';
  const name = job.user ? job.user.name : '';
  g.font = '700 96px Caveat'; g.fillText(name, 0, 330, 700);
  g.font = '500 62px Caveat'; g.fillStyle = '#5a4636'; wrap(g, job.subtitle || job.title || '', 700, 2).forEach((l, i) => g.fillText(l, 0, 405 + i * 56));
  g.restore();
  g.save(); g.fillStyle = rgba('#f2d36b', 0.75);
  for (const [x, y, r] of [[cx - 330, 190, -0.5], [cx + 330, 190, 0.5]]) { g.save(); g.translate(x, y); g.rotate(r); g.fillRect(-90, -28, 180, 56); g.restore(); }
  g.restore();
  g.textAlign = 'center'; g.font = '800 52px Poppins'; setSpacing(g, 8); g.fillStyle = accent; g.fillText(String(job.title || 'NEW FOLLOWER').toUpperCase(), cx, 1400, 860);
  return 0.94;
}

/** Render kartu; mengembalikan {canvas, contentEnd}. */
export async function renderCard(job, settings = {}) {
  await ensureFonts();
  counter++;
  const [avatar, gift] = await Promise.all([
    job.user ? loadAvatar(job.user) : Promise.resolve(null),
    job.gift ? loadGiftImage(job.gift) : Promise.resolve(null),
  ]);
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.textBaseline = 'alphabetic';
  const accent = job.accent || settings.accent || '#ff5c8a';
  const A = { avatar, gift };
  let contentEnd;
  switch (job.style) {
    case 'simple': contentEnd = drawSimple(g, job, A, accent); break;
    case 'ticket': contentEnd = drawTicket(g, job, A, accent); break;
    case 'note': contentEnd = drawNote(g, job, A, accent); break;
    case 'rose': contentEnd = drawRose(g, job, A, accent); break;
    case 'polaroid': contentEnd = drawPolaroid(g, job, A, accent); break;
    default: contentEnd = drawBadge(g, job, A, accent);
  }
  return { canvas: c, contentEnd };
}

/** Kartu untuk kertas yang akan dibakar (judul besar + nama) */
export async function renderBurnCard(job, settings = {}) {
  const j = { ...job, style: 'simple', accent: '#ff6a1a', title: job.title || 'TERBAKAR!' };
  return renderCard(j, { ...settings, accent: '#ff6a1a' });
}

/** Gambar spanduk jumbo (datar di meja, dibaca dari kamera: atas = jauh). */
export async function renderBanner(job, settings = {}, W = 1024, H = 1240) {
  await ensureFonts();
  const [avatar, gift] = await Promise.all([
    job.user ? loadAvatar(job.user) : Promise.resolve(null),
    job.gift ? loadGiftImage(job.gift) : Promise.resolve(null),
  ]);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  const accent = job.accent || settings.accent || '#ff5c8a';
  const [r, gg, b] = hexToRgb(accent);
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, shade(accent, -0.18)); bg.addColorStop(0.5, accent); bg.addColorStop(1, shade(accent, -0.28));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // pola diagonal halus
  g.save(); g.globalAlpha = 0.09; g.fillStyle = '#fff';
  for (let i = -H; i < W + H; i += 84) { g.save(); g.translate(i, 0); g.rotate(0.5); g.fillRect(0, -200, 36, H * 2); g.restore(); }
  g.restore();
  // bingkai
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 10; rrect(g, 36, 36, W - 72, H - 72, 28); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; rrect(g, 58, 58, W - 116, H - 116, 20); g.stroke();
  // lampu kelap-kelip
  for (let i = 0; i < 20; i++) {
    const x = 90 + (i * (W - 180)) / 19;
    g.fillStyle = i % 2 ? '#ffe08a' : '#fff'; g.beginPath(); g.arc(x, 92, 8, 0, 7); g.fill();
    g.beginPath(); g.arc(x, H - 92, 8, 0, 7); g.fill();
  }
  const cx = W / 2;
  g.textAlign = 'center';
  const text = String(job.text || 'THANK YOU!').toUpperCase();
  // judul
  setSpacing(g, 6);
  g.font = '800 40px Poppins'; g.fillStyle = 'rgba(255,255,255,.85)';
  g.fillText('★  SPECIAL THANKS  ★', cx, 176);
  setSpacing(g, 0);
  // avatar
  const cy = 436, R = 172;
  g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 36; g.shadowOffsetY = 18;
  g.beginPath(); g.arc(cx, cy, R + 18, 0, 7); g.fillStyle = goldGrad(g, cx - R, cy - R, cx + R, cy + R); g.fill(); g.restore();
  g.beginPath(); g.arc(cx, cy, R + 4, 0, 7); g.fillStyle = '#fff'; g.fill();
  circleImage(g, avatar, cx, cy, R - 6);
  // teks utama (bungkus)
  g.fillStyle = '#fff';
  g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 12; g.shadowOffsetY = 6;
  let size = 100;
  let lines;
  do {
    g.font = `800 ${size}px Poppins`;
    lines = wrap(g, text, W - 200, 3);
    size -= 6;
  } while ((lines.length > 2 || lines.some((l) => g.measureText(l).width > W - 200)) && size > 44);
  const lh = size * 1.18 + 6;
  lines.forEach((l, i) => g.fillText(l, cx, 738 + i * lh));
  g.shadowColor = 'transparent';
  const subY = 738 + lines.length * lh + 14;
  if (job.subtitle) {
    g.font = '600 50px Poppins'; g.fillStyle = 'rgba(255,255,255,.95)';
    wrap(g, job.subtitle, W - 220, 2).forEach((l, i) => g.fillText(l, cx, subY + i * 64));
  }
  if (gift) {
    g.save(); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 16; g.shadowOffsetY = 8;
    g.beginPath(); g.arc(cx + R * 0.95, cy + R * 0.95, 70, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore();
    g.drawImage(gift, cx + R * 0.95 - 52, cy + R * 0.95 - 52, 104, 104);
  }
  void r; void gg; void b;
  return c;
}
