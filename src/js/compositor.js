// Kompositor 2D: menggabungkan panggung 3D, video/kamera, gambar/GIF, teks, dan widget menjadi satu kanvas.
// Kanvas ini dipakai sebagai Browser Source (Streamlabs/OBS) maupun sumber siaran langsung (RTMP).
import { drawWidget, drawFx, rr, syncImg } from './widgets.js';

// Level hemat render 3D: kadens (fps) saat ada aksi / idle dan pengali resolusi.
// Level 0 (default) = standar, Level 5 = sangat hemat (seperti game mobile sederhana)
const ECO = [
  { active: 45, idle: 10, res: 1.0 },   // Level 0: keseimbangan (45 FPS saat aktif, 10 FPS idle)
  { active: 35, idle: 8,  res: 0.9 },   // Level 1: ringan
  { active: 30, idle: 6,  res: 0.85 },  // Level 2: sedang (default)
  { active: 24, idle: 4,  res: 0.7 },   // Level 3: hemat
  { active: 18, idle: 3,  res: 0.5 },   // Level 4: sangat hemat
  { active: 12, idle: 2,  res: 0.35 },  // Level 5: ekstrem (hanya untuk device sangat rendah)
];
const STAGE_MAX_DEFAULT = 720; // Diurunkan dari 960 agar tetap stabil di quality medium/low

function fitRect(sw, sh, dw, dh, mode) {
  if (mode === 'fill') return [0, 0, dw, dh, 0, 0, sw, sh];
  const k = mode === 'contain' ? Math.min(dw / sw, dh / sh) : Math.max(dw / sw, dh / sh);
  const w = sw * k, h = sh * k;
  if (mode === 'contain') return [(dw - w) / 2, (dh - h) / 2, w, h, 0, 0, sw, sh];
  // cover: potong sumber
  const cw = dw / k, ch = dh / k;
  return [0, 0, dw, dh, (sw - cw) / 2, (sh - ch) / 2, cw, ch];
}

let hlsPromise = null;
function loadHls() {
  if (!hlsPromise) {
    hlsPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = '/vendor/hls/hls.min.js';
      s.onload = () => res(window.Hls); s.onerror = () => rej(new Error('hls.js gagal dimuat'));
      document.head.appendChild(s);
    });
  }
  return hlsPromise;
}

export class Compositor {
  constructor({ canvas, state, stage, getKey, resolveStream, mode = 'live' }) {
    this.canvas = canvas;
    // desynchronized: kanvas tidak menunggu vsync compositor -> latensi lebih rendah
    this.g = canvas.getContext('2d', { alpha: true, desynchronized: true });
    this.state = state;
    this.stage = stage;
    this.getKey = getKey || (() => '');
    this.resolveStream = resolveStream || (() => null); // 'screen' | 'camera' -> MediaStream
    this.mode = mode; // 'live' | 'editor'
    this.headless = false;
    this.scene = null;
    this.scale = 1;
    this.res = new Map(); // layerId -> {kind, el, key}
    this.holder = document.createElement('div');
    this.holder.style.cssText = 'position:fixed;left:-99999px;top:0;width:8px;height:8px;overflow:hidden;opacity:.01;pointer-events:none';
    document.body.appendChild(this.holder);
    this.t = 0;
    this.stageSize = '';
    this.showGuides = false;
    this.selectedId = null;
    this.stats = { fps: 0, ms: 0 };
    this._fa = 0; this._fn = 0;
    this.dyn = 1;
    // Mode hemat CPU (server tanpa GPU): 3D dirender dengan kadens adaptif & resolusi turun-naik otomatis.
    this.eco = { on: false, level: 0, min: 0, target: 30, lastChange: 0, okSince: 0 };
    this.webFrames = new Map(); // id -> ImageBitmap hasil tangkapan server untuk layer web
  }

