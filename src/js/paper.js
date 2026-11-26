import * as THREE from 'three';
import { clamp, smoothstep, fbm, vnoise } from './util.js';
import { CARD_W, CARD_H } from './cards.js';
import { paperBaseCanvas } from './textures.js';

export const PAPER_W = 1.16;
export const PAPER_L = 1.74;

const NOISE_GLSL = /* glsl */ `
  float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * vnoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
    return v;
  }
`;

const BURN_FRAG = /* glsl */ `
  vec3 burnGlow = vec3(0.0);
  if (uBurn > 0.0) {
    vec2 bp = vBUv * vec2(1.0, 1.5);
    vec2 bo = uOrigin * vec2(1.0, 1.5);
    float bd = distance(bp, bo) / 1.45;
    float bn = fbm(vBUv * vec2(4.0, 6.0) + 3.7) * 0.85 + vnoise(vBUv * vec2(16.0, 24.0)) * 0.15;
    float field = bd * 0.72 + bn * 0.34;
    float bt = field - uBurn * 1.25;
    if (bt < 0.0) discard;
    float edge = 1.0 - smoothstep(0.0, 0.05, bt);
    float charr = 1.0 - smoothstep(0.03, 0.16, bt);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.028, 0.018), charr * 0.93);
    burnGlow = mix(vec3(1.0, 0.26, 0.03), vec3(1.0, 0.8, 0.28), edge * edge) * edge * 3.4;
    float ember = smoothstep(0.55, 0.92, vnoise(vBUv * vec2(60.0, 90.0) + uBurn * 3.0)) * charr * (1.0 - edge);
    burnGlow += vec3(1.0, 0.34, 0.05) * ember * 1.6;
  }
`;

/** Padanan CPU dari medan bakar di shader (dipakai untuk menaruh api di tepi yang benar). */
export function burnField(u, v, ou, ov) {
  const px = u, py = v * 1.5, ox = ou, oy = ov * 1.5;
  const bd = Math.hypot(px - ox, py - oy) / 1.45;
  const bn = fbm(u * 4 + 3.7, v * 6 + 3.7) * 0.85 + vnoise(u * 16, v * 24) * 0.15;
  return bd * 0.72 + bn * 0.34;
}

