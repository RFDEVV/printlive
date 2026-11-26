// Halaman /live: Browser Source (Streamlabs/OBS) dan Studio (di dalam dashboard admin).
import { io } from '/vendor/socket.io/socket.io.esm.min.js';
import { PrintStage } from './stage3d.js';
import { Sfx, MusicPlayer } from './audio.js';
import { LiveState } from './state.js';
import { Compositor } from './compositor.js';
import { Studio, workerTimer } from './studio.js';

const Q = new URLSearchParams(location.search);
const KEY = Q.get('key') || '';
const STUDIO = Q.has('studio');
const BACKGROUND = Q.has('background');
const PREVIEW = Q.has('preview') && !STUDIO;
const STUDIO_PREVIEW = STUDIO && Q.has('preview') && !BACKGROUND;
const CAPTURE_UA = /OBS|Streamlabs|XSplit|vMix/i.test(navigator.userAgent);
const canvas = document.getElementById('c');
const errBox = document.getElementById('err');
if (STUDIO || PREVIEW) document.body.classList.add('pv');
const showErr = (m) => { errBox.textContent = m; errBox.style.display = 'block'; console.error(m); };

const state = new LiveState();
const sfx = new Sfx();
let sceneSel = Q.get('scene') || '';
let store = null;
let fit = () => {};

const socket = io('/overlay', { auth: { key: KEY, preview: PREVIEW || STUDIO_PREVIEW, publisherToken: Q.get('publisherToken') || '' }, transports: ['websocket', 'polling'] });
socket.on('connect_error', (e) => showErr('Tidak bisa terhubung: ' + e.message + (KEY ? '' : ' (butuh ?key=TOKEN)')));

// Quality default: medium seimbang untuk performa baik, gunakan 'low' di URL untuk lebih ringan
// Contoh: http://localhost:3000/live/?q=low
const quality = Q.get('q') || (STUDIO || BACKGROUND ? 'low' : 'medium');
const stage = new PrintStage({
  quality, sfx, getQueue: () => state.queue.n,
  onStatus: (t, k) => state.setStatus(t, k),
});

const comp = new Compositor({ canvas, state, stage, getKey: () => KEY, mode: STUDIO || PREVIEW ? 'editor' : 'live' });
comp.headless = BACKGROUND;
if (Number(Q.get('sm'))) comp.stageMax = Number(Q.get('sm'));

let studio = null;
if (STUDIO) {
  studio = new Studio({ socket, compositor: comp, sfx, onChange: (s) => {
    if (parent !== window) parent.postMessage({ t: BACKGROUND ? 'runner' : 'studio', s }, location.origin);
    const sc = previewScale(); if (comp.scale !== sc) { comp.setScale(sc); fit(); }
    syncStudioBackground();
  } });
  window.studio = studio;
}
window.comp = comp; window.stage = stage; window.live = { state, sfx, socket };
window.__cpuLoad = (share, budget) => comp.setCpu(share, budget);
window.__webList = () => comp.webList();
window.__webFrame = (id, b64, mime) => comp.setWebFrame(id, b64, mime);

const gate = document.getElementById('gate');
const AUDIO_ON = !(PREVIEW || STUDIO_PREVIEW);
let gateTimer = 0;
// Jika monitor musik dashboard dimatikan, preview studio yang memutar lagunya.
const MONITOR_ON = (() => { try { return localStorage.getItem('printlive.monitor') !== '0'; } catch { return true; } })();

const player = new MusicPlayer({
  getKey: () => KEY,
  sfx,
  onEnded: (id) => { if (!PREVIEW && !STUDIO_PREVIEW) socket.emit('music:ended', { id }); },
  onBlocked: (b) => { gate.style.display = b && !CAPTURE_UA ? 'flex' : 'none'; },
  // Preview hanya senyap saat TIDAK siaran. Begitu mulai siaran (mode browser /
  // headless) lagu harus benar-benar diputar agar ikut tertangkap ke RTMP.
  silent: PREVIEW || STUDIO_PREVIEW,
  volume: 0.45,
});

