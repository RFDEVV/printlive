// Widget HUD yang digambar langsung di kanvas (dipakai Browser Source maupun Studio/RTMP).
import { clamp, lerp, ease, loadImage, avatarUrl } from './util.js';

/* ---------------------------------------------------------------- helper UI */
export function rr(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const imgCache = new Map();
export function syncImg(url) {
  if (!url) return null;
  const hit = imgCache.get(url);
  if (hit === undefined) {
    imgCache.set(url, null);
    loadImage(url).then((i) => imgCache.set(url, i)).catch(() => imgCache.set(url, false));
    return null;
  }
  return hit || null;
}
const avUrl = (u) => avatarUrl({ avatar: u.avatar, username: u.username, name: u.name });
function avatarImg(u) {
  if (!u) return null;
  const src = avUrl(u);
  const i = syncImg(src);
  if (i) return i;
  if (imgCache.get(src) === false) return syncImg(`/avatar/gen/${encodeURIComponent(u.username || u.name || 'guest')}.svg`);
  return null;
}

function circleImg(g, img, cx, cy, r, fallback = '#555') {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (img) {
    const iw = img.naturalWidth || img.width || 100, ih = img.naturalHeight || img.height || 100;
    const s = Math.max((r * 2) / iw, (r * 2) / ih);
    g.drawImage(img, cx - (iw * s) / 2, cy - (ih * s) / 2, iw * s, ih * s);
  } else { g.fillStyle = fallback; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
  g.restore();
}

function glass(g, x, y, w, h, r, accent = null, alpha = 0.46) {
  g.save();
  g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  rr(g, x, y, w, h, r); g.fillStyle = `rgba(20,15,13,${alpha})`; g.fill();
  g.restore();
  const hl = g.createLinearGradient(0, y, 0, y + h);
  hl.addColorStop(0, 'rgba(255,255,255,.12)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)');
  rr(g, x, y, w, h, r); g.fillStyle = hl; g.fill();
  rr(g, x + 0.5, y + 0.5, w - 1, h - 1, r); g.strokeStyle = accent ? accent : 'rgba(255,255,255,.18)'; g.lineWidth = 1.4; g.stroke();
}

function heartPath(g, cx, cy, s) {
  g.save(); g.translate(cx, cy); g.scale(s / 40, s / 40);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-30, -6, -22, -30, -8, -26); g.bezierCurveTo(-3, -25, 0, -20, 0, -17);
  g.bezierCurveTo(0, -20, 3, -25, 8, -26); g.bezierCurveTo(22, -30, 30, -6, 0, 14);
  g.closePath(); g.restore();
}
function drawHeart(g, cx, cy, s, fill) {
  g.save(); g.translate(cx, cy); g.scale(s / 40, s / 40);
  g.beginPath();
  g.moveTo(0, 14);
  g.bezierCurveTo(-30, -6, -22, -30, -8, -26); g.bezierCurveTo(-3, -25, 0, -20, 0, -17);
  g.bezierCurveTo(0, -20, 3, -25, 8, -26); g.bezierCurveTo(22, -30, 30, -6, 0, 14);
  g.closePath(); g.fillStyle = fill; g.fill(); g.restore();
}
function iconEye(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24);
  g.strokeStyle = c; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-11, 0); g.quadraticCurveTo(0, -12, 11, 0); g.quadraticCurveTo(0, 12, -11, 0); g.stroke();
  g.fillStyle = c; g.beginPath(); g.arc(0, 0, 3.6, 0, 7); g.fill(); g.restore();
}
function iconList(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.fillStyle = c;
  for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(-8, i * 7, 1.9, 0, 7); g.fill(); rr(g, -4, i * 7 - 1.7, 13, 3.4, 1.7); g.fill(); }
  g.restore();
}
function iconNote(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 2.4;
  g.beginPath(); g.ellipse(-4, 7, 4.6, 3.6, -0.4, 0, 7); g.fill();
  g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -9); g.lineTo(9, -6); g.stroke(); g.restore();
}
function iconGift(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.fillStyle = c;
  rr(g, -9, -2, 18, 11, 2); g.fill(); rr(g, -11, -7, 22, 6, 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-1.3, -7, 2.6, 16);
  g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -7); g.quadraticCurveTo(-7, -14, -7, -8); g.moveTo(0, -7); g.quadraticCurveTo(7, -14, 7, -8); g.stroke();
  g.restore();
}
function iconUser(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.fillStyle = c;
  g.beginPath(); g.arc(-2, -4, 5, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-12, 10); g.quadraticCurveTo(-2, -4, 8, 10); g.closePath(); g.fill();
  g.fillRect(8, -3, 8, 2.4); g.fillRect(10.8, -5.8, 2.4, 8); g.restore();
}
function iconShare(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-9, 4); g.quadraticCurveTo(-8, -6, 4, -6); g.stroke();
  g.beginPath(); g.moveTo(2, -12); g.lineTo(10, -6); g.lineTo(2, 0); g.closePath(); g.fill(); g.restore();
}
function iconChat(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.fillStyle = c;
  rr(g, -11, -9, 22, 15, 5); g.fill(); g.beginPath(); g.moveTo(-5, 5); g.lineTo(-7, 11); g.lineTo(1, 5); g.fill(); g.restore();
}
function iconClock(g, cx, cy, s, c) {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24); g.strokeStyle = c; g.lineWidth = 2.4; g.lineCap = 'round';
  g.beginPath(); g.arc(0, 0, 10, 0, 7); g.stroke(); g.beginPath(); g.moveTo(0, -5); g.lineTo(0, 0); g.lineTo(4, 3); g.stroke(); g.restore();
}
function iconDiamond(g, cx, cy, s, c = '#5ce1ff') {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24);
  g.beginPath();
  g.moveTo(-6, -8); g.lineTo(6, -8); g.lineTo(11, -2); g.lineTo(0, 10); g.lineTo(-11, -2); g.closePath();
  g.fillStyle = c; g.fill();
  g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.4; g.stroke();
  g.beginPath(); g.moveTo(-11, -2); g.lineTo(11, -2); g.moveTo(-6, -8); g.lineTo(-3, -2); g.lineTo(0, 10); g.lineTo(3, -2); g.lineTo(6, -8);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.stroke();
  g.restore();
}
function iconCoin(g, cx, cy, s, c = '#ffd24a') {
  g.save(); g.translate(cx, cy); g.scale(s / 24, s / 24);
  g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fillStyle = c; g.fill();
  g.strokeStyle = '#b8780a'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.arc(0, 0, 6.2, 0, 7); g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.4; g.stroke();
  g.restore();
}
function giftImgFor(url) {
  if (!url) return null;
  const src = url.startsWith('/') ? url : `/avatar?u=${encodeURIComponent(url)}`;
  return syncImg(src);
}

