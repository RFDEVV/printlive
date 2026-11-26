// Efek suara disintesis langsung (tanpa file) + pemutar musik dari server.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.7;
    this.muted = false;
    this.noise = null;
    this.loops = new Set();
    this.masterAn = null;
    this._anBuf = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 4;
      // bus: semua suara (SFX, musik, mic, audio game) lewat sini -> monitor & tap (siaran)
      this.bus = this.ctx.createGain();
      this.mon = this.ctx.createGain();
      this.tap = this.ctx.createMediaStreamDestination();
      this.masterAn = this.ctx.createAnalyser();
      this.masterAn.fftSize = 256;
      this._anBuf = new Uint8Array(this.masterAn.fftSize);
      this.master.connect(comp); comp.connect(this.bus);
      this.bus.connect(this.mon); this.mon.connect(this.ctx.destination);
      this.bus.connect(this.tap);
      this.bus.connect(this.masterAn);
      // Analyser harus tetap "terhubung" ke tujuan lewat gain 0, kalau tidak
      // WebAudio tidak memprosesnya dan level meter selalu 0.
      const anSink = this.ctx.createGain(); anSink.gain.value = 0;
      this.masterAn.connect(anSink); anSink.connect(this.ctx.destination);
      // sumber senyap agar track audio siaran selalu mengalirkan sampel (tanpa ini MediaRecorder bisa macet)
      const silent = this.ctx.createConstantSource(); silent.offset.value = 0; silent.connect(this.tap); silent.start();
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }
    return this.ctx;
  }

  getMasterLevel() {
    if (!this.masterAn || !this.running) return 0;
    this.masterAn.getByteTimeDomainData(this._anBuf);
    let m = 0;
    for (let i = 0; i < this._anBuf.length; i++) m = Math.max(m, Math.abs(this._anBuf[i] - 128));
    return Math.min(1, (m / 128) * 1.6);
  }

  setMonitor(on) { this.ensure(); this.mon.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.03); }

  get running() { return this.ctx && this.ctx.state === 'running'; }

  async resume() {
    const c = this.ensure();
    if (c && c.state !== 'running') { try { await c.resume(); } catch {} }
    return this.running;
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.05);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  _noise(dur, { type = 'bandpass', freq = 1000, q = 1, gain = 0.3, attack = 0.005, when = 0, sweepTo = null, sweepTime = dur } = {}) {
    const c = this.ctx;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + sweepTime);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur + 0.05);
    return { src, g };
  }

  _tone(freq, dur, { type = 'sine', gain = 0.2, when = 0, to = null, attack = 0.005 } = {}) {
    const c = this.ctx;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  play(name, opts = {}) {
    if (!this.ensure() || !this.running || this.muted) return;
    const v = opts.volume ?? 1;
    switch (name) {
      case 'ding':
        this._tone(988, 0.9, { gain: 0.22 * v, type: 'sine' });
        this._tone(1480, 0.7, { gain: 0.12 * v, when: 0.0 });
        this._tone(1976, 0.5, { gain: 0.06 * v, when: 0.02 });
        break;
      case 'chime':
        [784, 988, 1175, 1568].forEach((f, i) => this._tone(f, 0.7, { gain: 0.16 * v, when: i * 0.09, type: 'triangle' }));
        break;
      case 'whoosh':
        this._noise(0.5, { freq: 300, sweepTo: 2600, q: 0.9, gain: 0.28 * v, attack: 0.18 });
        break;
      case 'slide':
        this._noise(0.55, { freq: 1800, sweepTo: 500, q: 0.8, gain: 0.2 * v, attack: 0.12 });
        break;
      case 'thud':
        this._tone(95, 0.55, { gain: 0.9 * v, to: 32 });
        this._noise(0.35, { type: 'lowpass', freq: 600, gain: 0.7 * v, attack: 0.004 });
        this._noise(0.18, { type: 'highpass', freq: 2200, gain: 0.16 * v, attack: 0.002 });
        break;
      case 'clank':
        this._tone(420, 0.18, { type: 'square', gain: 0.07 * v, to: 180 });
        this._noise(0.12, { freq: 3000, q: 4, gain: 0.12 * v });
        break;
      case 'pop':
        this._tone(620, 0.14, { gain: 0.2 * v, to: 180 });
        this._noise(0.1, { freq: 2200, q: 0.8, gain: 0.2 * v, attack: 0.002 });
        break;
      case 'whoomp': // api menyala
        this._noise(0.9, { type: 'lowpass', freq: 1400, sweepTo: 200, gain: 0.55 * v, attack: 0.04 });
        this._tone(70, 0.6, { gain: 0.35 * v, to: 40 });
        break;
      case 'tick':
        this._noise(0.025, { freq: 3800, q: 5, gain: 0.04 * v, attack: 0.001 });
        break;
      case 'error':
        this._tone(200, 0.3, { type: 'sawtooth', gain: 0.12 * v, to: 120 });
        break;
      default: break;
    }
  }

  /** Suara cetak dot-matrix selama `dur` detik. Mengembalikan fungsi stop. */
  printLoop(dur, sweepHz = 1.2) {
    if (!this.ensure() || !this.running || this.muted) return () => {};
    const c = this.ctx;
    const t0 = c.currentTime;
    const nodes = [];
    // dengung motor
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 62;
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.045, t0 + 0.2); og.gain.setValueAtTime(0.045, t0 + dur - 0.25); og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 260;
    o.connect(of); of.connect(og); og.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.05);
    nodes.push(o);
    // desis tinta per sapuan
    const step = 1 / (sweepHz * 2);
    for (let t = 0.1; t < dur - 0.1; t += step) {
      this._noise(step * 0.9, { freq: 2400, sweepTo: 4200, q: 1.2, gain: 0.05, attack: 0.03, when: t });
      this._tone(260 + (Math.random() * 40), step * 0.6, { type: 'square', gain: 0.012, when: t, to: 330 });
    }
    return () => { try { o.stop(); } catch {} };
  }

  /** Suara api berkobar */
  fireLoop(dur) {
    if (!this.ensure() || !this.running || this.muted) return;
    this._noise(dur, { type: 'lowpass', freq: 900, q: 0.5, gain: 0.22, attack: 0.5 });
    const n = Math.floor(dur * 26);
    for (let i = 0; i < n; i++) {
      this._noise(0.03 + Math.random() * 0.04, { freq: 1800 + Math.random() * 3500, q: 6, gain: 0.05 + Math.random() * 0.08, attack: 0.002, when: Math.random() * dur });
    }
  }
}

