import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, smoothstep } from './util.js';

export const JP_Z = -1.02; // pusat printer jumbo (z)
export const JP_W = 1.66;
export const JP_H = 0.8;
export const JP_D = 0.92;
export const SLOT_Z = JP_Z + JP_D / 2; // bibir keluar kertas

const BANNER_W = 1.34;
const BANNER_L = 1.62;

/** Printer spanduk jumbo yang dijatuhkan dari atas, lengkap dengan kabel derek. */
export class JumboPrinter {
  constructor(scene, accent = '#ff5c8a') {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.accent = new THREE.Color(accent);

    const body = new THREE.MeshStandardMaterial({ color: 0x2b303b, metalness: 0.55, roughness: 0.42 });
    const lid = new THREE.MeshStandardMaterial({ color: 0x3a404d, metalness: 0.5, roughness: 0.38 });
    const black = new THREE.MeshStandardMaterial({ color: 0x0b0c10, metalness: 0.2, roughness: 0.6 });
    const steel = new THREE.MeshStandardMaterial({ color: 0xb5bcc7, metalness: 1, roughness: 0.25 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: this.accent, metalness: 0.3, roughness: 0.4, emissive: this.accent, emissiveIntensity: 0.25 });

    const add = (geo, mat, x, y, z, { cast = true, parent = this.group } = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    // badan
    add(new RoundedBoxGeometry(JP_W, JP_H, JP_D, 5, 0.07), body, 0, JP_H / 2, 0);
    // tutup atas
    add(new RoundedBoxGeometry(JP_W - 0.1, 0.07, JP_D - 0.12, 4, 0.03), lid, 0, JP_H + 0.02, 0);
    // ventilasi
    for (let i = 0; i < 16; i++) add(new THREE.BoxGeometry(0.9, 0.006, 0.02), black, 0.1, JP_H + 0.058, -0.28 + i * 0.037, { cast: false });
    // pegangan samping
    for (const sx of [-1, 1]) {
      const t = add(new THREE.TorusGeometry(0.09, 0.014, 10, 24, Math.PI), steel, sx * (JP_W / 2 + 0.005), JP_H * 0.62, 0);
      t.rotation.set(0, sx * Math.PI / 2, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 16), steel, sx * (JP_W / 2 + 0.01), JP_H * 0.62 + 0.09, 0).rotation.z = Math.PI / 2;
    }
    // cincin kabel di atas
    for (const sx of [-1, 1]) {
      add(new THREE.TorusGeometry(0.045, 0.012, 10, 20), steel, sx * 0.52, JP_H + 0.1, 0).rotation.x = Math.PI / 2;
      add(new THREE.CylinderGeometry(0.03, 0.04, 0.05, 16), steel, sx * 0.52, JP_H + 0.07, 0);
    }
    // panel depan
    const fz = JP_D / 2 + 0.002;
    add(new RoundedBoxGeometry(JP_W - 0.16, 0.34, 0.02, 3, 0.012), black, 0, 0.46, fz - 0.006, { cast: false });
    // strip aksen
    add(new THREE.BoxGeometry(JP_W - 0.02, 0.05, 0.012), this.accentMat, 0, 0.255, fz + 0.002, { cast: false });
    // layar kecil (canvas)
    this.screenCanvas = document.createElement('canvas');
    this.screenCanvas.width = 512; this.screenCanvas.height = 256;
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    this.screenMat = new THREE.MeshBasicMaterial({ map: this.screenTex });
    add(new THREE.PlaneGeometry(0.5, 0.25), this.screenMat, -0.3, 0.46, fz + 0.006, { cast: false });
    this.drawScreen(0, 'STANDBY');
    // lampu indikator
    this.leds = [];
    [0x35ff8a, 0xffb02e, 0x4dabf7].forEach((c, i) => {
      const m = new THREE.MeshBasicMaterial({ color: c });
      add(new THREE.SphereGeometry(0.017, 12, 12), m, 0.28 + i * 0.075, 0.54, fz + 0.012, { cast: false });
      this.leds.push(m);
    });
    // tombol
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 18), steel, 0.28 + i * 0.075, 0.45, fz + 0.01, { cast: false }).rotation.x = Math.PI / 2;
    // pelat nama
    this.plateCanvas = document.createElement('canvas');
    this.plateCanvas.width = 512; this.plateCanvas.height = 64;
    const pg = this.plateCanvas.getContext('2d');
    pg.fillStyle = '#d9dee6'; pg.fillRect(0, 0, 512, 64);
    pg.fillStyle = '#22262e'; pg.font = '700 34px Poppins, sans-serif'; pg.textAlign = 'center'; pg.textBaseline = 'middle'; pg.fillText('JUMBO BANNER PRINTER', 256, 34);
    const pt = new THREE.CanvasTexture(this.plateCanvas); pt.colorSpace = THREE.SRGBColorSpace;
    add(new THREE.PlaneGeometry(0.62, 0.078), new THREE.MeshStandardMaterial({ map: pt, metalness: 0.6, roughness: 0.4 }), 0, 0.322, fz + 0.007, { cast: false });
    // celah keluar kertas (bibir)
    add(new RoundedBoxGeometry(JP_W - 0.14, 0.05, 0.09, 3, 0.012), black, 0, 0.085, JP_D / 2 - 0.02);
    this.slotGlow = new THREE.Mesh(new THREE.PlaneGeometry(JP_W - 0.22, 0.012), new THREE.MeshBasicMaterial({ color: this.accent, transparent: true, opacity: 0 }));
    this.slotGlow.rotation.x = -Math.PI / 2;
    this.slotGlow.position.set(0, 0.068, JP_D / 2 + 0.03);
    this.group.add(this.slotGlow);
    // kaki
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 18), black, sx * (JP_W / 2 - 0.12), 0.015, sz * (JP_D / 2 - 0.12));

    // kabel derek (hingga di luar layar)
    this.cables = [];
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x59606c, metalness: 0.85, roughness: 0.35 });
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 14, 8), cableMat);
      c.position.set(sx * 0.52, JP_H + 0.1 + 7, 0);
      c.castShadow = true;
      this.group.add(c);
      this.cables.push(c);
    }

    // lampu LED panel depan memberi sedikit cahaya
    this.panelLight = new THREE.PointLight(0x78e6ff, 0, 1.6, 2);
    this.panelLight.position.set(-0.3, 0.46, JP_D / 2 + 0.2);
    this.group.add(this.panelLight);

    /* ---- Spanduk (kain datar di meja) ---- */
    this.bannerGeo = new THREE.PlaneGeometry(BANNER_W, BANNER_L, 14, 44);
    this.bannerGeo.rotateX(-Math.PI / 2);
    this.bannerBase = new Float32Array(this.bannerGeo.attributes.position.array);
    this.clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), -SLOT_Z);
    this.bannerMat = new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0, side: THREE.DoubleSide, clippingPlanes: [this.clip] });
    this.banner = new THREE.Mesh(this.bannerGeo, this.bannerMat);
    this.banner.castShadow = true; this.banner.receiveShadow = true; this.banner.frustumCulled = false;
    this.banner.visible = false;
    scene.add(this.banner);

    this.feed = 0; // 0..1 (berapa jauh kain keluar)
    this.retract = 0;
    this.time = 0;
    this.energy = 0;
    this.restY = 0;
  }

  setAccent(hex) {
    this.accent.set(hex);
    this.accentMat.color.set(hex); this.accentMat.emissive.set(hex);
    this.slotGlow.material.color.set(hex);
  }

  setBannerTexture(canvas) {
    if (this.bannerMat.map) this.bannerMat.map.dispose();
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    this.bannerMat.map = t;
    this.bannerMat.needsUpdate = true;
  }

  drawScreen(p, text) {
    const g = this.screenCanvas.getContext('2d');
    g.fillStyle = '#04141a'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#0c2a33'; for (let y = 0; y < 256; y += 6) g.fillRect(0, y, 512, 1);
    g.fillStyle = '#6ff0ff'; g.font = '700 30px Poppins, sans-serif'; g.textAlign = 'left';
    g.fillText('RF-JUMBO 3000', 24, 48);
    g.fillStyle = '#9fe9f5'; g.font = '600 26px Poppins, sans-serif';
    g.fillText(text, 24, 110);
    g.strokeStyle = '#6ff0ff'; g.lineWidth = 3; g.strokeRect(24, 160, 464, 38);
    g.fillStyle = '#6ff0ff'; g.fillRect(28, 164, 456 * clamp(p), 30);
    g.fillStyle = '#9fe9f5'; g.font = '600 24px Poppins, sans-serif'; g.textAlign = 'right';
    g.fillText(Math.round(clamp(p) * 100) + '%', 488, 232);
    this.screenTex.needsUpdate = true;
  }

  setScreen(p, text) {
    const key = Math.round(p * 50) + text;
    if (key === this._sk) return;
    this._sk = key;
    this.drawScreen(p, text);
  }

  /** Kain: keluar dari celah lalu melengkung turun ke meja. */
  applyBanner() {
    if (!this.banner.visible) return;
    const pos = this.bannerGeo.attributes.position;
    const a = pos.array, b = this.bannerBase;
    const off = SLOT_Z - BANNER_L / 2 + this.feed * BANNER_L; // pusat kain di z
    this.banner.position.set(0, 0, off);
    const e = this.energy;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i], zl = b[i + 2];
      const zw = zl + off;
      const s = zw - SLOT_Z; // jarak dari celah
      let y = 0.012;
      if (s > 0 && s < 1.0) y += 0.075 * Math.exp(-s / 0.13);
      // gelombang kain (berkurang menuju belakang)
      const w = e * 0.014 * Math.sin(zl * 7 + this.time * 5 + x * 3) * smoothstep(0, 0.4, s);
      // ujung depan sedikit melengkung naik saat keluar
      const lead = Math.max(0, (zl + BANNER_L / 2) / BANNER_L); // 0 belakang..1 depan
      y += w + (1 - this.feed) * 0.02 * Math.pow(lead, 4) * 0;
      y += this.curlFront * 0.09 * Math.pow(smoothstep(0.55, 1, lead), 2);
      a[i] = x; a[i + 1] = y - 0.0; a[i + 2] = zl;
    }
    pos.needsUpdate = true;
    this.bannerGeo.computeVertexNormals();
  }

  update(dt) {
    this.time += dt;
    this.energy = Math.max(0, this.energy - dt * 0.9);
    this.applyBanner();
  }

  get curlFront() { return this._curl || 0; }
  set curlFront(v) { this._curl = v; }
}
