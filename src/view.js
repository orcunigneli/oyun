// Görüntü: sahne, TIR modeli, yol, deniz ve kamera.
import * as THREE from '../lib/three.min.js';
import { ribbonMesh, SOLID } from './track.js';
import { CFG, UNITS, CARGO_TYPES, WATER, TRAIN, HAMMER } from './sim.js';

const C = {
  road: 0x4b4a5e, edge: 0xfff3dc, side: 0xd9714e, pillar: 0xe9d3ae, rail: 0xe8a33d,
  cab: 0xffb928, cabDark: 0xe8952a, dark: 0x2c2b3a, glass: 0x9fdcea, wood: 0xb9784a, wood2: 0xd39a63,
  metal: 0xcfd3da, red: 0xe5483d, green: 0x35c46a, teal: 0x2a9d9a, white: 0xfffaf0,
};
// Garajdaki boyalar: kabin, kabin koyu parça, dorse
export const PAINTS = [
  { name: 'Sarı', need: 0, cab: C.cab, trim: C.cabDark, bed: C.teal }, { name: 'Kırmızı', need: 6, cab: 0xd93a32, trim: 0x9e2420, bed: 0x2c3e66 },
  { name: 'Lacivert', need: 12, cab: 0x2b4c9b, trim: 0x1d3269, bed: 0xe8952a }, { name: 'Yeşil', need: 18, cab: 0x3f8f5a, trim: 0x2a6340, bed: 0xe5d3a5 },
  { name: 'Pembe', need: 26, cab: 0xe86a9a, trim: 0xb0406c, bed: 0x6a4fa0 }, { name: 'Gece siyahı', need: 34, cab: 0x24232e, trim: 0x111118, bed: 0xb8322c },
  { name: 'Altın', need: 44, cab: 0xd9a520, trim: 0x8f6a10, bed: 0x24232e, metal: 0.65 },
];
// Bölümlerin havası: gökyüzü (ufuk, orta, tepe), sis, ışıklar, deniz, yol kenarı
const THEMES = {
  gun: { sky: [0xfadbb2, 0x9ed6db, 0x3899c2], fog: 0xf6dcb6, far: 330, hemi: [0xcfeeff, 0xc98d62, 1.5], sun: [0xffe2b0, 3.0], sea: 0x1f94a3, road: 0x4b4a5e, side: 0xd9714e, lot: 0x6c6a76 },
  aksam: { sky: [0xff9a5c, 0xd9607a, 0x4a3b7c], fog: 0xe88a6a, far: 300, hemi: [0xe8d0ea, 0x7a5a80, 1.5], sun: [0xffc49a, 2.9], sea: 0x3477b8, road: 0x484a66, side: 0xb8483f, lot: 0x6d5f70 },
  gece: { sky: [0x2b3868, 0x1c2754, 0x0d1230], fog: 0x26346a, far: 240, hemi: [0xa9bcff, 0x5a5478, 1.5], sun: [0xb9ccff, 1.7], sea: 0x1c4a70, road: 0x4b4b62, side: 0x9a5c6c, lot: 0x64647a, night: true },
  sis: { sky: [0xd8e2e0, 0xb9cdd2, 0x8fb0bd], fog: 0xd2dedd, far: 170, hemi: [0xe6f4f5, 0x8f9c96, 1.7], sun: [0xfff6e6, 1.7], sea: 0x4f8f96, road: 0x4e525e, side: 0x5f8f86, lot: 0x72757c },
  kar: { sky: [0xeaf3f7, 0xb9d9e8, 0x6fa6cc], fog: 0xe2eef3, far: 260, hemi: [0xeaf6ff, 0xa9b8c8, 1.8], sun: [0xfff4e2, 2.4], sea: 0x3f8fae, road: 0x565a6c, side: 0x7f93b0, lot: 0x8d95a5, snow: true },
  sonbahar: { sky: [0xf6cb8e, 0xf0b878, 0x7aa6b8], fog: 0xf7cd90, far: 290, hemi: [0xfff0cc, 0xb0683a, 1.4], sun: [0xffdda6, 3.1], sea: 0x2490a4, road: 0x4c4b5a, side: 0xc7852f, lot: 0x766a66 },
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
function unitModel(name, lights, P = PAINTS[0]) {
  const g = new THREE.Group(), u = UNITS[name];
  if (name === 'trailer') {
    for (const s of [-1, 1]) {
      g.add(box(0.14, 0.32, 5.6, C.dark, s * 0.45, 0.49, -4.95, 0.02), box(0.16, 0.1, 2.7, C.dark, s * 0.45, 0.61, -0.85, 0.02));
      g.add(box(0.12, 0.75, 0.12, C.metal, s * 0.75, 0.2, -2.35, 0.02), box(0.34, 0.06, 0.34, C.metal, s * 0.75, -0.18, -2.35, 0.02));
      g.add(box(0.06, 0.34, 1.7, C.white, s * 1.12, 0.32, -3.5, 0.03), box(0.42, 0.05, 3.4, C.dark, s * 1.02, 0.63, -6.1, 0.02));
    }
    g.add(box(0.7, 0.5, 0.9, C.metal, 0.05, 0.1, -3.3, 0.06)); bedModel(g, u.bed, P.bed, true); tailLights(g, u.bed.z0 - 0.02, 0.42, lights);
    return g;
  }
  if (name === 'romork') {
    for (const s of [-1, 1]) { const a = box(0.12, 0.12, 2.1, C.dark, s * 0.32, 0.12, -1.05, 0.02); a.rotation.y = -s * 0.3; g.add(a); g.add(box(0.14, 0.26, 5.2, C.dark, s * 0.45, 0.36, -4.7, 0.02), box(0.42, 0.05, 2.3, C.dark, s * 1.02, 0.46, -4.75, 0.02)); }
    g.add(cyl(0.14, 0.12, C.metal, 0, 0.12, 0, 16)); bedModel(g, u.bed, P.trim === C.cabDark ? C.cabDark : P.bed, false); tailLights(g, u.bed.z0 - 0.02, 0.22, lights);
    return g;
  }
  // çekici
  const po = P.metal ? { metalness: P.metal, roughness: 0.3 } : undefined; const cab = new THREE.Group(), glass = { roughness: 0.12, metalness: 0.2 }; g.add(cab);
  for (const s of [-1, 1]) g.add(box(0.16, 0.28, 5.0, C.dark, s * 0.42, 0.14, 0.3, 0.02));
  g.add(box(1.5, 0.1, 0.95, C.metal, 0, 0.42, -1.1, 0.04), cyl(0.42, 0.08, C.dark, 0, 0.49, -1.1, 24));
  cab.add(box(2.4, 1.2, 2.3, P.cab, 0, 0.92, 2.05, 0.14, po), box(2.36, 1.15, 2.14, P.cab, 0, 2.0, 1.95, 0.2, po));
  cab.add(box(2.42, 0.16, 2.34, C.white, 0, 1.3, 2.05, 0.05));
  cab.add(box(2.1, 0.55, 1.5, P.cab, 0, 2.72, 1.6, 0.24, po), box(1.7, 0.3, 0.06, C.white, 0, 2.72, 2.36, 0.03));
  cab.add(box(2.04, 0.78, 0.1, C.glass, 0, 2.02, 3.0, 0.05, glass), box(2.2, 0.12, 0.34, P.trim, 0, 2.5, 3.08, 0.05));
  for (const x of [-0.5, 0.35]) { const w = box(0.03, 0.55, 0.03, C.dark, x, 1.86, 3.07, 0); w.rotation.z = 0.7; cab.add(w); }
  for (const s of [-1, 1]) {
    cab.add(box(0.06, 0.62, 0.95, C.glass, s * 1.17, 2.02, 2.25, 0.03, glass), box(0.04, 0.05, 0.24, C.dark, s * 1.215, 1.5, 1.6, 0));
    cab.add(box(0.1, 0.62, 0.26, C.dark, s * 1.46, 2.0, 3.0, 0.04), box(0.34, 0.05, 0.05, C.dark, s * 1.3, 2.26, 2.98, 0));
    cab.add(box(0.5, 0.26, 0.08, C.white, s * 0.86, 0.6, 3.19, 0.04, { emissive: 0xfff0c0, emissiveIntensity: 0.8 }), box(0.14, 0.22, 0.07, 0xff8a1f, s * 1.14, 0.6, 3.17, 0.02));
    cab.add(box(0.4, 0.16, 1.35, P.trim, s * 1.04, 0.52, 2.0, 0.05), box(0.36, 0.08, 0.5, C.dark, s * 1.1, 0.05, 1.05, 0.02));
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
// Sürücü kabininin içi: yalnızca kabin kamerasında görünür. Sürücü solda oturur (sol = +X).
export const EYE = [0.32, 2.2, 1.5];
const DIAL = 2.2; // ibrenin orta noktadan iki yana açısı (radyan)
let dials;
function dialTexture(max, step, unit) {
  return labelTexture((c, w) => {
    const m = w / 2; c.fillStyle = '#16151d'; c.beginPath(); c.arc(m, m, m - 4, 0, 7); c.fill(); c.strokeStyle = '#8f8d9c'; c.lineWidth = 6; c.stroke();
    c.fillStyle = c.strokeStyle = '#fff6e4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 30px "Trebuchet MS", sans-serif';
    for (let v = 0; v <= max; v += step / 2) { const a = -DIAL + v / max * DIAL * 2, x = Math.sin(a), y = -Math.cos(a), big = v % step === 0; c.lineWidth = big ? 6 : 3; c.beginPath(); c.moveTo(m + x * (m - 12), m + y * (m - 12)); c.lineTo(m + x * (m - (big ? 30 : 22)), m + y * (m - (big ? 30 : 22))); c.stroke(); if (big) c.fillText(v, m + x * (m - 50), m + y * (m - 50)); }
    c.font = '19px "Trebuchet MS", sans-serif'; c.fillText(unit, m, m - 38);
  });
}
function interiorModel(P, glass) {
  const g = new THREE.Group(), still = new THREE.Group(), ink = 0x2b2a35, soft = 0x3d3b49, trim = 0xb08a5e; g.add(still);
  const put = (...a) => { const m = box(...a); m.castShadow = m.receiveShadow = false; still.add(m); return m; };
  put(2.5, 0.5, 0.75, ink, 0, 1.2, 2.88, 0.1); put(2.5, 0.05, 0.05, trim, 0, 1.3, 2.5, 0.02);
  put(0.68, 0.34, 0.3, soft, EYE[0], 1.45, 2.76, 0.08); // gösterge kutusu
  put(0.62, 0.42, 0.3, soft, -0.42, 1.28, 2.6, 0.06); for (let i = 0; i < 3; i++) put(0.12, 0.05, 0.03, [C.red, C.cab, C.teal][i], -0.6 + i * 0.18, 1.42, 2.44, 0.01); put(0.5, 0.14, 0.02, 0x16151d, -0.42, 1.26, 2.445, 0.01);
  put(2.6, 0.34, 0.4, ink, 0, 2.94, 3.05, 0.06); for (const x of [-0.5, 0.5]) put(0.9, 0.16, 0.03, soft, x, 2.72, 2.95, 0.02);
  for (const s of [-1, 1]) {
    const a = put(0.08, 1.5, 0.11, ink, s > 0 ? 0.99 : -0.9, 2.12, 3.2, 0.03); a.rotation.x = -0.06;
    put(0.1, 0.62, 2.4, P.cab, s * 1.2, 1.2, 2.0, 0.03); put(0.14, 0.07, 2.4, ink, s * 1.18, 1.53, 2.0, 0.02); put(0.1, 0.12, 2.4, ink, s * 1.2, 2.86, 2.0, 0.02); put(0.1, 1.5, 0.14, ink, s * 1.2, 2.2, 0.95, 0.02);
    const x = s > 0 ? 1.3 : -1.45, z = s > 0 ? 3.12 : 3.4, k = s > 0 ? 0.88 : 1, y = 2.16; // dikiz aynası
    put(0.5 * k, 0.8 * k, 0.07, C.dark, x, y, z + 0.05, 0.05); put(0.24, 0.04, 0.04, C.dark, x - s * 0.3, y + 0.3, z + 0.08, 0); put(0.24, 0.04, 0.04, C.dark, x - s * 0.3, y - 0.3, z + 0.08, 0);
    const q = new THREE.PlaneGeometry(0.44 * k, 0.74 * k), uv = q.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); // ayna görüntüsü ters
    const m = new THREE.Mesh(q, glass[s > 0 ? 0 : 1]); m.rotation.y = Math.PI; m.position.set(x, y, z); g.add(m);
  }
  bake(still); for (const m of still.children) m.receiveShadow = false;
  const panel = new THREE.Group(); panel.position.set(EYE[0], 1.52, 2.6); panel.rotation.set(-0.5, Math.PI, 0, 'YXZ'); g.add(panel); const pins = [];
  dials ??= [dialTexture(100, 20, 'km/sa'), dialTexture(24, 6, 'devir')];
  for (const [x, tex] of [[-0.155, dials[0]], [0.155, dials[1]]]) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.14, 40), new THREE.MeshBasicMaterial({ map: tex })); d.position.set(x, 0, 0.012); panel.add(d);
    const n = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.11, 0.004), new THREE.MeshBasicMaterial({ color: 0xff5a3c })), c = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), b.material); b.position.y = 0.045; c.position.z = 0.004; n.add(b, c); n.position.set(x, 0, 0.022); panel.add(n); pins.push(n);
  }
  const tilt = new THREE.Group(), wheel = new THREE.Group(); tilt.position.set(EYE[0], 1.32, 2.3); tilt.rotation.x = 0.62; tilt.add(wheel); g.add(tilt);
  const w = (m) => { m.castShadow = m.receiveShadow = false; wheel.add(m); return m; };
  w(mesh(new THREE.TorusGeometry(0.29, 0.024, 10, 48), mat(0x1d1c25))); w(cyl(0.085, 0.05, soft, 0, 0, 0, 24)).rotation.x = Math.PI / 2; w(cyl(0.04, 0.056, C.cab, 0, 0, 0, 20)).rotation.x = Math.PI / 2;
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) { const k = w(box(0.045, 0.22, 0.02, soft, -Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0, 0)); k.rotation.z = a; } bake(wheel); for (const m of wheel.children) m.receiveShadow = false;
  const charm = new THREE.Group(); charm.position.set(-0.3, 2.66, 2.98); g.add(charm); // nazar boncuğu
  const cord = box(0.008, 0.2, 0.008, C.white, 0, -0.1, 0, 0); charm.add(cord); [[0.05, 0x1f4fc4], [0.034, 0xffffff], [0.022, 0x6fc3ee], [0.011, 0x14131a]].forEach(([r, c], i) => { const e = new THREE.Mesh(new THREE.CircleGeometry(r, 24), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); e.rotation.y = Math.PI; e.position.set(0, -0.24, -0.006 - i * 0.002); charm.add(e); });
  g.userData = { wheel, pins, charm }; g.visible = false; return g;
}
function bumperModel() {
  const g = new THREE.Group(); g.add(box(2.5, 0.36, 0.3, C.metal, 0, 0, 0, 0.08), box(0.62, 0.17, 0.03, C.white, 0, 0, 0.16, 0));
  for (const s of [-1, 1]) g.add(box(0.3, 0.14, 0.04, 0xfff3c4, s * 0.8, 0, 0.15, 0.02)); return g;
}
// Cam taşıma arabası: mavi demir iskelet, ahşap takozlar, iki yana yaslanmış cam plakalar
const PANE = { transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.25, depthWrite: false };
function glassCart(glass) {
  const g = new THREE.Group(), blue = 0x1f5fc4;
  for (const z of [-0.44, 0.44]) g.add(box(2.24, 0.1, 0.1, blue, 0, -0.76, z, 0));
  for (const x of [-1.05, -0.35, 0.35, 1.05]) g.add(box(0.09, 0.09, 0.95, blue, x, -0.76, 0, 0));
  for (const x of [-0.7, 0, 0.7]) g.add(box(0.12, 0.07, 0.9, C.wood2, x, -0.69, 0, 0));
  for (const x of [-0.95, 0.95]) for (const s of [-1, 1]) {
    const u = box(0.08, 1.75, 0.08, blue, x, 0.1, s * 0.13, 0); u.rotation.x = -s * 0.12; g.add(u);
    const w = cyl(0.13, 0.07, C.red, x, -0.92, s * 0.44, 14); w.rotation.z = Math.PI / 2; g.add(w, box(0.12, 0.08, 0.12, C.metal, x, -0.8, s * 0.44, 0));
  }
  g.add(box(2, 0.08, 0.08, blue, 0, 0.93, 0, 0));
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { // camlar ve koyu yeşil kenarları
    const q = new THREE.Group(), w = 2.1 - i * 0.16, h = 1.55 - i * 0.2; q.position.set((i - 1) * 0.05, -0.64 + h / 2, s * (0.24 + i * 0.075)); q.rotation.x = -s * 0.12;
    const pane = box(w, h, 0.025, 0xa5e6d6, 0, 0, 0, 0, PANE); pane.castShadow = i === 0; q.add(pane);
    q.add(box(w, 0.035, 0.035, 0x1f7f66, 0, h / 2, 0, 0)); for (const x of [-1, 1]) q.add(box(0.035, h, 0.035, 0x1f7f66, x * w / 2, 0, 0, 0)); glass.add(q);
  }
  return g;
}
let BRICK;
function propModel(it) {
  const g = new THREE.Group(), [w, h, d] = it.size;
  if (it.kind === 'brick') { BRICK ??= new THREE.RoundedBoxGeometry(w - 0.03, h - 0.03, d, 1, 0.04); g.add(mesh(BRICK, mat(it.alt ? 0xb5473a : 0xc9604c))); }
  else if (it.kind === 'plank') { g.add(box(w - 0.02, h, d, it.alt ? C.white : C.red, 0, 0, 0, 0.05)); g.add(box(w * 0.3, h + 0.01, d + 0.01, it.alt ? C.red : C.white, 0, 0, 0, 0)); }
  else if (it.kind === 'bumper') g.add(bumperModel());
  else if (it.kind === 'cam') { const panes = new THREE.Group(), cart = glassCart(panes), all = new THREE.Group();
    for (const q of panes.children) { q.updateMatrix(); for (const m of q.children) { m.updateMatrix(); m.applyMatrix4(q.matrix); } } all.add(...panes.children.flatMap(q => [...q.children])); g.add(bake(cart), bake(all)); g.userData.panes = all; }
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
  constructor(canvas, light = false) {
    // Telefonda daha hafif çizim; kare hızı düşerse çözünürlük kendiliğinden iner (tune)
    this.low = matchMedia('(pointer: coarse)').matches; this.light = light; this.odd = 1; this.scale = 1; this.slow = 0; this.frames = 0;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.low || devicePixelRatio < 2, stencil: true, powerPreference: 'high-performance' });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.12;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xf6dcb6, 90, 330);
    this.cam = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
    this.hemi = new THREE.HemisphereLight(0xcfeeff, 0xc98d62, 1.5); this.scene.add(this.hemi);
    this.beam = new THREE.SpotLight(0xfff0cc, 0, 60, 0.5, 0.6, 1.2); this.scene.add(this.beam, this.beam.target);
    this.sun = new THREE.DirectionalLight(0xffe2b0, 3.0); this.sun.castShadow = !light;
    this.sun.shadow.mapSize.setScalar(this.low ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 150 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.makeWorld();
    // Dikiz aynaları: [sol, sağ] küçük görüntüler, arkaya bakan iki kameradan çizilir
    this.mir = [1, -1].map(s => ({ s, cam: new THREE.PerspectiveCamera(50, 0.6, 0.1, 900), rt: new THREE.WebGLRenderTarget(this.low ? 180 : 330, this.low ? 300 : 550, { type: THREE.HalfFloatType, stencilBuffer: true, samples: this.low ? 0 : 4 }) }));
    this.mirM = this.mir.map(m => new THREE.MeshBasicMaterial({ map: m.rt.texture })); this.turn = 0; this.rpm = 6;
    this.lights = { brake: new THREE.MeshStandardMaterial({ color: C.red, emissive: 0xff1500 }), rev: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff }) };
    this.puffs = []; this.puffT = 0; this.puffGeo = new THREE.IcosahedronGeometry(1, 1);
    this.level = null; this.mode = 0; this.orbit = { yaw: 0, pitch: 0, zoom: 1 }; this.camYaw = 0;
    this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.shake = 0; this.t = 0;
    this.bits = []; this.snap = true;
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.r.setPixelRatio(Math.min(devicePixelRatio, this.light ? 1 : this.low ? 1.35 : 2) * this.scale); this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  // Son 80 karenin ortalaması 45 kare/sn altındaysa çözünürlüğü bir kademe düşür, en sonda gölgeyi kapat
  pace(ms) {
    if (ms > 2000) return; this.slow += Math.min(ms, 400); if (++this.frames < 80 && this.slow < 3500) return; const avg = this.slow / this.frames; this.slow = this.frames = 0;
    if (avg < 22) return;
    if (this.scale > 0.62) { this.scale = Math.max(0.6, this.scale * (avg > 50 ? 0.7 : 0.85)); this.resize(); } else if (avg > 27) this.noShadow = true; // ışığı kapatmak bütün boyaları yeniden derletir ve telefonu dondurur; gölgeyi saydam yapmak yeterli
  }
  // Kıpırdamayan parçaları bölge bölge ve renk renk birleştirir: ekran kartına giden çizim sayısı çok azalır
  flatten(g, skip) {
    const by = new Map(), gone = []; g.updateMatrixWorld(true);
    const walk = o => {
      if (skip.has(o)) return; for (const c of o.children) walk(c);
      const m = o.material; if (!o.isMesh || o.isInstancedMesh || m.map || m.transparent || m.stencilWrite || o.renderOrder || o.geometry.attributes.color) return;
      o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld), k = [m.uuid, o.castShadow, Math.round(c.x / 70), Math.round(c.z / 70)].join(); if (!by.has(k)) by.set(k, []); by.get(k).push(o);
    };
    walk(g);
    for (const list of by.values()) {
      if (list.length < 2) continue; let n = 0; const parts = list.map(o => { const q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); q.applyMatrix4(o.matrixWorld); n += q.attributes.position.count; return q; }), geo = new THREE.BufferGeometry();
      for (const name of ['position', 'normal']) { const a = new Float32Array(n * 3); let i = 0; for (const q of parts) { a.set(q.attributes[name].array, i); i += q.attributes[name].array.length; } geo.setAttribute(name, new THREE.BufferAttribute(a, 3)); }
      parts.forEach(q => q.dispose()); g.add(mesh(geo, list[0].material, 0, 0, 0, list[0].castShadow)); gone.push(...list);
    }
    for (const o of gone) { o.removeFromParent(); }
  }
  makeWorld() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: (this.skyU = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() }, lin: { value: 0 } }),
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 p; uniform vec3 a, b, c; uniform float lin; void main(){ float h = max(p.y, 0.);
        vec3 k = mix(a, b, smoothstep(0., .22, h)); k = mix(k, c, smoothstep(.18, .8, h)); gl_FragColor = vec4(mix(k, pow(k, vec3(2.2)), lin), 1.); }`,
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
    this.seaM = sea; this.sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), sea);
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
      const sand = mesh(rock, mat(this.T.snow ? 0xcfe0ea : 0xf0d9a4, { flatShading: true }), x, WATER, z, false); sand.scale.set(s * 1.15, 1.2, s * 1.05); g.add(sand);
      const land = mesh(rock, mat(this.T.snow ? 0xf6fbff : n % 2 ? 0x7dbb5e : 0x93c566, { flatShading: true }), x, WATER + 0.4, z, false); land.scale.set(s * 0.85, 2 + rnd() * 2.5, s * 0.8); g.add(land);
      const k = 2 + rnd() * 5 | 0;
      for (let j = 0; j < k; j++) {
        const b = rnd() * 6.283, e = rnd() * s * 0.5, h = 3 + rnd() * 3, tx = x + Math.cos(b) * e, tz = z + Math.sin(b) * e, y = WATER + 2;
        const tr = mesh(trunk, mat(0x8a5a3c), tx, y + 0.7, tz, false); tr.scale.y = 2; g.add(tr);
        for (let m = 0; m < 2; m++) { const l = mesh(cone, mat(this.T.snow && m ? 0xf2f8fc : j % 2 ? 0x3f8f5a : 0x2f7d5b, { flatShading: true }), tx, y + 1.4 + h * (0.35 + m * 0.35), tz, false); l.scale.set(h * (0.36 - m * 0.1), h * 0.7, h * (0.36 - m * 0.1)); g.add(l); }
      }
    }
    this.clouds = [];
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffe8cc, emissiveIntensity: 0.35, flatShading: true });
      for (let j = 0; j < 4; j++) { const b = new THREE.Mesh(rock, m); b.scale.set(6 + rnd() * 5, 3 + rnd() * 2, 5 + rnd() * 3); b.position.set(j * 6 - 9, rnd() * 2, rnd() * 5); c.add(b); }
      const a = rnd() * 6.283, d = 120 + rnd() * 120; c.position.set(cx + Math.cos(a) * d, 42 + rnd() * 30, cz + Math.sin(a) * d); g.add(c); this.clouds.push(c);
    }
  }
  theme(name) {
    const T = this.T = THEMES[name] || THEMES.gun, col = (u, h) => u.value.setHex(h, THREE.LinearSRGBColorSpace);
    col(this.skyU.a, T.sky[0]); col(this.skyU.b, T.sky[1]); col(this.skyU.c, T.sky[2]);
    this.scene.fog.color.set(T.fog); this.scene.fog.far = T.far; this.scene.fog.near = T.far * 0.27;
    this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]); this.hemi.intensity = T.hemi[2]; this.sun.color.set(T.sun[0]); this.sun.intensity = T.sun[1];
    this.seaM.color.set(T.sea); this.beam.intensity = T.night ? 420 : 0;
  }
  // Sokak lambaları: yerlerini yol kurucu seçer, hepsi tek parça çizilir
  lamps(g, list) {
    const poles = new THREE.Group(), on = this.T.night ? { emissive: 0xffd98a, emissiveIntensity: 2.4 } : {};
    for (const p of list) {
      const s = -p.s, l = new THREE.Group(); // s: yola doğru
      const parts = [box(0.16, 5.6, 0.16, C.dark, 0, 2.2, 0, 0), box(1.5, 0.16, 0.16, C.dark, s * 0.75, -0.4, 0, 0), box(2.4, 0.12, 0.12, C.dark, s * 1.2, 4.95, 0, 0), box(0.6, 0.12, 0.3, 0xffe7b0, s * 2.2, 4.86, 0, 0, on)];
      l.position.set(p.x, p.y, p.z); l.rotation.y = p.yaw; l.updateMatrix(); for (const o of parts) { o.updateMatrix(); o.applyMatrix4(l.matrix); o.castShadow = false; poles.add(o); }
      if (this.T.night) { this.pool ??= new THREE.MeshBasicMaterial({ map: labelTexture((c, w, h) => { const z = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); z.addColorStop(0, 'rgba(255,214,140,.5)'); z.addColorStop(1, 'rgba(255,214,140,0)'); c.fillStyle = z; c.fillRect(0, 0, w, h); }, 64, 64), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 });
        const e = -p.s * (p.w / 2 + 1.3), d = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(8, p.w), 9), this.pool); d.rotation.set(-Math.PI / 2, p.yaw, 0, 'YXZ'); d.position.set(p.x + Math.cos(p.yaw) * e, p.y + 0.05, p.z - Math.sin(p.yaw) * e); g.add(d); }
    }
    g.add(bake(poles));
  }
  geo(m, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.v, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }

  load(sim) {
    if (this.level) { this.scene.remove(this.level); const keep = new Set([this.pool, ...this.mirM].map(m => m?.map).concat(dials || [])); this.level.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); const t = o.material?.map; if (t && !keep.has(t)) t.dispose(); }); }
    const g = this.level = new THREE.Group(); this.scene.add(g); this.theme(sim.level.theme);
    this.bits = []; this.puffs = []; this.sim = sim; this.snap = true; this.orbit.yaw = this.orbit.pitch = 0;
    const all = sim.track.ribbons.flatMap(r => r.pts);
    for (const r of sim.track.ribbons) {
      const m = ribbonMesh(r.pts), rail = r.kind === 'rail';
      g.add(mesh(this.geo(m, m.top), mat(rail ? C.wood2 : r.kind === 'lot' ? this.T.lot : r.ice ? 0x9fdcf2 : this.T.road, r.ice ? { side: THREE.DoubleSide, roughness: 0.08, metalness: 0.25 } : { side: THREE.DoubleSide })));
      g.add(mesh(this.geo(m, m.side), mat(rail ? 0x8f5a36 : this.T.side, { side: THREE.DoubleSide })));
      if (!rail) this.lines(g, r.pts);
      else for (let i = 1; i < r.pts.length - 1; i += 2) { const p = r.pts[i], b = box(p.w, 0.03, 0.07, 0x7a4a2b, p.x, p.y + 0.008, p.z, 0); b.rotation.y = p.yaw; g.add(b); }
      // ayaklar
      let acc = 99;
      r.pts.forEach((p, i) => {
        const q = r.pts[i - 1]; acc += q ? Math.hypot(p.x - q.x, p.z - q.z) : 0;
        if (acc < (rail ? 8 : 14)) return; acc = 0;
        if (all.some(n => n.y < p.y - 3 && Math.hypot(n.x - p.x, n.z - p.z) < n.w / 2 + 2.5)) return; // ayak alttaki yolun içinden geçmesin
        const h = p.y - WATER, w = rail ? 0.3 : Math.min(p.w * 0.3, 2.4), o = mesh(new THREE.CylinderGeometry(w * 0.75, w, h + 3, 10), mat(C.pillar), p.x, p.y - 0.75 - (h + 3) / 2, p.z);
        g.add(o);
        const foam = new THREE.Mesh(new THREE.RingGeometry(w, w + 0.7, 20), new THREE.MeshBasicMaterial({ color: 0xeafffb, transparent: true, opacity: 0.6 })); foam.rotation.x = -Math.PI / 2; foam.position.set(p.x, WATER + 0.06, p.z); g.add(foam);
      });
    }
    for (const o of sim.track.objects) this.prop(g, o);
    for (const L of sim.track.lots) this.yard(g, L);
    this.lamps(g, sim.track.lamps);
    this.crossing(g, sim.track.crossing);
    this.holes(g, sim.pits);
    this.scenery(all); this.flatten(g, new Set(this.clouds));
    this.makeZone(g, sim.track.zoneData);
    this.models = new Map(); this.bricks = null; const nb = sim.items.filter(i => i.kind === 'brick').length;
    if (nb) { this.bricks = new THREE.InstancedMesh(new THREE.RoundedBoxGeometry(0.95, 0.47, 0.45, 1, 0.04), new THREE.MeshStandardMaterial({ roughness: 0.75 }), nb); this.bricks.castShadow = this.bricks.receiveShadow = true; this.bricks.frustumCulled = false; this.bricks.count = 0; g.add(this.bricks); }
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
  // Park alanının kenar çiti, zemin çizgileri ve ucundaki depo
  yard(g, L) {
    const p = new THREE.Group(); p.position.set(L.x, L.y, L.z); p.rotation.y = L.yaw; const n = Math.round(L.len / 3);
    for (const s of [-1, 1]) {
      const x = s * (L.w / 2 + 0.06); if (!L.bare) for (let i = 0; i <= n; i++) p.add(box(0.1, 1.15, 0.1, C.dark, x, 0.45, -L.len / 2 + i * L.len / n, 0));
      if (!L.bare) for (const y of [0.55, 0.95]) p.add(box(0.06, 0.1, L.len, y > 0.6 ? C.red : C.white, x, y, 0, 0));
      for (let i = 1; i < L.len / 4.5; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.13), mat(0xe9e2cf, { polygonOffset: true, polygonOffsetFactor: -2 })); l.rotation.x = -Math.PI / 2; l.position.set(s * (L.w / 2 - 1.6), 0.015, -L.len / 2 + i * 4.5); l.receiveShadow = true; p.add(l); }
    }
    const Z = this.sim.track.zoneData, s = Math.sin(L.yaw), c = Math.cos(L.yaw), f = (Z.x - L.x) * s + (Z.z - L.z) * c;
    if (Math.abs(f) < L.len / 2 && Math.abs((Z.x - L.x) * c - (Z.z - L.z) * s) < L.w / 2) { // depo binası
      const W = L.w + 2, e = L.len / 2 + 5.2, H = 6.4;
      p.add(box(W, H, 9, 0xe5d3b0, 0, H / 2 - 0.4, e, 0), box(W + 0.5, 0.5, 9.5, this.T.side, 0, H - 0.2, e, 0.05), box(W, 1.2, 9, 0x8d8078, 0, -0.6, e, 0));
      for (const x of [-W / 4, W / 4]) { p.add(box(W / 2 - 1.6, 3.7, 0.12, 0x5c6b8a, x, 1.85, e - 4.53, 0)); for (let i = 0; i < 6; i++) p.add(box(W / 2 - 1.6, 0.06, 0.05, 0x42506e, x, 0.5 + i * 0.62, e - 4.61, 0)); }
      for (const x of [-W / 2 + 1, W / 2 - 1]) p.add(cyl(0.7, 14, C.pillar, x, -7.8, e, 10));
      const t = labelTexture((q, w, h) => { q.fillStyle = '#2c2b3a'; q.fillRect(0, 0, w, h); q.fillStyle = '#ffb928'; q.textAlign = 'center'; q.font = '900 78px "Trebuchet MS", sans-serif'; q.fillText('DEVİRME LOJİSTİK', w / 2, 92, w - 40); }, 1024, 128);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, W * 0.1), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: this.T.night ? 0.9 : 0.2 })); sign.rotation.y = Math.PI; sign.position.set(0, 4.9, e - 4.56); p.add(sign);
    }
    g.add(bake(p));
  }
  // Çukurlar: yolun üstünde kırık kenar ve maske, altında gerçek derinliği olan çanak. Çanak yalnızca maskenin içinde görünür
  holes(g, pits) {
    const edge = (r, seed, k, n = 26) => Array.from({ length: n }, (_, i) => { const a = i / n * 6.2832, q = r * (k + 0.13 * Math.sin(a * 3 + seed) + 0.08 * Math.sin(a * 5 + seed * 2.3)); return [Math.cos(a) * q, Math.sin(a) * q]; });
    const flat = pts => new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))));
    const rim = mat(0x8a8792, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    pits.forEach((p, n) => {
      const q = new THREE.Group(), ref = 1 + n % 250; q.position.set(p.x, p.y + 0.02, p.z); q.rotation.set(-Math.atan(p.slope || 0), p.yaw, -(p.bank || 0) * Math.PI / 180, 'YXZ');
      const a = mesh(flat(edge(p.r, n * 1.7, 1.2)), rim, 0, 0, 0, false); a.rotation.x = -Math.PI / 2;
      const hole = edge(p.r, n * 1.7, 1.02), m = mesh(flat(hole), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, stencilWrite: true, stencilRef: ref, stencilZPass: THREE.ReplaceStencilOp }), 0, 0.004, 0, false); m.rotation.x = -Math.PI / 2; m.renderOrder = 1;
      const v = [], col = [], idx = [], N = hole.length, rings = [[1, 0, 0.1], [0.9, 0.2, 0.045], [0.68, 0.42, 0.018], [0, 0.5, 0.008]]; // [genişlik, derinlik, açıklık]
      for (const [k, d, c] of rings) for (const [i, [x, y]] of hole.entries()) { v.push(x * k, -d * (1 + 0.12 * Math.sin(i * 2.1 + n)), -y * k); col.push(c, c * 0.93, c * 0.95); }
      for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const A = r * N + i, B = r * N + (i + 1) % N; idx.push(A, B, A + N, B, B + N, A + N); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
      const b = mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.EqualStencilFunc }), 0, 0, 0, false); b.renderOrder = 2; q.add(a, m, b); g.add(q);
    });
  }
  // Hemzemin geçit: ray köprüsü, iki tünel ağzı ve ışıklı levhalar
  crossing(g, k) {
    this.flash = null; if (!k) return; const p = new THREE.Group(), R = TRAIN.range, W = 9; p.position.set(k.x, k.y, k.z); p.rotation.y = k.yaw; const w = 4.6;
    for (const s of [-1, 1]) { const L = R - w; p.add(box(L, 0.6, 3.6, 0x7d7688, s * (w + L / 2), -0.36, 0, 0)); for (let i = 0; i < 3; i++) p.add(cyl(0.8, 14, C.pillar, s * (14 + i * 14), -7.4, 0, 10));
      p.add(box(6, 6.5, 6.5, 0x7dbb5e, s * (R + 1.5), 2, 0, 0.9), box(0.3, 4.4, 3.9, 0x17161f, s * (R - 1.6), 1.9, 0, 0), cyl(3.4, 14, 0xf0d9a4, s * (R + 1.5), -7.8, 0, 12)); }
    for (const z of [-0.72, 0.72]) p.add(box(R * 2, 0.07, 0.1, C.metal, 0, 0.0, z, 0)); for (let i = -R + 1; i < R; i += 1.3) if (Math.abs(i) > w) p.add(box(0.32, 0.05, 2.4, C.wood, i, -0.05, 0, 0));
    for (const z of [-2.6, 2.6]) for (let i = 0; i < 8; i++) p.add(box(0.5, 0.02, 0.28, i % 2 ? 0xffc93c : C.dark, -3.3 + i * 0.94, 0.012, z, 0));
    bake(p); this.flash = [0, 1].map(() => new THREE.MeshStandardMaterial({ color: 0x5a1410, emissive: 0xff2010, emissiveIntensity: 0 }));
    for (const d of [-1, 1]) { const q = new THREE.Group(); q.position.set(d * -4.1, 0, d * 4.2 * -1); q.add(box(0.14, 3.4, 0.14, C.metal, 0, 1.5, 0, 0)); for (const a of [0.8, -0.8]) { const x = box(1.7, 0.24, 0.05, C.white, 0, 3.0, -d * 0.1, 0); x.rotation.z = a; q.add(x); }
      [-0.38, 0.38].forEach((x, i) => { const l = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 16), this.flash[i], x, 2.1, -d * 0.12); l.rotation.x = Math.PI / 2; q.add(l); }); q.add(box(1.2, 0.12, 0.08, C.dark, 0, 2.1, 0, 0)); p.add(q); }
    g.add(p);
  }
  prop(g, o) {
    const p = new THREE.Group(); p.position.set(o.x, o.y, o.z); p.rotation.y = o.yaw;
    if (o.kind === 'container') {
      const col = o.color ? C.teal : C.red;
      p.add(box(2.36, 2.46, 5.96, col, 0, 1.25, 0, 0.03));
      for (let i = 0; i < 14; i++) p.add(box(2.46, 2.2, 0.16, col, 0, 1.25, -2.7 + i * 0.415, 0));
      for (const x of [-1.15, 1.15]) for (const z of [-2.92, 2.92]) p.add(box(0.18, 2.52, 0.18, C.dark, x, 1.26, z, 0));
    } else if (o.kind === 'block') {
      p.add(box(1.2, 1.2, 1.2, 0xb9b4ae, 0, 0.6, 0, 0.06)); for (const s of [0, Math.PI / 2]) { const q = box(1.22, 0.22, 1.22, 0xffc93c, 0, 0.85, 0, 0); q.rotation.y = s; p.add(q); }
    } else if (o.kind === 'beton') {
      const [w, h, l] = o.size; p.add(box(w, h, l, 0xb9b4ae, 0, h / 2, 0, 0.04), box(w + 0.35, 0.3, l, 0xa29d98, 0, 0.15, 0, 0.04));
      for (let i = 0, n = Math.round(l / 0.9); i < n; i++) p.add(box(w + 0.02, 0.24, l / n, i % 2 ? C.white : C.red, 0, h - 0.1, -l / 2 + (i + 0.5) * l / n, 0));
      bake(p);
    } else if (o.kind === 'tires') {
      for (let i = 0; i < 4; i++) { const t = mesh(new THREE.TorusGeometry(0.38, 0.19, 8, 18), mat(i === 3 && o.color ? C.white : 0x26252f), (i % 2) * 0.04, 0.18 + i * 0.33, 0); t.rotation.x = Math.PI / 2; p.add(t); } bake(p);
    } else if (o.kind === 'pipe') {
      for (const x of [-0.38, 0.38, 0]) { const t = mesh(new THREE.CylinderGeometry(0.37, 0.37, 3.2, 16, 1, true), mat(o.color ? 0xb9b4ae : 0xd9814e, { side: THREE.DoubleSide }), x, x ? 0.38 : 1.03, 0); t.rotation.x = Math.PI / 2; p.add(t); } bake(p);
    } else if (o.kind === 'pallet') {
      p.add(box(1.35, 0.14, 1.35, C.wood, 0, 0.08, 0, 0)); for (const [x, y, z] of [[-0.33, 0.47, -0.33], [0.33, 0.47, -0.33], [-0.33, 0.47, 0.33], [0.33, 0.47, 0.33], [-0.2, 1.1, 0], [0.42, 1.1, 0.1]]) p.add(box(0.6, 0.6, 0.6, o.color ? 0xc99a62 : 0xb98550, x, y, z, 0.02), box(0.61, 0.08, 0.61, 0xe8dcc0, x, y, z, 0)); bake(p);
    } else if (o.kind === 'silo') {
      p.add(cyl(1.35, 3.6, 0xdfe3e6, 0, 3.2, 0, 24), cyl(1.4, 0.8, 0xc7ccd1, 0, 5.4, 0, 24, 0.05), cyl(0.5, 0.9, 0xc7ccd1, 0, 1.0, 0, 24, 1.35), cyl(1.38, 0.35, o.color ? C.teal : C.red, 0, 4.2, 0)); for (const x of [-0.95, 0.95]) for (const z of [-0.95, 0.95]) p.add(box(0.16, 1.7, 0.16, C.dark, x, 0.85, z, 0)); bake(p);
    } else if (o.kind === 'dorse') { // park etmiş boş dorse
      const m = unitModel('trailer', { brake: mat(0x7a1f18), rev: mat(0xd8d8d8) }, PAINTS[o.color ? 1 : 2]); m.position.set(0, 0.6, 3.5); for (const z of UNITS.trailer.wheels) { const w = wheelModel(); w.position.set(z[0] * 1.02, -0.08, z[1]); m.add(w); } for (const s of [-1, 1]) m.add(box(0.12, 0.5, 0.12, C.metal, s * 0.75, -0.35, -2.35, 0)); p.add(bake(m));
    } else if (o.kind === 'arrow') { // yola boyanmış yön oku
      const s = new THREE.Shape([[0, 2.6], [1.3, 0.8], [0.45, 0.8], [0.45, -2.6], [-0.45, -2.6], [-0.45, 0.8], [-1.3, 0.8]].map(([x, y]) => new THREE.Vector2(x, y)));
      const a = mesh(new THREE.ShapeGeometry(s), mat(0xffc93c, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 }), 0, 0.03, 0, false); a.rotation.x = Math.PI / 2; p.add(a);
    } else if (o.kind === 'bump') {
      const w = (o.half || 2.65) * 0.2; for (let i = 0; i < 10; i++) { const c = mesh(new THREE.CylinderGeometry(0.7, 0.7, w, 32), mat(i % 2 ? C.dark : 0xffc93c), (i - 4.5) * w, -0.43, 0); c.rotation.z = Math.PI / 2; p.add(c); }
    } else if (o.kind === 'seesaw') {
      const t = mesh(new THREE.CylinderGeometry(0.01, 1.3, o.h + 0.2, 4, 1), mat(C.pillar), 0, -0.1 - 0.35, 0); t.rotation.y = Math.PI / 4; p.add(t);
      const h = o.y - WATER; p.add(mesh(new THREE.CylinderGeometry(0.9, 1.2, h + 1, 10), mat(C.pillar), 0, -o.h - (h + 1) / 2 + 0.3, 0));
    } else if (o.kind === 'gulle') { // vinç kapısı
      const H = HAMMER.top, W = 8.6; for (const s of [-1, 1]) p.add(box(0.5, H + 11, 0.5, 0xffb928, s * W, H / 2 - 5.5, 0, 0), box(0.7, 0.5, 0.7, C.dark, s * W, H, 0, 0));
      p.add(box(W * 2 + 1, 0.6, 0.6, 0xffb928, 0, H + 0.2, 0, 0)); for (let i = -4; i <= 4; i++) p.add(box(0.5, 0.62, 0.62, C.dark, i * 1.9, H + 0.2, 0, 0)); p.add(box(1, 0.5, 0.9, C.metal, 0, H - 0.2, 0, 0)); for (let i = 0; i < 6; i++) p.add(box(0.5, 0.02, 0.5, i % 2 ? C.dark : 0xffc93c, -2.25 + i * 0.9, 0.012, -2.2, 0)); bake(p);
    } else if (o.kind === 'kapak') {
      this.flash = [0, 1].map(i => this.flash?.[i] || new THREE.MeshStandardMaterial({ color: 0x5a1410, emissive: 0xff2010, emissiveIntensity: 0 }));
      for (const s of [-1, 1]) { const x = s * (o.w / 2 + 0.9); p.add(box(1.1, 7.5, 1.6, 0xe5d3b0, x + s * 0.2, 2.6, 0.2, 0), box(1.4, 0.5, 1.9, this.T.side, x + s * 0.2, 6.5, 0.2, 0), box(1.0, 9, 1.4, C.pillar, x + s * 0.2, -5.4, 0.2, 0)); [0, 1].forEach(i => { const l = mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 16), this.flash[i], x + s * 0.2 + (i - 0.5) * 0.6, 4.2, -0.66); l.rotation.x = Math.PI / 2; p.add(l); }); }
      p.add(box(o.w, 0.03, 0.35, 0xffc93c, 0, 0.012, -0.6, 0)); bake(p);
    } else if (o.kind === 'besik') {
      for (const z of [-1, 1]) { const y = z * (o.len / 2 - 1.2); p.add(box(0.9, 12, 0.9, C.pillar, 0, -6.6, y, 0)); const a = mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.6, 16), mat(C.metal), 0, -0.75, y); a.rotation.x = Math.PI / 2; p.add(a); } bake(p);
    } else if (o.kind === 'lift' && o.r) {
      p.add(cyl(o.r * 0.45, 12, C.pillar, 0, -6.7, 0, 20), cyl(o.r * 0.7, 0.5, C.dark, 0, -0.75, 0, 32));
    } else if (o.kind === 'lift' && o.go) { // iki iskele
      for (const z of [-o.len / 2 - 0.5, o.go + o.len / 2 + 0.5]) for (const s of [-1, 1]) p.add(box(0.5, 13, 0.5, C.rail, s * (o.w / 2 + 0.6), -5.2, z, 0.04));
    } else if (o.kind === 'lift') {
      const h = o.y - WATER + o.dh + 1;
      for (const s of [-1, 1]) for (const z of [-1, 1]) p.add(box(0.4, h, 0.4, C.rail, s * (o.w / 2 + 0.3), o.dh + 1 - h / 2, z * o.len * 0.36, 0.04));
    } else return;
    g.add(p);
  }
  addItem(it) {
    let m;
    if (it.kind === 'brick' && this.bricks) { m = new THREE.Object3D(); m.userData.brick = this.bricks.count++; this.bricks.setColorAt(m.userData.brick, new THREE.Color(it.alt ? 0xb5473a : 0xc9604c)); this.models.set(it, m); return; }
    if (it.unit) {
      m = bake(unitModel(it.kind, this.lights, PAINTS[this.paint || 0])); it.unit.model = m;
      if (it.kind === 'tractor') { m.add(m.userData.inside = interiorModel(PAINTS[this.paint || 0], this.mirM)); this.truck = m; this.wheels = new Map(); }
      for (const w of this.sim.wheels) if (w.unit === it.unit) { const s = new THREE.Group(); s.add(bake(wheelModel())); m.add(s); this.wheels.set(w, s); }
    } else if (it.size) m = it.kind === 'cam' || it.kind === 'brick' ? propModel(it) : bake(propModel(it));
    else if (it.cargo) m = bake(cargoModel(it.kind));
    else if (it.kind === 'car') { m = new THREE.Group(); const f = it.first; m.add(box(2.6, 2.3, 9, f ? C.red : [C.teal, 0x2b4c9b][this.models.size & 1], 0, 0.1, 0, 0.12), box(2.3, 0.7, 8.6, C.dark, 0, -1.35, 0, 0), box(2.64, 0.3, 9.02, C.white, 0, -0.55, 0, 0.05)); if (f) m.add(box(2.1, 0.8, 0.1, C.glass, 0, 0.6, 4.5, 0), box(1.6, 0.25, 0.1, 0xfff3c4, 0, -0.75, 4.55, 0, { emissive: 0xfff0c0, emissiveIntensity: 2 })); bake(m); }
    else if (it.kind === 'gulle') { m = new THREE.Group(); m.add(mesh(new THREE.SphereGeometry(HAMMER.r, 28, 20), mat(0x34333f, { metalness: 0.6, roughness: 0.35 }))); const c = new THREE.Group(); for (let i = 0; i < 16; i++) c.add(box(i % 2 ? 0.1 : 0.22, 0.42, i % 2 ? 0.22 : 0.1, C.metal, 0, HAMMER.r + 0.15 + i * 0.4, 0, 0)); m.add(bake(c)); m.userData.chain = c; }
    else if (it.kind === 'kapak') { m = new THREE.Group(); const L = it.len, w = it.w; m.add(box(w, 0.4, L, this.T.road, 0, -0.21, L / 2, 0), box(w + 0.1, 0.5, 0.3, C.red, 0, -0.24, L - 0.14, 0)); for (const s of [-1, 1]) { m.add(box(0.14, 0.02, L, C.edge, s * (w / 2 - 0.32), 0.002, L / 2, 0), box(0.12, 0.12, L, C.red, s * (w / 2 + 0.05), 0.75, L / 2, 0)); for (let i = 0; i < 7; i++) m.add(box(0.12, 0.8, 0.12, C.dark, s * (w / 2 + 0.05), 0.35, 0.3 + i * (L - 0.6) / 6, 0)); } for (let i = 0; i < 4; i++) m.add(box(w - 0.4, 0.35, 0.3, C.metal, 0, -0.55, 1.5 + i * (L - 3) / 3, 0)); bake(m); }
    else if (it.kind === 'cone') m = bake(coneModel());
    else if (it.kind === 'wheel') { m = new THREE.Group(); const w = wheelModel(); w.rotation.z = Math.PI / 2; m.add(w); }
    else {
      m = new THREE.Group(); const lift = it.kind === 'lift', th = lift ? 0.4 : 0.3; if (it.r) { m.add(cyl(it.r, 0.4, 0x5c6b8a, 0, -0.2, 0, 48), cyl(it.r + 0.08, 0.2, C.dark, 0, -0.3, 0, 48)); const ring = mesh(new THREE.RingGeometry(it.r - 0.7, it.r - 0.35, 48), mat(0xffc93c, { polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.006, 0, false); ring.rotation.x = -Math.PI / 2; m.add(ring); for (const s of [-1, 1]) m.add(box(0.14, 0.02, it.r * 1.5, C.edge, s * 1.7, 0.004, 0, 0)); } else {
      m.add(box(it.w, th, it.len, lift ? 0x5c6b8a : C.wood2, 0, -th / 2, 0, 0.03));
      if (lift) for (const s of [-1, 1]) for (let i = 0; i < 12; i++) m.add(box(0.3, 0.02, it.len / 12, i % 2 ? C.dark : 0xffc93c, s * (it.w / 2 - 0.2), 0.005, -it.len / 2 + (i + 0.5) * it.len / 12, 0));
      else { for (let i = 0; i < 15; i++) m.add(box(it.w - 0.1, 0.02, 0.06, C.wood, 0, 0.005, -it.len / 2 + (i + 0.5) * it.len / 15, 0)); for (const s of [-1, 1]) m.add(box(0.2, 0.04, it.len, C.red, s * (it.w / 2 - 0.1), 0.01, 0, 0)); }
      if (it.go) { for (const s of [-1, 1]) { m.add(box(1.5, 1.5, it.len + 1.5, 0xfffaf0, s * (it.w / 2 + 0.75), -0.75, 0, 0.3), box(1.54, 0.35, it.len + 1.54, C.red, s * (it.w / 2 + 0.75), -0.4, 0, 0.1), box(0.1, 0.8, it.len, C.dark, s * (it.w / 2 + 0.15), 0.4, 0, 0)); } m.add(box(it.w + 2.6, 11, it.len - 1, 0x2b4c9b, 0, -6.4, 0, 0.6), box(1.6, 3, 2.6, 0xfffaf0, it.w / 2 + 1, 1.5, 0, 0.1), box(1.64, 0.8, 1.8, C.glass, it.w / 2 + 1, 2.2, 0, 0)); }
      }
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
  // Camlar yerinden kalkar, parçalar saçılır
  shatter(it) { const m = this.models.get(it), p = it.p1; if (!m?.userData.panes) return; m.userData.panes.visible = false; for (const [c, n, up] of [[0xc9f5ea, 34, 5], [0x7fd1bd, 26, 3.5], [0xffffff, 16, 6]]) this.burst({ x: p.x, y: p.y + 0.3, z: p.z }, c, n, up, true); }
  burst(p, color, n = 10, up = 4, flat = false) {
    for (let i = 0; i < n; i++) {
      const s = 0.1 + Math.random() * 0.25, m = new THREE.Mesh(new THREE.BoxGeometry(s, flat ? 0.03 : s, flat ? s * (0.5 + Math.random()) : s), mat(color)); m.position.set(p.x, p.y, p.z); if (flat) { m.position.x += (Math.random() - 0.5) * 1.4; m.position.y += (Math.random() - 0.5) * 1.4; m.position.z += (Math.random() - 0.5) * 1.4; m.rotation.set(Math.random() * 6, Math.random() * 6, 0); } this.level.add(m);
      this.bits.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 6, up * (0.5 + Math.random()), (Math.random() - 0.5) * 6), t: 1 + Math.random() });
    }
  }
  render(alpha, dt, menu) {
    const s = this.sim; this.t += dt; this.seaU.t.value = this.t;
    for (const it of s.items) if (!this.models.has(it)) this.addItem(it);
    for (const [it, m] of this.models) { m.position.set(it.p0.x, it.p0.y, it.p0.z).lerp(new THREE.Vector3().copy(it.p1), alpha); m.quaternion.copy(it.q0).slerp(new THREE.Quaternion().copy(it.q1), alpha); if (m.userData.brick >= 0) { m.updateMatrix(); this.bricks.setMatrixAt(m.userData.brick, m.matrix); this.bricks.instanceMatrix.needsUpdate = true; } }
    for (const [it, m] of this.models) if (it.kind === 'gulle') { const o = it.body.translation(), q = m.quaternion, k = it.pivot; m.userData.chain.rotation.z = k ? Math.asin(Math.max(-1, Math.min(1, ((o.x - k.x) * Math.cos(k.yaw) - (o.z - k.z) * Math.sin(k.yaw)) / HAMMER.len))) : 0; }
    this.wind(dt);
    for (const [w, o] of this.wheels) { o.visible = !w.lost; o.position.set(w.x, CFG.mountY - Math.max(w.len, 0.3), w.z); o.rotation.y = w.steer; o.children[0].rotation.x = w.spin; }
    this.lights.brake.emissiveIntensity = s.braking ? 2.2 : 0.15; this.lights.rev.emissiveIntensity = s.reversing ? 1.5 : 0;
    this.truck.userData.bumper.visible = !s.bumperOff;
    this.smoke(dt, menu);
    if (this.flash) this.flash.forEach((m, i) => { m.emissiveIntensity = (s.alarm || s.bridgeBell) && (this.t * 2.4 % 1 < 0.5) === !i ? 4 : 0; });
    if (this.T.night) { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(this.truck.quaternion); this.beam.position.set(0, 1.4, 3.3).applyQuaternion(this.truck.quaternion).add(this.truck.position); this.beam.target.position.copy(this.beam.position).addScaledVector(f, 14); this.beam.target.position.y -= 1.6; }
    const ok = s.inZone && !s.wrongWay, col = s.wrongWay ? 0xff7a2f : ok ? 0x8cff9f : C.green;
    this.zoneMat.color.set(col); this.wallMat.color.set(col); this.wallMat.opacity = 0.65 + 0.3 * Math.sin(this.t * 3);
    this.pin.position.y = 5.2 + Math.sin(this.t * 2.5) * 0.35; this.pin.rotation.y = this.t * 1.5; this.pin.visible = s.inside < 2;
    for (const c of this.clouds) c.position.x += dt * 0.6;
    this.bits = this.bits.filter(b => { b.t -= dt; b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); b.m.scale.setScalar(Math.min(1, Math.max(0.01, b.t))); if (b.t > 0) return true; this.level.remove(b.m); b.m.geometry.dispose(); return false; });
    this.camera(dt, menu);
    const p = this.truck.position;
    this.sun.target.position.copy(p); this.sun.position.set(p.x + 34, p.y + 52, p.z - 26);
    this.sky.position.copy(this.cam.position); this.sea.position.x = p.x; this.sea.position.z = p.z;
    this.mirrors(dt); this.r.render(this.scene, this.cam);
  }
  // Kabin kamerası: göstergeler, direksiyon ve aynalar. Aynalar dış kabini de gösterir, ana görüntü göstermez.
  mirrors(dt) {
    const { cab, inside } = this.truck.userData, on = this.inCab, sh = this.r.shadowMap; inside.visible = on; cab.visible = !on; const flat = this.noShadow || this.light, skip = this.low && (this.odd ^= 1); // telefonda gölge iki karede bir yenilenir
    sh.autoUpdate = !on && !this.low; this.sun.shadow.intensity = this.noShadow ? 0 : 1; if (!on) { if (this.low && !flat && !skip) sh.needsUpdate = true; return; }
    const s = this.sim, kmh = Math.abs(s.speed) * 3.6, { wheel, pins, charm } = inside.userData;
    const gear = kmh % 16 / 16, rpm = 6 + Math.min(1, kmh / 5) * (4 + gear * 8) + Math.max(0, s.engineLoad || 0) * 3; this.rpm += (rpm - this.rpm) * Math.min(1, dt * 6);
    wheel.rotation.z = s.steer * 4.2; pins[0].rotation.z = DIAL - Math.min(1, kmh / 100) * DIAL * 2; pins[1].rotation.z = DIAL - Math.min(1, this.rpm / 24) * DIAL * 2;
    const r = new THREE.Vector3(1, 0, 0).applyQuaternion(this.truck.quaternion); charm.rotation.z = -Math.asin(Math.max(-1, Math.min(1, r.y))) + Math.sin(this.t * 3) * 0.03 * Math.min(1, kmh / 20);
    sh.needsUpdate = !flat && !skip; this.skyU.lin.value = 1; inside.visible = false; cab.visible = true; this.turn ^= 1;
    this.mir.forEach((m, i) => {
      if (this.low && i !== this.turn && !this.first) return; // telefonda her karede bir ayna
      const at = v => new THREE.Vector3(...v).applyQuaternion(this.truck.quaternion).add(this.truck.position);
      m.cam.position.copy(at([m.s * 1.56, 2.25, 2.75])); m.cam.up.set(0, 1, 0).applyQuaternion(this.truck.quaternion); m.cam.lookAt(at([m.s * 2.7, 0.3, -7])); this.sky.position.copy(m.cam.position);
      this.r.setRenderTarget(m.rt); this.r.render(this.scene, m.cam);
    });
    this.r.setRenderTarget(null); this.first = false; this.skyU.lin.value = 0; inside.visible = true; cab.visible = false; this.sky.position.copy(this.cam.position);
  }
  setMode(m) { this.mode = m; this.orbit.yaw = this.orbit.pitch = 0; this.snap = true; document.body.dataset.cam = m; }
  // Kameranın baktığı nokta: çekici ile dorsenin arası
  mid(back) {
    const a = this.truck, b = this.sim.units[1].model, f = new THREE.Vector3(0, 0, -1), q = new THREE.Vector3(0, 0.0, -1.1).applyQuaternion(a.quaternion);
    return q.add(f.applyQuaternion(b.quaternion).multiplyScalar(back - 1.1));
  }
  // Rüzgâr ve kar: kameranın çevresinde uçuşan çizgiler
  wind(dt) {
    const s = this.sim, on = !!s.level.wind, snow = this.T.snow; if (!on && !snow) return;
    if (!this.air || this.air.parent !== this.level) {
      const n = snow ? 240 : 70; this.air = new THREE.InstancedMesh(new THREE.BoxGeometry(snow ? 0.09 : 1.8, snow ? 0.09 : 0.03, snow ? 0.09 : 0.03), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: snow ? 0.9 : 0.5, depthWrite: false }), n); this.air.frustumCulled = false; this.level.add(this.air);
      this.airP = Array.from({ length: n }, () => [Math.random() * 36 - 18, Math.random() * 12, Math.random() * 40 - 16]); this.airM = new THREE.Matrix4(); this.gustV = 0;
    }
    this.gustV += ((s.gust || 0) * 26 - this.gustV) * Math.min(1, dt * 5); const p = this.truck.position, f = new THREE.Vector3(0, 0, 1).applyQuaternion(this.truck.quaternion), yaw = Math.atan2(f.x, f.z), c = Math.cos(yaw), d = Math.sin(yaw), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), one = new THREE.Vector3(1, 1, 1);
    const show = snow ? 1 : Math.min(1, Math.abs(this.gustV) / 12);
    this.airP.forEach((a, i) => { a[0] += (snow ? 0.8 : this.gustV * (0.8 + i % 5 * 0.1)) * dt; if (snow) { a[1] -= dt * (1.4 + i % 4 * 0.3); if (a[1] < 0) a[1] += 12; } if (a[0] > 18) a[0] -= 36; if (a[0] < -18) a[0] += 36;
      this.airM.compose(new THREE.Vector3(p.x - c * a[0] + d * a[2], p.y + a[1] - 1, p.z + d * a[0] + c * a[2]), q, one.setScalar(show || 0.001)); this.air.setMatrixAt(i, this.airM); }); this.air.instanceMatrix.needsUpdate = true;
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
    let k = 7, up = 0; const inCab = this.mode === 2 && !menu; if (inCab && !this.inCab) this.first = true; this.inCab = inCab;
    const A = this.cam.aspect, fov = inCab ? Math.min(88, Math.max(58, Math.atan(1.14 / A) * 114.6)) : A < 1 ? 68 : 52; if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } // kabinde iki ayna da ekrana sığsın
    if (menu) { const a = this.t * 0.12 + 2.4; want.set(Math.sin(a) * 15, 6, Math.cos(a) * 15).add(look); look.y += 0.5; }
    else if (this.mode === 2) {
      want.set(...EYE).applyQuaternion(t.quaternion).add(t.position);
      look.copy(new THREE.Vector3(EYE[0] + Math.sin(-o.yaw) * 12, EYE[1] - 2.6 - o.pitch * 8, EYE[2] + Math.cos(o.yaw) * 12).applyQuaternion(t.quaternion).add(t.position)); k = 999;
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
