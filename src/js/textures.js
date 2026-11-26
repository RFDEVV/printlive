import * as THREE from 'three';
import { rand, hexToRgb } from './util.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, { repeat = null, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ Kayu meja */
export function makeWood(aniso) {
  const W = 2048, H = 2048;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const planks = 7;
  const pw = W / planks;
  for (let i = 0; i < planks; i++) {
    const x0 = i * pw;
    const hue = rand(24, 33), sat = rand(38, 52), li = rand(30, 40);
    const base = g.createLinearGradient(x0, 0, x0 + pw, 0);
    base.addColorStop(0, `hsl(${hue},${sat}%,${li - 3}%)`);
    base.addColorStop(0.5, `hsl(${hue + 2},${sat + 4}%,${li + 2}%)`);
    base.addColorStop(1, `hsl(${hue},${sat}%,${li - 2}%)`);
    g.fillStyle = base;
    g.fillRect(x0, 0, pw, H);
    // serat
    for (let k = 0; k < 260; k++) {
      const x = x0 + rand(4, pw - 4);
      const amp = rand(1, 7), freq = rand(0.002, 0.009), ph = rand(0, 6.28);
      g.beginPath();
      for (let y = 0; y <= H; y += 24) {
        const xx = x + Math.sin(y * freq + ph) * amp + Math.sin(y * freq * 3.1 + ph) * amp * 0.25;
        if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y);
      }
      const dark = Math.random() < 0.62;
      g.strokeStyle = dark ? `rgba(40,20,8,${rand(0.05, 0.2)})` : `rgba(255,214,160,${rand(0.03, 0.1)})`;
      g.lineWidth = rand(0.6, 2.4);
      g.stroke();
    }
    // mata kayu
    const knots = Math.random() < 0.8 ? 1 + Math.floor(Math.random() * 2) : 0;
    for (let k = 0; k < knots; k++) {
      const kx = x0 + rand(pw * 0.25, pw * 0.75), ky = rand(100, H - 100);
      for (let r = 5; r > 0; r--) {
        g.beginPath();
        g.ellipse(kx, ky, 10 + r * 9, 22 + r * 20, 0, 0, Math.PI * 2);
        g.strokeStyle = `rgba(45,22,8,${0.08 + (5 - r) * 0.025})`;
        g.lineWidth = 1.6;
        g.stroke();
      }
      const kg = g.createRadialGradient(kx, ky, 0, kx, ky, 26);
      kg.addColorStop(0, 'rgba(40,18,6,.75)');
      kg.addColorStop(1, 'rgba(40,18,6,0)');
      g.fillStyle = kg;
      g.beginPath(); g.ellipse(kx, ky, 18, 34, 0, 0, Math.PI * 2); g.fill();
    }
    // sambungan ujung papan
    if (Math.random() < 0.7) {
      const sy = rand(500, H - 500);
      g.fillStyle = 'rgba(18,8,2,.7)'; g.fillRect(x0, sy, pw, 4);
      g.fillStyle = 'rgba(255,220,170,.12)'; g.fillRect(x0, sy + 4, pw, 2);
    }
  }
  // celah antar papan
  for (let i = 0; i <= planks; i++) {
    const x = i * pw;
    g.fillStyle = 'rgba(14,6,2,.85)'; g.fillRect(x - 3, 0, 6, H);
    g.fillStyle = 'rgba(255,225,180,.10)'; g.fillRect(x + 3, 0, 2, H);
  }
  // goresan halus + noise
  g.globalAlpha = 1;
  for (let k = 0; k < 90; k++) {
    g.strokeStyle = `rgba(255,235,200,${rand(0.03, 0.09)})`;
    g.lineWidth = rand(0.5, 1.4);
    g.beginPath();
    const x = rand(0, W), y = rand(0, H), a = rand(-0.4, 0.4);
    g.moveTo(x, y); g.lineTo(x + Math.cos(a) * rand(30, 160), y + Math.sin(a) * rand(30, 160));
    g.stroke();
  }
  const n = canvas(256, 256), ng = n.getContext('2d');
  const id = ng.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = 110 + Math.random() * 50;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
  }
  ng.putImageData(id, 0, 0);
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = 0.35;
  g.fillStyle = g.createPattern(n, 'repeat');
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  return tex(c, { repeat: [1, 2.3], aniso });
}

