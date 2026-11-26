// Panggung 3D: menjalankan job (cetak kartu, banner jumbo, bakar kertas) dan efek instan.
import * as THREE from 'three';
import { Stage, WALL_Z } from './scene.js';
import { Gantry } from './printer.js';
import { Sheet, PAPER_L, PAPER_W, burnField } from './paper.js';
import { JumboPrinter, JP_Z, JP_W, JP_D } from './banner.js';
import { renderCard, renderBurnCard, renderBanner, ensureFonts } from './cards.js';
import { makeBumpNoise } from './textures.js';
import { ease, lerp, clamp, rand } from './util.js';
import { buildRandom3dObject, buildShippingBox, build3dPrinterRig, buildRubberStamp3d, buildTntBox, buildShredderMachine } from './objects3d.js';

const ZC = -0.3; // pusat kertas saat diam
const ZTOP = ZC - PAPER_L / 2;
const PARK = ZTOP - 0.3; // posisi parkir palang (z palang)
const HEAD_DZ = 0.1; // kepala berada 0.1 di depan palang

export class PrintStage {
  constructor({ quality = 'high', sfx, onStatus, getQueue }) {
    this.sfx = sfx;
    this.onStatus = onStatus || (() => {});
    this.getQueue = getQueue || (() => 0);
    this.display = { accent: '#ff5c8a', paperColor: '#f3efe6', printSpeed: 1, sheetPauseSec: 2.2, bannerHoldSec: 7 };
    this.stage = new Stage(document.createElement('canvas'), { quality });
    this.canvas = this.stage.canvas;
    const s = this.stage;
    const bump = makeBumpNoise();
    this.gantry = new Gantry(s.scene, this.display.accent);
    this.jumbo = new JumboPrinter(s.scene, this.display.accent);
    this.sheets = [0, 1, 2].map(() => new Sheet(s.scene, s.renderer, bump));
    this.cur = this.sheets[0];
    // detail cetak: garis laser di ujung cetakan + hologram persen
    this.laser = new THREE.Mesh(new THREE.PlaneGeometry(PAPER_W * 1.02, 0.022), new THREE.MeshBasicMaterial({ color: this.display.accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.laser.rotation.x = -Math.PI / 2; this.laser.position.y = 0.016; this.laser.visible = false; this.laser.renderOrder = 5;
    s.scene.add(this.laser);
    this.pctCv = document.createElement('canvas'); this.pctCv.width = 192; this.pctCv.height = 64;
    this.pctTex = new THREE.CanvasTexture(this.pctCv); this.pctTex.colorSpace = THREE.SRGBColorSpace;
    this.pctSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.pctTex, transparent: true, depthTest: false, opacity: 0.95 }));
    this.pctSpr.scale.set(0.42, 0.14, 1); this.pctSpr.visible = false; this.pctSpr.renderOrder = 20; this.pctLast = -1;
    s.scene.add(this.pctSpr);
    this.placeRest(this.cur);
    this.gantry.setBar(PARK);
    this.busy = false;
    this.abort = null;
    this.burn = null;
    this.burnI = 0;
    this.ttsQueue = [];
    this.ttsPlaying = false;
    this.wallPins = [];
    this.lastGalleryAt = performance.now();
    this.galleryShowUntil = 0;
    s.onUpdate((dt) => this.update(dt));
    this.queueRun = Promise.resolve();
  }

  async init() {
    await ensureFonts();
    this.warmup();
  }

  warmup() {
    const s = this.stage;
    const prev = { j: this.jumbo.group.visible, b: this.jumbo.banner.visible };
    this.jumbo.group.visible = true; this.jumbo.banner.visible = true;
    this.jumbo.group.position.set(0, 30, JP_Z);
    try { s.renderer.compile(s.scene, s.camera); } catch { /* abaikan */ }
    this.jumbo.group.visible = prev.j; this.jumbo.banner.visible = prev.b;
  }

  applyDisplay(d) {
    Object.assign(this.display, d);
    this.gantry.setAccent(this.display.accent);
    this.jumbo.setAccent(this.display.accent);
    if (d.lampBrightness !== undefined) this.stage.lampMult = clamp(Number(d.lampBrightness) || 1, 0.3, 1.8);
    if (!this.busy && this.cur && !this.cur.card) this.cur.blank(this.display.paperColor);
  }

  setSize(w, h) { this.stage.setSize(w, h); }
  tick(dt) { this.stage.tick(dt); }
  /** True bila ada animasi/aksi berjalan (butuh kadens render penuh). */
  active() {
    const st = this.stage;
    return this.busy || st.tweens.list.length > 0 || st.shakeAmt > 0.01 || this.galleryShowUntil > performance.now() || Math.abs((st.galleryCamTarget || 0) - (st.galleryCam || 0)) > 0.01;
  }

  /* ------------------------------------------------------------ util gerak */
  t(dur, fn, e = ease.linear) { return this.stage.tweens.tween(dur, fn, e); }
  wait(sec) { return this.stage.tweens.wait(sec); }
  get speed() { return this.display.printSpeed * (1 + Math.min(1.2, this.getQueue() * 0.07)); }

  placeRest(sheet) {
    for (const sh of this.sheets) if (sh !== sheet) sh.group.visible = false;
    sheet.blank(this.display.paperColor);
    sheet.group.position.set(0, 0.006, ZC);
    sheet.group.rotation.set(0, 0, 0);
    sheet.group.scale.set(1, 1, 1);
    sheet.group.visible = true;
  }

  freeSheet() { return this.sheets.find((s) => s !== this.cur && !s.group.visible) || this.sheets[1]; }

  status(text, kind = 'busy') { this.onStatus(text, kind); }

  update(dt) {
    this.gantry.update(dt);
    for (const s of this.sheets) s.update(dt);
    this.jumbo.update(dt);
    const g = this.gantry;
    if (!this.busy) {
      g.setHeadX(Math.sin(this.stage.time * 0.55) * 0.22);
      g.setActive(0);
    }
    // percikan di nozel saat mencetak
    if (g.active > 0.5 && g.group.visible) {
      for (let i = 0; i < 2; i++) {
        if (Math.random() < 0.7) {
          const p = new THREE.Vector3(0, -0.13, 0.02);
          g.head.localToWorld(p);
          this.stage.spark.emit({
            pos: [p.x, p.y, p.z], vel: [rand(-0.3, 0.3), rand(0.05, 0.4), rand(-0.3, 0.3)], life: rand(0.2, 0.45),
            size0: rand(0.04, 0.07), size1: 0.0, color0: Math.random() < 0.5 ? '#ffffff' : this.display.accent, alpha0: 0.9, alpha1: 0, gravity: -0.8,
          });
        }
      }
    }
    this.updateBurn(dt);
    this.updateGallery(dt);
  }

  updateGallery(dt) {
    const now = performance.now();
    const gg = this.stage.galleryGroup;
    const secTick = Math.floor(now / 1000);
    const shouldRedraw = secTick !== this._lastGalSec;
    if (shouldRedraw) this._lastGalSec = secTick;
    for (let i = this.wallPins.length - 1; i >= 0; i--) {
      const p = this.wallPins[i];
      const rem = p.expiresAt - now;
      if (rem <= 0) {
        gg?.remove(p.group);
        p.tex.dispose();
        p.timerTex?.dispose();
        this.wallPins.splice(i, 1);
      } else {
        if (rem < 1000) p.cardMat.opacity = Math.max(0, rem / 1000);
        if (shouldRedraw && p.drawTimer) p.drawTimer(Math.ceil(rem / 1000));
      }
    }
    if (this.shelfItems) {
      for (let i = this.shelfItems.length - 1; i >= 0; i--) {
        const si = this.shelfItems[i];
        const rem = si.expiresAt - now;
        if (rem <= 0) {
          gg?.remove(si.group);
          si.labelTex?.dispose();
          si.timerTex?.dispose();
          this.shelfItems.splice(i, 1);
        } else if (shouldRedraw && si.drawTimer) {
          si.drawTimer(Math.ceil(rem / 1000));
        }
      }
    }
    const ivSec = Number(this.display.galleryIntervalSec ?? 35);
    const hasItems = this.wallPins.length > 0 || (this.shelfItems && this.shelfItems.length > 0);
    if (this.busy || this.getQueue() > 0 || ivSec <= 0 || !hasItems) {
      this.stage.galleryCamTarget = 0;
      if (this.busy) this.galleryShowUntil = 0;
      return;
    }
    if (this.galleryShowUntil > now) {
      this.stage.galleryCamTarget = 1;
    } else {
      this.stage.galleryCamTarget = 0;
      if (now - this.lastGalleryAt >= ivSec * 1000) {
        this.lastGalleryAt = now;
        this.galleryShowUntil = now + 4500;
      }
    }
  }

