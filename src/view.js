// Görüntü: sahne, TIR modeli, yol, deniz ve kamera.
import * as THREE from '../lib/three.min.js';
import { ribbonMesh } from './track.js';
import { CFG, UNITS, CARGO_TYPES, WATER } from './sim.js';

const C = {
  road: 0x4b4a5e, edge: 0xfff3dc, side: 0xd9714e, pillar: 0xe9d3ae, rail: 0xe8a33d,
  cab: 0xffb928, cabDark: 0xe8952a, dark: 0x2c2b3a, glass: 0x9fdcea, wood: 0xb9784a, wood2: 0xd39a63,
  metal: 0xcfd3da, red: 0xe5483d, green: 0x35c46a, teal: 0x2a9d9a, white: 0xfffaf0,
};
const mats = new Map();
const mat = (color, o = {}) => {
  const k = color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...o }));
  return mats.get(k);
};
const mesh = (geo, m, x = 0, y = 0, z = 0, shadow = true) => {
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
};
const box = (w, h, d, color, x, y, z, r = 0.05, o) =>
  mesh(r ? new THREE.RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), mat(color, o), x, y, z);
const cyl = (r, h, color, x, y, z, seg = 24, r2 = r) => mesh(new THREE.CylinderGeometry(r2, r, h, seg), mat(color), x, y, z);