/* ------------------------------------------------------------------ Pegboard + perkakas */
function metal(g, x0, y0, x1, y1, light = '#e9edf2', dark = '#7d8794') {
  const m = g.createLinearGradient(x0, y0, x1, y1);
  m.addColorStop(0, dark); m.addColorStop(0.35, light); m.addColorStop(0.55, '#c3cad3'); m.addColorStop(1, dark);
  return m;
}
function drop(g, on) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 16; g.shadowOffsetX = 9; g.shadowOffsetY = 13;
  on();
  g.restore();
}
function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

function toolPliers(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.rotate(-0.06); g.scale(s, s);
  drop(g, () => {
    // rahang
    g.fillStyle = metal(g, -40, -130, 40, 20);
    g.beginPath(); g.moveTo(-30, -150); g.quadraticCurveTo(0, -190, 30, -150); g.lineTo(44, -60); g.lineTo(-44, -60); g.closePath(); g.fill();
    // gagang
    for (const sd of [-1, 1]) {
      g.fillStyle = '#c0261f';
      g.beginPath(); g.moveTo(sd * 12, -66); g.lineTo(sd * 48, -66); g.quadraticCurveTo(sd * 74, 60, sd * 56, 170); g.lineTo(sd * 22, 170); g.quadraticCurveTo(sd * 30, 50, sd * 12, -66); g.fill();
    }
  });
  g.fillStyle = 'rgba(255,255,255,.28)';
  g.beginPath(); g.ellipse(-30, 40, 5, 60, 0.12, 0, 7); g.fill();
  g.beginPath(); g.ellipse(24, 40, 5, 60, -0.12, 0, 7); g.fill();
  g.fillStyle = metal(g, -20, -80, 20, -40); g.beginPath(); g.arc(0, -64, 17, 0, 7); g.fill();
  g.fillStyle = '#4b535e'; g.beginPath(); g.arc(0, -64, 6, 0, 7); g.fill();
  g.restore();
}
function toolHammer(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.rotate(0.05); g.scale(s, s);
  drop(g, () => {
    const hg = g.createLinearGradient(-18, 0, 18, 0);
    hg.addColorStop(0, '#8b5a2b'); hg.addColorStop(0.5, '#c58b4c'); hg.addColorStop(1, '#6e431c');
    g.fillStyle = hg; rrect(g, -17, -80, 34, 290, 12); g.fill();
    g.fillStyle = metal(g, -80, -110, 80, -60);
    g.beginPath(); g.moveTo(-86, -122); g.lineTo(52, -122); g.quadraticCurveTo(80, -118, 84, -90); g.lineTo(52, -70); g.lineTo(-86, -70); g.closePath(); g.fill();
  });
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-70, -116, 110, 6);
  g.fillStyle = '#1e1e22'; rrect(g, -17, 150, 34, 70, 10); g.fill();
  g.restore();
}
function toolWrench(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.rotate(0.35); g.scale(s, s);
  drop(g, () => {
    g.fillStyle = metal(g, -30, -170, 30, 170, '#f1f3f6', '#6c7683');
    g.beginPath();
    g.moveTo(-16, 140); g.lineTo(-16, -60); g.lineTo(-48, -92); g.lineTo(-48, -150); g.lineTo(-18, -150); g.lineTo(-18, -118);
    g.lineTo(18, -118); g.lineTo(18, -150); g.lineTo(48, -150); g.lineTo(48, -92); g.lineTo(16, -60); g.lineTo(16, 140);
    g.arc(0, 150, 16, 0, Math.PI); g.closePath(); g.fill();
  });
  g.fillStyle = '#3c434d'; g.beginPath(); g.arc(0, 148, 7, 0, 7); g.fill();
  g.restore();
}
function toolSaw(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.rotate(-0.1); g.scale(s, s);
  drop(g, () => {
    g.fillStyle = metal(g, -80, -60, 80, 140, '#f2f4f7', '#8b95a2');
    g.beginPath(); g.moveTo(-60, -170); g.lineTo(60, -170); g.lineTo(88, 120);
    for (let i = 0; i < 11; i++) { g.lineTo(88 - i * 16 - 8, 142); g.lineTo(88 - (i + 1) * 16, 120); }
    g.lineTo(-88, 120); g.closePath(); g.fill();
    g.fillStyle = '#9a6330'; rrect(g, -64, -230, 128, 100, 40); g.fill();
  });
  g.fillStyle = '#17120e'; g.beginPath(); g.ellipse(0, -182, 22, 30, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 18, -150); g.lineTo(i * 22, 112); g.stroke(); }
  g.restore();
}
function toolScrewdriver(g, cx, cy, s = 1, color = '#e0861a') {
  g.save(); g.translate(cx, cy); g.scale(s, s);
  drop(g, () => {
    g.fillStyle = metal(g, -6, 0, 6, 0); g.fillRect(-5, 20, 10, 150);
    g.fillStyle = color; rrect(g, -17, -120, 34, 150, 15); g.fill();
  });
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-9, -108, 5, 112);
  g.fillStyle = '#111'; for (let i = 0; i < 5; i++) g.fillRect(-17, -90 + i * 24, 34, 4);
  g.restore();
}
function toolScissors(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.rotate(0.05); g.scale(s, s);
  drop(g, () => {
    g.fillStyle = metal(g, -30, -150, 30, 20);
    g.beginPath(); g.moveTo(-6, -176); g.lineTo(26, 0); g.lineTo(-4, 2); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(6, -176); g.lineTo(-26, 0); g.lineTo(4, 2); g.closePath(); g.fill();
    g.strokeStyle = '#2a8f57'; g.lineWidth = 15;
    g.beginPath(); g.ellipse(-26, 78, 24, 36, 0.25, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(26, 78, 24, 36, -0.25, 0, 7); g.stroke();
  });
  g.fillStyle = '#4b535e'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill();
  g.restore();
}
function toolTape(g, cx, cy, s = 1) {
  g.save(); g.translate(cx, cy); g.scale(s, s);
  drop(g, () => {
    g.fillStyle = '#f2c230'; g.beginPath(); g.arc(0, 0, 80, 0, 7); g.fill();
  });
  g.fillStyle = '#e0a912'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
  g.fillStyle = '#7e5a06'; g.beginPath(); g.arc(0, 0, 22, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(-30, -38, 30, 12, -0.7, 0, 7); g.fill();
  g.fillStyle = '#222'; rrect(g, 56, 40, 50, 28, 5); g.fill();
  g.restore();
}

export function makePegboard(aniso) {
  const W = 2048, H = 1152;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#3d2c22'); bg.addColorStop(1, '#4b362a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // serat papan
  for (let i = 0; i < 700; i++) {
    g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,180'},${rand(0.015, 0.05)})`;
    g.lineWidth = rand(0.5, 2);
    const y = rand(0, H);
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(W * 0.3, y + rand(-8, 8), W * 0.6, y + rand(-8, 8), W, y + rand(-6, 6)); g.stroke();
  }
  // lubang
  const gap = 44;
  for (let y = gap / 2; y < H; y += gap) {
    for (let x = gap / 2; x < W; x += gap) {
      g.fillStyle = '#140c07'; g.beginPath(); g.arc(x, y, 7.2, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,225,190,.22)'; g.beginPath(); g.arc(x + 1.2, y + 1.6, 7.2, 0.15 * Math.PI, 0.85 * Math.PI); g.lineTo(x, y); g.fill();
      g.fillStyle = '#05030a'; g.beginPath(); g.arc(x - 0.5, y - 0.5, 5.2, 0, 7); g.fill();
    }
  }
  // perkakas (terpusat agar terlihat di layar vertikal)
  toolPliers(g, 770, 330, 1.05);
  toolHammer(g, 985, 330, 1.05);
  toolWrench(g, 1200, 350, 1.0);
  toolScrewdriver(g, 1340, 320, 1.0, '#e0861a');
  toolScrewdriver(g, 1412, 320, 0.95, '#2a7fd6');
  toolSaw(g, 650, 730, 1.0);
  toolScissors(g, 915, 780, 1.0);
  toolTape(g, 1150, 760, 0.95);
  toolWrench(g, 1360, 760, 0.8);
  // perkakas sisi luar untuk layar lebar
  toolHammer(g, 300, 400, 1.0); toolPliers(g, 440, 760, 0.9); toolSaw(g, 1740, 460, 1.0); toolScissors(g, 1900, 760, 0.95);
  toolWrench(g, 150, 760, 0.9); toolTape(g, 1650, 860, 0.85);
  // vignette
  const v = g.createRadialGradient(W / 2, H * 0.4, H * 0.2, W / 2, H * 0.5, W * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  return tex(c, { aniso });
}

/* ------------------------------------------------------------------ Kertas */
let _paperBase = null;
export function paperBaseCanvas(colorHex = '#f3efe6', W = 1024, H = 1536) {
  const key = colorHex + W;
  if (_paperBase && _paperBase.key === key) return _paperBase.c;
  const c = canvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = colorHex; g.fillRect(0, 0, W, H);
  const [r, gg, b] = hexToRgb(colorHex);
  const lum = (r + gg + b) / 3;
  // serat kertas halus (HD bersih tanpa bintik kotor)
  for (let i = 0; i < 1600; i++) {
    const x = rand(0, W), y = rand(0, H), a = rand(0, 6.28), l = rand(4, 16);
    g.strokeStyle = Math.random() < 0.5 ? `rgba(${Math.max(0, r - 35)},${Math.max(0, gg - 35)},${Math.max(0, b - 38)},${rand(0.015, 0.04)})` : `rgba(255,255,255,${rand(0.03, 0.09)})`;
    g.lineWidth = rand(0.4, 1.0);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
  }
  for (let i = 0; i < 320; i++) {
    g.fillStyle = `rgba(${Math.max(0, r - 55)},${Math.max(0, gg - 55)},${Math.max(0, b - 55)},${rand(0.02, 0.055)})`;
    g.fillRect(rand(0, W), rand(0, H), rand(1, 1.8), rand(1, 1.8));
  }
  // lembut: pencahayaan tepi
  const e = g.createLinearGradient(0, 0, W, 0);
  e.addColorStop(0, 'rgba(0,0,0,.06)'); e.addColorStop(0.06, 'rgba(0,0,0,0)'); e.addColorStop(0.94, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(0,0,0,.07)');
  g.fillStyle = e; g.fillRect(0, 0, W, H);
  const f = g.createLinearGradient(0, 0, 0, H);
  f.addColorStop(0, 'rgba(255,255,255,.05)'); f.addColorStop(1, `rgba(0,0,0,${lum > 128 ? 0.05 : 0.02})`);
  g.fillStyle = f; g.fillRect(0, 0, W, H);
  _paperBase = { key, c };
  return c;
}

export function makeBumpNoise() {
  const c = canvas(512, 512), g = c.getContext('2d');
  const id = g.createImageData(512, 512);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = 120 + Math.random() * 90;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  g.filter = 'blur(0.6px)';
  g.drawImage(c, 0, 0);
  const t = tex(c, { srgb: false, repeat: [2, 3] });
  return t;
}

/* ------------------------------------------------------------------ Sprite untuk partikel */
export function spriteTexture(kind = 'soft', size = 128) {
  const c = canvas(size, size), g = c.getContext('2d');
  const h = size / 2;
  if (kind === 'soft') {
    const r = g.createRadialGradient(h, h, 0, h, h, h);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, size, size);
  } else if (kind === 'flame') {
    // tetesan api: elips vertikal lembut
    g.translate(h, h * 1.05);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, h);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.75)'); r.addColorStop(0.7, 'rgba(255,255,255,.2)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.scale(0.72, 1);
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, h, 0, 7); g.fill();
  } else if (kind === 'smoke') {
    for (let i = 0; i < 26; i++) {
      const x = h + rand(-h * 0.32, h * 0.32), y = h + rand(-h * 0.32, h * 0.32), rr = rand(h * 0.2, h * 0.5);
      const r = g.createRadialGradient(x, y, 0, x, y, rr);
      r.addColorStop(0, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, size, size);
    }
  } else if (kind === 'spark') {
    g.translate(h, h);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, h * 0.35);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, h * 0.35, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 4; i++) {
      g.rotate(Math.PI / 2);
      g.beginPath(); g.moveTo(0, -h * 0.95); g.quadraticCurveTo(h * 0.07, -h * 0.07, h * 0.95 * 0.0, 0); g.quadraticCurveTo(-h * 0.07, -h * 0.07, 0, -h * 0.95); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(inner = 'rgba(255,214,150,1)', size = 256) {
  const c = canvas(size, size), g = c.getContext('2d');
  const h = size / 2;
  const r = g.createRadialGradient(h, h, 0, h, h, h);
  r.addColorStop(0, inner); r.addColorStop(0.25, 'rgba(255,190,110,.35)'); r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Bayangan kontak lembut (blob) */
export function blobTexture(size = 256) {
  const c = canvas(size, size), g = c.getContext('2d');
  const h = size / 2;
  const r = g.createRadialGradient(h, h, h * 0.15, h, h, h);
  r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.6, 'rgba(0,0,0,.35)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/** Noda gosong di meja setelah kertas dibakar */
export function scorchTexture(size = 512) {
  const c = canvas(size, size), g = c.getContext('2d');
  const h = size / 2;
  for (let i = 0; i < 60; i++) {
    const x = h + rand(-h * 0.55, h * 0.55), y = h + rand(-h * 0.7, h * 0.7), rr = rand(h * 0.12, h * 0.4);
    const r = g.createRadialGradient(x, y, 0, x, y, rr);
    r.addColorStop(0, `rgba(12,8,5,${rand(0.18, 0.4)})`); r.addColorStop(1, 'rgba(12,8,5,0)');
    g.fillStyle = r; g.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(c);
}