  pinCardToWall(canvas, coins = 1) {
    const gg = this.stage.galleryGroup;
    if (!gg) return;
    // 8 slot pajangan besar di dinding Ruang Khusus Galeri (menghadap -X)
    const slots = [
      [1.62, -0.95], [1.62, -0.32], [1.62, 0.32], [1.62, 0.95],
      [1.02, -0.95], [1.02, -0.32], [1.02, 0.32], [1.02, 0.95],
    ];
    if (this.wallPins.length >= slots.length) {
      const old = this.wallPins.shift();
      gg.remove(old.group);
      old.tex.dispose();
    }
    const used = new Set(this.wallPins.map((p) => p.slotIdx));
    let slotIdx = slots.findIndex((_, i) => !used.has(i));
    if (slotIdx < 0) slotIdx = 0;
    const [wy, wz] = slots[slotIdx];
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const cardMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 1 });
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.62, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x262230, roughness: 0.5 })
    );
    frame.position.z = -0.012;
    g.add(frame);
    const card = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.57), cardMat);
    g.add(card);
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 12, 12),
      new THREE.MeshStandardMaterial({ color: coins >= 50 ? 0xffc947 : 0xff3b6b, metalness: 0.45, roughness: 0.3 })
    );
    pin.position.set(0, 0.27, 0.015);
    g.add(pin);
    g.rotation.y = -Math.PI / 2;
    g.position.set(-0.04, wy, wz);
    gg.add(g);

    const baseSec = Math.max(5, Number(this.display.galleryBaseSec ?? 25));
    const ttlMs = Math.min(300_000, (baseSec + Math.max(0, coins) * 1.5) * 1000);
    const tc = document.createElement('canvas'); tc.width = 160; tc.height = 44;
    const tg = tc.getContext('2d');
    const timerTex = new THREE.CanvasTexture(tc); timerTex.colorSpace = THREE.SRGBColorSpace;
    const drawTimer = (sec) => {
      const m = Math.floor(sec / 60), s = sec % 60;
      tg.clearRect(0, 0, 160, 44);
      tg.fillStyle = 'rgba(10,12,20,.85)'; tg.fillRect(0, 0, 160, 44);
      tg.strokeStyle = coins >= 50 ? '#ffc947' : '#ff3b6b'; tg.lineWidth = 3; tg.strokeRect(2, 2, 156, 40);
      tg.fillStyle = '#fff'; tg.font = 'bold 22px Poppins, sans-serif'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
      tg.fillText(`⏳ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 80, 23);
      timerTex.needsUpdate = true;
    };
    drawTimer(Math.ceil(ttlMs / 1000));
    const tMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.08), new THREE.MeshBasicMaterial({ map: timerTex, transparent: true }));
    tMesh.position.set(0, -0.34, 0.01);
    g.add(tMesh);
    this.wallPins.push({ group: g, tex, timerTex, drawTimer, cardMat, slotIdx, expiresAt: performance.now() + ttlMs });
  }

  pinObjectToGallery(kind, user, coins = 5) {
    const gg = this.stage.galleryGroup;
    if (!gg) return;
    this.shelfItems = this.shelfItems || [];
    const zSlots = [-0.95, -0.48, 0, 0.48, 0.95];
    if (this.shelfItems.length >= zSlots.length) {
      const old = this.shelfItems.shift();
      gg.remove(old.group);
      old.labelTex?.dispose();
    }
    const used = new Set(this.shelfItems.map((x) => x.slotIdx));
    let slotIdx = zSlots.findIndex((_, i) => !used.has(i));
    if (slotIdx < 0) slotIdx = 0;
    const mini = buildRandom3dObject(kind, user, this.display.accent);
    mini.root.scale.setScalar(0.42);
    mini.root.rotation.y = -Math.PI / 2;
    mini.root.position.set(-0.22, 0.61, zSlots[slotIdx]);
    gg.add(mini.root);
    const baseSec = Math.max(10, Number(this.display.galleryBaseSec ?? 25));
    const ttlMs = Math.min(300_000, (baseSec + Math.max(0, coins) * 2) * 1000);
    const tc = document.createElement('canvas'); tc.width = 160; tc.height = 44;
    const tg = tc.getContext('2d');
    const timerTex = new THREE.CanvasTexture(tc); timerTex.colorSpace = THREE.SRGBColorSpace;
    const drawTimer = (sec) => {
      const m = Math.floor(sec / 60), s = sec % 60;
      tg.clearRect(0, 0, 160, 44);
      tg.fillStyle = 'rgba(10,12,20,.85)'; tg.fillRect(0, 0, 160, 44);
      tg.strokeStyle = '#38bdf8'; tg.lineWidth = 3; tg.strokeRect(2, 2, 156, 40);
      tg.fillStyle = '#fff'; tg.font = 'bold 22px Poppins, sans-serif'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
      tg.fillText(`⏳ ${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, 80, 23);
      timerTex.needsUpdate = true;
    };
    drawTimer(Math.ceil(ttlMs / 1000));
    const tMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.14), new THREE.MeshBasicMaterial({ map: timerTex, transparent: true }));
    tMesh.position.set(0, -0.1, 0.36);
    mini.root.add(tMesh);
    this.shelfItems.push({ group: mini.root, labelTex: mini.labelTex, timerTex, drawTimer, slotIdx, expiresAt: performance.now() + ttlMs });
  }

  /* ---------------------------------------------------------- kertas & kepala */
  async dropInNew() {
    const s = this.freeSheet();
    for (const sh of this.sheets) if (sh !== s) sh.group.visible = false;
    s.blank(this.display.paperColor);
    s.group.scale.set(1, 1, 1);
    s.group.visible = true;
    const x0 = rand(-0.03, 0.03), r0 = rand(-0.07, 0.07);
    s.group.position.set(x0, 0.95, ZC - 0.03);
    s.group.rotation.set(0.16, r0, 0);
    this.cur = s;
    this.sfx.play('slide', { volume: 0.55 });
    await this.t(0.55, (e, k) => {
      s.group.position.y = lerp(0.95, 0.006, e);
      s.group.position.x = x0 + Math.sin(k * Math.PI * 2) * 0.05 * (1 - k);
      s.group.position.z = lerp(ZC - 0.03, ZC, e);
      s.group.rotation.x = 0.16 * (1 - e);
      s.group.rotation.y = r0 * (1 - e);
      s.group.rotation.z = Math.sin(k * Math.PI * 2.4) * 0.1 * (1 - k);
      s.wave = (1 - k) * 0.9;
    }, ease.outQuad);
    s.group.rotation.set(0, 0, 0); s.group.position.set(0, 0.006, ZC); s.wave = 0;
    s.applyBend(true);
    this.puff(0, ZC, 6, 0.55);
  }

  async eject(sheet) {
    this.sfx.play('slide', { volume: 0.8 });
    const z0 = sheet.group.position.z;
    await this.t(0.55, (e, k) => {
      sheet.group.position.z = lerp(z0, ZC + 2.5, e);
      sheet.group.position.y = 0.006 + e * 0.04;
      sheet.curl = clamp(k * 3.5) * 0.95;
      sheet.group.rotation.y = e * 0.05;
    }, ease.inQuad);
    sheet.group.visible = false;
    sheet.curl = 0;
  }

  puff(x, z, n, size = 0.5, alpha = 0.22) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2), r = rand(0.1, 0.5);
      this.stage.dust.emit({
        pos: [x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r * 1.4], vel: [Math.cos(a) * 0.25, 0.08, Math.sin(a) * 0.25],
        life: rand(0.9, 1.5), size0: size * 0.5, size1: size, color0: '#d6cdbf', color1: '#a89f93', alpha0: alpha, alpha1: 0, drag: 1.4,
      });
    }
  }

  async moveBar(to, dur, e = ease.inOut) {
    const from = this.gantry.barZ;
    await this.t(dur, (k) => this.gantry.setBar(lerp(from, to, k)), e);
  }

  async parkGantry() {
    this.gantry.setActive(0);
    await Promise.all([
      this.moveBar(PARK, 0.7),
      this.t(0.5, (k) => this.gantry.setHeadX(lerp(this.gantry.headX, 0, k)), ease.inOut),
    ]);
  }

  async printOnto(sheet, info, dur) {
    const g = this.gantry;
    sheet.setCard(info.canvas, info.contentEnd);
    sheet.setReveal(0.0001);
    g.setActive(1);
    this.busy = true;
    const zRow = (p) => ZTOP + p * info.contentEnd * PAPER_L - HEAD_DZ;
    await this.moveBar(zRow(0), 0.35 / this.speed);
    const stop = this.sfx.printLoop(dur, 3.4);
    this.laser.material.color.set(this.display.accent); this.laser.visible = true; this.pctSpr.visible = true;
    await this.t(dur, (k) => {
      const u = sheet.setReveal(Math.max(0.0001, k));
      g.setBar(zRow(k));
      g.setHeadX((u - 0.5) * 0.92);
      this.laser.position.set(0, 0.016, zRow(k) + HEAD_DZ);
      this.laser.material.opacity = 0.5 + 0.3 * Math.sin(this.stage.time * 38);
      const pct = Math.min(100, Math.round(k * 100));
      if (pct !== this.pctLast && pct % 2 === 0) {
        this.pctLast = pct;
        const c = this.pctCv.getContext('2d'); c.clearRect(0, 0, 192, 64);
        c.fillStyle = 'rgba(8,10,18,.8)'; c.beginPath(); c.roundRect(2, 8, 188, 48, 24); c.fill();
        c.strokeStyle = this.display.accent; c.lineWidth = 3; c.stroke();
        c.fillStyle = this.display.accent; c.beginPath(); c.roundRect(14, 40, 164 * (pct / 100), 8, 4); c.fill();
        c.fillStyle = '#fff'; c.font = '800 26px Poppins, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`PRINT ${pct}%`, 96, 24);
        this.pctTex.needsUpdate = true;
      }
      this.pctSpr.position.set(g.head.getWorldPosition(new THREE.Vector3()).x, 0.42, zRow(k) + HEAD_DZ);
    }, ease.linear);
    this.laser.visible = false; this.pctSpr.visible = false; this.pctLast = -1;
    sheet.revealAll();
    stop?.();
    g.setActive(0.2);
  }

  /* ----------------------------------------------------------------- JOB */
  run(job) {
    // serialisasi: hanya satu job pada satu waktu
    const p = this.queueRun.then(() => this._run(job));
    this.queueRun = p.catch(() => {});
    return p;
  }

  async _run(job) {
    this.abort = { cancelled: false };
    this.stage.tweens.abort = this.abort;
    this.busy = true;
    try {
      this.stage.galleryCamTarget = 0;
      if (job.kind === 'print') await this.jobPrint(job);
      else if (job.kind === 'print3dObject') await this.jobPrint3dObject(job);
      else if (job.kind === 'shredder') await this.jobShredder(job);
      else if (job.kind === 'banner') await this.jobBanner(job);
      else if (job.kind === 'burn') await this.jobBurn(job);
    } catch (e) {
      console.error('job error', e);
      this.gantry.group.visible = true; this.gantry.group.scale.set(1, 1, 1);
      this.jumbo.group.visible = false; this.jumbo.banner.visible = false;
      if (!this.cur.group.visible) await this.dropInNew().catch(() => {});
    } finally {
      this.busy = false;
      this.burn = null;
      if (this._tempRig) { this.stage.scene.remove(this._tempRig); this._tempRig = null; }
      this.laser.visible = false; this.pctSpr.visible = false; this.pctLast = -1;
      this.stage.fireLight.intensity = 0;
      this.stage.tweens.abort = null;
      this.status('', 'idle');
    }
  }

  skip() { if (this.abort) this.abort.cancelled = true; }

  async jobPrint(job) {
    const name = job.user ? job.user.name : job.title || 'kartu';
    this.status(`Mencetak ${name} · halaman 1/1`);
    const info = await renderCard(job, this.display);
    const sheet = this.cur;
    // total ~5-6 detik per cetak agar langsung lanjut ke job berikutnya tanpa delay
    const dur = Math.max(1.8, 2.8 / this.speed);
    await this.printOnto(sheet, info, dur);
    this.sfx.play('ding');
    await this.parkGantry();
    const q = this.getQueue();
    const hold = Math.max(0.5, (this.display.sheetPauseSec ?? 1.2) * (q > 2 ? 0.3 : q > 0 ? 0.6 : 1));
    this.status(`${name} selesai ✓`, 'ok');
    const coins = job.gift?.diamonds ?? job.gift?.count ?? 0;
    const minCoins = Number(this.display.galleryMinCoins ?? 1);
    if (job.gift && coins >= minCoins) this.pinCardToWall(info.canvas, coins);
    await this.wait(hold);
    await this.eject(sheet);
    await this.dropInNew();
  }

  async jobPrint3dObject(job) {
    const name = job.user ? job.user.name : 'Penonton';
    const built = buildRandom3dObject(job.object, job.user, this.display.accent);
    this.status(`Mencetak 3D ${built.label} · ${name}`);
    const g = this.gantry;
    const s = this.stage;
    if (this.cur) this.cur.group.visible = false;
    // ganti sementara gantry 2D dengan frame Printer 3D nyata di meja
    g.group.visible = false;
    const rig = build3dPrinterRig(this.display.accent);
    rig.group.position.set(0, 0, ZC);
    rig.group.scale.set(1, 0.05, 1);
    s.scene.add(rig.group);
    this._tempRig = rig.group;
    await this.t(0.35, (e) => { rig.group.scale.y = lerp(0.05, 1, e); }, ease.outBack);

    built.root.position.set(0, 0.095, ZC);
    built.root.scale.set(1, 0.02, 1);
    s.scene.add(built.root);

    const dur = Math.max(2.0, 2.8 / this.speed);
    const stop = this.sfx.printLoop(dur, 4.0);
    await this.t(dur, (e) => {
      built.root.scale.y = Math.max(0.02, e);
      rig.zBar.position.y = lerp(0.28, 0.85, e);
      rig.head.position.x = Math.sin(e * Math.PI * 10) * 0.22;
      if (Math.random() < 0.65) {
        const p = new THREE.Vector3(0, -0.1, 0);
        rig.head.localToWorld(p);
        s.spark.emit({
          pos: [p.x, p.y, p.z], vel: [rand(-0.25, 0.25), rand(0.05, 0.3), rand(-0.25, 0.25)],
          life: 0.28, size0: 0.05, size1: 0, color0: this.display.accent, alpha0: 0.9, alpha1: 0, gravity: -0.7,
        });
      }
    }, ease.linear);
    stop?.();
    this.sfx.play('chime', { volume: 0.9 });
    this.status(`${built.label} untuk ${name} ✓`, 'ok');

    // angkat frame Printer 3D sebelum pengemasan kardus
    await this.t(0.3, (e) => { rig.group.position.y = lerp(0, 2.2, e); }, ease.inQuad);
    s.scene.remove(rig.group);
    this._tempRig = null;

    // putar memamerkan cap nama & foto profil penonton
    await this.t(1.1, (e) => { built.root.rotation.y = e * Math.PI * 2; }, ease.inOut);

    // munculkan kardus paket, masukkan objek 3D ke dalam kardus, tutup & lakban, lalu kirim keluar!
    this.status(`Mengemas ${built.label} ke kardus untuk ${name} 📦`);
    const box = buildShippingBox(job.user, this.display.accent);
    box.group.position.set(0, 1.3, ZC + 0.15);
    s.scene.add(box.group);
    await this.t(0.45, (e) => { box.group.position.y = lerp(1.3, 0.005, e); }, ease.outBounce);
    this.sfx.play('thud', { volume: 0.65 });

    await this.t(0.45, (e) => {
      built.root.position.y = lerp(0.095, 0.45, Math.sin(e * Math.PI));
      built.root.position.z = lerp(ZC, ZC + 0.15, e);
      built.root.scale.setScalar(lerp(1, 0.68, e));
    }, ease.inOut);
    s.scene.remove(built.root);
    built.labelTex?.dispose();

    await this.t(0.35, (e) => { box.setOpen(1 - e); }, ease.inQuad);
    box.tape.visible = true;
    this.sfx.play('clank', { volume: 0.6 });
    await this.wait(0.3);

    this.sfx.play('slide', { volume: 0.8 });
    await this.t(0.5, (e) => { box.group.position.z = lerp(ZC + 0.15, ZC + 2.6, e); }, ease.inQuad);
    s.scene.remove(box.group);
    box.resiTex?.dispose();

    const coins = job.gift?.diamonds ?? job.gift?.count ?? 5;
    this.pinObjectToGallery(built.type, job.user, coins);

    g.group.visible = true;
    await Promise.all([this.parkGantry(), this.dropInNew()]);
  }

  async jobShredder(job) {
    const name = job.user ? job.user.name : 'Penonton';
    this.status(`Menghancurkan kertas ${name} dengan Mesin Shredder 🗑️`);
    const s = this.stage;
    const shredder = buildShredderMachine(this.display.accent);
    shredder.position.set(0, 1.1, ZC + 0.68);
    s.scene.add(shredder);
    await this.t(0.4, (e) => { shredder.position.y = lerp(1.1, 0, e); }, ease.outBounce);
    this.sfx.play('thud', { volume: 0.7 });

    // tarik kertas yang ada di meja masuk ke mesin penghancur + keluarkan ratusan serpihan kecil
    const sheet = this.cur;
    this.sfx.printLoop(1.6, 5.5);
    await this.t(1.5, (e) => {
      if (sheet && sheet.group.visible) {
        sheet.group.position.z = lerp(ZC, ZC + 0.68, e);
        sheet.group.position.y = lerp(0.006, 0.35, Math.sin(e * Math.PI * 0.5));
        sheet.group.scale.z = Math.max(0.05, 1 - e);
      }
      for (let i = 0; i < 4; i++) {
        s.dust.emit({
          pos: [rand(-0.4, 0.4), 0.15, ZC + 0.78],
          vel: [rand(-0.7, 0.7), rand(-0.2, 0.25), rand(0.2, 0.7)],
          life: rand(0.9, 1.8), size0: rand(0.03, 0.07), size1: 0.015,
          color0: '#f5f0e4', alpha0: 1, alpha1: 0, gravity: 0.9,
        });
      }
    }, ease.linear);
    if (sheet) { sheet.group.visible = false; sheet.group.scale.set(1, 1, 1); }

    await this.t(0.35, (e) => { shredder.position.y = lerp(0, 1.8, e); }, ease.inQuad);
    s.scene.remove(shredder);
    await this.dropInNew();
  }

  async jobBurn(job) {
    const name = job.user ? job.user.name : 'kertas';
    this.status(`Membakar kertas ${name}`, 'fire');
    const info = await renderBurnCard(job.withName ? job : { ...job, user: null }, this.display);
    const sheet = this.cur;
    await this.printOnto(sheet, info, 1.8 / this.speed);
    await this.parkGantry();
    await this.wait(0.4);
    // titik api & batas
    const ou = rand(0.3, 0.7), ov = rand(0.45, 0.75);
    let maxF = 0;
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 18; j++) maxF = Math.max(maxF, burnField(i / 12, j / 18, ou, ov));
    const endBurn = (maxF + 0.08) / 1.25;
    sheet.mesh.castShadow = false;
    sheet.setBurn(0.0001, ou, ov);
    this.burn = { sheet, ou, ov, rate: 1 };
    this.sfx.play('whoomp');
    this.sfx.fireLoop(5.2);
    const s = this.stage;
    s.fireLight.position.set(0, 0.32, ZC);
    s.scorch.position.z = ZC;
    await this.t(4.6, (e, k) => {
      sheet.setBurn(e * endBurn, ou, ov);
      this.burnI = Math.min(1, k * 6) * (1 - Math.max(0, (k - 0.88) / 0.12));
      s.scorch.material.opacity = e * 0.5;
    }, ease.inOut);
    sheet.group.visible = false;
    sheet.setBurn(0);
    sheet.mesh.castShadow = true;
    // api padam
    const fade = this.t(1.4, (e) => { this.burnI = 0.25 * (1 - e); });
    await Promise.all([fade, this.wait(0.7)]);
    this.burn = null;
    const scorchFade = this.t(3.2, (e) => { s.scorch.material.opacity = 0.5 * (1 - e); });
    this.status('Kertas habis terbakar', 'fire');
    await this.dropInNew();
    await scorchFade;
  }

  updateBurn(dt) {
    const s = this.stage;
    const b = this.burn;
    if (!b) {
      if (s.fireLight.intensity > 0.05) s.fireLight.intensity *= 0.9; else s.fireLight.intensity = 0;
      return;
    }
    const front = b.sheet.uBurn.value * 1.25;
    const I = this.burnI;
    s.fireLight.intensity = (9 + Math.sin(s.time * 31) * 2.2 + Math.sin(s.time * 13) * 1.6) * I;
    let spawn = Math.ceil(dt * 260 * I);
    let tries = 0;
    while (spawn > 0 && tries < 90) {
      tries++;
      const u = rand(0.03, 0.97), v = rand(0.03, 0.97);
      const f = burnField(u, v, b.ou, b.ov);
      if (f > front - 0.004 && f < front + 0.05) {
        spawn--;
        const w = b.sheet.worldAt(u, v);
        const y = 0.012 + rand(0, 0.03);
        s.fire.emit({
          pos: [w.x, y, w.z], vel: [rand(-0.05, 0.05), rand(0.32, 0.8), rand(-0.05, 0.05)], life: rand(0.45, 0.95),
          size0: rand(0.1, 0.19), size1: 0.025, color0: '#ffd35c', color1: '#ff3a08', alpha0: 0.95, alpha1: 0, gravity: -0.35, drag: 0.5, wobble: 0.07,
        });
        if (Math.random() < 0.34) {
          s.smoke.emit({
            pos: [w.x, y + 0.08, w.z], vel: [rand(-0.04, 0.06), rand(0.22, 0.5), rand(-0.05, 0.03)], life: rand(1.6, 2.8),
            size0: 0.14, size1: rand(0.5, 0.8), color0: '#2a2623', color1: '#7a746d', alpha0: 0.34, alpha1: 0, gravity: -0.08, drag: 0.35, wobble: 0.05,
          });
        }
        if (Math.random() < 0.3) {
          s.ember.emit({
            pos: [w.x, y + 0.03, w.z], vel: [rand(-0.2, 0.2), rand(0.4, 1.5), rand(-0.2, 0.2)], life: rand(1.0, 2.3),
            size0: rand(0.012, 0.024), size1: 0.004, color0: '#ffc15a', color1: '#ff4a00', alpha0: 1, alpha1: 0, gravity: -0.15, drag: 0.4, wobble: 0.3,
          });
        }
      }
    }
  }

  async jobBanner(job) {
    const name = job.user ? job.user.name : 'banner';
    this.status(`Mencetak banner ${name}`);
    const s = this.stage, j = this.jumbo, g = this.gantry;
    const canvas = await renderBanner(job, this.display);
    j.setBannerTexture(canvas);
    j.feed = 0; j.banner.visible = false; j.curlFront = 0;
    if (g.barZ > PARK + 0.05) await this.parkGantry();
    const hold = job.hold || this.display.bannerHoldSec;

    // 1. jatuh dari atas
    j.group.visible = true;
    j.group.scale.set(1, 1, 1);
    j.group.position.set(0, 8.2, JP_Z);
    j.setScreen(0, 'MENURUNKAN…');
    this.sfx.play('whoosh');
    await this.t(0.72, (e) => { j.group.position.y = lerp(8.2, 0, e); }, ease.inQuad);

    // 2. tabrakan
    s.shake(0.75, 0.6);
    this.sfx.play('thud');
    for (let i = 0; i < 44; i++) {
      const a = rand(0, Math.PI * 2);
      const side = Math.random();
      const px = (side < 0.5 ? Math.cos(a) * JP_W * 0.5 : rand(-JP_W / 2, JP_W / 2));
      const pz = JP_Z + (side < 0.5 ? Math.sin(a) * JP_D * 0.5 : (Math.random() < 0.5 ? -1 : 1) * JP_D * 0.5);
      s.dust.emit({
        pos: [px, 0.04, pz], vel: [Math.cos(a) * rand(0.4, 1.3), rand(0.1, 0.35), Math.sin(a) * rand(0.4, 1.3) + 0.2], life: rand(1.0, 1.8),
        size0: 0.16, size1: rand(0.45, 0.8), color0: '#d6cdbf', color1: '#9a9187', alpha0: 0.5, alpha1: 0, drag: 1.3,
      });
    }
    // meremukkan printer kecil & kertas
    this.t(0.1, (e) => { g.group.scale.y = lerp(1, 0.05, e); }).then(() => { g.group.visible = false; });
    for (const sh of this.sheets) if (sh.group.visible) { sh.group.visible = false; }
    this.t(0.8, (e) => {
      const q = 1 - e;
      j.group.scale.set(1 + 0.05 * q, 1 - 0.13 * q, 1 + 0.05 * q);
    }, ease.outElastic);
    j.setScreen(0, 'SIAP MENCETAK');
    await this.wait(0.5);

    // 3. cetak spanduk
    j.banner.visible = true;
    j.slotGlow.material.opacity = 0.85;
    const dur = 3.6 / this.speed;
    this.sfx.printLoop(dur, 2);
    await this.t(dur, (e) => {
      j.feed = e;
      j.energy = Math.max(j.energy, 0.7);
      j.curlFront = (1 - e) * 0.6;
      j.setScreen(e, 'MENCETAK BANNER');
    }, ease.inOut);
    j.curlFront = 0;
    j.slotGlow.material.opacity = 0;
    j.setScreen(1, 'SELESAI ✓');
    this.sfx.play('chime', { volume: 0.8 });
    this.status(`Banner ${name} ✓`, 'ok');
    j.energy = 1;
    await this.wait(hold);

    // 4. tarik kembali & angkat
    this.sfx.play('slide', { volume: 0.8 });
    j.slotGlow.material.opacity = 0.7;
    await this.t(1.2, (e) => { j.feed = 1 - e; j.energy = 0.4; j.setScreen(1 - e, 'MENARIK…'); }, ease.inOut);
    j.banner.visible = false;
    j.slotGlow.material.opacity = 0;
    g.group.visible = true;
    this.t(0.7, (e) => { g.group.scale.y = lerp(0.05, 1, e); }, ease.outElastic);
    this.placeRest(this.cur);
    this.cur.group.position.y = 0.006;
    this.sfx.play('whoosh', { volume: 0.7 });
    await this.t(0.95, (e) => { j.group.position.y = lerp(0, 9, e); }, ease.inQuad);
    j.group.visible = false;
  }

  /* ------------------------------------------------------------- efek instan */
  immediate(m) {
    if (m.kind === 'confetti') {
      this.stage.confetti.burst(m.amount || 120, this.display.accent);
      this.sfx.play('pop');
      setTimeout(() => this.sfx.play('pop', { volume: 0.7 }), 130);
    } else if (m.kind === 'shake') {
      this.stage.shake(0.35 * (m.amount || 1), 1.2);
      this.sfx.play('thud');
    } else if (m.kind === 'blackout') {
      this.stage.dimTarget = 1; this.sfx.play('whoomp', { volume: 0.5 });
      setTimeout(() => { this.stage.dimTarget = 0; this.sfx.play('tick'); }, (m.seconds || 2) * 1000);
    } else if (m.kind === 'sound') {
      this.sfx.play(m.sfx || 'ding', { volume: m.volume ?? 1 });
    } else if (m.kind === 'paperJam') {
      this._paperJam(m);
    } else if (m.kind === 'tearPaper') {
      this._tearPaper(m);
    } else if (m.kind === 'pinName') {
      this._pinName(m.name || '', m.duration || 20, m.user);
    } else if (m.kind === 'print3dName') {
      this._print3dName(m.name || '');
    } else if (m.kind === 'stampPaper') {
      this._stampPaper(m);
    } else if (m.kind === 'shredPaper') {
      this._shredPaper(m);
    } else if (m.kind === 'tnt') {
      this._spawnTnt(m).catch((e) => console.error('tnt', e));
    } else if (m.kind === 'burnStudio') {
      this._burnStudio(m).catch((e) => console.error('burnStudio', e));
    } else if (m.kind === 'fireworks') {
      this._fireworks(m.bursts || 6);
    } else if (m.kind === 'disco') {
      this._disco(m.seconds || 8);
    } else if (m.kind === 'lightning') {
      this._lightning();
    } else if (m.kind === 'tts') {
      this._queueTts(m.text || '', m.priority || 'normal');
    } else if (m.kind === 'ticker') {
      this._showTicker(m.text || '');
    }
  }

  _queueTts(text, priority) {
    const value = String(text || '').trim().slice(0, 200);
    if (!value) return;
    if (this.ttsQueue.length >= 12) {
      const chatIndex = this.ttsQueue.findIndex((item) => item.priority === 'chat');
      if (chatIndex >= 0) this.ttsQueue.splice(chatIndex, 1);
      else if (priority === 'chat') {
        console.warn('TTS queue full; chat announcement skipped');
        return;
      } else this.ttsQueue.shift();
    }
    const item = { text: value, priority };
    const firstChat = priority === 'chat' ? -1 : this.ttsQueue.findIndex((queued) => queued.priority === 'chat');
    if (firstChat >= 0) this.ttsQueue.splice(firstChat, 0, item);
    else this.ttsQueue.push(item);
    void this._drainTts();
  }

  resumeTts() { void this._drainTts(); }

  async _drainTts() {
    if (this.ttsPlaying || !this.ttsQueue.length) return;
    this.ttsPlaying = true;
    try {
      while (this.ttsQueue.length) {
        if (!this.sfx.ensure() || !this.sfx.running) break;
        const item = this.ttsQueue.shift();
        await this._playTts(item.text);
      }
    } finally {
      this.ttsPlaying = false;
    }
  }

  /* ----- Paper Jam: printer sparks + paper crumples ----- */
  _paperJam(m) {
    this.sfx.play('error');
    this.stage.shake(0.6, 1.5);
    const s = this.stage;
    // percikan besar dari kepala printer
    for (let i = 0; i < 40; i++) {
      s.spark.emit({
        pos: [rand(-0.4, 0.4), 0.3, -0.1], vel: [rand(-1, 1), rand(0.5, 2), rand(-0.5, 0.5)],
        life: rand(0.4, 1.0), size0: rand(0.06, 0.14), size1: 0,
        color0: Math.random() < 0.5 ? '#ff6a1a' : '#ffe040', alpha0: 1, alpha1: 0, gravity: -1.5,
      });
    }
    // asap
    for (let i = 0; i < 12; i++) {
      s.smoke.emit({
        pos: [rand(-0.2, 0.2), 0.35, 0], vel: [rand(-0.1, 0.1), rand(0.3, 0.7), rand(-0.1, 0.1)],
        life: rand(1.5, 3), size0: 0.15, size1: rand(0.6, 1.0),
        color0: '#3a3530', alpha0: 0.5, alpha1: 0, gravity: -0.1, drag: 0.4,
      });
    }
    // layar error 2 detik
    if (this._statusEl) {
      const prev = this._statusEl.textContent;
      this._statusEl.textContent = `🚨 PAPER JAM! — ${m.name || ''}`;
      this._statusEl.style.color = '#ff4d6d';
      setTimeout(() => { this._statusEl.textContent = prev; this._statusEl.style.color = ''; }, 3000);
    }
  }

  /* ----- Tear Paper: kertas tercabik ----- */
  _tearPaper(m) {
    if (!this.cur || !this.cur.group.visible) return;
    this.sfx.play('slide', { volume: 1.2 });
    this.stage.shake(0.4, 0.8);
    const sheet = this.cur;
    // kertas terbang ke atas + berputar
    this.t(0.6, (e) => {
      sheet.group.position.y = e * 1.5;
      sheet.group.rotation.z = e * Math.PI * 2;
      sheet.group.position.x = e * rand(-0.5, 0.5);
    }).then(() => {
      sheet.group.visible = false;
      this.dropInNew();
    });
    // partikel confetti kertas
    for (let i = 0; i < 30; i++) {
      this.stage.dust.emit({
        pos: [rand(-0.3, 0.3), 0.1, rand(-0.3, 0.3)], vel: [rand(-1, 1), rand(0.5, 2), rand(-0.5, 0.5)],
        life: rand(1, 2.5), size0: rand(0.05, 0.15), size1: rand(0.02, 0.06),
        color0: '#f0ebe0', alpha0: 0.9, alpha1: 0, gravity: -0.4,
      });
    }
  }

  /* ----- Pin Name: nota bernama ditancapkan di dinding (3D, ikut tertangkap siaran) ----- */
  _noteTexture(name, sub) {
    const c = document.createElement('canvas'); c.width = 384; c.height = 240;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#fff3a8'); gr.addColorStop(1, '#ffe27a');
    g.fillStyle = gr; g.fillRect(0, 0, 384, 240);
    g.fillStyle = 'rgba(120,80,0,.07)'; for (let i = 0; i < 160; i++) g.fillRect(Math.random() * 384, Math.random() * 240, 2, 2);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.moveTo(384, 190); g.lineTo(330, 240); g.lineTo(384, 240); g.fill();
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#2a1d00';
    let size = 64; const txt = String(name || '').slice(0, 22) || 'Penonton';
    do { g.font = `800 ${size}px Poppins, Arial, sans-serif`; size -= 3; } while (g.measureText(txt).width > 330 && size > 20);
    g.fillText(txt, 192, 112);
    g.font = '600 24px Poppins, Arial, sans-serif'; g.fillStyle = 'rgba(60,40,0,.65)';
    g.fillText(sub || 'ditempel di dinding', 192, 190);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  _pinName(name, durationSec = 20, user) {
    const s = this.stage;
    this.pins = this.pins || [];
    const SLOTS = [[-1.0, 0.97], [-0.45, 0.97], [0.1, 0.97], [-1.0, 0.52], [-0.45, 0.52], [0.1, 0.52], [0.65, 0.52]];
    let idx = SLOTS.findIndex((_, i) => !this.pins.some((p) => p.slot === i));
    if (idx < 0) { const old = this.pins.shift(); this._unpin(old); idx = old.slot; }
    const [x, y] = SLOTS[idx];
    const tex = this._noteTexture(name, durationSec >= 60 ? `bertahan ${Math.round(durationSec / 60)} menit` : `bertahan ${Math.round(durationSec)} dtk`);
    const grp = new THREE.Group();
    const note = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.312), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color(0x998866), emissiveIntensity: 0.45, roughness: 0.92, side: THREE.DoubleSide }));
    note.position.y = -0.1;
    const pin = new THREE.Group();
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 14), new THREE.MeshStandardMaterial({ color: 0xe5173f, roughness: 0.25, metalness: 0.2, emissive: 0x550010 }));
    head.position.z = 0.03;
    const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.05, 8), new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 0.9, roughness: 0.25 }));
    needle.rotation.x = Math.PI / 2; needle.position.z = 0.005;
    pin.add(head, needle);
    grp.add(note, pin);
    const rz = rand(-0.07, 0.07);
    grp.position.set(x, y, WALL_Z + 0.9); grp.scale.setScalar(1.6); grp.rotation.z = rz;
    s.scene.add(grp);
    const rec = { grp, slot: idx, tex, dead: false };
    this.pins.push(rec);
    this.sfx.play('thud', { volume: 0.7 });
    this.t(0.38, (e, k) => {
      grp.position.z = lerp(WALL_Z + 0.9, WALL_Z + 0.04, e);
      grp.scale.setScalar(lerp(1.6, 1, e));
    }, ease.inQuad).then(() => {
      this.puff(x, WALL_Z + 0.2, 3, 0.25, 0.18);
      this.t(1.1, (k) => { grp.rotation.z = rz + Math.sin(k * 14) * 0.09 * (1 - k); }, ease.linear);
    });
    setTimeout(() => this._unpin(rec), Math.max(4, durationSec) * 1000);
  }

  _unpin(rec) {
    if (!rec || rec.dead) return;
    rec.dead = true;
    this.pins = (this.pins || []).filter((p) => p !== rec);
    const { grp } = rec;
    const y0 = grp.position.y;
    this.t(0.7, (e) => { grp.position.y = y0 - e * 0.9; grp.rotation.z += 0.03; grp.position.z = WALL_Z + 0.04 + e * 0.5; grp.scale.setScalar(1 - e * 0.4); }, ease.inQuad)
      .catch(() => {}).finally(() => { this.stage.scene.remove(grp); rec.tex.dispose(); grp.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); });
  }

  /* ----- Print 3D Name: teks voxel dicetak bertahap, berdiri di meja ----- */
  async _print3dName(name) {
    const s = this.stage;
    if (this._busy3dName) return;
    this._busy3dName = true;
    try {
      const txt = String(name || 'Penonton').slice(0, 14);
      const cv = document.createElement('canvas'); cv.width = 420; cv.height = 72;
      const g = cv.getContext('2d');
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      let size = 62; do { g.font = `900 ${size}px Poppins, Arial, sans-serif`; size -= 3; } while (g.measureText(txt).width > 400 && size > 18);
      g.fillText(txt, 210, 38);
      const img = g.getImageData(0, 0, 420, 72).data;
      const pts = [];
      const step = 2;
      for (let yy = 0; yy < 72; yy += step) for (let xx = 0; xx < 420; xx += step) if (img[(yy * 420 + xx) * 4 + 3] > 120) pts.push([xx / step, (72 - yy) / step]);
      if (!pts.length) return;
      let minX = 1e9, maxX = -1e9; for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
      const cols = maxX - minX + 1;
      const W = Math.min(1.45, 0.11 * txt.length + 0.4), v = W / cols;
      pts.sort((a, b) => a[1] - b[1]);
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.15, emissive: new THREE.Color(this.display.accent || '#ff5c8a'), emissiveIntensity: 0.28 });
      const geo = new THREE.BoxGeometry(v * 0.96, v * 0.96, v * 2.2);
      const mesh = new THREE.InstancedMesh(geo, mat, pts.length);
      const m4 = new THREE.Matrix4(), col = new THREE.Color(), c1 = new THREE.Color(this.display.accent || '#ff5c8a'), c2 = new THREE.Color('#ffd54a');
      const maxY = pts[pts.length - 1][1], minY = pts[0][1];
      pts.forEach((p, i) => {
        m4.makeTranslation((p[0] - minX - cols / 2) * v, (p[1] - minY) * v, 0);
        mesh.setMatrixAt(i, m4);
        col.copy(c1).lerp(c2, (p[1] - minY) / Math.max(1, maxY - minY) * 0.85); mesh.setColorAt(i, col);
      });
      mesh.count = 0; mesh.instanceMatrix.needsUpdate = true; mesh.castShadow = true; mesh.frustumCulled = false;
      const grp = new THREE.Group();
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(W + 0.16, 0.04, 0.2), new THREE.MeshStandardMaterial({ color: 0x15171f, metalness: 0.6, roughness: 0.35, emissive: new THREE.Color(this.display.accent || '#ff5c8a'), emissiveIntensity: 0.12 }));
      plinth.position.y = -0.03; grp.add(plinth, mesh);
      grp.position.set(0, 0.3, ZC + 0.95);
      s.scene.add(grp);
      const face = () => { grp.quaternion.copy(s.camera.quaternion); grp.rotateX(-0.12); };
      face();
      this.sfx.play('whoomp', { volume: 0.5 });
      const hRow = (maxY - minY) * v;
      await this.t(2.4, (k) => {
        mesh.count = Math.max(1, Math.floor(k * pts.length));
        face();
        const fy = k * hRow;
        s.spark.emit({ pos: [grp.position.x + rand(-W / 2, W / 2) * 0.9, grp.position.y + fy * 0.9, grp.position.z], vel: [rand(-0.3, 0.3), rand(0.2, 0.7), rand(-0.1, 0.3)], life: rand(0.25, 0.5), size0: 0.05, size1: 0, color0: '#ffffff', alpha0: 1, alpha1: 0, gravity: -0.8 });
      }, ease.linear);
      mesh.count = pts.length;
      this.sfx.play('chime', { volume: 0.9 });
      s.confetti.burst(60, this.display.accent);
      this.puff(0, ZC + 0.95, 8, 0.5, 0.25);
      await this.t(4.2, (k) => { face(); grp.rotateY(Math.sin(k * 6.28 * 1.5) * 0.12); grp.position.y = 0.3 + Math.sin(k * 9) * 0.02; }, ease.linear);
      await this.t(0.6, (e) => { face(); grp.scale.setScalar(1 - e * 0.9); grp.position.y = 0.3 + e * 0.5; }, ease.inQuad);
      s.scene.remove(grp); geo.dispose(); mat.dispose(); mesh.dispose();
    } catch (e) { console.warn('print3dName', e); }
    finally { this._busy3dName = false; }
  }

  /* ----- Kembang api 3D ----- */
  _fireworks(n) {
    const s = this.stage;
    const cols = ['#ff2d6f', '#ffd54a', '#25f4ee', '#8b5cf6', '#ff8a3d', '#7dff6a', '#ffffff'];
    for (let b = 0; b < n; b++) {
      setTimeout(() => {
        const cx = rand(-1.1, 1.1), cy = rand(1.2, 2.3), cz = rand(-1.8, -0.4);
        const c1 = cols[(Math.random() * cols.length) | 0], c2 = cols[(Math.random() * cols.length) | 0];
        this.sfx.play('whoosh', { volume: 0.5 });
        setTimeout(() => {
          this.sfx.play('pop', { volume: 0.8 });
          for (let i = 0; i < 70; i++) {
            const th = Math.random() * Math.PI * 2, ph = Math.acos(rand(-1, 1)), sp = rand(0.8, 1.6);
            s.spark.emit({ pos: [cx, cy, cz], vel: [Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp, Math.sin(ph) * Math.sin(th) * sp], life: rand(0.9, 1.6), size0: rand(0.07, 0.12), size1: 0, color0: i % 2 ? c1 : c2, alpha0: 1, alpha1: 0, gravity: -0.9, drag: 0.6 });
          }
          s.shake(0.12, 0.25);
        }, 380);
      }, b * 420 + rand(0, 160));
    }
  }

  /* ----- Mode disko: lampu berganti warna ----- */
  _disco(seconds) {
    const s = this.stage;
    if (this._discoT) return;
    const L = s.lampLight, orig = L.color.clone();
    const t0 = performance.now();
    this.sfx.play('chime', { volume: 0.7 });
    this._discoT = setInterval(() => {
      const k = (performance.now() - t0) / 1000;
      if (k > seconds) { clearInterval(this._discoT); this._discoT = 0; L.color.copy(orig); return; }
      L.color.setHSL((k * 0.9) % 1, 0.95, 0.58);
      if (Math.random() < 0.15) s.shake(0.05, 0.15);
    }, 90);
  }

  /* ----- Petir ----- */
  async _lightning() {
    const s = this.stage, r = s.renderer, base = r.toneMappingExposure;
    this.sfx.play('whoomp', { volume: 0.9 });
    for (const [on, off] of [[70, 60], [110, 90], [200, 0]]) {
      r.toneMappingExposure = base * 2.6; await this.wait(on / 1000);
      r.toneMappingExposure = base * 0.55; await this.wait(off / 1000);
    }
    r.toneMappingExposure = base;
    s.shake(0.5, 0.7); this.sfx.play('thud', { volume: 1 });
  }

  /* ----- Stamp Paper: Stempel Karet 3D nyata langsung di atas kertas ----- */
  async _stampPaper(m) {
    const s = this.stage;
    const stamp = buildRubberStamp3d(this.display.accent || '#ff3b6b');
    stamp.position.set(0, 1.4, ZC);
    stamp.rotation.y = -0.15;
    s.scene.add(stamp);
    await this.t(0.22, (e) => { stamp.position.y = lerp(1.4, 0.012, e); }, ease.inQuad);
    this.sfx.play('thud', { volume: 1.2 });
    s.shake(0.55, 0.5);
    this.puff(0, ZC, 10, 0.5, 0.35);

    // tinggalkan cap stempel merah di atas kertas
    const mc = document.createElement('canvas'); mc.width = 256; mc.height = 110;
    const mg = mc.getContext('2d');
    mg.strokeStyle = '#ff2a55'; mg.lineWidth = 8; mg.strokeRect(6, 6, 244, 98);
    mg.fillStyle = '#ff2a55'; mg.font = 'bold 34px Poppins, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
    mg.fillText(m.name ? `✓ ${String(m.name).slice(0, 10)}` : 'APPROVED ✓', 128, 56);
    const markTex = new THREE.CanvasTexture(mc); markTex.colorSpace = THREE.SRGBColorSpace;
    const mark = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), new THREE.MeshBasicMaterial({ map: markTex, transparent: true, opacity: 0.9 }));
    mark.rotation.x = -Math.PI / 2; mark.rotation.z = -0.15;
    mark.position.set(0, 0.011, ZC);
    s.scene.add(mark);

    await this.wait(0.25);
    await this.t(0.35, (e) => { stamp.position.y = lerp(0.012, 1.8, e); }, ease.inQuad);
    s.scene.remove(stamp);
    setTimeout(() => { s.scene.remove(mark); markTex.dispose(); }, 3000);
  }

  /* ----- Rusak & bangun ulang studio (dipakai TNT + Bakar Studio) ----- */
  studioParts() {
    return [this.gantry.group, this.jumbo.group, ...(this._tempRig ? [this._tempRig] : []), ...this.sheets.map((s) => s.group)];
  }

  _damageStudio() {
    if (this._damaged) return true;
    this._damageSnap = this.studioParts().map((o) => ({
      o, visible: o.visible,
      pos: o.position.clone(), rot: o.rotation.clone(), scale: o.scale.clone(),
    }));
    this._damaged = true;
    return true;
  }

  /** Hancurkan bagian studio + ledakan puing di meja cetak. */
  _destroyParts(power = 1) {
    this._damageStudio();
    const s = this.stage;
    this.gantry.group.visible = false;
    this.jumbo.group.visible = false;
    this.laser.visible = false;
    this.pctSpr.visible = false;
    for (const sh of this.sheets) sh.group.visible = false;
    for (let i = 0; i < 30 * power; i++) {
      s.dust.emit({
        pos: [rand(-1.0, 1.0), rand(0.05, 0.5), rand(-1.4, 0.4)],
        vel: [rand(-1.4, 1.4), rand(0.3, 1.8), rand(-1.4, 1.4)],
        life: rand(0.8, 1.8), size0: rand(0.05, 0.16), size1: 0.02,
        color0: i % 3 ? '#8d949e' : '#3a3d44', alpha0: 0.95, alpha1: 0, gravity: 0.8,
      });
    }
    for (let i = 0; i < 14 * power; i++) {
      s.spark.emit({
        pos: [rand(-0.8, 0.8), rand(0.1, 0.6), rand(-1.0, 0.2)],
        vel: [rand(-2.2, 2.2), rand(0.6, 2.6), rand(-2.2, 2.2)],
        life: rand(0.4, 1.0), size0: rand(0.03, 0.08), size1: 0,
        color0: '#ffd25a', color1: '#ff3a00', alpha0: 1, alpha1: 0, gravity: 0.5,
      });
    }
  }

  /** Kembalikan transform tanpa animasi (juga dipakai saat error). */
  _restoreStudioImmediate() {
    const snap = this._damageSnap;
    if (!snap) return null;
    this._damageSnap = null;
    this._damaged = false;
    for (const s of snap) {
      s.o.position.copy(s.pos); s.o.rotation.copy(s.rot); s.o.scale.copy(s.scale);
      s.o.visible = s.visible;
    }
    return snap;
  }

  /** Kembalikan studio ke kondisi sebelum rusak, dengan animasi pop bila diminta. */
  async _rebuildStudio(pop = true) {
    const snap = this._restoreStudioImmediate();
    if (!snap || !pop) return;
    const groups = snap.filter((s) => s.visible && (s.o === this.gantry.group || s.o === this.jumbo.group)).map((s) => s.o);
    const base = groups.map((g) => g.scale.clone());
    if (!groups.length) return;
    await this.t(0.5, (e) => {
      for (let i = 0; i < groups.length; i++) {
        const b = base[i];
        groups[i].scale.set(b.x * (0.3 + 0.7 * e), b.y * (0.2 + 0.8 * e), b.z * (0.3 + 0.7 * e));
      }
    }, ease.outBack);
    for (let i = 0; i < groups.length; i++) groups[i].scale.copy(base[i]);
    this.sfx.play('clank', { volume: 0.55 });
  }

  /* ----- Spawn TNT 3D Meledak ----- */
  async _spawnTnt(m) {
    if ((this._activeTnt || 0) >= 2) return; // cegah crash jika terlalu banyak TNT bersamaan
    this._activeTnt = (this._activeTnt || 0) + 1;
    try {
    const s = this.stage;
    const tnt = buildTntBox();
    tnt.group.position.set(rand(-0.2, 0.2), 1.5, ZC);
    s.scene.add(tnt.group);
    await this.t(0.4, (e) => { tnt.group.position.y = lerp(1.5, 0.008, e); }, ease.outBounce);
    this.sfx.play('thud', { volume: 0.7 });

    // sumbu menyala percikan api 1.5 detik
    for (let k = 0; k < 15; k++) {
      setTimeout(() => {
        s.spark.emit({
          pos: [tnt.group.position.x, 0.5, ZC], vel: [rand(-0.4, 0.4), rand(0.3, 0.9), rand(-0.4, 0.4)],
          life: 0.3, size0: 0.08, size1: 0, color0: '#ffe040', alpha0: 1, alpha1: 0, gravity: -0.9,
        });
        this.sfx.play('tick', { volume: 0.5 });
      }, k * 100);
    }
    await this.wait(1.55);

    // MELEDAK!
    s.scene.remove(tnt.group);
    tnt.tex.dispose();
    this.sfx.play('whoomp', { volume: 1.4 });
    this.sfx.play('thud', { volume: 1.4 });
    s.shake(1.3, 1.2);
    s.fireLight.position.set(0, 0.5, ZC);
    s.fireLight.intensity = 18;
    setTimeout(() => { s.fireLight.intensity = 0; }, 450);
    for (let i = 0; i < 28; i++) {
      s.fire.emit({
        pos: [rand(-0.3, 0.3), 0.15, ZC + rand(-0.3, 0.3)], vel: [rand(-1.8, 1.8), rand(0.5, 2.8), rand(-1.8, 1.8)],
        life: rand(0.5, 1.2), size0: rand(0.18, 0.35), size1: 0.05, color0: '#ffcf4a', color1: '#ff3000', alpha0: 1, alpha1: 0, gravity: -0.6,
      });
    }
    for (let i = 0; i < 14; i++) {
      s.smoke.emit({
        pos: [rand(-0.4, 0.4), 0.25, ZC + rand(-0.4, 0.4)], vel: [rand(-0.5, 0.5), rand(0.4, 1.4), rand(-0.5, 0.5)],
        life: rand(1.6, 3.0), size0: 0.22, size1: rand(0.8, 1.3), color0: '#252220', alpha0: 0.65, alpha1: 0, gravity: -0.1,
      });
    }
    // Hancurkan studio sungguhan, lalu bangun ulang setelah ledakan reda.
    this._destroyParts(1);
    await this.wait(1.15);
    await this._rebuildStudio(true);
    } finally {
      if (this._damaged) this._restoreStudioImmediate();
      this._activeTnt = Math.max(0, (this._activeTnt || 1) - 1);
    }
  }

  /* ----- Bakar Seluruh Studio ----- */
  async _burnStudio(m) {
    if (this._burningStudio) return; // satu animasi bakar studio aktif dalam satu waktu agar FPS tetap 60fps
    this._burningStudio = true;
    try {
    const s = this.stage;
    const dur = Math.max(3, Math.min(10, Number(m.seconds) || 6));
    this.sfx.play('whoomp', { volume: 1.2 });
    this.sfx.fireLoop(dur);
    s.shake(0.6, 1.0);
    s.fireLight.position.set(0, 0.8, -0.5);
    this._damageStudio();
    const wreck = !this.busy;
    await this.t(dur, (e) => {
      const k = Math.sin(e * Math.PI);
      s.fireLight.intensity = (14 + Math.sin(s.time * 24) * 3) * k;
      if (wreck) {
        this.gantry.group.rotation.z = Math.sin(e * 9) * 0.06 * e;
        this.gantry.group.position.y = -0.32 * e;
        this.gantry.group.scale.set(1 + 0.05 * Math.sin(e * 22) * e, Math.max(0.22, 1 - 0.82 * e), 1);
        if (e > 0.45) for (const sh of this.sheets) sh.group.visible = false;
        if (e > 0.3) {
          this.jumbo.group.position.y = -0.55 * (e - 0.3);
          this.jumbo.group.rotation.z = 0.08 * (e - 0.3);
        }
      }
      for (let i = 0; i < 2; i++) {
        s.fire.emit({
          pos: [rand(-1.2, 1.2), 0.06, rand(-1.8, 0.5)], vel: [rand(-0.15, 0.15), rand(0.6, 1.6), rand(-0.15, 0.15)],
          life: rand(0.5, 1.1), size0: rand(0.16, 0.32), size1: 0.04, color0: '#ffd35c', color1: '#ff2800', alpha0: 0.95 * k, alpha1: 0, gravity: -0.4,
        });
      }
      if (Math.random() < 0.28) {
        s.smoke.emit({
          pos: [rand(-1.0, 1.0), 0.35, rand(-1.5, 0.3)], vel: [rand(-0.1, 0.1), rand(0.3, 0.8), rand(-0.1, 0.1)],
          life: rand(1.6, 2.8), size0: 0.25, size1: 1.0, color0: '#221e1b', alpha0: 0.45 * k, alpha1: 0, gravity: -0.1,
        });
      }
    }, ease.linear);
    s.fireLight.intensity = 0;
    // Studio benar-benar runtuh, lalu dibangun kembali setelah api padam.
    this._destroyParts(1.4);
    await this.wait(0.85);
    await this._rebuildStudio(true);
    s.fireLight.intensity = 0;
    } finally {
      if (this._damaged) this._restoreStudioImmediate();
      this._burningStudio = false;
    }
  }

  /* ----- Shred Paper ----- */
  _shredPaper(m) {
    if (!this.cur || !this.cur.group.visible) return;
    this.sfx.play('slide', { volume: 0.9 });
    const sheet = this.cur;
    this.t(0.8, (e) => {
      sheet.group.position.z = ZC + e * 1.2;
      sheet.curl = e;
    }).then(() => { sheet.group.visible = false; this.dropInNew(); });
    for (let i = 0; i < 20; i++) {
      this.stage.dust.emit({
        pos: [rand(-0.4, 0.4), 0.05, ZC + 0.5], vel: [rand(-0.8, 0.8), rand(0.1, 0.4), rand(0.1, 0.5)],
        life: rand(0.8, 2), size0: rand(0.03, 0.09), size1: 0,
        color0: '#f0ebe0', alpha0: 1, alpha1: 0, gravity: 0.6,
      });
    }
  }

  /* ----- TTS player: fetch /tts?text=... -> Audio ----- */
  async _playTts(text) {
    if (!text || !this.sfx.running) return;
    let controller;
    let fetchTimeout;
    try {
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        fetchTimeout = setTimeout(() => controller.abort(), 12_000);
      }
      const url = `/tts?text=${encodeURIComponent(text)}&lang=id`;
      const resp = await fetch(url, controller ? { signal: controller.signal } : {});
      if (!resp.ok) return;
      const buf = await resp.arrayBuffer();
      const sfx = this.sfx;
      if (!sfx.ensure() || !sfx.running) return;
      const audioBuf = await sfx.ctx.decodeAudioData(buf);
      const src = sfx.ctx.createBufferSource();
      src.buffer = audioBuf;
      src.connect(sfx.bus);
      await new Promise((resolve) => {
        const timeout = setTimeout(() => {
          try { src.stop(); } catch {}
          resolve();
        }, Math.max(10_000, audioBuf.duration * 1000 + 3000));
        src.onended = () => { clearTimeout(timeout); resolve(); };
        src.start();
      });
    } catch (e) { console.warn('TTS error', e); }
    finally { if (fetchTimeout) clearTimeout(fetchTimeout); }
  }

  _showTicker() { /* ticker digambar di kompositor (state.addTicker) agar ikut tertangkap siaran */ }
}