  setScene(scene, scale = this.scale) {
    this.scene = scene;
    this.scale = scale;
    const w = Math.round(scene.w * scale), h = Math.round(scene.h * scale);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    // sinkronkan sumber
    const alive = new Set();
    for (const L of scene.layers) {
      if (L.type !== 'image' && L.type !== 'video') continue;
      alive.add(L.id);
      this.ensureRes(L);
    }
    for (const [id, r] of this.res) if (!alive.has(id)) { this.disposeRes(r); this.res.delete(id); }
  }

  setScale(scale) { if (this.scene) this.setScene(this.scene, scale); else this.scale = scale; }

  mediaUrl(L) {
    if (L.media) return `/media-file/${L.media}?key=${encodeURIComponent(this.getKey())}`;
    return L.url || '';
  }

  ensureRes(L) {
    const url = L.type === 'video' && (L.source === 'screen' || L.source === 'camera') ? `stream:${L.source}` : this.mediaUrl(L);
    const sig = `${L.type}|${url}|${L.loop}|${L.muted}`;
    let r = this.res.get(L.id);
    if (r && r.sig === sig) return r;
    if (r) { this.disposeRes(r); this.res.delete(L.id); }
    r = { sig, kind: L.type, el: null, ok: false, hls: null, url };
    this.res.set(L.id, r);
    if (!url) return r;
    if (L.type === 'image') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { r.ok = true; };
      img.onerror = () => { r.err = true; };
      img.src = url;
      this.holder.appendChild(img); // agar GIF beranimasi
      r.el = img;
    } else if (url.startsWith('stream:')) {
      r.stream = url.slice(7);
      r.el = null;
    } else {
      const v = document.createElement('video');
      v.crossOrigin = 'anonymous'; v.playsInline = true; v.muted = true; v.loop = L.loop !== false; v.autoplay = true;
      v.addEventListener('loadeddata', () => { r.ok = true; });
      v.addEventListener('error', () => { r.err = true; });
      this.holder.appendChild(v);
      r.el = v;
      if (/\.m3u8(\?|$)/i.test(url)) {
        loadHls().then((Hls) => {
          if (Hls.isSupported()) { const h = new Hls({ lowLatencyMode: true }); r.hls = h; h.loadSource(url); h.attachMedia(v); h.on(Hls.Events.ERROR, (e, d) => { if (d.fatal) r.err = true; }); }
          else v.src = url;
        }).catch(() => { r.err = true; });
      } else v.src = url;
      v.play().catch(() => {});
    }
    return r;
  }

  disposeRes(r) {
    try { r.hls?.destroy(); } catch { /* abaikan */ }
    if (r.el) { try { r.el.pause?.(); r.el.removeAttribute?.('src'); r.el.load?.(); } catch { /* abaikan */ } r.el.remove(); }
  }

  /** Elemen video untuk layer 'screen'/'camera' (disediakan Studio). */
  streamEl(kind) { return this.resolveStream(kind); }

  frame(dt) {
    const t0 = performance.now();
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const sc = this.scene;
    if (!sc) return;
    const g = this.g;
    g.imageSmoothingEnabled = true;
    // 'low' jauh lebih cepat saat memperbesar kanvas 3D; hanya mode editor yang butuh 'medium'
    g.imageSmoothingQuality = this.mode === 'editor' && !this.publishing ? 'medium' : 'low';
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (sc.bg && sc.bg !== 'transparent') { g.fillStyle = sc.bg; g.fillRect(0, 0, sc.w, sc.h); }
    else if (this.mode === 'editor') { if (this.publishing) { g.fillStyle = '#000'; g.fillRect(0, 0, sc.w, sc.h); } else this.checker(g, sc.w, sc.h); }

    // render 3D satu kali (layer stage3d pertama yang terlihat menentukan ukuran)
    const stageLayer = sc.layers.find((l) => l.type === 'stage3d' && l.visible);
    if (this.stage) {
      if (stageLayer) {
        const resMul = this.publishing ? 1 : this.mode === 'live' ? 1 : Math.max(0.75, Math.min(1, this.scale * 1.4));
        const E = this.eco.on ? ECO[this.eco.level] : null;
        const k = Math.min(1, (this.stageMax || STAGE_MAX_DEFAULT) / Math.max(stageLayer.w, stageLayer.h)) * resMul * (E ? E.res : 1);
        const pw = Math.max(64, Math.round(stageLayer.w * k / 32) * 32), ph = Math.max(64, Math.round(stageLayer.h * k / 32) * 32);
        if (`${pw}x${ph}` !== this.stageSize) { this.stageSize = `${pw}x${ph}`; this.stage.setSize(pw, ph); this._stageFresh = false; }
        // Kadens render 3D: penuh saat ada aksi, jarang saat idle. Frame di antaranya memakai salinan terakhir.
        this._stageAcc = (this._stageAcc || 0) + dt;
        const nowMs = performance.now();
        const active = this.stage.active ? this.stage.active() : true;
        const want = E ? (active ? E.active : E.idle) : 1000;
        const due = !E || !this._stageFresh || nowMs - (this._stageAt || 0) >= 1000 / want - 3;
        if (due) {
          this.stage.tick(this._stageAcc); this._stageAcc = 0; this._stageAt = nowMs;
          if (E) {
            const c = this.stage.canvas;
            if (!this._sc) { this._sc = document.createElement('canvas'); this._scg = this._sc.getContext('2d'); }
            if (this._sc.width !== c.width || this._sc.height !== c.height) { this._sc.width = c.width; this._sc.height = c.height; }
            this._scg.drawImage(c, 0, 0);
            this._stageFresh = true;
          }
        }
      } else { if (this.stageSize !== '64x64') { this.stageSize = '64x64'; this.stage.setSize(64, 64); this._stageFresh = false; } this.stage.tick(dt); }
    }
    this.state.update(dt);

    for (const L of sc.layers) {
      if (!L.visible) continue;
      g.save();
      const cx = L.x + L.w / 2, cy = L.y + L.h / 2;
      g.translate(cx, cy);
      if (L.rot) g.rotate((L.rot * Math.PI) / 180);
      g.translate(-L.w / 2, -L.h / 2);
      g.globalAlpha = L.opacity ?? 1;
      if (L.blend && L.blend !== 'source-over') g.globalCompositeOperation = L.blend;
      try { this.drawLayer(g, L, stageLayer); } catch (e) { console.error('layer', L.name, e); }
      g.restore();
    }
    try { drawFx(g, sc, this.state); } catch (e) { console.error('fx', e); }
    // Banner pamit (perintah !akhiri): memenuhi layar.
    if (this.state.farewell) {
      const f = this.state.farewell;
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = 'rgba(8,10,16,.85)';
      g.fillRect(0, 0, this.canvas.width, this.canvas.height);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#ffffff';
      g.font = `900 ${Math.max(40, Math.round(this.canvas.width / 7))}px Poppins, "Segoe UI", Arial, sans-serif`;
      g.fillText(f.title, this.canvas.width / 2, this.canvas.height / 2 - Math.round(this.canvas.height * 0.06));
      g.fillStyle = '#ffd7e2';
      g.font = `600 ${Math.max(22, Math.round(this.canvas.width / 16))}px Poppins, "Segoe UI", Arial, sans-serif`;
      g.fillText(f.sub, this.canvas.width / 2, this.canvas.height / 2 + Math.round(this.canvas.height * 0.08));
      g.restore();
    }
    if (this.showGuides && !this.publishing) this.guides(g, sc);

    const ms = performance.now() - t0;
    this._fa += ms; this._fn++;
    this._rn = (this._rn || 0) + 1;
    if (this.t - (this._st || 0) > 1) {
      this.stats = { ms: this._fa / this._fn, fps: this._fn / (this.t - (this._st || 0)) };
      this._st = this.t; this._fa = 0; this._fn = 0;
      this.govern();
    }
  }

  /** Pengatur kualitas: turunkan level hemat bila FPS nyata di bawah target, naikkan perlahan bila lega. */
  govern() {
    const E = this.eco;
    if (!E.on) return;
    const now = performance.now();
    const real = this._rn / Math.max(0.2, (now - (this._rt || now - 1000)) / 1000);
    this._rt = now; this._rn = 0;
    this.stats.fps = real;
    const target = E.target;
    // Anggaran CPU (persen dari seluruh inti, diukur server): lewat anggaran → hemat lebih; longgar lama → naik lagi.
    if (E.cpu != null && E.budget) {
      if (E.cpu > E.budget * 1.08 && E.level < ECO.length - 1 && now - E.lastChange > 3500) { E.level++; E.lastChange = now; E.okSince = 0; this._stageFresh = false; return; }
      if (E.cpu < E.budget * 0.72 && real >= target * 0.97 && now - E.lastChange > 20000 && E.level > E.min) { E.level--; E.lastChange = now; this._stageFresh = false; return; }
      if (E.cpu >= E.budget * 0.72) { E.okSince = 0; return; }
    }
    if (real < target * 0.9 && E.level < ECO.length - 1 && now - E.lastChange > 1200) {
      E.level++; E.lastChange = now; E.okSince = 0; this._stageFresh = false;
    } else if (real >= target * 0.97 && this.stats.ms < (1000 / target) * 0.55) {
      if (!E.okSince) E.okSince = now;
      if (now - E.okSince > 12000 && E.level > E.min) { E.level--; E.lastChange = now; E.okSince = now; this._stageFresh = false; }
    } else E.okSince = 0;
  }

  setCpu(share, budget) {
    this.eco.cpu = Number.isFinite(share) ? share : null;
    this.eco.budget = Number(budget) || 0;
  }

  /** Dipakai live.js untuk mengaktifkan mode hemat. */
  setEco({ on = true, level = 0, target = 30 } = {}) {
    this.eco = { on, level, min: Math.min(level, 2), target, lastChange: performance.now(), okSince: 0, cpu: this.eco?.cpu ?? null, budget: this.eco?.budget ?? 0 };
  }

  /** Daftar layer web yang perlu ditangkap server (halaman headless tidak bisa merender iframe ke kanvas). */
  webList() {
    const sc = this.scene; if (!sc) return [];
    return sc.layers.filter((L) => L.type === 'web' && L.visible && L.url).map((L) => ({ id: L.id, url: L.url, w: Math.round(L.w), h: Math.round(L.h), transparent: L.transparent !== false }));
  }

  async setWebFrame(id, b64, mime) {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const bmp = await createImageBitmap(new Blob([u8], { type: mime || 'image/png' }));
    const old = this.webFrames.get(id);
    this.webFrames.set(id, bmp);
    try { old?.close(); } catch { /* abaikan */ }
  }

  clipRound(g, L) {
    if (L.radius > 0) { rr(g, 0, 0, L.w, L.h, L.radius); g.clip(); } else { g.beginPath(); g.rect(0, 0, L.w, L.h); g.clip(); }
  }

  drawLayer(g, L, stageLayer) {
    switch (L.type) {
      case 'stage3d': {
        if (L !== stageLayer || !this.stage) return;
        g.save(); this.clipRound(g, L);
        const c = this.eco.on && this._stageFresh && this._sc ? this._sc : this.stage.canvas;
        const [dx, dy, dw, dh, sx, sy, sw, sh] = fitRect(c.width, c.height, L.w, L.h, 'cover');
        g.drawImage(c, sx, sy, sw, sh, dx, dy, dw, dh);
        g.restore();
        return;
      }
      case 'video': this.drawVideo(g, L); return;
      case 'image': {
        const r = this.ensureRes(L);
        const el = r.el;
        if (!el || !r.ok) { if (this.mode === 'editor') this.placeholder(g, L, r.err ? 'Gambar gagal dimuat' : 'Pilih gambar / GIF'); return; }
        g.save(); this.clipRound(g, L);
        const [dx, dy, dw, dh, sx, sy, sw, sh] = fitRect(el.naturalWidth, el.naturalHeight, L.w, L.h, L.fit || 'contain');
        g.drawImage(el, sx, sy, sw, sh, dx, dy, dw, dh);
        g.restore();
        return;
      }
      case 'text': this.drawText(g, L); return;
      case 'shape': {
        rr(g, 0, 0, L.w, L.h, L.radius);
        if (L.fill) { g.fillStyle = L.fill; g.fill(); }
        if (L.stroke && L.strokeW > 0) { g.strokeStyle = L.stroke; g.lineWidth = L.strokeW; g.stroke(); }
        return;
      }
      case 'widget': drawWidget(g, L, this.state); return;
      case 'web': {
        // Halaman headless: server menangkap halaman web (transparan) lalu mengirim bitmapnya.
        const wf = this.headless ? this.webFrames.get(L.id) : null;
        if (wf) {
          g.save(); this.clipRound(g, L);
          g.drawImage(wf, 0, 0, L.w, L.h);
          g.restore();
          return;
        }
        // Di halaman biasa layer web dirender oleh <iframe> transparan di atas kanvas (live.js).
        // Jangan pernah menggambar kotak gelap di sini: kotak itu menutupi overlay yang transparan.
        if (!L.url && this.mode === 'editor' && !this.publishing) {
          g.save();
          g.setLineDash([12, 10]);
          g.strokeStyle = 'rgba(255,255,255,.28)';
          g.lineWidth = 2;
          rr(g, 1, 1, Math.max(1, L.w - 2), Math.max(1, L.h - 2), L.radius || 0);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = 'rgba(255,255,255,.55)';
          g.textAlign = 'center'; g.textBaseline = 'middle';
          g.font = `600 ${Math.max(16, Math.min(40, L.w / 16))}px Poppins, sans-serif`;
          g.fillText('Isi URL Overlay', L.w / 2, L.h / 2);
          g.restore();
        }
        return;
      }
      default:
    }
  }

  drawVideo(g, L) {
    const r = this.ensureRes(L);
    if (r.stream && this.headless) return;
    let el = r.el;
    if (r.stream) el = this.streamEl(r.stream);
    const ready = el && (el.videoWidth > 0) && (el.readyState === undefined || el.readyState >= 2);
    if (!ready) {
      if (r.stream) {
        // Di Browser Source: biarkan transparan (lubang) agar game dari Streamlabs/OBS terlihat. Di Studio: placeholder.
        if (this.mode === 'editor' || this.studio) this.placeholder(g, L, r.stream === 'camera' ? 'Kamera belum aktif — buka tab Siaran' : 'Layar game belum dibagikan — buka tab Siaran');
        return;
      }
      if (this.mode === 'editor') this.placeholder(g, L, r.err ? 'Video gagal dimuat' : L.url || L.media ? 'Memuat video…' : 'Pilih video / isi URL');
      return;
    }
    g.save(); this.clipRound(g, L);
    if (L.mirror) { g.translate(L.w, 0); g.scale(-1, 1); }
    const [dx, dy, dw, dh, sx, sy, sw, sh] = fitRect(el.videoWidth, el.videoHeight, L.w, L.h, L.fit || 'cover');
    g.drawImage(el, sx, sy, sw, sh, dx, dy, dw, dh);
    g.restore();
  }

  drawText(g, L) {
    g.save();
    if (L.bg) { rr(g, 0, 0, L.w, L.h, L.radius); g.fillStyle = L.bg; g.fill(); }
    g.beginPath(); g.rect(0, 0, L.w, L.h); g.clip();
    const font = `${L.weight} ${L.size}px "${L.font}", Poppins, "Segoe UI", Arial, sans-serif`;
    g.font = font; g.textBaseline = 'middle';
    if (L.shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = Math.max(4, L.size * 0.12); g.shadowOffsetY = Math.max(1, L.size * 0.04); }
    const draw = (txt, x) => {
      if (L.stroke) { g.lineWidth = Math.max(2, L.size * 0.1); g.strokeStyle = L.stroke; g.lineJoin = 'round'; g.strokeText(txt, x, L.h / 2); }
      g.fillStyle = L.color; g.fillText(txt, x, L.h / 2);
    };
    const text = this.expand(L.text);
    if (L.marquee) {
      g.textAlign = 'left';
      const gap = L.size * 3;
      const w = g.measureText(text).width + gap;
      const off = -((this.t * L.speed) % w);
      for (let x = off; x < L.w; x += w) draw(text, x);
    } else {
      const lines = this.wrap(g, text, L.w - 16);
      const lh = L.size * 1.18;
      const y0 = L.h / 2 - ((lines.length - 1) * lh) / 2;
      g.textAlign = L.align;
      const x = L.align === 'left' ? 8 : L.align === 'right' ? L.w - 8 : L.w / 2;
      lines.forEach((ln, i) => {
        const yy = y0 + i * lh;
        if (L.stroke) { g.lineWidth = Math.max(2, L.size * 0.1); g.strokeStyle = L.stroke; g.lineJoin = 'round'; g.strokeText(ln, x, yy); }
        g.fillStyle = L.color; g.fillText(ln, x, yy);
      });
    }
    g.restore();
  }

  /** Variabel dinamis dalam teks: {likes} {followers} {viewers} {gifts} {diamonds} {channel} {time} */
  expand(t) {
    const s = this.state.stats;
    const map = {
      likes: s.likes, followers: s.follows, follows: s.follows, viewers: s.viewers, gifts: s.gifts, diamonds: s.diamonds, chats: s.chats,
      channel: this.state.channel ? '@' + this.state.channel : '', time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace('.', ':'),
      lastFollower: this.state.board?.lastFollower?.name || '-', topGifter: this.state.board?.gifters?.[0]?.name || '-',
    };
    return String(t || '').replace(/\{(\w+)\}/g, (m, k) => (k in map ? String(map[k] ?? 0) : m));
  }

  wrap(g, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const w of para.split(/\s+/)) {
        const t = line ? line + ' ' + w : w;
        if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
      }
      out.push(line);
    }
    return out.slice(0, 12);
  }

  placeholder(g, L, label) {
    g.save(); this.clipRound(g, L);
    g.fillStyle = 'rgba(16,18,26,.92)'; g.fillRect(0, 0, L.w, L.h);
    if (this.publishing) { g.restore(); return; }
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 2;
    const s = 44;
    g.beginPath(); for (let i = -L.h; i < L.w; i += s) { g.moveTo(i, 0); g.lineTo(i + L.h, L.h); } g.stroke();
    g.fillStyle = 'rgba(255,255,255,.82)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = Math.max(18, Math.min(44, L.w / 14));
    g.font = `600 ${fs}px Poppins, sans-serif`;
    const lines = this.wrap(g, label, L.w - 40);
    lines.forEach((ln, i) => g.fillText(ln, L.w / 2, L.h / 2 + (i - (lines.length - 1) / 2) * fs * 1.3));
    g.restore();
  }

  checker(g, w, h) {
    // Pola di-cache: menggambar ~1300 kotak per frame adalah pembunuh FPS.
    if (!this._chk) {
      const s = 40;
      const c = document.createElement('canvas');
      c.width = s * 2; c.height = s * 2;
      const x = c.getContext('2d');
      x.fillStyle = '#202228'; x.fillRect(0, 0, s * 2, s * 2);
      x.fillStyle = '#2a2c33'; x.fillRect(0, 0, s, s); x.fillRect(s, s, s, s);
      this._chk = g.createPattern(c, 'repeat');
    }
    if (!this._chk) { g.fillStyle = '#202228'; g.fillRect(0, 0, w, h); return; }
    g.fillStyle = this._chk;
    g.fillRect(0, 0, w, h);
  }

  guides(g, sc) {
    g.save();
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 2; g.setLineDash([14, 12]);
    g.strokeRect(0, 0, sc.w, sc.h);
    g.beginPath(); g.moveTo(sc.w / 2, 0); g.lineTo(sc.w / 2, sc.h); g.moveTo(0, sc.h / 2); g.lineTo(sc.w, sc.h / 2); g.stroke();
    g.restore();
  }
}

export { syncImg };
