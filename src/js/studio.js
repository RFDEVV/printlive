// Studio: sumber (layar game, kamera, mikrofon), campuran audio, dan publisher ke server (ffmpeg → RTMP).

const MIMES = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=h264,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];

/** Timer yang tidak diperlambat saat tab di latar belakang (lewat Web Worker). */
export function workerTimer(fn, ms) {
  const code = `let t=null;onmessage=e=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}`;
  const w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  w.onmessage = () => fn();
  w.postMessage(ms);
  return { set(ms2) { w.postMessage(ms2); }, stop() { w.postMessage(0); w.terminate(); } };
}

export class Studio {
  constructor({ socket, compositor, sfx, onChange }) {
    this.socket = socket;
    this.comp = compositor;
    this.sfx = sfx;
    this.onChange = onChange || (() => {});
    this.videos = {};
    this.tracks = {};
    this.mic = null;
    this.micLevel = 0;
    this.screenAudioGainVal = 1;
    this.live = { want: false, state: 'idle', error: '', retry: 0, since: 0 };
    this.holder = compositor.holder;
    this.queue = Promise.resolve();
    socket.on('pub:halt', () => { if (this.live.want) this.stopLive(); });
    socket.on('pub:ended', ({ error }) => this.onServerEnded(error));
    socket.on('connect', () => {
      if (this.live.want && this.rec && this.rec.state === 'recording') {
        socket.emit('pub:resume', (ack) => {
          if (!ack?.ok && this.live.want) {
            this.teardown();
            this.begin().catch((e) => this.onServerEnded(e.message));
          }
        });
      }
    });
    compositor.studio = true;
    compositor.resolveStream = (k) => this.videos[k] || null;
  }

  emit() { this.onChange(this.snapshot()); }

  snapshot() {
    return {
      screen: !!this.videos.screen, camera: !!this.videos.camera, mic: !!this.mic, micLevel: this.micLevel,
      screenAudio: !!this.screenAudio, audioRunning: !!this.sfx.running, masterLevel: this.sfx.getMasterLevel(),
      live: { ...this.live }, mime: this.mime || '',
      size: { w: this.comp.canvas.width, h: this.comp.canvas.height },
    };
  }

  async resumeAudio() {
    const ok = await this.sfx.resume();
    this.emit();
    return ok;
  }

  attachVideo(kind, stream) {
    this.stopVideo(kind, true);
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = stream;
    this.holder.appendChild(v);
    v.play().catch(() => {});
    this.videos[kind] = v;
    this.tracks[kind] = stream;
    stream.getVideoTracks()[0]?.addEventListener('ended', () => { this.stopVideo(kind); });
    this.emit();
  }

  stopVideo(kind, silent = false) {
    const s = this.tracks[kind];
    if (s) s.getTracks().forEach((t) => t.stop());
    if (kind === 'screen') this.dropScreenAudio();
    this.videos[kind]?.remove();
    delete this.videos[kind]; delete this.tracks[kind];
    if (!silent) this.emit();
  }

  dropScreenAudio() {
    try { this.screenAudio?.disconnect(); this.screenAudioGain?.disconnect(); } catch { /* abaikan */ }
    this.screenAudio = null;
    this.screenAudioGain = null;
  }