/** Pemutar musik: audio diputar di halaman overlay, status dari server. */
export class MusicPlayer {
  constructor({ getKey, onEnded, onBlocked, onState, silent = false, sfx = null }) {
    this.el = new Audio();
    this.el.crossOrigin = 'anonymous';
    this.el.preload = 'auto';
    this.getKey = getKey;
    this.onEnded = onEnded;
    this.onBlocked = onBlocked;
    this.onState = onState;
    this.silent = silent; // boolean atau fungsi () => boolean (mis. hanya senyap saat preview) 
    this.sfx = sfx;
    this.currentId = null;
    this.state = null;
    this.pendingSeek = null;
    this.offset = 0;
    this.volume = 0.45;
    this.duck = 1;
    this.musicGain = null;
    this.el.addEventListener('ended', () => { if (this.currentId) this.onEnded?.(this.currentId); });
    this.el.addEventListener('loadedmetadata', () => {
      if (this.pendingSeek !== null) this.seekTo(this.pendingSeek);
    });
    this.el.addEventListener('error', () => { /* server akan melewati lagu bermasalah */ });
  }

  setVolume(v) {
    this.volume = v;
    const eff = Math.max(0, Math.min(1, v * this.duck));
    if (this.routed && this.musicGain && this.sfx?.ctx) {
      this.el.volume = 1;
      this.musicGain.gain.setTargetAtTime(eff, this.sfx.ctx.currentTime, 0.04);
    } else {
      this.el.volume = eff;
    }
  }

  /** Alihkan <audio> ke graf WebAudio agar ikut tertangkap siaran. */
  route(sfx) {
    this.sfx = sfx;
    if (this.routed || !sfx.ensure()) return;
    this.routed = true;
    const src = sfx.ctx.createMediaElementSource(this.el);
    this.musicGain = sfx.ctx.createGain();
    this.musicGain.gain.value = Math.max(0, Math.min(1, this.volume * this.duck));
    this.el.volume = 1;
    src.connect(this.musicGain);
    this.musicGain.connect(sfx.bus);
  }

  setDuck(d) { this.duck = d; this.setVolume(this.volume); }

  isSilent() { return typeof this.silent === 'function' ? !!this.silent() : !!this.silent; }

  async apply(state) {
    const seekChanged = this.state && state.seekRev !== this.state.seekRev;
    this.state = state;
    this.offset = (state.serverNow || Date.now()) - Date.now();
    if (state.volume !== undefined) this.setVolume(state.volume);
    if (this.isSilent()) return;
    const id = state.trackId;
    if (!id || !state.track) { this.stop(); return; }
    if (state.preparing) { return; }
    const want = state.playing;
    if (this.currentId !== id) {
      this.currentId = id;
      this.pendingSeek = null;
      this.el.src = `/media/${id}?key=${encodeURIComponent(this.getKey())}&r=${state.track.plays || 0}`;
      this.el.load();
    }
    const target = this.targetPos(state);
    if (seekChanged && this.currentId === id) this.seekTo(target);
    if (want) {
      if (this.sfx) await this.sfx.resume();
      if (!seekChanged && Math.abs(this.el.currentTime - target) > 3.0 && target > 0.5) {
        this.seekTo(target);
      }
      if (this.el.paused) {
        try { await this.el.play(); this.onBlocked?.(false); } catch (e) { if (e && e.name === 'NotAllowedError') this.onBlocked?.(true); }
      }
    } else {
      if (!this.el.paused) this.el.pause();
    }
  }

  seekTo(position) {
    const target = Number(position);
    if (!Number.isFinite(target) || target < 0) return;
    try {
      this.el.currentTime = target;
      this.pendingSeek = null;
    } catch {
      this.pendingSeek = target;
    }
  }

  targetPos(s) {
    if (!s.playing) return s.position || 0;
    return (s.position || 0) + (Date.now() + this.offset - s.startedAt) / 1000;
  }

  stop() {
    this.currentId = null;
    this.pendingSeek = null;
    try { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); } catch {}
  }

  async tryPlay() {
    if (this.state && this.state.playing) await this.apply(this.state);
  }
}