const FEED_ICON = { follow: iconUser, gift: iconGift, share: iconShare, join: iconUser, chat: iconChat };
const FEED_COLOR = { follow: '#4dd4ff', gift: '#ffcf4a', share: '#7ee787', join: '#c4b5fd', chat: '#ffffff' };

function fitText(g, text, maxW, font, size, min = 10) {
  let s = size;
  g.font = font(s);
  while (g.measureText(text).width > maxW && s > min) { s -= 1; g.font = font(s); }
  if (g.measureText(text).width > maxW) {
    let t = text;
    while (t.length > 1 && g.measureText(t + '…').width > maxW) t = t.slice(0, -1);
    return t + '…';
  }
  return text;
}

const F = (w) => (s) => `${w} ${s}px Poppins, "Segoe UI", Arial, sans-serif`;
const fmt = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'));

/* ---------------------------------------------------------------- widget */
export const WIDGETS = {
  status: {
    label: 'Status cetak', base: [560, 70], align: 'center',
    draw(g, L, S) {
      const a = S.status.alpha;
      if (a < 0.01) return;
      g.save(); g.globalAlpha *= a;
      g.font = F(600)(27);
      const text = S.status.text;
      const tw = g.measureText(text).width;
      const w = Math.min(560, tw + 96), h = 62;
      const x = (560 - w) / 2, y = 4 + (1 - a) * 10;
      glass(g, x, y, w, h, 31);
      const col = { busy: '#35ff8a', ok: '#7ee787', fire: '#ff8a3d', idle: '#9aa4b2' }[S.status.kind] || '#35ff8a';
      const pulse = 0.6 + Math.sin(S.time * 6) * 0.4;
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 10 * pulse;
      g.beginPath(); g.arc(x + 34, y + h / 2, 7.5, 0, 7); g.fill();
      g.shadowBlur = 0;
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText(fitText(g, text, w - 84, F(600), 27), x + 56, y + h / 2 + 1);
      g.restore();
    },
  },

  queue: {
    label: 'Jumlah antrian', base: [330, 66], align: 'left',
    draw(g, L, S) {
      const p = S.queue.pulse;
      g.save();
      g.translate(0, 0);
      const sc = 1 + p * 0.07;
      g.translate(165, 33); g.scale(sc, sc); g.translate(-165, -33);
      glass(g, 2, 2, 326, 62, 31, S.queue.n ? S.display.accent : null);
      iconList(g, 36, 33, 26, S.queue.n ? S.display.accent : '#9aa4b2');
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.font = F(800)(30); g.fillText(String(S.queue.n), 62, 34);
      const w = g.measureText(String(S.queue.n)).width;
      g.font = F(500)(23); g.fillStyle = 'rgba(255,255,255,.78)';
      g.fillText('dalam antrian', 62 + w + 12, 35);
      g.restore();
    },
  },

  feed: {
    label: 'Feed aktivitas (chat, gift, follow)', base: [560, 480], align: 'left',
    draw(g, L, S, k) {
      const rowH = 66, gap = 9;
      const maxRows = Math.max(1, Math.floor((L.h / k + gap) / (rowH + gap)));
      const items = S.feed.slice(-maxRows);
      const H = L.h / k;
      for (let i = items.length - 1, row = 0; i >= 0; i--, row++) {
        const f = items[i];
        const age = S.time - f.born;
        const inK = ease.outBack(clamp(age / 0.45));
        const outK = clamp((age - f.life) / 0.5);
        const y = H - (row + 1) * (rowH + gap) + gap;
        g.save();
        g.globalAlpha *= clamp(age / 0.2) * (1 - outK);
        g.translate(lerp(-60, 0, inK) - outK * 40, y);
        const text = f.type === 'chat' ? f.text : f.type === 'gift' ? `mengirim ${f.text}` : f.type === 'follow' ? 'mulai mengikuti' : f.type === 'share' ? 'membagikan live' : 'bergabung';
        const gImg = f.type === 'gift' ? giftImgFor(f.giftImage) : null;
        g.font = F(600)(24);
        const nameW = g.measureText(f.name).width;
        g.font = F(500)(23);
        const coinStr = f.type === 'gift' && f.diamonds ? ` · ${fmt(f.diamonds)}` : '';
        const textW = g.measureText(text + coinStr).width + (coinStr ? 22 : 0);
        const w = clamp(Math.max(nameW, textW) + (gImg ? 136 : 114), 240, 560);
        glass(g, 0, 0, w, rowH, 22, f.type === 'gift' ? 'rgba(255,207,74,.75)' : null, 0.68);
        circleImg(g, avatarImg(f), 36, rowH / 2, 25, '#444');
        g.strokeStyle = FEED_COLOR[f.type] || '#fff'; g.lineWidth = 2.4; g.beginPath(); g.arc(36, rowH / 2, 26, 0, 7); g.stroke();
        g.textBaseline = 'alphabetic'; g.textAlign = 'left';
        g.fillStyle = '#fff';
        g.font = F(700)(23); g.fillText(fitText(g, f.name, w - (gImg ? 130 : 104), F(700), 23), 76, 28);
        g.fillStyle = f.type === 'gift' ? '#ffd36b' : 'rgba(255,255,255,.84)';
        g.font = F(500)(22);
        const fittedSub = fitText(g, text + (coinStr ? coinStr : ''), w - (gImg ? 134 : 104), F(500), 22);
        g.fillText(fittedSub, 76, 53);
        if (coinStr) {
          const subW = g.measureText(fittedSub).width;
          iconCoin(g, Math.min(w - (gImg ? 64 : 46), 76 + subW + 14), 46, 15);
        }
        if (gImg) {
          g.drawImage(gImg, w - 54, (rowH - 44) / 2, 44, 44);
        } else {
          const ic = FEED_ICON[f.type];
          if (ic && f.type !== 'chat') ic(g, w - 28, rowH / 2, 24, FEED_COLOR[f.type]);
        }
        g.restore();
      }
    },
  },

  likeGoal: {
    label: 'Target like', base: [560, 78], align: 'center',
    draw(g, L, S) {
      const goal = Math.max(10, S.display.likeGoal || 1000);
      const cur = (S.stats.likes || 0) % goal;
      const p = cur / goal;
      glass(g, 2, 2, 556, 74, 24);
      g.save();
      rr(g, 26, 42, 508, 16, 8); g.fillStyle = 'rgba(255,255,255,.14)'; g.fill();
      g.clip();
      const gr = g.createLinearGradient(26, 0, 534, 0);
      gr.addColorStop(0, S.display.accent); gr.addColorStop(1, '#ffb86b');
      g.fillStyle = gr; g.fillRect(26, 42, 508 * p, 16);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(26, 42, 508 * p, 5);
      g.restore();
      drawHeart(g, 38, 25, 20, S.display.accent);
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(600)(21);
      g.fillText('Target like', 56, 26);
      g.textAlign = 'right'; g.font = F(700)(21);
      g.fillText(`${fmt(cur)} / ${fmt(goal)}`, 532, 26);
    },
  },

  nowPlaying: {
    label: 'Lagu sedang diputar', base: [540, 88], align: 'left',
    draw(g, L, S) {
      const np = S.np;
      if (!np || !np.track) return;
      const t = np.track;
      glass(g, 2, 2, 536, 84, 26);
      // piringan hitam
      g.save(); g.translate(46, 44); g.rotate(np.playing ? S.time * 1.4 : 0);
      const vg = g.createRadialGradient(0, 0, 2, 0, 0, 30);
      vg.addColorStop(0, S.display.accent); vg.addColorStop(0.28, S.display.accent); vg.addColorStop(0.3, '#111'); vg.addColorStop(1, '#2a2a2a');
      g.fillStyle = vg; g.beginPath(); g.arc(0, 0, 30, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; for (const r of [14, 19, 24]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 3, 0, 7); g.fill(); g.restore();
      g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#fff';
      g.font = F(700)(24); g.fillText(fitText(g, t.title, 330, F(700), 24), 90, 38);
      g.fillStyle = 'rgba(255,255,255,.72)'; g.font = F(500)(20);
      const sub = np.preparing ? 'Menyiapkan lagu…' : np.error ? np.error : (t.artist || (np.playing ? 'Sedang diputar' : 'Dijeda'));
      g.fillText(fitText(g, sub, 330, F(500), 20), 90, 64);
      // equalizer
      const bars = 5, bx = 470;
      g.fillStyle = S.display.accent;
      for (let i = 0; i < bars; i++) {
        const hh = np.playing && !np.preparing ? 8 + (Math.sin(S.time * (5 + i * 1.7) + i * 2) * 0.5 + 0.5) * 30 : 6;
        rr(g, bx + i * 11, 62 - hh, 7, hh, 3); g.fill();
      }
    },
  },

  hearts: {
    label: 'Hati melayang (tap/like)', base: [170, 520], align: 'right',
    draw(g, L, S) {
      for (const h of S.hearts) {
        const age = S.time - h.born;
        if (age < 0) continue;
        const k = clamp(age / h.life);
        const y = lerp(500, 30, ease.out(k));
        const x = 40 + h.x * 90 + Math.sin(k * 6 + h.rot * 5) * 22 + h.drift * 60 * k;
        const sc = clamp(k * 6) * h.size * (1 - k * 0.2);
        g.save(); g.globalAlpha *= clamp(1 - Math.pow(k, 2.4));
        g.translate(x, y); g.rotate(h.rot * (1 - k)); g.scale(sc, sc);
        g.shadowColor = 'rgba(255,40,90,.6)'; g.shadowBlur = 12;
        drawHeart(g, 0, 0, 52, `hsl(${348 + h.hue},92%,62%)`);
        g.shadowBlur = 0; g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(-8, -12, 6, 3.5, -0.6, 0, 7); g.fill();
        g.restore();
      }
    },
  },

  topGifters: {
    label: 'Top gifter', base: [470, 400], align: 'left',
    draw(g, L, S) {
      const list = (S.board.gifters || []).slice(0, 5);
      const h = 70 + Math.max(1, list.length) * 62;
      glass(g, 2, 2, 466, h, 26);
      iconGift(g, 40, 38, 26, '#ffcf4a');
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(700)(25);
      g.fillText('Top Gifter', 64, 39);
      if (!list.length) { g.fillStyle = 'rgba(255,255,255,.6)'; g.font = F(500)(21); g.fillText('Belum ada gift', 30, 100); return; }
      const medals = ['#ffd24a', '#cfd6df', '#d9915a', '#7e8794', '#7e8794'];
      list.forEach((u, i) => {
        const y = 70 + i * 62;
        g.fillStyle = medals[i]; g.beginPath(); g.arc(38, y + 28, 15, 0, 7); g.fill();
        g.fillStyle = '#1b1410'; g.font = F(800)(17); g.textAlign = 'center'; g.fillText(String(i + 1), 38, y + 29);
        circleImg(g, avatarImg(u), 86, y + 28, 22, '#444');
        g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = F(600)(22);
        g.fillText(fitText(g, u.name, 190, F(600), 22), 118, y + 20);
        g.fillStyle = '#ffd36b'; g.font = F(700)(19);
        const dTxt = fmt(u.diamonds);
        g.fillText(dTxt, 118, y + 44);
        iconCoin(g, 118 + g.measureText(dTxt).width + 14, y + 44, 15);
      });
    },
  },

  lastFollower: {
    label: 'Pengikut terbaru', base: [480, 100], align: 'left',
    draw(g, L, S) {
      const u = S.board.lastFollower;
      glass(g, 2, 2, 476, 96, 28);
      circleImg(g, u ? avatarImg(u) : null, 52, 50, 32, '#444');
      g.strokeStyle = '#4dd4ff'; g.lineWidth = 3; g.beginPath(); g.arc(52, 50, 33, 0, 7); g.stroke();
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.fillStyle = '#4dd4ff'; g.font = F(600)(19); g.fillText('PENGIKUT TERBARU', 100, 36);
      g.fillStyle = '#fff'; g.font = F(700)(28); g.fillText(fitText(g, u ? u.name : '—', 350, F(700), 28), 100, 70);
    },
  },

  lastGift: {
    label: 'Gift terbaru', base: [480, 100], align: 'left',
    draw(g, L, S) {
      const u = S.board.lastGift;
      const gImg = u ? giftImgFor(u.giftImage) : null;
      glass(g, 2, 2, 476, 96, 28, u ? 'rgba(255,207,74,.55)' : null);
      circleImg(g, u ? avatarImg(u) : null, 52, 50, 32, '#444');
      g.strokeStyle = '#ffcf4a'; g.lineWidth = 3; g.beginPath(); g.arc(52, 50, 33, 0, 7); g.stroke();
      g.textBaseline = 'alphabetic'; g.textAlign = 'left';
      g.fillStyle = '#ffcf4a'; g.font = F(600)(19); g.fillText('GIFT TERBARU', 100, 36);
      g.fillStyle = '#fff'; g.font = F(700)(26);
      g.fillText(fitText(g, u ? `${u.name} · ${u.gift} ×${u.count}` : '—', gImg ? 290 : 360, F(700), 26), 100, 70);
      if (gImg) g.drawImage(gImg, 404, 18, 60, 60);
      else iconGift(g, 434, 50, 30, '#ffcf4a');
    },
  },

  viewers: {
    label: 'Jumlah penonton', base: [230, 66], align: 'left',
    draw(g, L, S) {
      glass(g, 2, 2, 226, 62, 31);
      iconEye(g, 38, 33, 28, '#ff5c5c');
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(800)(30);
      g.fillText(fmt(S.stats.viewers || 0), 66, 35);
    },
  },

  likes: {
    label: 'Total like', base: [250, 66], align: 'left',
    draw(g, L, S) {
      glass(g, 2, 2, 246, 62, 31);
      drawHeart(g, 38, 33, 30, S.display.accent);
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(800)(30);
      g.fillText(fmt(S.stats.likes || 0), 66, 35);
    },
  },

  clock: {
    label: 'Jam', base: [250, 66], align: 'left',
    draw(g, L, S) {
      glass(g, 2, 2, 246, 62, 31);
      iconClock(g, 38, 33, 28, '#9ad1ff');
      const d = new Date();
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(700)(28);
      g.fillText(d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':'), 66, 35);
    },
  },

  liveTimer: {
    label: 'Timer Durasi Live',
    base: [280, 66],
    draw(g, L, S) {
      const t = S.timer || { seconds: 0, running: false };
      const sec = Math.max(0, Math.floor(t.seconds || 0));
      const low = t.running && sec > 0 && sec <= 60;
      const pulse = low ? 0.5 + 0.5 * Math.sin(S.time * 8) : 0;
      glass(g, 2, 2, 276, 62, 31, low ? `rgba(255,77,109,${0.55 + pulse * 0.4})` : null);
      iconClock(g, 38, 33, 28, low ? '#ff4d6d' : t.running ? '#2ee59d' : '#9ad1ff');
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      const txt = h > 0
        ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      g.fillStyle = low ? '#ff9eb0' : '#fff';
      g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = F(700)(28);
      g.fillText(t.running ? txt : 'OFFLINE', 66, 35);
    },
  },

  giftGuide: {
    label: 'Papan Info Efek Gift',
    base: [460, 74],
    draw(g, L, S) {
      const guides = [
        ['🌹 Rose / Mawar', 'Bakar Kertas & Hujan 🌹'],
        ['🐼 Panda / Kopi', 'Printer Rusak / Tarik Kertas!'],
        ['🚀 Gift ≥ 5 💎', 'Cetak Barang 3D + Kardus 📦'],
        ['💣 Gift ≥ 50 💎', 'Spawn TNT Meledak di Meja!'],
        ['🔥 Gift ≥ 100 💎', 'Bakar Seluruh Studio!'],
        ['🗑️ Dumbbell', 'Mesin Penghancur Kertas!'],
      ];
      const idx = Math.floor((S.time || 0) / 4) % guides.length;
      const [gift, ef] = guides[idx];
      glass(g, 2, 2, 456, 70, 22, 'rgba(255,59,107,.45)');
      g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = '#ffc947'; g.font = F(700)(20);
      g.fillText(gift, 18, 25);
      g.fillStyle = '#ffffff'; g.font = F(500)(18);
      g.fillText(`→ ${ef}`, 18, 50);
    },
  },
};

