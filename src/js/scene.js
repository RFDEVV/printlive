import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Tweens, clamp, rand, lerp } from './util.js';
import * as T from './textures.js';
import { ParticlePool, Confetti } from './fx.js';

export const CAM_POS = new THREE.Vector3(0, 1.66, 2.1);
export const CAM_TARGET = new THREE.Vector3(0, 0, -0.3);
export const WALL_Z = -2.62;

export class Stage {
  constructor(canvas, { quality = 'medium', preview = false } = {}) {
    this.canvas = canvas;
    this.quality = quality;
    this.preview = preview;
    this.tweens = new Tweens();
    this.time = 0;
    this.updaters = [];
    this.shakeAmt = 0;
    this.shakeT = 0;
    this.lampMult = 1;

    const aa = quality === 'low' ? false : quality === 'medium' ? false : true;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: aa, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('WebGL context lost — memulihkan…'); }, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.aniso = Math.min(2, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x100c09);
    this.scene.fog = new THREE.Fog(0x100c09, 7, 14);

    this.camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 60);
    this.camera.position.copy(CAM_POS);
    this.camera.lookAt(CAM_TARGET);

    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.2;
    pm.dispose();

    this.buildLights();
    this.buildRoom();
    this.buildFx();
    this.setSize(540, 960);
  }

  /* ----------------------------------------------------------------- cahaya */
  buildLights() {
    const hemi = new THREE.HemisphereLight(0xb8c6ff, 0x453121, 0.38);
    this.scene.add(hemi);

    // lampu kerja (sorot utama, hangat & seimbang agar kertas HD tidak silau)
    this.lampBase = 16;
    this.lampLight = new THREE.SpotLight(0xffdfb3, this.lampBase, 0, 0.64, 0.88, 2);
    this.lampLight.position.set(-0.95, 1.55, -1.7);
    this.lampLight.target.position.set(0.05, 0, -0.3);
    this.lampLight.castShadow = this.quality !== 'low';
    const sm = this.quality === 'high' ? 1024 : this.quality === 'medium' ? 512 : 256;
    this.lampLight.shadow.mapSize.set(sm, sm);
    this.lampLight.shadow.bias = -0.0003;
    this.lampLight.shadow.normalBias = 0.014;
    this.lampLight.shadow.radius = 2;
    this.lampLight.shadow.camera.near = 0.4; this.lampLight.shadow.camera.far = 8;
    this.scene.add(this.lampLight, this.lampLight.target);

    // Cahaya isi dari depan atas (dingin, lembut) - matikan di low
    if (this.quality !== 'low') {
      const fill = new THREE.DirectionalLight(0xe4ecff, 0.34);
      fill.position.set(1.6, 3.2, 3.6);
      this.scene.add(fill);
    }

    // Cahaya tepi hangat dari kanan belakang - reduksi intensitas di medium/low
    const rimIntensity = this.quality === 'high' ? 3.6 : this.quality === 'medium' ? 2.0 : 1.0;
    this.rim = new THREE.PointLight(0xff9a55, rimIntensity, 7, 2);
    this.rim.position.set(1.5, 1.1, -1.6);
    this.scene.add(this.rim);

    // lampu api (aktif saat membakar) - mati di low
    if (this.quality !== 'low') {
      this.fireLight = new THREE.PointLight(0xff6a1a, 0, 3.4, 2);
      this.fireLight.position.set(0, 0.35, -0.3);
      this.scene.add(this.fireLight);
    }
  }

  /* ------------------------------------------------------------------ ruang */
  buildRoom() {
    const s = this.scene;
    const isLow = this.quality === 'low';
    const isMedium = this.quality === 'medium';

    // meja - reduksi detail di medium/low
    const wood = T.makeWood(this.aniso);
    const topColor = isLow ? 0x8b5a2b : isMedium ? 0xa28c74 : 0xa28c74;
    const topMap = isLow ? null : wood;
    const topMat = new THREE.MeshStandardMaterial({ map: topMap, bumpMap: topMap, bumpScale: isLow ? 0.2 : 0.45, roughness: isLow ? 0.9 : 0.78, metalness: 0, color: topColor });
    const sideMat = new THREE.MeshStandardMaterial({ color: isLow ? 0x3a2516 : isMedium ? 0x4a2f1c : 0x4a2f1c, roughness: isLow ? 0.9 : 0.8 });
    const tableGeo = new THREE.BoxGeometry(isLow ? 3 : isMedium ? 4.2 : 5.6, 0.16, isLow ? 4 : isMedium ? 5 : 6.6);
    this.table = new THREE.Mesh(tableGeo, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    this.table.position.set(0, -0.08, WALL_Z + (isLow ? 2.5 : isMedium ? 3.0 : 3.3));
    this.table.receiveShadow = !isLow;
    s.add(this.table);
    if (!isLow) wood.repeat.set(1.35, 1.6);

    // dinding pegboard - lebih sederhana di low
    const pegQuality = isLow ? 4 : isMedium ? 6 : 9;
    const peg = isLow ? new THREE.MeshStandardMaterial({ color: 0x3a2516, roughness: 0.9 }) : T.makePegboard(this.aniso);
    peg.wrapS = THREE.RepeatWrapping;
    peg.repeat.set(pegQuality / 2.84, 1);
    const pegMat = new THREE.MeshStandardMaterial({ map: isLow ? null : peg, roughness: isLow ? 0.9 : 0.82, metalness: 0 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(pegQuality, 1.6), pegMat);
    wall.position.set(0, 0.75, WALL_Z);
    wall.receiveShadow = !isLow;
    s.add(wall);
    const upperHeight = isLow ? 2 : isMedium ? 3 : 4;
    const upper = new THREE.Mesh(new THREE.PlaneGeometry(pegQuality, upperHeight), new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.95 }));
    upper.position.set(0, 3.55 + (isLow ? -0.5 : 0), WALL_Z);
    s.add(upper);
    // papan pinggir bawah dinding
    const trimSize = isLow ? 7 : isMedium ? 8.5 : 9;
    const trim = new THREE.Mesh(new RoundedBoxGeometry(trimSize, 0.1, 0.07, 2, 0.01), new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.7 }));
    trim.position.set(0, 0.03, WALL_Z + 0.035);
    trim.receiveShadow = true; trim.castShadow = !isLow;
    s.add(trim);

    this.buildLamp();
    this.buildProps();
    this.buildGalleryRoom();

    // bidang jatuh (bayangan kontak)
    this.blobTex = T.blobTexture();
    this.galleryCam = 0;
    this.galleryCamTarget = 0;
  }

  buildLamp() {
    const s = this.scene;
    const metal = new THREE.MeshStandardMaterial({ color: 0x15171b, metalness: 0.8, roughness: 0.35 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc89a4a, metalness: 0.95, roughness: 0.3 });
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.04, 32), metal);
    base.position.set(-1.0, 0.02, -2.3); base.castShadow = true; base.receiveShadow = true;
    g.add(base);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.0, 0.04, -2.3), new THREE.Vector3(-1.08, 0.5, -2.36), new THREE.Vector3(-0.98, 0.95, -2.3),
      new THREE.Vector3(-0.8, 1.25, -2.1), new THREE.Vector3(-0.62, 1.4, -1.95),
    ]);
    const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.017, 10, false), metal);
    arm.castShadow = true;
    g.add(arm);
    // kap lampu
    const head = new THREE.Group();
    head.position.set(-0.6, 1.4, -1.93);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.27, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x1d2026, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }));
    shade.rotation.x = -Math.PI / 2;
    shade.castShadow = true;
    head.add(shade);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.195, 0.265, 40, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc98a, side: THREE.BackSide }));
    inner.rotation.x = -Math.PI / 2;
    head.add(inner);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffecc0 }));
    bulb.position.set(0, 0, 0.1);
    head.add(bulb);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.01, 8, 40), brass);
    ring.position.set(0, 0, 0.135);
    head.add(ring);
    head.lookAt(new THREE.Vector3(0.1, 0, -0.2));
    g.add(head);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glowTexture(), color: 0xffd49a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.42 }));
    glow.scale.set(0.85, 0.85, 1);
    glow.position.copy(head.localToWorld(new THREE.Vector3(0, 0, 0.14)));
    g.add(glow);
    this.lampGlow = glow;
    this.lampBulb = bulb;
    s.add(g);
    this.lampPos = glow.position.clone();
    this.lampLight.position.copy(this.lampPos);
  }

  buildProps() {
    const s = this.scene;
    const isLow = this.quality === 'low';
    const isMedium = this.quality === 'medium';

    // rak kecil dengan toples di kanan dinding
    const shelfMat = new THREE.MeshStandardMaterial({ color: isLow ? 0x523119 : isMedium ? 0x6b4426 : 0x6b4426, roughness: isLow ? 0.9 : 0.7 });
    const shelf = new THREE.Mesh(new RoundedBoxGeometry(isLow ? 0.7 : 1.15, 0.05, isLow ? 0.2 : 0.3, 2, 0.01), shelfMat);
    shelf.position.set(isLow ? 0.6 : 0.92, isLow ? 0.7 : 0.95, WALL_Z + (isLow ? 0.1 : 0.16));
    shelf.castShadow = !isLow; shelf.receiveShadow = !isLow;
    s.add(shelf);
    for (const x of isLow ? [-0.3, 0.3] : [-0.45, 0.45]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(isLow ? 0.03 : 0.04, isLow ? 0.15 : 0.2, isLow ? 0.15 : 0.22), shelfMat);
      br.position.set(shelf.position.x + x, isLow ? 0.72 : 0.85, WALL_Z + (isLow ? 0.1 : 0.12));
      s.add(br);
    }
    // kurangi jumlah jamu di low
    const jarCount = isLow ? 3 : isMedium ? 5 : 5;
    const jarColors = isLow ? [0x9dd8c7, 0x8fb56a, 0xc9573a] : [0xd9a441, 0x8fb56a, 0xc9573a, 0xe8e0c8, 0x6aa0c9];
    const jarHeights = isLow ? [0.15, 0.18, 0.12] : [0.2, 0.26, 0.17, 0.23, 0.15];
    for (let i = 0; i < jarCount; i++) {
      const x = 0.3 + i * 0.2;
      const h = jarHeights[i];
      const jarMat = new THREE.MeshPhysicalMaterial({ color: 0xcfe9f2, transmission: 0, transparent: true, opacity: isLow ? 0.2 : 0.32, roughness: isLow ? 0.1 : 0.08, metalness: isLow ? 0 : 0, clearcoat: isLow ? 0 : 1 });
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.05 + i * 0.015, 0.05 + i * 0.015, h, 16), jarMat);
      jar.position.set(x, 0.95 + h / 2, WALL_Z + 0.15);
      jar.castShadow = !isLow;
      s.add(jar);
      const stuffColor = jarColors[i];
      const stuff = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h * 0.65, 12), new THREE.MeshStandardMaterial({ color: stuffColor, roughness: isLow ? 0.8 : 0.7 }));
      stuff.position.set(x, 0.95 + h * 0.35, WALL_Z + 0.15);
      s.add(stuff);
      const lid = isLow ? null : new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16), new THREE.MeshStandardMaterial({ color: 0x2b2f36, metalness: 0.6, roughness: 0.4 }));
      if (lid) { lid.position.set(x, 0.95 + h + 0.008, WALL_Z + 0.15); s.add(lid); }
    }
    // kotak kardus kecil & gulungan kertas di sisi meja (kurangi di low)
    const boxSize = isLow ? 0.2 : isMedium ? 0.36 : 0.36;
    const box = new THREE.Mesh(new RoundedBoxGeometry(boxSize, isLow ? 0.15 : 0.22, isLow ? 0.2 : 0.3, 2, 0.01), new THREE.MeshStandardMaterial({ color: isLow ? 0x8b6e3c : 0xb98a55, roughness: isLow ? 0.8 : 0.9 }));
    box.position.set(isLow ? 1.0 : 1.18, isLow ? 0.05 : 0.11, -1.9); box.rotation.y = isLow ? -0.1 : -0.3;
    box.castShadow = !isLow; box.receiveShadow = !isLow;
    s.add(box);
    const rollRadius = isLow ? 0.05 : 0.1;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(rollRadius, rollRadius, isLow ? 0.4 : 0.62, isLow ? 16 : 28), new THREE.MeshStandardMaterial({ color: isLow ? 0xf0e0d0 : 0xf1ece0, roughness: isLow ? 0.8 : 0.9 }));
    roll.rotation.z = Math.PI / 2; roll.rotation.y = isLow ? 0 : 0.2;
    roll.position.set(isLow ? -1.0 : -1.25, isLow ? 0.05 : 0.1, isLow ? -1.3 : -1.55);
    roll.castShadow = !isLow; roll.receiveShadow = !isLow;
    s.add(roll);
    const coreRadius = isLow ? 0.02 : 0.035;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(coreRadius, coreRadius, isLow ? 0.5 : 0.64, isLow ? 12 : 16), new THREE.MeshStandardMaterial({ color: isLow ? 0x8b7a52 : 0x9b7a4c, roughness: isLow ? 0.9 : 0.8 }));
    core.rotation.copy(roll.rotation); core.position.copy(roll.position);
    s.add(core);

    // pot tanaman (kurangi di low)
    if (!isLow) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.065, 0.14, 14), new THREE.MeshStandardMaterial({ color: 0xc26946, roughness: 0.85 }));
      pot.position.set(1.32, 0.07, -1.45);
      s.add(pot);
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b7a47, roughness: 0.75 });
      for (let i = 0; i < 3; i++) { // dari 5 jadi 3 di medium
        const a = (i / 3) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), leafMat);
        leaf.scale.set(isLow ? 0.5 : 0.7, isLow ? 1.2 : 1.4, isLow ? 0.4 : 0.5);
        leaf.position.set(1.32 + Math.cos(a) * 0.06, 0.18 + (i % 2) * 0.04, -1.45 + Math.sin(a) * 0.06);
        leaf.rotation.set(Math.sin(a) * 0.3, a, Math.cos(a) * 0.3);
        s.add(leaf);
      }
    }

    // cangkir kopi di kiri meja (simplify di low)
    if (!isLow) {
      const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 }));
      mug.position.set(-1.18, 0.06, -1.05);
      s.add(mug);
      const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.052, 14), new THREE.MeshStandardMaterial({ color: 0x2b170b, roughness: 0.2 }));
      coffee.rotation.x = -Math.PI / 2; coffee.position.set(-1.18, 0.118, -1.05);
      s.add(coffee);
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.009, 6, 12, Math.PI), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4 }));
      handle.position.set(-1.24, 0.06, -1.05); handle.rotation.z = Math.PI / 2;
      s.add(handle);
    }

    // tumpukan buku catatan (kurangi di medium)
    const bookCount = isLow ? 1 : isMedium ? 2 : 3;
    const bookColors = isLow ? [0x2c3e50] : [0x34495e, 0xc0392b, 0x27ae60];
    bookColors.forEach((col, i) => {
      const bk = new THREE.Mesh(new RoundedBoxGeometry(isLow ? 0.2 : 0.32, isLow ? 0.03 : 0.04, isLow ? 0.18 : 0.24, isLow ? 1 : 1, 0.006), new THREE.MeshStandardMaterial({ color: col, roughness: isLow ? 0.8 : 0.75 }));
      bk.position.set(isLow ? -1.1 : -1.25, isLow ? 0.01 : 0.02 + i * 0.041, isLow ? -1.8 : -2.05);
      bk.rotation.y = isLow ? 0 : (i - 1) * 0.12;
      s.add(bk);
    });

    // bingkai poster / foto kecil di dinding kiri (simplify di low)
    if (!isLow) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.03), new THREE.MeshStandardMaterial({ color: 0x2c211a, roughness: 0.6 }));
      frame.position.set(-1.05, 1.02, WALL_Z + 0.02);
      s.add(frame);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.58), new THREE.MeshStandardMaterial({ color: 0x1b2838, emissive: 0x122030, roughness: 0.5 }));
      art.position.set(-1.05, 1.02, WALL_Z + 0.036);
      s.add(art);
      const artAccent = new THREE.Mesh(new THREE.CircleGeometry(0.11, 18), new THREE.MeshBasicMaterial({ color: 0xff5c8a }));
      artAccent.position.set(-1.05, 1.05, WALL_Z + 0.038);
      s.add(artAccent);
    }

    // jam dinding kecil di kanan atas (kurangi detail di low)
    if (!isLow) {
      const clockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.035, 24), new THREE.MeshStandardMaterial({ color: 0x1e2028, metalness: 0.5, roughness: 0.4 }));
      clockRim.rotation.x = Math.PI / 2; clockRim.position.set(1.18, 1.38, WALL_Z + 0.02);
      s.add(clockRim);
      const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.6 }));
      clockFace.position.set(1.18, 1.38, WALL_Z + 0.039);
      s.add(clockFace);
      const handH = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.005), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      handH.position.set(1.18, 1.40, WALL_Z + 0.042); handH.rotation.z = -0.5;
      s.add(handH);
      const handM = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.105, 0.005), new THREE.MeshBasicMaterial({ color: 0xff3b6b }));
      handM.position.set(1.20, 1.39, WALL_Z + 0.044); handM.rotation.z = -1.3;
      s.add(handM);
    }
  }

  /** Ruang Khusus Galeri di sisi kanan (x = 5.4) agar muat banyak pajangan foto & objek 3D tanpa bertumpuk dengan alat bengkel. */
  buildGalleryRoom() {
    const g = new THREE.Group();
    g.position.set(5.4, 0, -0.3);

    // dinding galeri bersih berwarna hangat gelap
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x1d1924, roughness: 0.85 })
    );
    wall.rotation.y = -Math.PI / 2;
    wall.position.set(0, 1.35, 0);
    g.add(wall);

    // papan judul galeri
    const c = document.createElement('canvas');
    c.width = 768; c.height = 110;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#12101a'; ctx.fillRect(0, 0, 768, 110);
    ctx.strokeStyle = '#ff5c8a'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 760, 102);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 40px Poppins, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('★ GALERI KARYA PENONTON ★', 384, 56);
    const titleTex = new THREE.CanvasTexture(c);
    titleTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.26), new THREE.MeshBasicMaterial({ map: titleTex }));
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(-0.02, 2.08, 0);
    g.add(sign);

    // rak pajangan kayu bawah untuk miniatur objek 3D
    const shelf = new THREE.Mesh(
      new RoundedBoxGeometry(0.45, 0.06, 2.5, 2, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.7 })
    );
    shelf.position.set(-0.22, 0.58, 0);
    g.add(shelf);

    // lampu sorot galeri
    const gl = new THREE.PointLight(0xffe0b5, 6.5, 6, 1.6);
    gl.position.set(-1.6, 2.1, 0);
    g.add(gl);

    this.scene.add(g);
    this.galleryGroup = g;
  }

  /* ---------------------------------------------------------------- partikel */
  buildFx() {
    const spr = {
      soft: T.spriteTexture('soft'), flame: T.spriteTexture('flame'), smoke: T.spriteTexture('smoke', 192), spark: T.spriteTexture('spark'),
    };
    // Optimasi kualitas: low = sangat ringan, medium = seimbang, high = maksimal
    const q = this.quality === 'low' ? 0.35 : this.quality === 'medium' ? 0.65 : 1;
    const n = (v) => Math.max(16, Math.round(v * q));
    this.fire = new ParticlePool(n(300), spr.flame, { additive: true, order: 8 });
    this.ember = new ParticlePool(n(150), spr.soft, { additive: true, order: 9 });
    this.smoke = new ParticlePool(n(120), spr.smoke, { additive: false, order: 7 });
    this.dust = new ParticlePool(n(90), spr.smoke, { additive: false, order: 6 });
    this.spark = new ParticlePool(n(80), spr.spark, { additive: true, order: 10 });
    this.motes = new ParticlePool(n(20), spr.soft, { additive: true, order: 5 });
    this.pools = [this.fire, this.ember, this.smoke, this.dust, this.spark, this.motes];
    for (const p of this.pools) this.scene.add(p.points);
    this.confetti = new Confetti(this.scene, n(150));
    // debu melayang di cahaya lampu (kurangi jumlah di low)
    const isLow = this.quality === 'low';
    const moteCount = isLow ? 15 : isMedium ? 25 : 30;
    for (let i = 0; i < moteCount; i++) this.spawnMote(true);
    this.scorch = new THREE.Mesh(new THREE.PlaneGeometry(isLow ? 0.8 : 1.25, 1.7), new THREE.MeshBasicMaterial({ map: T.scorchTexture(), transparent: true, opacity: 0, depthWrite: false }));
    this.scorch.rotation.x = -Math.PI / 2;
    this.scorch.position.set(0, 0.004, -0.35);
    this.scene.add(this.scorch);
  }

  spawnMote(initial = false) {
    const x = rand(-1.3, 0.9), y = rand(0.2, 1.8), z = rand(-1.8, 0.4);
    const isLow = this.quality === 'low';
    const sizeRange = isLow ? [0.008, 0.02] : [0.012, 0.03];
    const lifeRange = isLow ? [4, 16] : initial ? [4, 22] : [14, 26];
    this.motes.emit({
      pos: [x, y, z], vel: [rand(-0.01, 0.01), rand(-0.004, 0.012), rand(-0.01, 0.01)],
      life: initial ? rand(...lifeRange) : rand(...lifeRange), size0: rand(...sizeRange), size1: rand(...sizeRange),
      color0: isLow ? '#ffd49a' : '#ffe3b3', alpha0: isLow ? rand(0.03, 0.15) : rand(0.05, 0.22), alpha1: 0, wobble: isLow ? 0.006 : 0.012,
    });
  }

  /* ----------------------------------------------------------------- kontrol */
  onUpdate(fn) { this.updaters.push(fn); }

  shake(amount = 0.3, dur = 0.5) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
    this.shakeDecay = amount / Math.max(0.05, dur);
  }

  /** Ukuran piksel fisik kanvas 3D (ditentukan oleh layer di kompositor). */
  setSize(width, height) {
    const w = Math.max(2, Math.round(width));
    const h = Math.max(2, Math.round(height));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    const pr = 1;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    const hf = Math.tan((17.3 * Math.PI) / 180);
    let vfov = 58;
    const need = (2 * Math.atan(hf / this.aspect) * 180) / Math.PI;
    vfov = clamp(Math.max(58, need), 58, 80);
    this.camera.fov = vfov;
    this.camera.aspect = this.aspect;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.bloom.resolution.set(w * pr * 0.5, h * pr * 0.5);
    }
    const scale = (h * pr) / (2 * Math.tan((vfov * Math.PI) / 360));
    for (const p of this.pools) p.setScale(scale);
  }

  tick(dtRaw) {
    const dt = Math.min(0.1, dtRaw);
    const dtTween = Math.min(0.5, dtRaw); // tween pakai waktu real agar tidak pernah delay/lambat saat tab background atau fps turun
    this.time += dt;
    this.tweens.update(dtTween);
    for (const f of this.updaters) f(dt, this.time);
    for (const p of this.pools) p.update(dt);
    this.confetti.update(dt, this.time);
    // debu: isi ulang
    if (Math.random() < dt * 2.5) this.spawnMote();
    // lampu hidup sedikit berdenyut
    const flick = 1 + Math.sin(this.time * 9.3) * 0.006 + Math.sin(this.time * 23.1) * 0.004;
    this.dim = (this.dim || 0) + ((this.dimTarget || 0) - (this.dim || 0)) * Math.min(1, dt * 7);
    this.lampLight.intensity = this.lampBase * (this.lampMult ?? 1) * flick * (1 - 0.94 * this.dim);
    // kamera: napas halus + guncangan
    const sway = 0.012;
    let sx = Math.sin(this.time * 0.37) * sway, sy = Math.sin(this.time * 0.29 + 1) * sway * 0.6;
    if (this.shakeAmt > 0.0005) {
      const a = this.shakeAmt;
      sx += (Math.random() - 0.5) * a * 0.12; sy += (Math.random() - 0.5) * a * 0.1;
      this.shakeAmt = Math.max(0, this.shakeAmt - this.shakeDecay * dt);
    }
    this.galleryCam += (this.galleryCamTarget - this.galleryCam) * Math.min(1, dt * 3.2);
    const gc = this.galleryCam;
    const cx = lerp(CAM_POS.x, 1.35, gc) + sx;
    const cy = lerp(CAM_POS.y, 1.35, gc) + sy;
    const cz = lerp(CAM_POS.z, -0.3, gc);
    const tx = lerp(CAM_TARGET.x, 5.4, gc);
    const ty = lerp(CAM_TARGET.y, 1.25, gc);
    const tz = lerp(CAM_TARGET.z, -0.3, gc);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(tx, ty, tz);
    if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera);
  }

  start() {
    let last = performance.now();
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      try { this.tick(dt); } catch (e) { console.error(e); }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}