export class Sheet {
  constructor(scene, renderer, bump, accent = '#ff5c8a') {
    this.scene = scene;
    this.canvas = document.createElement('canvas');
    this.canvas.width = CARD_W; this.canvas.height = CARD_H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    this.texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.geometry = new THREE.PlaneGeometry(PAPER_W, PAPER_L, 14, 22);
    this.geometry.rotateX(-Math.PI / 2);
    this.base = new Float32Array(this.geometry.attributes.position.array);
    this.uBurn = { value: 0 };
    this.uOrigin = { value: new THREE.Vector2(0.5, 0.5) };
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture, color: 0xf7f5ef, roughness: 0.96, metalness: 0, side: THREE.DoubleSide,
      bumpMap: bump, bumpScale: 0.16,
    });
    this.material.onBeforeCompile = (sh) => {
      sh.uniforms.uBurn = this.uBurn;
      sh.uniforms.uOrigin = this.uOrigin;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vBUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBUv = uv;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec2 vBUv;\nuniform float uBurn;\nuniform vec2 uOrigin;\n${NOISE_GLSL}`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${BURN_FRAG}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += burnGlow;');
    };
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group();
    this.group.add(this.mesh);
    this.group.visible = false;
    scene.add(this.group);
    this.curl = 0; this.wave = 0; this.time = 0;
    this.card = null; this.contentEnd = 0.9; this.p = 0; this.bands = 14; this.since = 1; this.dirty = true;
    this.lastBend = '';
    this.blank();
  }

  blank(color = '#f3efe6') {
    this.baseColor = color;
    this.card = null;
    this.p = 0; this.uBurn.value = 0;
    this.curl = 0; this.wave = 0;
    this.group.rotation.set(0, 0, 0);
    this.dirty = true;
    this.redraw();
    this.applyBend(true);
  }

  setCard(canvas, contentEnd) {
    this.card = canvas;
    this.contentEnd = contentEnd;
    this.p = 0;
    this.dirty = true;
  }

  /**
   * Cetak per "pita" (band): kepala menyapu satu pita kiri→kanan, lalu kanan→kiri.
   * Mengembalikan posisi x kepala (0..1) yang sinkron dengan pita yang sedang tercetak.
   */
  setReveal(p) {
    const v = clamp(p);
    this.p = v;
    this.dirty = true;
    return this.headPos(v);
  }

  headPos(p) {
    if (p >= 1) return 0.5;
    const N = this.bands;
    const k = Math.min(N - 1, Math.floor(p * N));
    const f = p * N - k;
    return k % 2 === 0 ? f : 1 - f;
  }

  revealAll() { this.p = 1; this.dirty = true; this.redraw(true); }

  redraw(force = false) {
    if (!this.dirty && !force) return;
    this.dirty = false;
    this.since = 0;
    const g = this.ctx;
    g.globalCompositeOperation = 'source-over';
    g.drawImage(paperBaseCanvas(this.baseColor, CARD_W, CARD_H), 0, 0);
    if (this.card && this.p > 0) {
      const H = CARD_H, W = CARD_W;
      const N = this.bands;
      const total = this.contentEnd * H;
      const bandH = total / N;
      g.save();
      g.beginPath();
      let wetX = -1, wetY = 0;
      if (this.p >= 1) {
        g.rect(0, 0, W, H);
      } else {
        const k = Math.min(N - 1, Math.floor(this.p * N));
        const f = this.p * N - k;
        g.rect(0, 0, W, k * bandH);
        if (k % 2 === 0) { g.rect(0, k * bandH, W * f, bandH + 2); wetX = W * f; }
        else { g.rect(W * (1 - f), k * bandH, W * f, bandH + 2); wetX = W * (1 - f); }
        wetY = k * bandH + bandH / 2;
      }
      g.clip();
      g.drawImage(this.card, 0, 0);
      g.restore();
      if (this.p < 1 && wetX >= 0) {
        // tinta basah lembut di ujung sapuan
        const gr = g.createRadialGradient(wetX, wetY, 4, wetX, wetY, 44);
        gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(wetX - 44, wetY - 44, 88, 88);
      }
    }
    this.texture.needsUpdate = true;
  }

  /** Lengkungan kertas (ujung depan terangkat saat meluncur) + gelombang halus. */
  applyBend(force = false) {
    const key = `${this.curl.toFixed(3)}|${this.wave.toFixed(3)}|${this.wave > 0.001 ? this.time.toFixed(2) : ''}`;
    if (!force && key === this.lastBend) return;
    this.lastBend = key;
    const pos = this.geometry.attributes.position;
    const a = pos.array, b = this.base;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i], z = b[i + 2];
      const u = (z + PAPER_L / 2) / PAPER_L; // 0 = ujung jauh, 1 = ujung dekat
      let y = 0;
      if (this.curl) {
        y += this.curl * 0.16 * Math.pow(smoothstep(0.3, 1.0, u), 2);
        y += this.curl * 0.035 * Math.pow(x / (PAPER_W / 2), 2) * u;
      }
      if (this.wave) y += this.wave * 0.02 * Math.sin(z * 8 + this.time * 6) * Math.cos(x * 5 + this.time * 3.3);
      a[i] = x; a[i + 1] = y; a[i + 2] = z;
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
  }

  update(dt) {
    this.time += dt;
    this.since += dt;
    if (this.group.visible) {
      if (this.dirty && this.since >= 0.032) this.redraw(); // batasi unggah tekstur ±30 fps
      this.applyBend();
    }
  }

  setBurn(v, ou, ov) {
    this.uBurn.value = v;
    if (ou !== undefined) this.uOrigin.value.set(ou, ov);
  }

  // koordinat dunia titik (u,v) kertas
  worldAt(u, v) {
    const lx = (u - 0.5) * PAPER_W;
    const lz = (0.5 - v) * PAPER_L;
    const q = new THREE.Vector3(lx, 0, lz);
    this.group.localToWorld(q);
    return q;
  }

  dispose() {
    this.scene.remove(this.group);
    this.geometry.dispose(); this.material.dispose(); this.texture.dispose();
  }
}
