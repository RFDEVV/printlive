import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { glowTexture } from './textures.js';

const RB = (w, h, d, r = 0.012, s = 3) => new RoundedBoxGeometry(w, h, d, s, r);

export const RAIL_X = 0.665;

export class Gantry {
  constructor(scene, accent = '#ff5c8a') {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.accent = new THREE.Color(accent);

    const chrome = new THREE.MeshStandardMaterial({ color: 0xe4e8ee, metalness: 1, roughness: 0.16 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.65, roughness: 0.42 });
    const plastic = new THREE.MeshStandardMaterial({ color: 0x101216, metalness: 0.15, roughness: 0.55 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8e97a3, metalness: 0.9, roughness: 0.32 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: this.accent, metalness: 0.3, roughness: 0.38, emissive: this.accent, emissiveIntensity: 0.12 });
    this.ledMat = new THREE.MeshBasicMaterial({ color: 0x35ff8a });
    this.screenMat = new THREE.MeshBasicMaterial({ color: 0x78e6ff });

    const add = (parent, geo, mat, x, y, z, { cast = true, rx = 0, ry = 0, rz = 0 } = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
      m.castShadow = cast; m.receiveShadow = true;
      parent.add(m);
      return m;
    };

    /* ---- rel statis ---- */
    const railLen = 2.7, railZ = -0.3;
    for (const sx of [-1, 1]) {
      add(this.group, new THREE.CylinderGeometry(0.02, 0.02, railLen, 28), chrome, sx * RAIL_X, 0.125, railZ, { rx: Math.PI / 2 });
      for (const z of [-1.6, 1.0]) {
        add(this.group, RB(0.11, 0.125, 0.15, 0.014), dark, sx * RAIL_X, 0.0625, z);
        add(this.group, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), steel, sx * RAIL_X - sx * 0.03, 0.13, z - 0.04);
        add(this.group, new THREE.CylinderGeometry(0.012, 0.012, 0.012, 10), steel, sx * RAIL_X - sx * 0.03, 0.13, z + 0.04);
      }
      // blok ujung belakang dengan aksen
      add(this.group, RB(0.13, 0.04, 0.16, 0.01), this.accentMat, sx * RAIL_X, 0.145, -1.6);
    }

    /* ---- palang yang bergerak sepanjang z ---- */
    this.bar = new THREE.Group();
    this.group.add(this.bar);
    for (const sx of [-1, 1]) {
      add(this.bar, RB(0.17, 0.12, 0.2, 0.02), plastic, sx * RAIL_X, 0.125, 0);
      add(this.bar, RB(0.17, 0.02, 0.2, 0.008), this.accentMat, sx * RAIL_X, 0.19, 0);
      add(this.bar, RB(0.07, 0.1, 0.09, 0.012), dark, sx * 0.66, 0.235, 0);
    }
    // motor + roda gigi (kiri)
    add(this.bar, RB(0.15, 0.15, 0.15, 0.016), plastic, -0.775, 0.3, 0);
    this.gear = add(this.bar, new THREE.CylinderGeometry(0.042, 0.042, 0.03, 14), steel, -0.775, 0.3, 0.095, { rx: Math.PI / 2 });
    add(this.bar, new THREE.CylinderGeometry(0.012, 0.012, 0.04, 10), chrome, -0.775, 0.3, 0.098, { rx: Math.PI / 2 });
    // balok melintang
    add(this.bar, RB(1.42, 0.085, 0.105, 0.014), dark, 0, 0.3, 0);
    add(this.bar, RB(1.42, 0.012, 0.107, 0.005), this.accentMat, 0, 0.346, 0);
    add(this.bar, new THREE.CylinderGeometry(0.009, 0.009, 1.4, 12), chrome, 0, 0.318, 0.065, { rz: Math.PI / 2 });
    add(this.bar, new THREE.CylinderGeometry(0.009, 0.009, 1.4, 12), chrome, 0, 0.282, 0.065, { rz: Math.PI / 2 });
    add(this.bar, RB(1.36, 0.006, 0.02, 0.002), plastic, 0, 0.35, -0.01, { cast: false });

    /* ---- kepala cetak ---- */
    this.head = new THREE.Group();
    this.bar.add(this.head);
    this.head.position.set(0, 0.3, 0.1);
    add(this.head, RB(0.2, 0.14, 0.12, 0.022), plastic, 0, 0, 0);
    add(this.head, RB(0.2, 0.034, 0.12, 0.012), this.accentMat, 0, 0.072, 0);
    add(this.head, RB(0.13, 0.026, 0.006, 0.002), this.screenMat, 0, 0.012, 0.063, { cast: false });
    this.led = add(this.head, new THREE.SphereGeometry(0.0095, 12, 12), this.ledMat, 0.075, -0.034, 0.063, { cast: false });
    // kipas
    this.fan = new THREE.Group();
    this.fan.position.set(0.105, 0.005, 0);
    this.head.add(this.fan);
    add(this.fan, new THREE.CylinderGeometry(0.036, 0.036, 0.012, 20), dark, 0, 0, 0, { rz: Math.PI / 2 });
    for (let i = 0; i < 3; i++) {
      const bl = add(this.fan, RB(0.004, 0.056, 0.012, 0.001, 1), steel, 0.007, 0, 0, { cast: false });
      bl.rotation.x = (i * Math.PI * 2) / 3;
    }
    // nozel
    add(this.head, new THREE.CylinderGeometry(0.014, 0.034, 0.05, 20), steel, 0, -0.095, 0);
    this.tip = add(this.head, new THREE.SphereGeometry(0.012, 12, 12), new THREE.MeshBasicMaterial({ color: this.accent }), 0, -0.125, 0, { cast: false });
    // pendar nozel
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)'), color: this.accent, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
    glow.scale.set(0.2, 0.2, 1);
    glow.position.set(0, -0.13, 0.02);
    this.head.add(glow);
    this.glow = glow;
    // lampu kecil menyorot kertas
    this.light = new THREE.PointLight(this.accent, 0, 0.9, 2);
    this.light.position.set(0, -0.12, 0.05);
    this.head.add(this.light);

    this.active = 0; // 0..1
    this.barZ = -1.4;
    this.headX = 0;
    this.time = 0;
    this.setBar(-1.4);
    this.setHeadX(0);
  }

  setBar(z) { this.barZ = z; this.bar.position.z = z; }
  setHeadX(x) { this.headX = x; this.head.position.x = x; }
  setActive(a) { this.active = a; }

  setAccent(hex) {
    this.accent.set(hex);
    this.accentMat.color.set(hex); this.accentMat.emissive.set(hex);
    this.tip.material.color.set(hex);
    this.glow.material.color.set(hex);
    this.light.color.set(hex);
  }

  update(dt) {
    this.time += dt;
    const a = this.active;
    this.fan.rotation.x += dt * (4 + a * 38);
    this.gear.rotation.y += dt * a * 6;
    this.glow.material.opacity = a * (0.7 + Math.sin(this.time * 40) * 0.12);
    this.light.intensity = a * 0.55;
    this.ledMat.color.setHex(a > 0.1 ? 0xffb02e : (Math.sin(this.time * 2.2) > 0.2 ? 0x35ff8a : 0x1d8a4d));
    this.screenMat.color.setHex(a > 0.1 ? 0xfff2b0 : 0x78e6ff);
  }
}
