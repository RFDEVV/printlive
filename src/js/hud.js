// HUD berbasis DOM di atas kanvas 3D.

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICON = {
  follow: '👤', gift: '🎁', share: '↗', join: '👋', like: '❤', chat: '', viewers: '👁',
};

export class Hud {
  constructor() {
    this.status = $('#status'); this.statusText = $('#statusText');
    this.queue = $('#queue'); this.queueN = $('#queueN');
    this.feed = $('#feed'); this.hearts = $('#hearts');
    this.goal = $('#goal'); this.goalFill = $('#goalFill'); this.goalText = $('#goalText');
    this.np = $('#np'); this.npTitle = $('#npTitle'); this.npSub = $('#npSub');
    this.gate = $('#audioGate');
    this.brand = $('#brand');
    this.heartCount = 0;
    this.lastHeart = 0;
    this.statusTimer = null;
    this.queueShown = -1;
  }

  setConfig(display) {
    document.documentElement.style.setProperty('--accent', display.accent || '#ff5c8a');
    this.queue.classList.toggle('hidden', !display.showQueue);
    this.feed.classList.toggle('hidden', !display.showFeed);
    this.goal.classList.toggle('hidden', !display.showLikeGoal);
    this.np.classList.toggle('hidden', !display.showNowPlaying);
    this.status.dataset.enabled = display.statusLabel ? '1' : '0';
    this.goalMax = display.likeGoal || 1000;
    if (this.brand) {
      this.brand.textContent = display.channelName ? display.channelName : '';
      this.brand.classList.toggle('hidden', !display.channelName);
    }
    this.renderGoal();
  }

  setStatus(text, kind = 'busy') {
    clearTimeout(this.statusTimer);
    if (this.status.dataset.enabled === '0') return;
    this.statusText.textContent = text;
    this.status.dataset.kind = kind;
    this.status.classList.add('show');
  }

  hideStatus(delay = 0) {
    clearTimeout(this.statusTimer);
    this.statusTimer = setTimeout(() => this.status.classList.remove('show'), delay);
  }

  setQueue(n) {
    if (n === this.queueShown) return;
    this.queueShown = n;
    this.queueN.textContent = n;
    this.queue.classList.toggle('empty', n === 0);
    this.queue.classList.remove('pulse'); void this.queue.offsetWidth; this.queue.classList.add('pulse');
  }

  addFeed(f) {
    if (!this.feed || this.feed.classList.contains('hidden')) {
      if (f.type !== 'like') return;
    }
    if (f.type === 'like') { this.spawnHearts(Math.min(5, Math.max(1, parseInt(String(f.text).replace(/\D/g, ''), 10) || 1))); return; }
    const el = document.createElement('div');
    el.className = `fi t-${f.type}`;
    const av = f.avatar ? (f.avatar.startsWith('/') ? f.avatar : `/avatar?u=${encodeURIComponent(f.avatar)}&seed=${encodeURIComponent(f.username || 'x')}`) : `/avatar/gen/${encodeURIComponent(f.username || f.name || 'x')}.svg`;
    let body;
    if (f.type === 'chat') body = `<b>${esc(f.name)}</b><span>${esc(f.text)}</span>`;
    else if (f.type === 'gift') body = `<b>${esc(f.name)}</b><span>mengirim <em>${esc(f.text)}</em>${f.diamonds ? ` · ${f.diamonds} 💎` : ''}</span>`;
    else if (f.type === 'follow') body = `<b>${esc(f.name)}</b><span>mulai mengikuti</span>`;
    else if (f.type === 'share') body = `<b>${esc(f.name)}</b><span>membagikan live</span>`;
    else if (f.type === 'join') body = `<b>${esc(f.name)}</b><span>bergabung</span>`;
    else body = `<b>${esc(f.name)}</b><span>${esc(f.text)}</span>`;
    el.innerHTML = `<img src="${esc(av)}" alt=""><div class="fb">${body}</div>${ICON[f.type] && f.type !== 'chat' ? `<i>${ICON[f.type]}</i>` : ''}`;
    this.feed.appendChild(el);
    while (this.feed.children.length > 6) this.feed.firstElementChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 500); }, f.type === 'chat' ? 9000 : 12000);
  }

  spawnHearts(n = 1) {
    const now = performance.now();
    if (now - this.lastHeart < 70 && n < 3) return;
    this.lastHeart = now;
    for (let i = 0; i < n; i++) {
      if (this.heartCount > 34) return;
      this.heartCount++;
      const h = document.createElement('i');
      h.className = 'heart';
      h.style.setProperty('--dx', `${(Math.random() * 2 - 1) * 8}vmin`);
      h.style.setProperty('--rot', `${(Math.random() * 2 - 1) * 28}deg`);
      h.style.setProperty('--hue', `${Math.floor(Math.random() * 40) - 12}`);
      h.style.animationDelay = `${i * 55}ms`;
      h.style.left = `${Math.random() * 30}px`;
      h.textContent = '❤';
      this.hearts.appendChild(h);
      setTimeout(() => { h.remove(); this.heartCount--; }, 2200 + i * 55);
    }
  }

  setStats(stats) {
    this.likes = stats.likes || 0;
    this.renderGoal();
  }

  renderGoal() {
    if (!this.goalMax) return;
    const cur = (this.likes || 0) % this.goalMax;
    this.goalFill.style.width = `${Math.min(100, (cur / this.goalMax) * 100)}%`;
    this.goalText.textContent = `${cur.toLocaleString('id-ID')} / ${this.goalMax.toLocaleString('id-ID')} ❤`;
  }

  setNowPlaying(state) {
    const t = state && state.track;
    if (!t) { this.np.classList.remove('on'); return; }
    this.np.classList.add('on');
    this.np.classList.toggle('paused', !state.playing);
    this.np.classList.toggle('loading', !!state.preparing);
    this.npTitle.textContent = t.title;
    this.npSub.textContent = state.preparing ? 'Menyiapkan lagu…' : state.error ? state.error : (t.artist || 'Sedang diputar');
  }

  showGate(show) { this.gate.classList.toggle('show', !!show); }
}
