// Generator objek 3D detail (iPhone 18 Pro Max, Mobil Sport, Piala, Roket, Mahkota, Hati 3D)
// lengkap dengan podium bercap nama & foto profil penonton + kardus paket pengiriman.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { avatarUrl } from './util.js';

export const OBJECT_TYPES = ['iphone', 'car', 'trophy', 'rocket', 'crown', 'heart3d'];
export const OBJECT_LABELS = {
  iphone: 'iPhone 18 Pro Max',
  car: 'Mobil Sport 3D',
  trophy: 'Piala Emas 3D',
  rocket: 'Roket 3D',
  crown: 'Mahkota Sultan 3D',
  heart3d: 'Hati Metalik 3D',
};

function makeStampTexture(name, avatarSrc, accent = '#ff5c8a', badge = '★ 3D PRINTED ★') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 192;
  const g = c.getContext('2d');
  g.fillStyle = '#141722';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = accent;
  g.lineWidth = 8;
  g.strokeRect(4, 4, c.width - 8, c.height - 8);

  g.fillStyle = '#ffffff';
  g.font = 'bold 36px Poppins, sans-serif';
  g.textBaseline = 'middle';
  g.fillText(String(name || 'Penonton').slice(0, 16), 172, 70);
  g.fillStyle = accent;
  g.font = 'bold 22px Poppins, sans-serif';
  g.fillText(badge, 172, 126);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  if (avatarSrc) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      g.save();
      g.beginPath();
      g.arc(88, 96, 62, 0, Math.PI * 2);
      g.clip();
      g.drawImage(img, 26, 34, 124, 124);
      g.restore();
      g.strokeStyle = accent;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(88, 96, 62, 0, Math.PI * 2);
      g.stroke();
      tex.needsUpdate = true;
    };
    img.src = avatarSrc;
  }
  return tex;
}