function showGateIfNeeded() {
  if (!AUDIO_ON || CAPTURE_UA) return;
  if (sfx.running) { gate.style.display = 'none'; return; }
  gate.style.display = 'flex';
}
async function unlockAudio() {
  const ok = await sfx.resume();
  if (ok) {
    player.route(sfx);
    studio?.resumeAudio();
    stage.resumeTts();
    player.tryPlay();
    gate.style.display = 'none';
    studio?.emit();
  }
  return ok;
}
gate.onclick = unlockAudio;
addEventListener('pointerdown', () => { unlockAudio(); });
addEventListener('keydown', () => { unlockAudio(); });
if (STUDIO) player.el.addEventListener('loadstart', () => player.route(sfx));
// Musik & SFX selalu lewat bus WebAudio agar benar-benar terdengar dan ikut
// tertangkap siaran (bukan sekadar indikator level).
if (AUDIO_ON) {
  sfx.ensure();
  // Publisher (STUDIO/headless) merutekan musik ke bus agar ikut siaran.
  // Halaman Browser Source biasa tetap memakai <audio> langsung (paling andal di OBS).
  if (STUDIO) player.route(sfx);
  setTimeout(showGateIfNeeded, 1200);
  gateTimer = setInterval(showGateIfNeeded, 2000);
} else if (PREVIEW) sfx.setMuted(true); // preview non-studio saja yang dibisukan

const webFrames = new Map();
function syncWebLayers(sc) {
  const alive = new Set();
  if (sc && !BACKGROUND) {
    const k = Math.min(innerWidth / sc.w, innerHeight / sc.h);
    const ox = (innerWidth - sc.w * k) / 2;
    const oy = (innerHeight - sc.h * k) / 2;
    for (const L of sc.layers || []) {
      if (L.type !== 'web' || !L.visible || !L.url) continue;
      alive.add(L.id);
      let ifr = webFrames.get(L.id);
      if (!ifr) {
        ifr = document.createElement('iframe');
        ifr.setAttribute('allowtransparency', 'true');
        ifr.setAttribute('scrolling', 'no');
        ifr.setAttribute('allow', STUDIO_PREVIEW ? 'fullscreen' : 'autoplay; fullscreen');
        ifr.style.cssText = 'position:fixed;border:0;pointer-events:none;z-index:4;color-scheme:normal;background:transparent';
        ifr.addEventListener('load', () => {
          // Jika overlay berasal dari origin yang sama, paksa latar transparan
          // agar konten teks/animasi tetap terlihat tanpa kotak hitam.
          try {
            const d = ifr.contentDocument;
            if (d && d.head && !d.getElementById('pl-transparent')) {
              const st = d.createElement('style');
              st.id = 'pl-transparent';
              st.textContent = 'html,body{background:transparent!important}';
              d.head.appendChild(st);
            }
          } catch { /* lintas origin: biarkan pengaturan overlay aslinya */ }
        });
        document.body.appendChild(ifr);
        webFrames.set(L.id, ifr);
      }
      ifr.style.background = L.transparent === false ? (L.bg || '#0d1019') : 'transparent';
      ifr.style.backgroundColor = ifr.style.background;
      if (ifr.dataset.url !== L.url) { ifr.dataset.url = L.url; ifr.src = L.url; }
      ifr.style.left = Math.round(ox + L.x * k) + 'px';
      ifr.style.top = Math.round(oy + L.y * k) + 'px';
      ifr.style.width = Math.round(L.w * k) + 'px';
      ifr.style.height = Math.round(L.h * k) + 'px';
      ifr.style.opacity = String(L.opacity ?? 1);
    }
  }
  for (const [id, ifr] of webFrames) {
    if (!alive.has(id)) { ifr.remove(); webFrames.delete(id); }
  }
}

/* ---------- Layar: ukur kanvas agar muat di jendela ---------- */
fit = () => {
  const sc = comp.scene; if (!sc) return;
  const k = Math.min(innerWidth / sc.w, innerHeight / sc.h);
  canvas.style.width = Math.round(sc.w * k) + 'px';
  canvas.style.height = Math.round(sc.h * k) + 'px';
  syncWebLayers(sc);
};
addEventListener('resize', fit);

function previewScale() {
  if (STUDIO && studio?.live.want && studio.outputScale) return studio.outputScale;
  return Number(Q.get('s')) || (STUDIO ? (studio?.live.state === 'live' || studio?.live.state === 'retry' ? 1 : 0.5) : PREVIEW ? 0.5 : 1);
}

function applyScene(sc) {
  if (!sc) return;
  comp.setScene(sc, previewScale());
  fit();
}

function pickScene() {
  if (!store) return null;
  return store.scenes.find((s) => s.id === sceneSel) || store.scenes.find((s) => s.id === store.activeId) || store.scenes[0];
}