  async shareScreen({ audio = true, fps = 30 } = {}) {
    const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: fps }, width: { ideal: 1920 } }, audio: audio ? { echoCancellation: false, noiseSuppression: false } : false });
    this.attachVideo('screen', s);
    if (s.getAudioTracks().length) {
      await this.sfx.resume();
      const ctx = this.sfx.ensure();
      this.screenAudio = ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks()));
      this.screenAudioGain = ctx.createGain();
      this.screenAudioGain.gain.value = this.screenAudioGainVal;
      this.screenAudio.connect(this.screenAudioGain);
      this.screenAudioGain.connect(this.sfx.tap); // audio game masuk siaran, tidak dimonitor (hindari gema)
    }
    this.emit();
  }

  setScreenAudioGain(v) {
    this.screenAudioGainVal = v;
    if (this.screenAudioGain) this.screenAudioGain.gain.value = v;
  }

  async startCamera(deviceId) {
    const s = await navigator.mediaDevices.getUserMedia({ video: { deviceId: deviceId ? { exact: deviceId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, audio: false });
    this.attachVideo('camera', s);
  }

  async setMic(deviceId) {
    this.stopMic();
    if (deviceId === null) { this.emit(); return; }
    const s = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    await this.sfx.resume();
    const ctx = this.sfx.ensure();
    const src = ctx.createMediaStreamSource(s);
    const gain = ctx.createGain(); gain.gain.value = this.micGain ?? 1;
    const an = ctx.createAnalyser(); an.fftSize = 512;
    src.connect(gain); gain.connect(this.sfx.tap); gain.connect(an);
    this.mic = { stream: s, src, gain, an };
    const buf = new Uint8Array(an.fftSize);
    this.micTimer = setInterval(() => {
      an.getByteTimeDomainData(buf);
      let m = 0; for (const b of buf) m = Math.max(m, Math.abs(b - 128));
      this.micLevel = m / 128;
    }, 90);
    this.emit();
  }

  setMicGain(v) { this.micGain = v; if (this.mic) this.mic.gain.gain.value = v; }

  stopMic() {
    clearInterval(this.micTimer);
    if (!this.mic) return;
    try { this.mic.src.disconnect(); this.mic.gain.disconnect(); } catch { /* abaikan */ }
    this.mic.stream.getTracks().forEach((t) => t.stop());
    this.mic = null; this.micLevel = 0;
  }

  async devices() {
    try { await navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then((s) => s.getTracks().forEach((t) => t.stop())); } catch { /* izin ditolak */ }
    const all = await navigator.mediaDevices.enumerateDevices();
    return { cams: all.filter((d) => d.kind === 'videoinput'), mics: all.filter((d) => d.kind === 'audioinput') };
  }

  /* ------------------------------ publisher ------------------------------ */
  pickMime() {
    // H.264 memakai ~40% lebih sedikit CPU daripada VP8 untuk encode di browser (renderer server hemat CPU)
    const list = this.codec === 'h264' ? ['video/webm;codecs=h264,opus', 'video/webm;codecs=avc1,opus', 'video/webm;codecs=h264', ...MIMES] : MIMES;
    return list.find((m) => !(this.badMimes || []).includes(m) && window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  }

  async goLive({ fps = 30, videoKbps = 4500, maxDimension = 1920, eco = 0, codec = '' } = {}) {
    if (this.rec) return;
    this.ecoStart = eco; this.codec = codec;
    this.live.want = true; this.live.error = ''; this.live.retry = 0;
    this.fps = fps; this.videoKbps = videoKbps; this.maxDimension = maxDimension;
    await this.begin();
  }

  async begin() {
    await this.sfx.resume();
    const scene = this.comp.scene;
    this.outputScale = scene ? Math.min(1, (this.maxDimension || 1920) / Math.max(scene.w, scene.h)) : 1;
    this.comp.setScale(this.outputScale);
    const mime = this.pickMime();
    if (!mime) throw this.fail('Browser tidak mendukung MediaRecorder WebM');
    this.mime = mime;
    const cs = this.comp.canvas.captureStream(this.fps);
    const at = this.sfx.tap.stream.getAudioTracks()[0];
    if (at) cs.addTrack(at);
    const rec = new MediaRecorder(cs, { mimeType: mime, videoBitsPerSecond: Math.min(8e6, this.videoKbps * 1000), audioBitsPerSecond: 96000 });
    const ack = await new Promise((res) => {
      const t = setTimeout(() => res({ error: 'Server tidak merespons saat memulai siaran' }), 20000);
      this.socket.emit('pub:start', { width: this.comp.canvas.width, height: this.comp.canvas.height, hasAudio: !!at, mime }, (a) => { clearTimeout(t); res(a || {}); });
    });
    if (ack?.error) { this.live.want = false; throw this.fail(ack.error); }
    this.rec = rec; this.stream = cs;
    this.queue = Promise.resolve();
    this.pendingBytes = 0;
    rec.ondataavailable = (e) => {
      if (this.rec !== rec || !e.data || !e.data.size) return;
      this.gotData = true;
      this.pendingBytes += e.data.size;
      // Jangan pernah memutus siaran hanya karena antrian upload sesaat menumpuk.
      // Chunk tetap dikirim berurutan; batas keras hanya untuk mencegah memori
      // membengkak bila server benar-benar berhenti membaca.
      if (this.pendingBytes > 48 * 1024 * 1024) {
        this.pendingBytes -= e.data.size;
        return;
      }
      this.queue = this.queue.then(async () => {
        if (this.rec !== rec) return;
        if (!this.socket.connected) {
          const ok = await this.waitConnected(15000);
          if (!ok) throw new Error('Koneksi Studio ke server terputus');
        }
        const b = await e.data.arrayBuffer();
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Server lambat menerima video')), 20000);
          this.socket.emit('pub:chunk', b, (ack) => {
            clearTimeout(timeout);
            if (ack?.ok) resolve();
            else if (ack?.error === 'Encoder berhenti') reject(new Error(ack.error));
            else resolve(); // chunk sesaat dilewati: jangan matikan siaran
          });
        });
      }).catch((error) => {
        if (this.rec === rec) this.onServerEnded(error.message);
      }).finally(() => { this.pendingBytes = Math.max(0, this.pendingBytes - e.data.size); });
    };
    rec.onerror = () => { if (this.rec === rec) this.onServerEnded('MediaRecorder error'); };
    rec.start(250);
    this.gotData = false;
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(() => {
      if (this.rec !== rec || this.gotData) return;
      // encoder browser tidak mengeluarkan data: coba format lain
      (this.badMimes = this.badMimes || []).push(mime);
      this.teardown(); this.socket.emit('pub:stop');
      setTimeout(() => this.begin().catch((e) => this.onServerEnded(e.message)), 500);
    }, 8000);
    this.live.state = 'live'; this.live.since = Date.now(); this.comp.publishing = true;
    // siaran stabil ≥20 dtk: percobaan ulang dihitung dari awal lagi
    setTimeout(() => { if (this.rec === rec) this.live.retry = 0; }, 20000);
    this.comp.setEco?.({ on: true, level: this.ecoStart || 0, target: this.fps });
    this.emit();
  }

  fail(msg) { this.live.error = msg; this.live.state = 'error'; this.emit(); return new Error(msg); }

  /** Tunggu sampai socket tersambung lagi (mis. Wi-Fi berkedip) tanpa memutus siaran. */
  waitConnected(ms = 15000) {
    if (this.socket.connected) return Promise.resolve(true);
    return new Promise((resolve) => {
      const done = () => { clearTimeout(t); this.socket.off('connect', done); resolve(this.socket.connected); };
      const t = setTimeout(done, ms);
      this.socket.once('connect', done);
    });
  }

  teardown() {
    this.comp.publishing = false;
    if (this.comp.eco) this.comp.eco.on = false;
    const rec = this.rec;
    this.rec = null;
    if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch { /* abaikan */ } }
    this.stream?.getVideoTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  stopLive() {
    this.live.want = false; this.live.state = 'idle'; this.live.error = ''; this.live.retry = 0;
    clearTimeout(this.retryTimer);
    this.teardown();
    this.outputScale = null;
    this.socket.emit('pub:stop');
    this.emit();
  }

  onServerEnded(error) {
    this.teardown();
    if (!this.live.want) { this.live.state = 'idle'; this.emit(); return; }
    if (this.socket.connected) this.socket.emit('pub:stop');
    this.live.retry++;
    const wait = Math.min(8, 2 ** Math.min(3, this.live.retry)) * 1000;
    this.live.state = 'retry'; this.live.error = `${error || 'Terputus'} — mencoba lagi ${Math.round(wait / 1000)} dtk (percobaan ${this.live.retry})`;
    this.emit();
    this.retryTimer = setTimeout(() => this.begin().catch(() => this.onServerEnded('gagal memulai ulang')), wait);
  }
}