function makeIphoneScreenTex(accent) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 512);
  gr.addColorStop(0, '#1e1b4b'); gr.addColorStop(0.5, accent || '#ff3b6b'); gr.addColorStop(1, '#0f172a');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#000';
  g.beginPath(); g.roundRect(88, 16, 80, 22, 11); g.fill();
  g.fillStyle = '#fff'; g.font = 'bold 46px Poppins, sans-serif'; g.textAlign = 'center';
  g.fillText('18:00', 128, 120);
  g.font = '600 18px Poppins, sans-serif';
  g.fillText('iPhone 18 Pro Max', 128, 465);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildRandom3dObject(kind, user, accent = '#ff5c8a') {
  const type = OBJECT_TYPES.includes(kind) ? kind : OBJECT_TYPES[Math.floor(Math.random() * OBJECT_TYPES.length)];
  const root = new THREE.Group();

  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.44, 0.09, 32),
    new THREE.MeshStandardMaterial({ color: 0x1b2030, metalness: 0.45, roughness: 0.35 })
  );
  podium.position.y = 0.045;
  podium.castShadow = true;
  root.add(podium);

  const avSrc = user ? avatarUrl({ avatar: user.avatar, username: user.username, name: user.name }) : '';
  const labelTex = makeStampTexture(user?.name || 'Guest', avSrc, accent, '★ OWNER 3D PRINT ★');
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(0.62, 0.23),
    new THREE.MeshBasicMaterial({ map: labelTex })
  );
  plaque.position.set(0, 0.11, 0.36);
  plaque.rotation.x = -0.32;
  root.add(plaque);

  const obj = new THREE.Group();
  obj.position.y = 0.09;

  if (type === 'iphone') {
    const body = new THREE.Mesh(
      new RoundedBoxGeometry(0.28, 0.56, 0.032, 3, 0.025),
      new THREE.MeshStandardMaterial({ color: 0x3b3f4a, metalness: 0.9, roughness: 0.22 })
    );
    body.position.y = 0.29;
    obj.add(body);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.25, 0.52),
      new THREE.MeshBasicMaterial({ map: makeIphoneScreenTex(accent) })
    );
    screen.position.set(0, 0.29, 0.017);
    obj.add(screen);
    const camBox = new THREE.Mesh(
      new RoundedBoxGeometry(0.12, 0.12, 0.014, 2, 0.012),
      new THREE.MeshStandardMaterial({ color: 0x1b1d24, metalness: 0.75, roughness: 0.2 })
    );
    camBox.position.set(-0.06, 0.47, -0.019);
    obj.add(camBox);
    for (const [cx, cy] of [[-0.085, 0.495], [-0.085, 0.445], [-0.032, 0.47]]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.015, 16), new THREE.MeshStandardMaterial({ color: 0x8b92a0, metalness: 0.9, roughness: 0.15 }));
      ring.rotation.x = Math.PI / 2; ring.position.set(cx, cy, -0.024);
      obj.add(ring);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.017, 14), new THREE.MeshStandardMaterial({ color: 0x05060a, metalness: 0.95, roughness: 0.08 }));
      lens.rotation.x = Math.PI / 2; lens.position.set(cx, cy, -0.025);
      obj.add(lens);
    }
    const flash = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.014, 12), new THREE.MeshBasicMaterial({ color: 0xfff2cc }));
    flash.rotation.x = Math.PI / 2; flash.position.set(-0.032, 0.505, -0.024);
    obj.add(flash);
  } else if (type === 'car') {
    const carMat = new THREE.MeshStandardMaterial({ color: accent, metalness: 0.65, roughness: 0.22 });
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.13, 0.28, 2, 0.028), carMat);
    chassis.position.y = 0.11; obj.add(chassis);
    const cabin = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.11, 0.23, 2, 0.028), new THREE.MeshStandardMaterial({ color: 0x162238, metalness: 0.85, roughness: 0.15 }));
    cabin.position.set(-0.03, 0.21, 0); obj.add(cabin);
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.26), carMat);
    spoiler.position.set(-0.27, 0.2, 0); obj.add(spoiler);
    const wheelGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.045, 16);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8 });
    for (const [wx, wz] of [[-0.19, 0.15], [0.19, 0.15], [-0.19, -0.15], [0.19, -0.15]]) {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.rotation.x = Math.PI / 2; w.position.set(wx, 0.07, wz); obj.add(w);
    }
    for (const lz of [-0.09, 0.09]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.035, 0.055), new THREE.MeshBasicMaterial({ color: 0xfff4c2 }));
      lamp.position.set(0.31, 0.11, lz); obj.add(lamp);
    }
  } else if (type === 'trophy') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffc947, metalness: 0.92, roughness: 0.18 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 16), gold);
    stem.position.y = 0.11; obj.add(stem);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.085, 0.28, 22), gold);
    cup.position.y = 0.34; obj.add(cup);
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 8, 16, Math.PI), gold);
      h.position.set(side * 0.18, 0.36, 0); h.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
      obj.add(h);
    }
  } else if (type === 'rocket') {
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f4f8, roughness: 0.35 });
    const red = new THREE.MeshStandardMaterial({ color: 0xff3b6b, roughness: 0.35 });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.38, 20), white);
    hull.position.y = 0.24; obj.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.18, 20), red);
    nose.position.y = 0.52; obj.add(nose);
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.055, 16), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
    win.position.set(0, 0.3, 0.122); obj.add(win);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.11), red);
      const a = (i / 3) * Math.PI * 2;
      fin.position.set(Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13);
      fin.rotation.y = -a; obj.add(fin);
    }
  } else if (type === 'crown') {
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd24a, metalness: 0.92, roughness: 0.18 });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.18, 0.13, 22), gold);
    ring.position.y = 0.085; obj.add(ring);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 12), gold);
      spike.position.set(Math.cos(a) * 0.17, 0.22, Math.sin(a) * 0.17); obj.add(spike);
      const gem = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), new THREE.MeshBasicMaterial({ color: accent }));
      gem.position.set(Math.cos(a) * 0.17, 0.3, Math.sin(a) * 0.17); obj.add(gem);
    }
  } else {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.09);
    shape.bezierCurveTo(0.14, 0.26, 0.3, 0.09, 0, -0.16);
    shape.bezierCurveTo(-0.3, 0.09, -0.14, 0.26, 0, 0.09);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 });
    geo.center();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: accent, metalness: 0.7, roughness: 0.18 }));
    mesh.position.y = 0.26; obj.add(mesh);
  }

  root.add(obj);
  return { root, obj, type, label: OBJECT_LABELS[type] || 'Objek 3D', labelTex };
}

