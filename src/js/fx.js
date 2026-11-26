import * as THREE from 'three';
import { rand, pick, clamp, lerp } from './util.js';

const VERT = /* glsl */ `
  attribute float aSize;
  attribute vec4 aColor;
  varying vec4 vColor;
  uniform float uScale;
  void main() {
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * uScale / max(0.05, -mv.z), 0.0, 512.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec4 vColor;
  void main() {
    vec4 t = texture2D(uMap, gl_PointCoord);
    float a = vColor.a * t.a;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor.rgb, a);
  }
`;

const tmpC = new THREE.Color();
const lin = (hex) => { tmpC.set(hex); return [tmpC.r, tmpC.g, tmpC.b]; };

/** Kolam partikel point-sprite dengan ukuran & warna per-partikel. */
export class ParticlePool {
  constructor(max, texture, { additive = false, order = 6 } = {}) {
    this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max);
    this.life = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4);
    this.c1 = new Float32Array(max * 4);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.wob = new Float32Array(max);
    this.ph = new Float32Array(max);
    this.aSize = new Float32Array(max);
    this.aColor = new Float32Array(max * 4);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.aSize, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.aColor, 4).setUsage(THREE.DynamicDrawUsage));
    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uScale: { value: 800 } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = order;
    this.geometry.setDrawRange(0, 0);
  }

  setScale(s) { this.material.uniforms.uScale.value = s; }

  emit(o) {
    let i;
    if (this.n < this.max) i = this.n++;
    else i = Math.floor(Math.random() * this.max);
    const p = o.pos, v = o.vel || [0, 0, 0];
    this.pos[i * 3] = p[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2];
    this.vel[i * 3] = v[0]; this.vel[i * 3 + 1] = v[1]; this.vel[i * 3 + 2] = v[2];
    this.age[i] = 0;
    this.life[i] = o.life || 1;
    this.s0[i] = o.size0 ?? 0.1; this.s1[i] = o.size1 ?? o.size0 ?? 0.1;
    const a = lin(o.color0 || '#ffffff'), b = lin(o.color1 || o.color0 || '#ffffff');
    this.c0.set([a[0], a[1], a[2], o.alpha0 ?? 1], i * 4);
    this.c1.set([b[0], b[1], b[2], o.alpha1 ?? 0], i * 4);
    this.grav[i] = o.gravity || 0;
    this.drag[i] = o.drag || 0;
    this.wob[i] = o.wobble || 0;
    this.ph[i] = Math.random() * 6.283;
    this.geometry.setDrawRange(0, this.n);
  }

  update(dt) {
    let alive = 0;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      if (this.life[i] <= 0) continue;
      this.age[i] += dt;
      const k = this.age[i] / this.life[i];
      if (k >= 1) {
        this.life[i] = 0;
        this.aColor[i * 4 + 3] = 0; this.aSize[i] = 0;
        continue;
      }
      alive++;
      const i3 = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= dr; this.vel[i3 + 1] = this.vel[i3 + 1] * dr + this.grav[i] * dt; this.vel[i3 + 2] *= dr;
      const w = this.wob[i];
      const ph = this.ph[i], t = this.age[i];
      this.pos[i3] += (this.vel[i3] + (w ? Math.sin(t * 5.1 + ph) * w : 0)) * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += (this.vel[i3 + 2] + (w ? Math.cos(t * 4.3 + ph * 1.7) * w : 0)) * dt;
      this.aSize[i] = lerp(this.s0[i], this.s1[i], k);
      const i4 = i * 4;
      for (let c = 0; c < 4; c++) this.aColor[i4 + c] = lerp(this.c0[i4 + c], this.c1[i4 + c], c === 3 ? k * k * (3 - 2 * k) : k);
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aSize.needsUpdate = true;
    this.geometry.attributes.aColor.needsUpdate = true;
    this.alive = alive;
  }

  clear() {
    this.life.fill(0); this.aSize.fill(0); this.aColor.fill(0);
    this.n = 0; this.geometry.setDrawRange(0, 0);
  }
}

/** Konfeti kertas 3D (instanced) dengan fisika sederhana. */
export class Confetti {
  constructor(scene, max = 560) {
    this.max = max;
    const geo = new THREE.PlaneGeometry(0.065, 0.042);
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, metalness: 0.08 });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.p = Array.from({ length: max }, () => ({ on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, ph: 0, rest: 0, s: 1 }));
    this.cursor = 0;
    this.dummy = new THREE.Object3D();
    this.palette = ['#ff5c8a', '#ffd23f', '#3ddc97', '#4dabf7', '#ff922b', '#b197fc', '#ffffff'];
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) { this.mesh.setMatrixAt(i, z); this.mesh.setColorAt(i, new THREE.Color('#fff')); }
    scene.add(this.mesh);
  }

  spawn(x, y, z, vx, vy, vz) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    const p = this.p[i];
    Object.assign(p, {
      on: true, x, y, z, vx, vy, vz, rx: rand(0, 6.28), ry: rand(0, 6.28), rz: rand(0, 6.28),
      sx: rand(-9, 9), sy: rand(-9, 9), sz: rand(-9, 9), ph: rand(0, 6.28), rest: 0, s: rand(0.8, 1.35),
    });
    this.mesh.setColorAt(i, new THREE.Color(pick(this.palette)));
    this.mesh.instanceColor.needsUpdate = true;
  }

  burst(amount = 120, accent = null) {
    if (accent) this.palette = [accent, '#ffd23f', '#ffffff', '#3ddc97', '#4dabf7', '#ff922b', '#b197fc'];
    const n = Math.min(amount, this.max);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      if (t < 0.4) {
        // meriam dari dua sisi depan
        const side = i % 2 ? 1 : -1;
        this.spawn(side * 1.05, 0.08, rand(0.7, 1.1), -side * rand(0.4, 1.6), rand(3.2, 5.4), rand(-1.6, -0.2));
      } else {
        this.spawn(rand(-1.0, 1.0), rand(2.0, 3.4), rand(-1.5, 0.7), rand(-0.3, 0.3), rand(-0.6, 0.2), rand(-0.3, 0.3));
      }
    }
  }

  update(dt, time) {
    const d = this.dummy;
    let any = false;
    for (let i = 0; i < this.max; i++) {
      const p = this.p[i];
      if (!p.on) continue;
      any = true;
      if (p.y > 0.014) {
        p.vy -= 5.2 * dt;
        const drag = Math.max(0, 1 - 1.9 * dt);
        p.vx *= drag; p.vz *= drag;
        if (p.vy < -1.05) p.vy = lerp(p.vy, -1.05, 0.12);
        p.vx += Math.sin(time * 3.1 + p.ph) * 0.9 * dt;
        p.vz += Math.cos(time * 2.7 + p.ph) * 0.7 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.sx * dt; p.ry += p.sy * dt; p.rz += p.sz * dt;
        if (p.y <= 0.014) { p.y = 0.014; p.rest = 0; p.rx = -Math.PI / 2; p.ry = 0; }
      } else {
        p.rest += dt;
        if (p.rest > 3.5) { p.on = false; this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); continue; }
      }
      const s = p.s * (p.rest > 2.6 ? Math.max(0, 1 - (p.rest - 2.6) / 0.9) : 1);
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rx, p.ry, p.rz);
      d.scale.setScalar(s);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