// Aynı renkteki sabit parçaları tek parçada birleştirir (ekran kartının işini azaltır)
function bake(g) {
  const by = new Map();
  for (const o of [...g.children]) {
    if (!o.isMesh || o.material.map || o.geometry.attributes.color) continue;
    o.updateMatrix(); const k = o.material.uuid + o.castShadow; if (!by.has(k)) by.set(k, []); by.get(k).push(o);
  }
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const parts = list.map(o => { const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); return q.applyMatrix4(o.matrix); });
    const n = parts.reduce((a, q) => a + q.attributes.position.count, 0), geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) { const a = new Float32Array(n * 3); let i = 0; for (const q of parts) { a.set(q.attributes[name].array, i); i += q.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(a, 3)); }
    const m = mesh(geo, list[0].material, 0, 0, 0, list[0].castShadow); list.forEach(o => g.remove(o)); g.add(m);
  }
  for (const c of g.children) if (c.isGroup) bake(c);
  return g;
}
function wheelModel() {
  const g = new THREE.Group(), { wheelR: r, wheelW: w } = CFG;
  const add = (o) => { o.rotation.z = Math.PI / 2; g.add(o); return o; };
  add(cyl(r, w, 0x26252f, 0, 0, 0, 28)); add(cyl(r * 0.58, w + 0.03, C.metal, 0, 0, 0, 20)); add(cyl(r * 0.2, w + 0.08, C.red, 0, 0, 0, 10));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; g.add(box(w + 0.05, 0.09, 0.09, C.dark, 0, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38, 0)); }
  return g;
}
// Açık kasa: dorse ve römork aynı parçaları kullanır
function bedModel(g, b, color, front) {
  const L = b.z1 - b.z0, zc = (b.z0 + b.z1) / 2, n = Math.round(L / 1.45);
  g.add(box(b.half * 2 - 0.24, 0.14, L - 0.24, C.dark, 0, b.floor - 0.11, zc, 0));
  for (let i = 0; i < 6; i++) g.add(box(0.37, 0.03, L - 0.17, i % 2 ? C.wood : C.wood2, -0.98 + i * 0.392, b.floor - 0.015, zc, 0));
  for (const s of [-1, 1]) {
    g.add(box(0.1, b.rail + 0.2, L, color, s * (b.half - 0.05), b.floor + b.rail / 2 - 0.1, zc, 0.03));
    g.add(box(0.13, 0.07, L + 0.03, C.white, s * (b.half - 0.05), b.floor + b.rail, zc, 0.02));
    for (let i = 0; i <= n; i++) g.add(box(0.14, b.rail + 0.2, 0.1, C.dark, s * (b.half - 0.04), b.floor + b.rail / 2 - 0.12, b.z0 + 0.12 + i * (L - 0.24) / n, 0.02));
    for (let i = 0; i < n; i += 2) g.add(box(0.03, 0.09, 0.16, 0xff9a2f, s * (b.half + 0.02), b.floor - 0.1, b.z0 + 1 + i * (L - 1.5) / n, 0, { emissive: 0xff7a00, emissiveIntensity: 0.4 }));
  }
  g.add(box(b.half * 2, b.rail + 0.2, 0.1, color, 0, b.floor + b.rail / 2 - 0.1, b.z0 + 0.05, 0.03));
  const h = front ? 1.3 : b.rail; g.add(box(b.half * 2, h, 0.1, color, 0, b.floor + h / 2, b.z1, 0.03));
  if (front) for (let i = 0; i < 5; i++) g.add(box(0.1, h - 0.06, 0.05, C.white, -1 + i * 0.5, b.floor + h / 2, b.z1 - 0.06, 0));
  const y = b.floor - 0.42; g.add(box(2.3, 0.14, 0.1, C.dark, 0, y, b.z0 + 0.1, 0.02));
  for (let i = 0; i < 6; i++) g.add(box(0.38, 0.13, 0.03, i % 2 ? C.white : C.red, -0.95 + i * 0.38, y + 0.16, b.z0 + 0.04, 0));
}
function tailLights(g, z, y, lights) {
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), lights.brake, s * 0.98, y, z), mesh(new THREE.BoxGeometry(0.14, 0.16, 0.06), lights.rev, s * 0.72, y, z));
}
function unitModel(name, lights) {
  const g = new THREE.Group(), u = UNITS[name];
  if (name === 'trailer') {
    for (const s of [-1, 1]) {
      g.add(box(0.14, 0.32, 5.6, C.dark, s * 0.45, 0.49, -4.95, 0.02), box(0.16, 0.1, 2.7, C.dark, s * 0.45, 0.61, -0.85, 0.02));
      g.add(box(0.12, 0.75, 0.12, C.metal, s * 0.75, 0.2, -2.35, 0.02), box(0.34, 0.06, 0.34, C.metal, s * 0.75, -0.18, -2.35, 0.02));
      g.add(box(0.06, 0.34, 1.7, C.white, s * 1.12, 0.32, -3.5, 0.03), box(0.42, 0.05, 3.4, C.dark, s * 1.02, 0.63, -6.1, 0.02));
    }
    g.add(box(0.7, 0.5, 0.9, C.metal, 0.05, 0.1, -3.3, 0.06)); bedModel(g, u.bed, C.teal, true); tailLights(g, u.bed.z0 - 0.02, 0.42, lights);
    return g;
  }
  if (name === 'romork') {
    for (const s of [-1, 1]) { const a = box(0.12, 0.12, 2.1, C.dark, s * 0.32, 0.12, -1.05, 0.02); a.rotation.y = -s * 0.3; g.add(a); g.add(box(0.14, 0.26, 5.2, C.dark, s * 0.45, 0.36, -4.7, 0.02), box(0.42, 0.05, 2.3, C.dark, s * 1.02, 0.46, -4.75, 0.02)); }
    g.add(cyl(0.14, 0.12, C.metal, 0, 0.12, 0, 16)); bedModel(g, u.bed, C.cabDark, false); tailLights(g, u.bed.z0 - 0.02, 0.22, lights);
    return g;
  }
  // çekici
  const cab = new THREE.Group(), glass = { roughness: 0.12, metalness: 0.2 }; g.add(cab);
  for (const s of [-1, 1]) g.add(box(0.16, 0.28, 5.0, C.dark, s * 0.42, 0.14, 0.3, 0.02));
  g.add(box(1.5, 0.1, 0.95, C.metal, 0, 0.42, -1.1, 0.04), cyl(0.42, 0.08, C.dark, 0, 0.49, -1.1, 24));
  cab.add(box(2.4, 1.2, 2.3, C.cab, 0, 0.92, 2.05, 0.14), box(2.36, 1.15, 2.14, C.cab, 0, 2.0, 1.95, 0.2));
  cab.add(box(2.42, 0.16, 2.34, C.white, 0, 1.3, 2.05, 0.05));
  cab.add(box(2.1, 0.55, 1.5, C.cab, 0, 2.72, 1.6, 0.24), box(1.7, 0.3, 0.06, C.white, 0, 2.72, 2.36, 0.03));
  cab.add(box(2.04, 0.78, 0.1, C.glass, 0, 2.02, 3.0, 0.05, glass), box(2.2, 0.12, 0.34, C.cabDark, 0, 2.5, 3.08, 0.05));
  for (const x of [-0.5, 0.35]) { const w = box(0.03, 0.55, 0.03, C.dark, x, 1.86, 3.07, 0); w.rotation.z = 0.7; cab.add(w); }
  for (const s of [-1, 1]) {
    cab.add(box(0.06, 0.62, 0.95, C.glass, s * 1.17, 2.02, 2.25, 0.03, glass), box(0.04, 0.05, 0.24, C.dark, s * 1.215, 1.5, 1.6, 0));
    cab.add(box(0.1, 0.62, 0.26, C.dark, s * 1.46, 2.0, 3.0, 0.04), box(0.34, 0.05, 0.05, C.dark, s * 1.3, 2.26, 2.98, 0));
    cab.add(box(0.5, 0.26, 0.08, C.white, s * 0.86, 0.6, 3.19, 0.04, { emissive: 0xfff0c0, emissiveIntensity: 0.8 }), box(0.14, 0.22, 0.07, 0xff8a1f, s * 1.14, 0.6, 3.17, 0.02));
    cab.add(box(0.4, 0.16, 1.35, C.cabDark, s * 1.04, 0.52, 2.0, 0.05), box(0.36, 0.08, 0.5, C.dark, s * 1.1, 0.05, 1.05, 0.02));
    g.add(cyl(0.32, 1.0, C.metal, s * 0.92, 0.05, 0.25, 20).rotateX(Math.PI / 2), box(0.42, 0.06, 1.3, C.dark, s * 1.02, 0.5, -1.3, 0.03));
    cab.add(cyl(0.08, 2.5, C.metal, s * 1.05, 1.7, 0.72, 14), cyl(0.11, 0.9, C.dark, s * 1.05, 1.3, 0.72, 14));
  }
  cab.add(box(1.5, 0.62, 0.09, C.dark, 0, 0.98, 3.19, 0.03));
  for (let i = 0; i < 5; i++) cab.add(box(1.42, 0.045, 0.06, C.metal, 0, 0.76 + i * 0.11, 3.23, 0));
  for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) cab.add(box(0.18, 0.09, 0.1, 0xff8a1f, x, 3.0, 2.2, 0.03, { emissive: 0xff7a00, emissiveIntensity: 0.4 }));
  const bumper = new THREE.Group(); bumper.add(bumperModel()); bumper.position.set(0, 0.1, 3.25); cab.add(bumper);
  g.add(box(2.3, 0.1, 0.08, C.dark, 0, 0.16, -2.14, 0.02)); tailLights(g, -2.2, 0.16, lights);
  g.userData = { cab, bumper };
  return g;
}
function bumperModel() {
  const g = new THREE.Group(); g.add(box(2.5, 0.36, 0.3, C.metal, 0, 0, 0, 0.08), box(0.62, 0.17, 0.03, C.white, 0, 0, 0.16, 0));
  for (const s of [-1, 1]) g.add(box(0.3, 0.14, 0.04, 0xfff3c4, s * 0.8, 0, 0.15, 0.02)); return g;
}
// Tabelalardaki kadın posterleri: elle çizilmiş, renkli afişler
const LOOKS = [
  { bg: ['#f7b733', '#e5483d'], hair: '#3a2230', skin: '#f0b48c', dress: '#1f7f80', text: 'YAZ KONSERİ', shades: true },
  { bg: ['#7fd1c7', '#1f7f80'], hair: '#b4482a', skin: '#f6cba6', dress: '#ffb928', text: 'LEYLA KAHVE', hat: '#fff6e4' },
  { bg: ['#f3a6b5', '#7a3e74'], hair: '#1f1a2b', skin: '#c98a62', dress: '#fff6e4', text: 'MODA HAFTASI', flower: '#e5483d' },
];
function posterTexture(i) {
  const k = LOOKS[i % LOOKS.length];
  return labelTexture((c, W, H) => {
    const e = (x, y, a, b, col, r = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, a, b, r, 0, 7); c.fill(); };
    const path = (col, f) => { c.fillStyle = col; c.beginPath(); f(); c.fill(); };
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, k.bg[0]); g.addColorStop(1, k.bg[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save(); c.translate(256, 225); c.globalAlpha = 0.22; c.fillStyle = '#fff';
    for (let a = 0; a < 16; a += 2) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 520, a * Math.PI / 8, (a + 1) * Math.PI / 8); c.fill(); } c.restore();
    // arkadaki saç
    path(k.hair, () => { c.moveTo(256, 78); c.bezierCurveTo(120, 78, 118, 210, 128, 300); c.bezierCurveTo(134, 370, 96, 400, 120, 440); c.lineTo(392, 440); c.bezierCurveTo(416, 400, 378, 370, 384, 300); c.bezierCurveTo(394, 210, 392, 78, 256, 78); });
    // boyun, omuz, elbise
    path(k.skin, () => { c.moveTo(218, 300); c.lineTo(214, 372); c.lineTo(298, 372); c.lineTo(294, 300); });
    path(k.dress, () => { c.moveTo(60, 500); c.bezierCurveTo(76, 398, 160, 376, 212, 362); c.quadraticCurveTo(256, 398, 300, 362); c.bezierCurveTo(352, 376, 436, 398, 452, 500); });
    // yüz
    path(k.skin, () => { c.moveTo(176, 190); c.bezierCurveTo(170, 290, 214, 338, 256, 338); c.bezierCurveTo(298, 338, 342, 290, 336, 190); c.bezierCurveTo(332, 110, 180, 110, 176, 190); });
    // perçem
    path(k.hair, () => { c.moveTo(168, 232); c.bezierCurveTo(160, 120, 220, 92, 270, 98); c.bezierCurveTo(344, 104, 352, 170, 344, 236); c.bezierCurveTo(334, 190, 318, 164, 286, 146); c.bezierCurveTo(250, 178, 190, 180, 168, 232); });
    if (k.shades) { e(216, 222, 35, 28, '#22202e'); e(296, 222, 35, 28, '#22202e'); c.fillStyle = '#22202e'; c.fillRect(240, 212, 32, 9); e(205, 213, 10, 6, '#ffffff88', -0.5); e(285, 213, 10, 6, '#ffffff88', -0.5); }
    else for (const s of [-1, 1]) {
      const x = 256 + s * 38; e(x, 222, 19, 12, '#fff'); e(x, 222, 10, 11, '#4a2f22'); e(x - 3, 218, 3, 3, '#fff');
      c.strokeStyle = '#2a1c22'; c.lineCap = 'round'; c.lineWidth = 6; c.beginPath(); c.arc(x, 232, 23, Math.PI * 1.17, Math.PI * 1.83); c.stroke(); c.lineWidth = 5; c.strokeStyle = k.hair; c.beginPath(); c.arc(x, 222, 32, Math.PI * 1.25, Math.PI * 1.75); c.stroke();
    }
    c.strokeStyle = '#00000030'; c.lineWidth = 4; c.beginPath(); c.moveTo(258, 236); c.quadraticCurveTo(268, 262, 250, 264); c.stroke();
    e(204, 268, 17, 10, '#ff6b5a44'); e(308, 268, 17, 10, '#ff6b5a44');
    path('#c9283a', () => { c.moveTo(226, 290); c.quadraticCurveTo(244, 278, 256, 285); c.quadraticCurveTo(268, 278, 286, 290); c.quadraticCurveTo(256, 318, 226, 290); });
    c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(236, 292); c.quadraticCurveTo(256, 299, 276, 292); c.stroke();
    e(172, 268, 8, 13, '#ffd35a'); e(340, 268, 8, 13, '#ffd35a');
    if (k.hat) { e(256, 128, 170, 34, k.hat, -0.06); path(k.hat, () => { c.moveTo(168, 128); c.bezierCurveTo(172, 30, 340, 26, 346, 118); }); c.strokeStyle = k.dress; c.lineWidth = 17; c.beginPath(); c.moveTo(168, 114); c.quadraticCurveTo(256, 132, 345, 104); c.stroke(); }
    if (k.flower) { for (let a = 0; a < 6; a++) e(334 + Math.cos(a * 1.047) * 20, 152 + Math.sin(a * 1.047) * 20, 17, 17, k.flower); e(334, 152, 12, 12, '#ffd35a'); }
    c.fillStyle = '#2c2b3a'; c.fillRect(0, 462, W, 98); c.fillStyle = '#fff6e4'; c.textAlign = 'center'; c.font = '900 58px "Trebuchet MS", sans-serif'; c.fillText(k.text, 256, 531, 470);
    c.strokeStyle = '#fff6e4'; c.lineWidth = 16; c.strokeRect(8, 8, W - 16, H - 16);
  }, 512, 560);
}
let BRICK;
function propModel(it) {
  const g = new THREE.Group(), [w, h, d] = it.size;
  if (it.kind === 'brick') { BRICK ??= new THREE.RoundedBoxGeometry(w - 0.03, h - 0.03, d, 1, 0.04); g.add(mesh(BRICK, mat(it.alt ? 0xb5473a : 0xc9604c))); }
  else if (it.kind === 'plank') { g.add(box(w - 0.02, h, d, it.alt ? C.white : C.red, 0, 0, 0, 0.05)); g.add(box(w * 0.3, h + 0.01, d + 0.01, it.alt ? C.red : C.white, 0, 0, 0, 0)); }
  else if (it.kind === 'bumper') g.add(bumperModel());
  else {
    const t = new THREE.MeshStandardMaterial({ map: posterTexture(it.look + it.shift), roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.4 }), f = new THREE.PlaneGeometry(w - 0.1, h - 0.1); t.emissiveMap = t.map;
    g.add(box(w, h, d, C.dark, 0, 0, 0, 0.03)); for (const s of [0, Math.PI]) { const p = mesh(f, t, 0, 0, s ? -d / 2 - 0.01 : d / 2 + 0.01, false); p.rotation.y = s; g.add(p); }
    for (const x of [-0.8, 0.8]) g.add(box(0.12, 0.9, 0.12, C.metal, x, -h / 2 - 0.36, 0, 0.02), box(0.24, 0.1, 1.2, C.dark, x, -1.98, 0, 0.02));
  }
  return g;
}
function cargoModel(kind) {
  const g = new THREE.Group(), s = CARGO_TYPES[kind].size;
  if (kind === 'crate') {
    g.add(box(0.94, 0.94, 0.94, C.wood2, 0, 0, 0, 0.02));
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      g.add(box(1, 0.13, 0.13, C.wood, 0, a * 0.435, b * 0.435, 0.02), box(0.13, 1, 0.13, C.wood, a * 0.435, 0, b * 0.435, 0.02), box(0.13, 0.13, 1, C.wood, a * 0.435, b * 0.435, 0, 0.02));
    }
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const p = box(0.1, 1.05, 0.02, C.wood, 0, 0, 0, 0); p.rotation.set(0, a, Math.PI / 4, 'YXZ'); p.position.set(Math.sin(a) * 0.475, 0, Math.cos(a) * 0.475); g.add(p); }
  } else if (kind === 'beam') {
    g.add(box(...s, C.wood, 0, 0, 0, 0.03)); for (const y of [-0.1, 0.1]) g.add(box(s[0] + 0.01, 0.02, s[2] + 0.01, 0x8f5a36, 0, y, 0, 0)); for (const z of [-1, 1]) g.add(box(s[0] + 0.02, s[1] + 0.02, 0.07, C.dark, 0, 0, z, 0));
  } else if (kind === 'fridge') {
    g.add(box(...s, C.white, 0, 0, 0, 0.08, { roughness: 0.35 }), box(0.9, 0.03, 0.02, 0xb8c4c9, 0, 0.35, 0.475, 0));
    g.add(box(0.06, 0.4, 0.06, C.metal, 0.34, 0.62, 0.5, 0.02), box(0.06, 0.6, 0.06, C.metal, 0.34, -0.05, 0.5, 0.02), box(0.2, 0.12, 0.02, C.red, -0.25, 0.75, 0.48, 0));
  } else if (kind === 'barrel') {
    g.add(cyl(s[0] - 0.02, s[1], 0x2f7fd1, 0, 0, 0));
    for (const y of [-0.55, -0.19, 0.19, 0.55]) g.add(cyl(s[0], 0.06, 0x215f9f, 0, y, 0));
    g.add(cyl(s[0] - 0.08, 0.02, 0xdfe7ee, 0, s[1] / 2, 0));
  } else { // karpuz
    const geo = new THREE.SphereGeometry(s[0], 32, 20), col = [], p = geo.attributes.position, a = new THREE.Color(0x2f8f46), b = new THREE.Color(0xa8d86a);
    for (let i = 0; i < p.count; i++) { const t = Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 8) > 0.2 ? b : a; col.push(t.r, t.g, t.b); }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
  }
  return g;
}
function coneModel() {
  const g = new THREE.Group();
  g.add(box(0.56, 0.07, 0.56, 0xd9501e, 0, -0.35, 0, 0.02), cyl(0.21, 0.7, 0xff6a2b, 0, 0.02, 0, 20, 0.035), cyl(0.155, 0.13, C.white, 0, 0.0, 0, 20, 0.125));
  return g;
}
function labelTexture(draw, w = 256, h = 256) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class View {
  constructor(canvas) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xf6dcb6, 90, 330);
    this.cam = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
    this.scene.add(new THREE.HemisphereLight(0xcfeeff, 0xc98d62, 1.5));
    this.sun = new THREE.DirectionalLight(0xffe2b0, 3.0); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 150 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.makeWorld();
    this.lights = { brake: new THREE.MeshStandardMaterial({ color: C.red, emissive: 0xff1500 }), rev: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff }) };
    this.puffs = []; this.puffT = 0; this.puffGeo = new THREE.IcosahedronGeometry(1, 1);
    this.level = null; this.mode = 0; this.orbit = { yaw: 0, pitch: 0, zoom: 1 }; this.camYaw = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.shake = 0; this.t = 0;
    this.bits = []; this.snap = true;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2)); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w < h ? 68 : 52; this.cam.updateProjectionMatrix();
  }
  makeWorld() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 p; void main(){ float h = max(p.y, 0.); vec3 a = vec3(.98,.86,.70), b = vec3(.62,.84,.86), c = vec3(.22,.60,.76);
        vec3 k = mix(a, b, smoothstep(0., .22, h)); k = mix(k, c, smoothstep(.18, .8, h)); gl_FragColor = vec4(k, 1.); }`,
    }));
    this.sky = sky; this.scene.add(sky);
    this.seaU = { t: { value: 0 } };
    const sea = new THREE.MeshStandardMaterial({ color: 0x1f94a3, roughness: 0.35, metalness: 0.1 });
    sea.onBeforeCompile = s => {
      s.uniforms.uT = this.seaU.t;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwP = (modelMatrix * vec4(position,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 wP; uniform float uT;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float a = sin(wP.x*.21 + uT*.7 + sin(wP.z*.13)*2.) + sin(wP.z*.27 - uT*.5 + sin(wP.x*.17 + uT*.2)*2.);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55,.87,.85), smoothstep(1.45, 1.75, a) * .55);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03,.33,.45), smoothstep(-.2, -1.8, a) * .35);`);
    };
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), sea);
    this.sea.rotation.x = -Math.PI / 2; this.sea.position.y = WATER; this.sea.receiveShadow = true; this.scene.add(this.sea);
  }
  scenery(pts) {
    // Adacıklar ve bulutlar yolun çevresine, yola değmeyecek şekilde serpilir
    let seed = 7 + pts.length; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    const cone = new THREE.ConeGeometry(1, 1, 7), rock = new THREE.IcosahedronGeometry(1, 1), trunk = new THREE.CylinderGeometry(0.2, 0.3, 1, 6);
    const g = this.level;
    for (let i = 0, n = 0; i < 160 && n < 24; i++) {
      const a = rnd() * 6.283, d = 30 + rnd() * 170, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 5 + rnd() * 10;
      if (pts.some(p => Math.hypot(p.x - x, p.z - z) < s + 16)) continue; n++;
      const sand = mesh(rock, mat(0xf0d9a4, { flatShading: true }), x, WATER, z, false); sand.scale.set(s * 1.15, 1.2, s * 1.05); g.add(sand);
      const land = mesh(rock, mat(n % 2 ? 0x7dbb5e : 0x93c566, { flatShading: true }), x, WATER + 0.4, z, false); land.scale.set(s * 0.85, 2 + rnd() * 2.5, s * 0.8); g.add(land);
      const k = 2 + rnd() * 5 | 0;
      for (let j = 0; j < k; j++) {
        const b = rnd() * 6.283, e = rnd() * s * 0.5, h = 3 + rnd() * 3, tx = x + Math.cos(b) * e, tz = z + Math.sin(b) * e, y = WATER + 2;
        const tr = mesh(trunk, mat(0x8a5a3c), tx, y + 0.7, tz, false); tr.scale.y = 2; g.add(tr);
        for (let m = 0; m < 2; m++) { const l = mesh(cone, mat(j % 2 ? 0x3f8f5a : 0x2f7d5b, { flatShading: true }), tx, y + 1.4 + h * (0.35 + m * 0.35), tz, false); l.scale.set(h * (0.36 - m * 0.1), h * 0.7, h * (0.36 - m * 0.1)); g.add(l); }
      }
    }
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffe8cc, emissiveIntensity: 0.35, flatShading: true });
      for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(rock, m); b.scale.set(6 + rnd() * 5, 3 + rnd() * 2, 5 + rnd() * 3); b.position.set(j * 6 - 9, rnd() * 2, rnd() * 5); c.add(b); }
      const a = rnd() * 6.283, d = 120 + rnd() * 120; c.position.set(cx + Math.cos(a) * d, 42 + rnd() * 30, cz + Math.sin(a) * d); g.add(c); this.clouds.push(c);
    }
  }
  geo(m, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.v, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }

  load(sim) {
    if (this.level) { this.scene.remove(this.level); this.level.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    const g = this.level = new THREE.Group(); this.scene.add(g);
    this.bits = []; this.puffs = []; this.sim = sim; this.snap = true; this.orbit.yaw = this.orbit.pitch = 0;
    const all = [];
    for (const r of sim.track.ribbons) {
      all.push(...r.pts);
      const m = ribbonMesh(r.pts), rail = r.kind === 'rail';
      g.add(mesh(this.geo(m, m.top), mat(rail ? C.wood2 : C.road, { side: THREE.DoubleSide })));
      g.add(mesh(this.geo(m, m.side), mat(rail ? 0x8f5a36 : C.side, { side: THREE.DoubleSide })));
      if (!rail) this.lines(g, r.pts);
      else for (let i = 1; i < r.pts.length - 1; i += 2) { const p = r.pts[i], b = box(p.w, 0.03, 0.07, 0x7a4a2b, p.x, p.y + 0.008, p.z, 0); b.rotation.y = p.yaw; g.add(b); }
      // ayaklar
      let acc = 99;
      r.pts.forEach((p, i) => {
        const q = r.pts[i - 1]; acc += q ? Math.hypot(p.x - q.x, p.z - q.z) : 0;
        if (acc < (rail ? 8 : 14)) return; acc = 0;
        const h = p.y - WATER, w = rail ? 0.3 : Math.min(p.w * 0.3, 2.4), o = mesh(new THREE.CylinderGeometry(w * 0.75, w, h + 3, 10), mat(C.pillar), p.x, p.y - 0.75 - (h + 3) / 2, p.z);
        g.add(o);
        const foam = new THREE.Mesh(new THREE.RingGeometry(w, w + 0.7, 20), new THREE.MeshBasicMaterial({ color: 0xeafffb, transparent: true, opacity: 0.6 })); foam.rotation.x = -Math.PI / 2; foam.position.set(p.x, WATER + 0.06, p.z); g.add(foam);
      });
    }
    for (const o of sim.track.objects) this.prop(g, o);
    this.makeZone(g, sim.track.zoneData);
    this.scenery(all);
    this.models = new Map();
    for (const it of sim.items) this.addItem(it);
  }
  lines(g, pts) {
    // Kenar çizgileri ve kesikli orta çizgi
    const strip = (off, w, from = 0, to = pts.length) => {
      const out = [];
      for (let i = from; i < to; i++) {
        const p = pts[i], o = off * (p.w / 2 - 0.32), b = p.bank * Math.PI / 180;
        out.push({ ...p, x: p.x - Math.cos(p.yaw) * Math.cos(b) * o, y: p.y - Math.sin(b) * o + 0.02, z: p.z + Math.sin(p.yaw) * Math.cos(b) * o, w });
      }
      if (out.length > 1) { const m = ribbonMesh(out, 0.01), k = mesh(this.geo(m, m.top), mat(C.edge, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0, 0, false); g.add(k); }
    };
    strip(-1, 0.16); strip(1, 0.16);
    for (let i = 0; i < pts.length - 3; i += 6) if (!pts[i].lot && !pts[i + 2].lot && pts[i].w > 5) strip(0, 0.14, i, i + 3);
  }
  prop(g, o) {
    const p = new THREE.Group(); p.position.set(o.x, o.y, o.z); p.rotation.y = o.yaw;
    if (o.kind === 'container') {
      const col = o.color ? C.teal : C.red;
      p.add(box(2.36, 2.46, 5.96, col, 0, 1.25, 0, 0.03));
      const ribs = new THREE.InstancedMesh(new THREE.BoxGeometry(2.46, 2.2, 0.16), mat(col), 14); const m = new THREE.Matrix4();
      for (let i = 0; i < 14; i++) ribs.setMatrixAt(i, m.makeTranslation(0, 1.25, -2.7 + i * 0.415)); ribs.castShadow = ribs.receiveShadow = true; p.add(ribs);
      for (const x of [-1.15, 1.15]) for (const z of [-2.92, 2.92]) p.add(box(0.18, 2.52, 0.18, C.dark, x, 1.26, z, 0));
    } else if (o.kind === 'block') {
      p.add(box(1.2, 1.2, 1.2, 0xb9b4ae, 0, 0.6, 0, 0.06)); for (const s of [0, Math.PI / 2]) { const q = box(1.22, 0.22, 1.22, 0xffc93c, 0, 0.85, 0, 0); q.rotation.y = s; p.add(q); }
    } else if (o.kind === 'arrow') { // yola boyanmış yön oku
      const s = new THREE.Shape([[0, 2.6], [1.3, 0.8], [0.45, 0.8], [0.45, -2.6], [-0.45, -2.6], [-0.45, 0.8], [-1.3, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)));
      const a = mesh(new THREE.ShapeGeometry(s), mat(0xffc93c, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }), 0, 0.03, 0, false); a.rotation.x = Math.PI / 2; p.add(a);
    } else if (o.kind === 'bump') {
      for (let i = 0; i < 10; i++) { const c = mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.68, 32), mat(i % 2 ? C.dark : 0xffc93c), -3.06 + i * 0.68, -0.43, 0); c.rotation.z = Math.PI / 2; p.add(c); }
    } else if (o.kind === 'seesaw') {
      const t = mesh(new THREE.CylinderGeometry(0.01, 1.3, o.h + 0.2, 4, 1), mat(C.pillar), 0, -0.1 - 0.35, 0); t.rotation.y = Math.PI / 4; p.add(t);
      const h = o.y - WATER; p.add(mesh(new THREE.CylinderGeometry(0.9, 1.2, h + 1, 10), mat(C.pillar), 0, -o.h - (h + 1) / 2 + 0.3, 0));
    } else if (o.kind === 'lift') {
      const h = o.y - WATER + o.dh + 1;
      for (const s of [-1, 1]) for (const z of [-1, 1]) p.add(box(0.4, h, 0.4, C.rail, s * (o.w / 2 + 0.3), o.dh + 1 - h / 2, z * o.len * 0.36, 0.04));
    } else return;
    g.add(p);
  }
  addItem(it) {
    let m;
    if (it.unit) {
      m = bake(unitModel(it.kind, this.lights)); it.unit.model = m;
      if (it.kind === 'tractor') { this.truck = m; this.wheels = new Map(); }
      for (const w of this.sim.wheels) if (w.unit === it.unit) { const s = new THREE.Group(); s.add(bake(wheelModel())); m.add(s); this.wheels.set(w, s); }
    } else if (it.size) m = it.kind === 'poster' || it.kind === 'brick' ? propModel(it) : bake(propModel(it));
    else if (it.cargo) m = bake(cargoModel(it.kind));
    else if (it.kind === 'cone') m = bake(coneModel());
    else if (it.kind === 'wheel') { m = new THREE.Group(); const w = wheelModel(); w.rotation.z = Math.PI / 2; m.add(w); }
    else {
      m = new THREE.Group(); const lift = it.kind === 'lift', th = lift ? 0.4 : 0.3;
      m.add(box(it.w, th, it.len, lift ? 0x5c6b8a : C.wood2, 0, -th / 2, 0, 0.03));
      if (lift) for (const s of [-1, 1]) for (let i = 0; i < 12; i++) m.add(box(0.3, 0.02, it.len / 12, i % 2 ? C.dark : 0xffc93c, s * (it.w / 2 - 0.2), 0.005, -it.len / 2 + (i + 0.5) * it.len / 12, 0));
      else { for (let i = 0; i < 15; i++) m.add(box(it.w - 0.1, 0.02, 0.06, C.wood, 0, 0.005, -it.len / 2 + (i + 0.5) * it.len / 15, 0)); for (const s of [-1, 1]) m.add(box(0.2, 0.04, it.len, C.red, s * (it.w / 2 - 0.1), 0.01, 0, 0)); }
    }
    this.level.add(m); this.models.set(it, m);
  }
  makeZone(g, z) {
    const W = 256, H = Math.round(256 * z.l / z.w);
    const tex = labelTexture((c) => {
      c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(0, 0, W, H); c.strokeStyle = '#fff'; c.lineWidth = 18; c.strokeRect(9, 9, W - 18, H - 18);
      c.fillStyle = '#fff'; c.textAlign = 'center';
      if (z.dir) { c.beginPath(); c.moveTo(W / 2, H * 0.2); c.lineTo(W * 0.8, H * 0.38); c.lineTo(W * 0.6, H * 0.38); c.lineTo(W * 0.6, H * 0.75); c.lineTo(W * 0.4, H * 0.75); c.lineTo(W * 0.4, H * 0.38); c.lineTo(W * 0.2, H * 0.38); c.fill(); }
      else { c.font = 'bold 190px sans-serif'; c.fillText('P', W / 2, H / 2 + 66); }
    }, W, H);
    const p = new THREE.Group(); p.position.set(z.x, z.y, z.z); p.rotation.y = z.yaw;
    this.zoneMat = new THREE.MeshBasicMaterial({ map: tex, color: C.green, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    const f = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.l), this.zoneMat); f.rotation.set(-Math.PI / 2, 0, Math.PI); f.position.y = 0.035; p.add(f);
    const grad = labelTexture((c, w, h) => { const k = c.createLinearGradient(0, 0, 0, h); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(1, 'rgba(255,255,255,.6)'); c.fillStyle = k; c.fillRect(0, 0, w, h); }, 4, 128);
    this.wallMat = new THREE.MeshBasicMaterial({ map: grad, color: C.green, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    for (const [w, x, zz, r] of [[z.w, 0, z.l / 2, 0], [z.w, 0, -z.l / 2, 0], [z.l, z.w / 2, 0, Math.PI / 2], [z.l, -z.w / 2, 0, Math.PI / 2]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, 1.4), this.wallMat); q.position.set(x, 0.72, zz); q.rotation.y = r; p.add(q); }
    const pin = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 4), new THREE.MeshStandardMaterial({ color: C.green, emissive: C.green, emissiveIntensity: 0.4 })); pin.rotation.x = Math.PI; p.add(pin); this.pin = pin;
    g.add(p);
  }
  burst(p, color, n = 10, up = 4) {
    for (let i = 0; i < n; i++) {
      const s = 0.1 + Math.random() * 0.25, m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mat(color)); m.position.set(p.x, p.y, p.z); this.level.add(m);
      this.bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, up * (0.5 + Math.random()), (Math.random() - 0.5) * 6), t: 1 + Math.random() });
    }
  }
  render(alpha, dt, menu) {
    const s = this.sim; this.t += dt; this.seaU.t.value = this.t;
    for (const it of s.items) if (!this.models.has(it)) this.addItem(it);
    for (const [it, m] of this.models) { m.position.set(it.p0.x, it.p0.y, it.p0.z).lerp(new THREE.Vector3().copy(it.p1), alpha); m.quaternion.copy(it.q0).slerp(new THREE.Quaternion().copy(it.q1), alpha); }
    for (const [w, o] of this.wheels) { o.visible = !w.lost; o.position.set(w.x, CFG.mountY - Math.max(w.len, 0.3), w.z); o.rotation.y = w.steer; o.children[0].rotation.x = w.spin; }
    this.lights.brake.emissiveIntensity = s.braking ? 2.2 : 0.15; this.lights.rev.emissiveIntensity = s.reversing ? 1.5 : 0;
    this.truck.userData.bumper.visible = !s.bumperOff;
    this.smoke(dt, menu);
    const ok = s.inZone && !s.wrongWay, col = s.wrongWay ? 0xff7a2f : ok ? 0x8cff9f : C.green;
    this.zoneMat.color.set(col); this.wallMat.color.set(col); this.wallMat.opacity = 0.65 + 0.3 * Math.sin(this.t * 3);
    this.pin.position.y = 5.2 + Math.sin(this.t * 2.5) * 0.35; this.pin.rotation.y = this.t * 1.5; this.pin.visible = s.inside < 2;
    for (const c of this.clouds) c.position.x += dt * 0.6;
    this.bits = this.bits.filter(b => { b.t -= dt; b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(Math.min(1, Math.max(0.01, b.t))); if (b.t > 0) return true; this.level.remove(b.m); b.m.geometry.dispose(); return false; });
    this.camera(dt, menu);
    const p = this.truck.position;
    this.sun.target.position.copy(p); this.sun.position.set(p.x + 34, p.y + 52, p.z - 26);
    this.sky.position.copy(this.cam.position); this.sea.position.x = p.x; this.sea.position.z = p.z;
    this.r.render(this.scene, this.cam);
  }
  // Kameranın baktığı nokta: çekici ile dorsenin arası
  mid(back) {
    const a = this.truck, b = this.sim.units[1].model, f = new THREE.Vector3(0, 0, -1), q = new THREE.Vector3(0, 0.0, -1.1).applyQuaternion(a.quaternion);
    return q.add(f.applyQuaternion(b.quaternion).multiplyScalar(back - 1.1));
  }
  // Egzoz dumanı; hasar arttıkça motordan koyu duman çıkar
  smoke(dt, menu) {
    const s = this.sim, hurt = s.damage > 0.5; this.puffT -= dt;
    if (this.puffT <= 0 && !menu && (hurt || s.engineLoad > 0.3)) {
      this.puffT = hurt ? 0.07 : 0.12;
      const side = Math.random() < 0.5 ? -1 : 1, p = (hurt ? new THREE.Vector3(side * 0.5, 1.2, 3.2) : new THREE.Vector3(side * 1.05, 3.0, 0.72)).applyQuaternion(this.truck.quaternion).add(this.truck.position);
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: hurt ? 0x3a3740 : 0x8d8790, transparent: true, depthWrite: false })); m.position.copy(p); this.level.add(m); this.puffs.push({ m, t: 0, k: hurt ? 1.5 : 0.7 });
    }
    this.puffs = this.puffs.filter(p => { p.t += dt; const a = p.t / (1.1 * p.k); p.m.position.y += dt * 1.8; p.m.scale.setScalar((0.1 + a * 0.55) * p.k); p.m.material.opacity = 0.4 * (1 - a); if (a < 1) return true; this.level.remove(p.m); p.m.material.dispose(); return false; });
  }
  camera(dt, menu) {
    // Menüde kamyon, soldaki panelin yanında kalan boşluğa ortalanır
    const W = innerWidth, H = innerHeight, side = menu && W > 800 ? 250 : 0;
    if (side) this.cam.setViewOffset(W, H, -side, 0, W, H); else if (this.cam.view?.enabled) this.cam.clearViewOffset();
    const t = this.truck, f = new THREE.Vector3(0, 0, 1).applyQuaternion(t.quaternion), o = this.orbit;
    const yaw = Math.abs(f.y) > 0.9 ? this.camYaw : Math.atan2(f.x, f.z);
    let d = yaw - this.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.camYaw += this.snap ? d : d * (1 - Math.exp(-dt * 3));
    const want = new THREE.Vector3(), long = this.sim.rig === 'cift', back = long ? 7 : 3.4, look = t.position.clone().addScaledVector(this.mid(back), 1);
    this.truck.userData.cab.visible = true; let k = 7, up = 0;
    if (menu) { const a = this.t * 0.12 + 2.4; want.set(Math.sin(a) * 15, 6, Math.cos(a) * 15).add(look); look.y += 0.5; }
    else if (this.mode === 2) {
      this.truck.userData.cab.visible = false;
      want.set(0, 2.25, 2.9).applyQuaternion(t.quaternion).add(t.position);
      look.copy(new THREE.Vector3(Math.sin(-o.yaw) * 12, 1.0 - o.pitch * 8, 2.9 + Math.cos(o.yaw) * 12).applyQuaternion(t.quaternion).add(t.position)); k = 999;
    } else if (this.mode === 1) {
      const a = this.camYaw + o.yaw; up = a; want.set(-Math.sin(a) * 0.5, (long ? 40 : 33) * o.zoom, -Math.cos(a) * 0.5).add(look);
      look.x += Math.sin(a) * 2; look.z += Math.cos(a) * 2; want.x += Math.sin(a) * 2; want.z += Math.cos(a) * 2;
    } else {
      const a = this.camYaw + o.yaw, e = 0.46 + o.pitch, r = (long ? 23 : 18.5) * o.zoom * (this.cam.aspect < 1 ? 1.25 : 1);
      want.set(-Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r + 1.2, -Math.cos(a) * Math.cos(e) * r).add(look);
      look.x += Math.sin(a) * 4; look.z += Math.cos(a) * 4; look.y += 1.2;
    }
    want.y = Math.max(want.y, WATER + 2);
    const e = this.snap || k > 100 ? 1 : 1 - Math.exp(-dt * k);
    this.pos.lerp(want, e); this.look.lerp(look, this.snap || k > 100 ? 1 : 1 - Math.exp(-dt * 12)); this.snap = false;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const h = this.shake * this.shake * 0.5;
    this.cam.position.copy(this.pos).add(new THREE.Vector3((Math.random() - 0.5) * h, (Math.random() - 0.5) * h, (Math.random() - 0.5) * h));
    this.cam.up.set(0, 1, 0);
    if (this.mode === 2 && !menu) this.cam.up.applyQuaternion(t.quaternion); else if (this.mode === 1 && !menu) this.cam.up.set(Math.sin(up), 0, Math.cos(up));
    this.cam.lookAt(this.look);
  }
}
