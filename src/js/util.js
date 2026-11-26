// Utilitas kecil: easing, tween berbasis dt (ikut loop render), RNG, noise yang sama dengan GLSL.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const ease = {
  linear: (t) => t,
  in: (t) => t * t * t,
  inQuad: (t) => t * t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t) => {
    const c1 = 1.55;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -9 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1;
  },
  outBounce: (t) => {
    const n1 = 7.5625, d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
};

/** Mesin tween. Jika `abort.cancelled` true, semua tween job itu langsung diselesaikan (fast-forward). */
export class Tweens {
  constructor() {
    this.list = [];
    this.abort = null; // abort-token aktif untuk tween yang baru dibuat
    this.time = 0;
  }

  tween(duration, fn, easing = ease.linear) {
    return new Promise((resolve) => {
      this.list.push({ t: 0, dur: Math.max(0.0001, duration), fn, easing, resolve, abort: this.abort });
    });
  }

  wait(sec) {
    return this.tween(sec, () => {});
  }

  update(dt) {
    this.time += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      if (tw.abort && tw.abort.cancelled) {
        tw.fn(1);
        this.list.splice(i, 1);
        tw.resolve();
        continue;
      }
      tw.t += dt;
      const k = clamp(tw.t / tw.dur);
      tw.fn(tw.easing(k), k);
      if (k >= 1) {
        this.list.splice(i, 1);
        tw.resolve();
      }
    }
  }
}

/* ---- Noise deterministik (identik dengan versi GLSL di paper.js) ---- */
const fract = (x) => x - Math.floor(x);
export function hash21(x, y) {
  let px = fract(x * 123.34);
  let py = fract(y * 456.21);
  const d = px * (px + 45.32) + py * (py + 45.32);
  px += d; py += d;
  return fract(px * py);
}
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash21(ix, iy), b = hash21(ix + 1, iy), c = hash21(ix, iy + 1), d = hash21(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
export function fbm(x, y) {
  let v = 0, a = 0.5;
  for (let i = 0; i < 4; i++) {
    v += a * vnoise(x, y);
    x = x * 2.03 + 17.1; y = y * 2.03 + 9.2;
    a *= 0.5;
  }
  return v;
}

export function hexToRgb(hex) {
  const h = String(hex || '#ffffff').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (hex, a = 1) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
export function shade(hex, amt) {
  const [r, g, b] = hexToRgb(hex);
  const f = (v) => Math.round(clamp(v + 255 * amt, 0, 255));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

/* ---- Pemuat gambar dengan cache & fallback ---- */
const imgCache = new Map();
export function loadImage(src, timeout = 5000) {
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => reject(new Error('timeout')), timeout);
    img.onload = () => { clearTimeout(t); resolve(img); };
    img.onerror = () => { clearTimeout(t); reject(new Error('load error')); };
    img.src = src;
  });
  imgCache.set(src, p);
  p.catch(() => imgCache.delete(src));
  if (imgCache.size > 120) imgCache.delete(imgCache.keys().next().value);
  return p;
}

export function avatarUrl(user) {
  const seed = encodeURIComponent((user && (user.username || user.name)) || 'guest');
  const a = user && user.avatar;
  if (!a) return `/avatar/gen/${seed}.svg`;
  if (a.startsWith('/')) return a;
  return `/avatar?u=${encodeURIComponent(a)}&seed=${seed}`;
}

export async function loadAvatar(user) {
  try {
    return await loadImage(avatarUrl(user));
  } catch {
    return loadImage(`/avatar/gen/${encodeURIComponent((user && (user.username || user.name)) || 'guest')}.svg`).catch(() => null);
  }
}

export async function loadGiftImage(gift) {
  if (!gift || !gift.image) return null;
  try {
    return await loadImage(gift.image.startsWith('/') ? gift.image : `/avatar?u=${encodeURIComponent(gift.image)}`, 3500);
  } catch { return null; }
}