/** Kardus paket pengiriman dengan tutup buka-tutup, pita lakban, dan resi nama+foto penonton. */
export function buildShippingBox(user, accent = '#ff5c8a') {
  const boxGroup = new THREE.Group();
  const cardMat = new THREE.MeshStandardMaterial({ color: 0xc2935b, roughness: 0.88 });
  const W = 0.78, H = 0.56, D = 0.78, T = 0.02;

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(W, T, D), cardMat);
  bottom.position.y = T / 2; boxGroup.add(bottom);
  for (const [x, z, bw, bd] of [
    [0, D / 2, W, T], [0, -D / 2, W, T], [W / 2, 0, T, D], [-W / 2, 0, T, D],
  ]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(bw, H, bd), cardMat);
    wall.position.set(x, H / 2, z);
    wall.castShadow = true; wall.receiveShadow = true;
    boxGroup.add(wall);
  }

  const flapL = new THREE.Group(); flapL.position.set(-W / 2, H, 0);
  const meshL = new THREE.Mesh(new THREE.BoxGeometry(W / 2, T, D), cardMat);
  meshL.position.x = W / 4; flapL.add(meshL); boxGroup.add(flapL);

  const flapR = new THREE.Group(); flapR.position.set(W / 2, H, 0);
  const meshR = new THREE.Mesh(new THREE.BoxGeometry(W / 2, T, D), cardMat);
  meshR.position.x = -W / 4; flapR.add(meshR); boxGroup.add(flapR);

  const tape = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.008, D + 0.02),
    new THREE.MeshStandardMaterial({ color: 0xe6c367, roughness: 0.35 })
  );
  tape.position.set(0, H + 0.014, 0); tape.visible = false; boxGroup.add(tape);

  const avSrc = user ? avatarUrl({ avatar: user.avatar, username: user.username, name: user.name }) : '';
  const resiTex = makeStampTexture(user?.name || 'Penonton', avSrc, accent, '📦 PAKET SIAP KIRIM');
  const resi = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.22), new THREE.MeshBasicMaterial({ map: resiTex }));
  resi.position.set(0, H * 0.52, D / 2 + 0.015);
  boxGroup.add(resi);

  const setOpen = (openK) => {
    const ang = openK * (Math.PI * 0.68);
    flapL.rotation.z = ang;
    flapR.rotation.z = -ang;
  };
  setOpen(1);

  return { group: boxGroup, setOpen, tape, resiTex };
}

