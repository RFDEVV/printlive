// Status langsung (live) yang dibaca widget: antrian, feed, status cetak, hati, statistik, lagu.
import { clamp } from './util.js';

export class LiveState {
  constructor() {
    this.time = 0;
    this.display = { accent: '#ff5c8a', likeGoal: 1000, channelName: '' };
    this.channel = '';
    this.status = { text: '', kind: 'idle', alpha: 0, want: 0, hideAt: 0 };
    this.queue = { n: 0, pulse: 0 };
    this.feed = [];
    this.hearts = [];
    this.stats = { likes: 0, follows: 0, gifts: 0, diamonds: 0, viewers: 0, chats: 0, shares: 0 };
    this.board = { gifters: [], lastFollower: null, lastGift: null };
    this.np = null;
    this.npAt = 0;
    this.nextId = 1;
    this.alerts = [];
    this.rain = [];
    this.timer = { seconds: 0, running: false };
    this.farewell = null;
  }

  setDisplay(d, channel) {
    this.display = { ...this.display, ...d };
    if (channel !== undefined) this.channel = channel;
  }

  setFarewell(m) {
    const sec = Math.max(4, Math.min(30, Number(m?.seconds) || 10));
    this.farewell = { title: String(m?.title || 'TERIMA KASIH SUDAH MENONTON'), sub: String(m?.sub || 'Sampai jumpa lagi! 🙏'), until: this.time + sec };
  }

  setStatus(text, kind = 'busy') {
    const s = this.status;
    if (!text) { s.hideAt = this.time + 0.9; return; }
    s.text = text; s.kind = kind; s.want = 1; s.hideAt = 0;
  }

  setQueue(n) {
    if (n !== this.queue.n) { this.queue.n = n; this.queue.pulse = 1; }
  }

  setStats(st) {
    if (!st) return;
    const { board, ...rest } = st;
    this.stats = { ...this.stats, ...rest };
    if (board) this.board = board;
  }

  setNowPlaying(state) {
    this.np = state && state.track ? state : null;
    this.npAt = performance.now();
  }

  addFeed(f) {
    if (f.type === 'like') {
      const n = parseInt(String(f.text).replace(/\D/g, ''), 10) || 1;
      this.tap(Math.min(6, n));
      return;
    }
    if (f.progressId) {
      const current = this.feed.find((item) => item.progressId === f.progressId && item.progress);
      if (current) {
        Object.assign(current, f, { born: this.time, life: f.type === 'chat' ? 9 : 12 });
        return;
      }
    }
    this.feed.push({ ...f, id: this.nextId++, born: this.time, life: f.type === 'chat' ? 9 : 12 });
    if (this.feed.length > 8) this.feed.shift();
  }

  tap(n = 1) {
    for (let i = 0; i < n; i++) {
      if (this.hearts.length > 40) break;
      this.hearts.push({
        born: this.time + i * 0.06, life: 2.4 + Math.random() * 0.8, x: Math.random() * 0.5 + 0.2,
        drift: (Math.random() * 2 - 1) * 0.35, rot: (Math.random() * 2 - 1) * 0.5, hue: Math.floor(Math.random() * 40) - 14, size: 0.7 + Math.random() * 0.5,
      });
    }
  }

  addAlert(a) { this.alerts.push({ ...a, born: 0, started: false }); if (this.alerts.length > 6) this.alerts.shift(); }

  addTicker(text, sec = 12) { if (text) this.ticker = { text: String(text).slice(0, 160), born: this.time, life: sec }; }

  addRain(emoji, amount = 40) {
    for (let i = 0; i < amount; i++) this.rain.push({ e: emoji, born: this.time + Math.random() * 1.6, life: 3.2 + Math.random() * 2, x: Math.random(), size: 0.6 + Math.random() * 0.9, sway: Math.random() * 6, rot: (Math.random() - 0.5) * 2 });
    if (this.rain.length > 300) this.rain.splice(0, this.rain.length - 300);
  }

  update(dt) {
    this.time += dt;
    if (this.farewell && this.time > this.farewell.until) this.farewell = null;
    if (this.ticker && this.time - this.ticker.born > this.ticker.life) this.ticker = null;
    const a = this.alerts[0];
    if (a) { if (!a.started) { a.started = true; a.born = this.time; } if (this.time - a.born > a.seconds + 0.9) this.alerts.shift(); }
    for (let i = this.rain.length - 1; i >= 0; i--) if (this.time - this.rain[i].born > this.rain[i].life) this.rain.splice(i, 1);
    const s = this.status;
    if (s.hideAt && this.time >= s.hideAt) { s.want = 0; s.hideAt = 0; }
    s.alpha += (s.want - s.alpha) * clamp(dt * 9);
    this.queue.pulse = Math.max(0, this.queue.pulse - dt * 3.2);
    for (let i = this.feed.length - 1; i >= 0; i--) {
      const f = this.feed[i];
      if (this.time - f.born > f.life + 0.5) this.feed.splice(i, 1);
    }
    for (let i = this.hearts.length - 1; i >= 0; i--) {
      if (this.time - this.hearts[i].born > this.hearts[i].life) this.hearts.splice(i, 1);
    }
  }

  /** posisi lagu saat ini (detik) */
  npPos() {
    const s = this.np;
    if (!s) return 0;
    if (!s.playing) return s.position || 0;
    return (s.position || 0) + (Date.now() + (s.serverNow ? s.serverNow - this.npAt0 : 0) - s.startedAt) / 1000;
  }
}