export function drawWidget(g, L, S) {
  const w = WIDGETS[L.widget];
  if (!w) return;
  const [bw, bh] = w.base;
  const k = Math.min(L.w / bw, L.h / bh);
  g.save();
  const ox = w.align === 'center' ? (L.w - bw * k) / 2 : w.align === 'right' ? L.w - bw * k : 0;
  // feed/hearts memakai tinggi penuh area
  if (L.widget === 'feed' || L.widget === 'hearts') g.translate(ox, 0); else g.translate(ox, 0);
  g.scale(k, k);
  g.beginPath(); g.rect(-40, -40, bw + 80, (L.h / k) + 80); g.clip();
  w.draw(g, L, S, k);
  g.restore();
}

export const WIDGET_LIST = Object.entries(WIDGETS).map(([id, w]) => ({ id, label: w.label, base: w.base }));

/** Efek layar penuh: pop-up alert besar dan hujan emoji (digambar di atas semua layer). */
export function drawFx(g, sc, S) {
  const W = sc.w, H = sc.h;
  for (const r of S.rain) {
    const age = S.time - r.born;
    if (age < 0) continue;
    const k = age / r.life;
    const size = Math.max(36, W * 0.06) * r.size;
    g.save(); g.globalAlpha = Math.min(1, (1 - k) * 3, k * 8);
    g.translate(r.x * W + Math.sin(age * 2 + r.sway) * W * 0.03, -size + k * (H + size * 2)); g.rotate(r.rot * k * 3);
    g.font = `${size}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(r.e, 0, 0); g.restore();
  }
  const tk = S.ticker;
  if (tk) {
    const age = S.time - tk.born, k = Math.min(1.5, W / 1080);
    const aIn = clamp(age / 0.4), aOut = clamp((tk.life - age) / 0.5);
    const bh = 64 * k, by = H * 0.215;
    g.save(); g.globalAlpha = Math.min(aIn, aOut);
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(255,45,111,.92)'); gr.addColorStop(1, 'rgba(255,138,61,.92)');
    g.fillStyle = gr; g.fillRect(0, by, W, bh);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, by, W, 3 * k);
    g.beginPath(); g.rect(0, by, W, bh); g.clip();
    g.font = `800 ${28 * k}px Poppins, "Segoe UI", Arial, sans-serif`; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const unit = tk.text + '      ✦      ', uw = g.measureText(unit).width;
    const off = -((age * 150 * k) % uw);
    for (let x = off; x < W; x += uw) g.fillText(unit, x, by + bh / 2 + 1);
    g.restore();
  }
  const a = S.alerts[0];
  if (!a || !a.started) return;
  const age = S.time - a.born;
  const inK = ease.outBack(clamp(age / 0.55));
  const outK = clamp((age - a.seconds) / 0.8);
  const k = Math.min(1.5, W / 1080);
  const w = Math.min(W - 40, 900 * k), h = 190 * k;
  const x = (W - w) / 2, y = H * 0.14 - (1 - inK) * (h + H * 0.14) - outK * (h + 200);
  g.save(); g.globalAlpha *= 1 - outK * 0.6;
  const col = a.color || S.display.accent;
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40 * k; g.shadowOffsetY = 12 * k;
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, 'rgba(24,16,22,.94)'); gr.addColorStop(1, 'rgba(46,22,34,.94)');
  rr(g, x, y, w, h, 40 * k); g.fillStyle = gr; g.fill(); g.shadowBlur = 0;
  rr(g, x + 2, y + 2, w - 4, h - 4, 38 * k); g.strokeStyle = col; g.lineWidth = 5 * k; g.stroke();
  const sh = (age * 0.6) % 1.6 - 0.3; const sg = g.createLinearGradient(x + sh * w - 120 * k, 0, x + sh * w + 120 * k, 0);
  sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,.16)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
  g.save(); rr(g, x, y, w, h, 40 * k); g.clip(); g.fillStyle = sg; g.fillRect(x, y, w, h); g.restore();
  const ar = 62 * k, ax = x + 36 * k + ar, ay = y + h / 2;
  const av = a.user ? avatarImg(a.user) : null;
  circleImg(g, av, ax, ay, ar, '#555'); g.strokeStyle = col; g.lineWidth = 6 * k; g.beginPath(); g.arc(ax, ay, ar + 3 * k, 0, 7); g.stroke();
  const tx = ax + ar + 28 * k, tw = x + w - tx - 30 * k;
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
  const F2 = (wt) => (s) => `${wt} ${s}px Poppins, "Segoe UI", Arial, sans-serif`;
  g.fillText(fitText(g, a.title, tw, F2(800), 58 * k, 22), tx, y + h * 0.5);
  g.fillStyle = '#ffd7e2'; g.fillText(fitText(g, a.sub || '', tw, F2(500), 38 * k, 16), tx, y + h * 0.5 + 56 * k);
  g.restore();
}