/** Frame Printer 3D CoreXY nyata (4 tiang + palang atas + hotend Z) untuk mencetak barang 3D. */
export function build3dPrinterRig(accent = '#ff5c8a') {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x202430, metalness: 0.85, roughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x101319, metalness: 0.5, roughness: 0.55 });
  const rodMat = new THREE.MeshStandardMaterial({ color: 0xcfd6e2, metalness: 0.9, roughness: 0.2 });
  const accMat = new THREE.MeshStandardMaterial({ color: accent, roughness: 0.35, emissive: accent, emissiveIntensity: 0.08 });
  const screenMat = new THREE.MeshBasicMaterial({ color: 0x6fe3ff });
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x35ff8a });

  const add = (parent, geo, mat, x, y, z, { rx = 0, ry = 0, rz = 0 } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  // kaki karet + alas mesin
  for (const [px, pz] of [[-0.52, -0.52], [0.52, -0.52], [-0.52, 0.52], [0.52, 0.52]]) {
    add(g, new THREE.CylinderGeometry(0.03, 0.035, 0.025, 14), dark, px, 0.0125, pz);
  }
  add(g, new RoundedBoxGeometry(1.16, 0.035, 1.16, 2, 0.012), metal, 0, 0.035, 0);

  // alas bed pemanas + lembar PEI
  const bed = add(g, new RoundedBoxGeometry(1.02, 0.03, 1.02, 2, 0.01), dark, 0, 0.07, 0);
  bed.castShadow = false;
  add(g, new THREE.BoxGeometry(0.98, 0.006, 0.98), new THREE.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.35, roughness: 0.8 }), 0, 0.088, 0);
  // klip bed di 4 sisi
  for (const [px, pz, ry] of [[0, -0.49, 0], [0, 0.49, 0], [-0.49, 0, Math.PI / 2], [0.49, 0, Math.PI / 2]]) {
    add(g, new RoundedBoxGeometry(0.09, 0.02, 0.05, 1, 0.004), accMat, px, 0.094, pz, { ry });
  }

  // 4 tiang vertikal + rel bawah
  const H = 1.0;
  for (const [px, pz] of [[-0.56, -0.56], [0.56, -0.56], [-0.56, 0.56], [0.56, 0.56]]) {
    const col = add(g, new RoundedBoxGeometry(0.055, H, 0.055, 2, 0.008), metal, px, H / 2 + 0.05, pz);
    col.castShadow = true;
    // baut pemasangan
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.006, 10), rodMat, px, 0.075, pz + (pz > 0 ? 0.03 : -0.03));
  }
  for (const pz of [-0.56, 0.56]) add(g, new RoundedBoxGeometry(1.12, 0.045, 0.045, 1, 0.008), metal, 0, 0.075, pz);
  for (const px of [-0.56, 0.56]) add(g, new RoundedBoxGeometry(0.045, 0.045, 1.12, 1, 0.008), metal, px, 0.075, 0);

  // rangka atas + lampu LED
  for (const pz of [-0.56, 0.56]) add(g, new RoundedBoxGeometry(1.12, 0.05, 0.05, 1, 0.01), accMat, 0, H + 0.075, pz);
  for (const px of [-0.56, 0.56]) add(g, new RoundedBoxGeometry(0.05, 0.05, 1.12, 1, 0.01), metal, px, H + 0.075, 0);
  add(g, new THREE.BoxGeometry(1.0, 0.012, 0.012), ledMat, 0, H + 0.045, 0.55).castShadow = false;

  // sekrup bola (lead screw) belakang
  for (const px of [-0.56, 0.56]) {
    add(g, new THREE.CylinderGeometry(0.012, 0.012, H, 12), rodMat, px, H / 2 + 0.07, -0.61);
    add(g, new RoundedBoxGeometry(0.07, 0.06, 0.07, 1, 0.01), dark, px, 0.065, -0.61);
  }

  // dudukan spool filamen di belakang kiri
  const spool = new THREE.Group();
  spool.position.set(-0.34, H + 0.16, -0.66);
  const spoolSide = new THREE.MeshStandardMaterial({ color: 0x1c1f26, metalness: 0.4, roughness: 0.5 });
  for (const z of [-0.035, 0.035]) add(spool, new THREE.CylinderGeometry(0.17, 0.17, 0.012, 28), spoolSide, 0, 0, z, { rx: Math.PI / 2 });
  add(spool, new THREE.CylinderGeometry(0.07, 0.07, 0.08, 20), accMat, 0, 0, 0, { rx: Math.PI / 2 });
  add(spool, new THREE.TorusGeometry(0.13, 0.045, 10, 26), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.65 }), 0, 0, 0);
  add(g, new THREE.CylinderGeometry(0.016, 0.016, 0.18, 10), rodMat, -0.34, H + 0.07, -0.66);
  g.add(spool);

  // carriage Z yang naik turun mengikuti proses cetak
  const zBar = new THREE.Group();
  const rail = add(zBar, new THREE.CylinderGeometry(0.018, 0.018, 1.06, 16), rodMat, 0, 0, 0, { rz: Math.PI / 2 });
  rail.castShadow = false;
  add(zBar, new RoundedBoxGeometry(0.08, 0.07, 0.08, 1, 0.01), dark, -0.53, 0, 0);
  add(zBar, new RoundedBoxGeometry(0.08, 0.07, 0.08, 1, 0.01), dark, 0.53, 0, 0);

  // hotend / print head detail
  const head = new THREE.Group();
  const headBox = add(head, new RoundedBoxGeometry(0.15, 0.15, 0.14, 2, 0.02), accMat, 0, 0, 0);
  // heatsink
  for (let i = 0; i < 4; i++) add(head, new THREE.BoxGeometry(0.1, 0.008, 0.1), rodMat, 0, -0.06 - i * 0.014, 0);
  // fan shroud + fan
  add(head, new RoundedBoxGeometry(0.1, 0.05, 0.06, 1, 0.01), dark, 0.09, -0.01, 0.02);
  const fan = add(head, new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16), dark, 0.11, -0.01, 0.02, { rz: Math.PI / 2 });
  fan.castShadow = false;
  // nozzle
  add(head, new THREE.CylinderGeometry(0.03, 0.012, 0.05, 14), rodMat, 0, -0.11, 0);
  add(head, new THREE.ConeGeometry(0.012, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xffc947, metalness: 0.9, roughness: 0.2 }), 0, -0.145, 0, { rx: Math.PI });
  // LED kecil di head
  add(head, new THREE.SphereGeometry(0.009, 10, 10), ledMat, 0.06, 0.055, 0.065).castShadow = false;
  zBar.add(head);
  zBar.position.y = 0.28;
  g.add(zBar);

  // kotak kontrol di depan kanan + layar + tombol
  const ctrl = new THREE.Group();
  ctrl.position.set(0.43, 0.02, 0.62);
  ctrl.rotation.y = -0.18;
  add(ctrl, new RoundedBoxGeometry(0.24, 0.14, 0.1, 2, 0.012), dark, 0, 0.07, 0);
  add(ctrl, new THREE.BoxGeometry(0.14, 0.07, 0.006), screenMat, 0, 0.085, 0.052).castShadow = false;
  add(ctrl, new THREE.CylinderGeometry(0.022, 0.022, 0.016, 18), accMat, 0.075, 0.04, 0.052, { rx: Math.PI / 2 });
  add(ctrl, new THREE.SphereGeometry(0.008, 10, 10), ledMat, -0.08, 0.04, 0.052).castShadow = false;
  g.add(ctrl);

  return { group: g, zBar, head };
}