socket.on('layout', (st) => {
  store = st;
  if (STUDIO && window.__editing) return; // Studio mengikuti scene yang dikirim admin
  applyScene(pickScene());
});

addEventListener('message', (e) => {
  if (e.origin !== location.origin) return;
  const m = e.data || {};
  if (m.t === 'scene') { window.__editing = true; comp.selectedId = m.selected || null; applyScene(m.scene); }
  else if (m.t === 'guides') comp.showGuides = !!m.on;
  else if (m.t === 'scale') { comp.setScale(m.scale); fit(); }
  else if (m.t === 'studioVisibility') {
    studioPageActive = !!m.active;
    if (STUDIO_PREVIEW && !studioPageActive) stage.skip();
  }
  else if (m.t === 'unlockAudio') { unlockAudio(); }
});

/* ---------- Event dari server ---------- */
socket.on('config', ({ display, music, channel }) => {
  state.setDisplay(display, channel);
  stage.applyDisplay(display);
  sfx.setVolume(display.sfxVolume ?? 0.7);
  if (music) player.setVolume(music.volume);
});
socket.on('job', (job) => {
  stage.run(job).catch((e) => console.error(e)).finally(() => {
    // Selalu kirim job:done agar antrian server langsung lanjut ke job berikutnya tanpa nunggu timeout!
    socket.emit('job:done', { id: job.id });
  });
});
socket.on('skip', () => stage.skip());
// Server melaporkan encoder tertinggal (speed < 1): turunkan kualitas 3D satu tingkat.
socket.on('pub:eco', () => { if (comp.eco.on) { comp.eco.level = Math.min(5, comp.eco.level + 1); comp.eco.lastChange = performance.now(); comp._stageFresh = false; } });
socket.on('immediate', (m) => {
  if (m.kind === 'tap') state.tap(Math.min(8, m.count || 1));
  else if (m.kind === 'alert') { state.addAlert(m); sfx.play('chime'); }
  else if (m.kind === 'farewell') { state.setFarewell(m); sfx.play('chime'); }
  else if (m.kind === 'rain') state.addRain(m.emoji, m.amount);
  else if (m.kind === 'ticker') state.addTicker(m.text);
  else {
    if (m.kind === 'tts' && !sfx.running && !PREVIEW && !STUDIO_PREVIEW && !CAPTURE_UA) gate.style.display = 'flex';
    stage.immediate(m);
  }
});
socket.on('queue', (q) => state.setQueue(q.queue));
socket.on('feed', (f) => state.addFeed(f));
socket.on('stats', (s) => state.setStats(s));
socket.on('music:state', (s) => { state.setNowPlaying(s); player.apply(s); });
socket.on('timer:update', (t) => { state.timer = t; });
socket.on('timer:end', () => {
  state.timer = { seconds: 0, running: false };
  state.addAlert({ title: 'WAKTU LIVE HABIS!', sub: 'Terima kasih sudah menonton 🙏', seconds: 8, color: '#ff4d6d' });
  if (STUDIO && studio?.live?.state === 'live') studio.stopLive();
});
socket.on('tts', (m) => stage.immediate({ kind: 'tts', text: m.text }));
socket.on('ai:reply', (m) => state.addAlert({ title: `🤖 Jawab ${m.user}`, sub: m.reply, seconds: 6, color: '#22d3ee' }));
socket.on('donation', (d) => {
  state.addAlert({ title: `💰 Donasi ${d.name} (${d.platform})`, sub: `Rp${Number(d.amount).toLocaleString()} → +${Math.round((d.addSec || 0) / 60)} menit!`, seconds: 6, color: '#2ee59d' });
  sfx.play('chime');
});

/* ---------- Pemulihan audio & statistik (dipanggil publisher server tiap ~1,5 dtk) ---------- */
window.__audioHeal = () => {
  const el = player.el;
  const s = player.state;
  const out = { ctx: sfx.ctx ? sfx.ctx.state : 'none', level: Math.round(sfx.getMasterLevel() * 100) / 100, muted: !!sfx.muted, music: null, fps: Math.round(comp.stats.fps || 0), ms: Math.round((comp.stats.ms || 0) * 10) / 10, eco: comp.eco.on ? comp.eco.level : -1, stage: comp.stageSize, live: studio?.live?.state || '' };
  try {
    if (sfx.ctx && sfx.ctx.state !== 'running') sfx.resume();
    if (s && s.playing && s.trackId) {
      out.music = { paused: el.paused, t: Math.round(el.currentTime), err: el.error ? el.error.code : 0, rs: el.readyState };
      if (el.error) player.currentId = null; // paksa muat ulang lagu
      if (el.paused || el.error) player.apply(s);
    }
  } catch (e) { out.err = String(e.message || e); }
  return out;
};