/** Stempel Karet 3D nyata yang menumbuk kertas langsung di meja. */
export function buildRubberStamp3d(accent = '#ff3b6b') {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x8d5524, roughness: 0.55 });
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.06, 0.22, 2, 0.015), wood);
  base.position.y = 0.04; g.add(base);
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.2), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.8 }));
  rubber.position.y = 0.005; g.add(rubber);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 0.18, 16), wood);
  stem.position.y = 0.15; g.add(stem);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 14), wood);
  knob.position.y = 0.26; g.add(knob);
  return g;
}

/** Balok TNT 3D merah bertuliskan TNT. */
export function buildTntBox() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c62828'; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 84, 256, 88);
  ctx.fillStyle = '#111111'; ctx.font = 'bold 76px Poppins, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('TNT', 128, 130);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  box.position.y = 0.18; box.castShadow = true;
  g.add(box);
  const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  fuse.position.set(0, 0.42, 0); g.add(fuse);
  return { group: g, tex };
}

/** Mesin Penghancur Kertas (Shredder) 3D nyata. */
export function buildShredderMachine(accent = '#ff5c8a') {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.42, 0.36, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x1e222e, metalness: 0.5, roughness: 0.4 }));
  body.position.y = 0.21; body.castShadow = true; g.add(body);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.03, 0.08), new THREE.MeshBasicMaterial({ color: 0x050608 }));
  slot.position.set(0, 0.425, 0); g.add(slot);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.04, 0.37), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 }));
  trim.position.y = 0.34; g.add(trim);
  return g;
}