/* ---------- Loop ---------- */
let last = performance.now();
let studioPageActive = true;
let syncStudioBackground = () => {};
function tick() {
  const now = performance.now();
  const dt = (now - last) / 1000; last = now;
  try { comp.frame(dt); } catch (e) { console.error(e); }
}

(async () => {
  try {
    await stage.init();
    if (BACKGROUND && !comp.scene) {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Scene belum diterima dari server')), 10000);
        socket.once('layout', () => { clearTimeout(timeout); resolve(); });
      });
    }
    window.__ready = true;
    if (BACKGROUND) {
      // Renderer server (headless Chromium) harus punya AudioContext aktif sejak
      // awal, kalau tidak audio ikut hilang dari siaran RTMP.
      for (let i = 0; i < 20 && !sfx.running; i++) {
        await sfx.resume();
        if (!sfx.running) await new Promise((r) => setTimeout(r, 250));
      }
      player.route(sfx);
    }
    if (BACKGROUND && studio) {
      studio.goLive({
        fps: Number(Q.get('fps')) || 30,
        videoKbps: Number(Q.get('videoKbps')) || 4500,
        maxDimension: Number(Q.get('maxDimension')) || 1920,
        eco: Number(Q.get('eco')) || 0,
        codec: Q.get('codec') || '',
      }).catch((e) => showErr('Publisher server gagal: ' + e.message));
    }
    if (STUDIO) {
      let bgTimer = null;
      const startBg = () => {
        // Saat tab disembunyikan tetap kirim frame ke encoder (captureStream),
        // tapi cukup pada fps encoder agar CPU tidak terbebani.
        const fps = Math.max(1, Number(studio?.fps) || 30);
        if (!bgTimer && document.hidden && studio?.live.want) bgTimer = workerTimer(() => { if (document.hidden && studio?.live.want) tick(); }, 1000 / fps);
      };
      const stopBg = () => { if (bgTimer) { bgTimer.stop(); bgTimer = null; } };
      const syncBgTimer = () => { if (document.hidden && studio?.live.want) startBg(); else stopBg(); };
      syncStudioBackground = syncBgTimer;
      document.addEventListener('visibilitychange', syncBgTimer);
      syncBgTimer();
      // Saat siaran (atau renderer server) render DIKUNCI ke fps encoder: render lebih cepat dari
      // fps encoder hanya membuang CPU. Preview biasa mengikuti refresh layar. Akumulator menjaga
      // rata-rata fps tepat (mis. 24/30) walau rAF berjalan 60 Hz.
      let nextAt = 0;
      const loop = () => {
        const live = !!studio?.live.want;
        const visible = studioPageActive && !document.hidden;
        if (!document.hidden && (live || visible)) {
          if (live || BACKGROUND) {
            const iv = 1000 / Math.max(1, Number(studio?.fps) || 30);
            const now = performance.now();
            if (now >= nextAt - 3) { nextAt = Math.max(nextAt + iv, now - iv); tick(); }
          } else tick();
        }
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      setInterval(() => {
        if (STUDIO && !BACKGROUND && (studioPageActive || studio?.live.want)) {
          parent.postMessage({ t: 'perf', fps: comp.stats.fps, ms: comp.stats.ms }, location.origin);
          parent.postMessage({ t: 'audioLevel', master: sfx.getMasterLevel(), running: !!sfx.running }, location.origin);
        }
      }, 500);
      parent.postMessage({ t: 'ready' }, location.origin);
    } else {
      let bgTimer = null;
      const syncBg = () => {
        if (document.hidden && !bgTimer) bgTimer = workerTimer(() => { if (document.hidden) tick(); }, 1000 / 30);
        else if (!document.hidden && bgTimer) { bgTimer.stop(); bgTimer = null; }
      };
      document.addEventListener('visibilitychange', syncBg);
      syncBg();
      const loop = () => {
        if (!document.hidden) tick();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
  } catch (e) { showErr('Gagal memulai: ' + e.message); }
})();
