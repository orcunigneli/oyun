// Fizik: TIR, yük, yol. Ekrandan bağımsızdır, bu yüzden testlerde tarayıcısız da çalışır.
import RAPIER from '../lib/rapier.mjs';
import { Track, ribbonMesh, SOLID } from './track.js';

export const DT = 1 / 120;
const G = 9.81;
export const WATER = -11;
export const TRAIN = { every: 25, speed: 16, range: 48, cars: 8, block: 5.2 }; // kaç saniyede bir geçer, hızı, görünen yarı yol, vagon, geçidi kapattığı süre
export const HAMMER = { every: 9.5, free: 7.9, angle: 1.15, len: 7.6, top: 9.6, r: 1.15 }; // gülle: çevrim, yolun açık kaldığı süre, açı, zincir, yükseklik, yarıçap
export const BRIDGE = { every: 19, free: 9, angle: 0.62 }; // açılır köprü: çevrim, açık kaldığı süre, kalkma açısı
const GROUND = 1, TRUCK = 2, CARGO = 4, PROP = 8, ALL = 0xffff;
const groups = (m, f) => ((m << 16) | f) >>> 0;

// ---- TIR ayarları (sürüş hissini değiştirmek için buraya bak) ----
// Her parça (çekici, dorse, römork) ayrı bir gövdedir; mafsalla birbirine bağlanır.
export const CFG = {
  wheelR: 0.52, wheelW: 0.36, mountY: 0.35, travel: 0.55, grip: 1.0,
  engine: 40000, power: 250000, reverse: 26000, brake: 150000, brakeGrip: 1.45, coast: 0.09, maxSpeed: 17, maxReverse: 4,
  steerMax: 0.68, steerFast: 0.16, steerRate: 1.7,
  leanOn: 0.04, leanOff: 0.02,    // "tıs" sesi için yatma açısı (radyan)
  squeal: 4.2,                   // lastik sesi için savrulma ivmesi (m/sn²)
  pit: 0.27, pitSpeed: 12.5,     // çukur derinliği (m); yalnızca bu hızın üstünde hasar verir (m/sn)
  ice: 0.24,                     // buzda tutuşun ne kadarı kalır
  hitSpeed: 1.5, hitRange: 5,    // bu hızdan sert çarpma hasar verir; aralık büyüdükçe TIR dayanıklı olur
  landSpeed: 5.5, landRange: 4.5, // yüksekten sert düşüş
};
export const UNITS = {
  tractor: {
    mass: 5000, com: [0, 0.75, 0.75], inertia: [2.9, 3.0, 0.95], k: 105000, c: 8500,
    wheels: [[1, 2.0], [-1, 2.0], [1, -1.3], [-1, -1.3]], steerZ: 0, driven: true, back: [0, 0.55, -1.1],
    boxes: [[0.5, 0.14, 2.7, 0, 0.12, 0.35], [1.2, 1.22, 1.2, 0, 1.35, 2.05], [1.2, 0.25, 0.2, 0, 0.12, 3.2]],
  },
  trailer: {
    mass: 3000, com: [0, 1.1, -3.9], inertia: [6.6, 6.8, 0.85], k: 36000, c: 3300,
    wheels: [[1, -5.0], [-1, -5.0], [1, -6.1], [-1, -6.1], [1, -7.2], [-1, -7.2]], front: [0, 0.55, 0], back: [0, 0.1, -8.2], plate: true,
    bed: { floor: 0.85, z0: -7.9, z1: 0.9, half: 1.25, rail: 0.36 },
    boxes: [[0.5, 0.14, 3.0, 0, 0.45, -4.7]],
  },
  romork: {
    mass: 2200, com: [0, 0.95, -4.55], inertia: [3.2, 3.4, 0.85], k: 36000, c: 3000,
    wheels: [[1, -4.2], [-1, -4.2], [1, -5.3], [-1, -5.3]], front: [0, 0.1, 0],
    bed: { floor: 0.65, z0: -7.4, z1: -2.0, half: 1.25, rail: 0.36 },
    boxes: [[0.12, 0.1, 1.1, 0, 0.12, -1.1]],
  },
};
export const RIGS = { tir: ['tractor', 'trailer'], cift: ['tractor', 'trailer', 'romork'] };
export const CARGO_TYPES = {
  crate: { shape: 'box', size: [1, 1, 1], mass: 220 },
  fridge: { shape: 'box', size: [0.95, 2.1, 0.95], mass: 280 },
  barrel: { shape: 'cyl', size: [0.45, 1.15], mass: 180 },
  ball: { shape: 'ball', size: [0.52], mass: 120 },
  beam: { shape: 'box', size: [0.52, 0.42, 3.2], mass: 260 },
};

const V = (x, y, z) => ({ x, y, z });
const add = (a, b) => V(a.x + b.x, a.y + b.y, a.z + b.z);
const sub = (a, b) => V(a.x - b.x, a.y - b.y, a.z - b.z);
const mul = (a, s) => V(a.x * s, a.y * s, a.z * s);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const len = a => Math.hypot(a.x, a.y, a.z);
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function rot(q, v) {
  const u = V(q.x, q.y, q.z), t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q.w)), cross(u, t));
}
const conj = q => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w });
const yawQ = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
const axisQ = (x, y, z, a) => { const s = Math.sin(a / 2); return { x: x * s, y: y * s, z: z * s, w: Math.cos(a / 2) }; };
const mulQ = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});

export const initPhysics = () => RAPIER.init();

export class Sim {
  constructor(level) {
    this.level = level;
    this.rig = level.rig || 'tir';
    this.track = new Track(this.rig === 'cift' ? 20 : 11, level.y || 0);
    level.build(this.track); this.track.finish(this.rig === 'cift' ? 0.5 : 0);
    this.pits = this.track.pits;
    this.world = new RAPIER.World(V(0, -G, 0));
    this.world.timestep = DT;
    this.items = [];   // hareketli nesneler (görüntü bunları izler)
    this.events = [];  // ses ve efektler için
    this.time = 0; this.clock = 0; this.run = 0; this.started = false;
    this.steer = 0; this.speed = 0; this.skid = 0; this.hold = 0; this.flip = 0; this.short = 0; this.engineLoad = 0; this.braking = this.reversing = false; this.cargoOn = 0;
    this.result = null; this.damage = 0; this.inside = 0; this.glass = []; this.loosen = [];
    this.lifts = []; this.movers = []; this.gust = 0;
    this.buildTrack();
    this.buildTrain();
    this.buildTruck();
    this.buildCargo();
  }
  track_item(kind, body, data = {}) {
    const p = body.translation(), q = body.rotation();
    const it = { kind, body, ...data, p0: { ...p }, q0: { ...q }, p1: { ...p }, q1: { ...q } };
    this.items.push(it);
    return it;
  }
  buildTrack() {
    const w = this.world, g = groups(GROUND, ALL);
    this.iceOn = new Set();
    for (const r of this.track.ribbons) {
      const m = ribbonMesh(r.pts);
      const c = w.createCollider(RAPIER.ColliderDesc.trimesh(m.v, new Uint32Array([...m.top, ...m.side]), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(0.9).setCollisionGroups(g)); if (r.ice) this.iceOn.add(c.handle);
    }
    for (const l of this.track.lamps) w.createCollider(RAPIER.ColliderDesc.cylinder(2.5, 0.1).setTranslation(l.x, l.y + 2.5, l.z).setCollisionGroups(groups(PROP, ALL)));
    for (const L of this.track.lots) if (!L.bare) for (const s of [-1, 1]) { // alan kenarındaki parmaklık
      const x = s * (L.w / 2 + 0.1); w.createCollider(RAPIER.ColliderDesc.cuboid(0.06, 0.5, L.len / 2).setTranslation(L.x - Math.cos(L.yaw) * x, L.y + 0.5, L.z + Math.sin(L.yaw) * x).setRotation(yawQ(L.yaw)).setFriction(0.3).setCollisionGroups(g));
    }
    const fixed = (desc, o, dy) => w.createCollider(desc.setTranslation(o.x, o.y + dy, o.z).setRotation(yawQ(o.yaw)).setFriction(0.5).setCollisionGroups(g));
    for (const o of this.track.objects) {
      if (SOLID[o.kind]) { const z = o.size || SOLID[o.kind]; fixed(RAPIER.ColliderDesc.cuboid(z[0] / 2, z[1] / 2, z[2] / 2), o, z[1] / 2); }
      else if (o.kind === 'barrier') for (const i of [-1, 0, 1]) this.loose('plank', o, [1.3, 0.8, 0.5], [i * 1.33, 0.41, 0], 90, { alt: i & 1 });
      else if (o.kind === 'wall') for (let r = 0, n = o.n || 4; r < 4; r++) for (let i = 0; i < n - (r & 1); i++)
        this.loose('brick', o, [0.98, 0.5, 0.45], [i - (n - 1) / 2 + (r & 1) * 0.5, 0.251 + r * 0.501, 0], 70, { alt: (i + r) & 1 });
      else if (o.kind === 'cam') { // taşıma arabasındaki camlar: aşağıda geniş, yukarıda dar
        const it = this.loose('cam', o, [2.3, 2.1, 1], [0, 1.06, 0], 160, {}, RAPIER.ColliderDesc.convexHull(new Float32Array([-1, 1].flatMap(x => [[-1.05, 0.5], [-0.6, 0.5], [1.05, 0.2]].flatMap(([y, z]) => [x * 1.15, y, z, x * 1.15, y, -z])))));
        this.glass.push(it);
      }
      else if (o.kind === 'bump') {
        const c = w.createCollider(RAPIER.ColliderDesc.cylinder(o.half || 2.65, 0.7).setTranslation(o.x, o.y - 0.43, o.z)
          .setRotation(mulQ(yawQ(o.yaw), axisQ(0, 0, 1, Math.PI / 2))).setFriction(0.9).setCollisionGroups(g));
        c.isBump = true;
      } else if (o.kind === 'cone') {
        const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y + 0.4, o.z).setAngularDamping(1));
        w.createCollider(RAPIER.ColliderDesc.cylinder(0.05, 0.3).setTranslation(0, -0.34, 0).setMass(5).setCollisionGroups(groups(PROP, ALL)), b);
        w.createCollider(RAPIER.ColliderDesc.cone(0.35, 0.22).setTranslation(0, 0.02, 0).setMass(1).setCollisionGroups(groups(PROP, ALL)), b);
        this.track_item('cone', b);
      } else if (o.kind === 'seesaw') {
        const tilt = Math.asin(o.h / (o.len / 2)), half = o.len / 2 / Math.cos(tilt) - 0.12, th = 0.15;
        const base = w.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(o.x, o.y, o.z).setRotation(yawQ(o.yaw)));
        const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z)
          .setRotation(mulQ(yawQ(o.yaw), axisQ(1, 0, 0, -tilt))).setAngularDamping(1.2).setCanSleep(false));
        // Biraz arkaya ağır: boşken yakın uç hep aşağıda durur
        w.createCollider(RAPIER.ColliderDesc.cuboid(o.w / 2, th, half).setTranslation(0, -th, 0).setMass(3500).setFriction(0.9)
          .setCollisionGroups(groups(GROUND, ALL & ~GROUND)), b);
        w.createCollider(RAPIER.ColliderDesc.ball(0.05).setTranslation(0, -th, -half + 0.2).setMass(250).setCollisionGroups(0), b);
        const jd = RAPIER.JointData.revolute(V(0, 0, 0), V(0, 0, 0), V(1, 0, 0));
        w.createImpulseJoint(jd, base, b, true).setLimits(-tilt, tilt);
        this.track_item('seesaw', b, { len: half * 2, w: o.w, th, h: o.h });
      } else if (o.kind === 'lift') {
        const b = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.x, o.y, o.z).setRotation(yawQ(o.yaw)));
        const c = w.createCollider((o.r ? RAPIER.ColliderDesc.cylinder(0.2, o.r) : RAPIER.ColliderDesc.cuboid(o.w / 2, 0.2, o.len / 2)).setTranslation(0, -0.2, 0).setFriction(0.9)
          .setCollisionGroups(groups(GROUND, ALL & ~GROUND)), b);
        this.lifts.push({ b, c, o, t: 0, wait: 0, up: false });
        this.track_item('lift', b, { len: o.len, w: o.w, dh: o.dh, r: o.r, go: o.go });
      } else if (o.kind === 'gulle' || o.kind === 'kapak' || o.kind === 'besik') {
        const b = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.x, o.y, o.z).setRotation(yawQ(o.yaw)));
        const d = o.kind === 'gulle' ? RAPIER.ColliderDesc.ball(HAMMER.r).setCollisionGroups(groups(PROP, TRUCK | CARGO)) : RAPIER.ColliderDesc.cuboid(o.w / 2, 0.2, o.len / 2).setTranslation(0, -0.2, o.kind === 'kapak' ? o.len / 2 : 0).setFriction(0.9).setCollisionGroups(groups(GROUND, ALL & ~GROUND));
        w.createCollider(d, b); this.movers.push({ b, o }); this.track_item(o.kind, b, { len: o.len, w: o.w, pivot: o });
      }
    }
  }
  buildTrain() {
    const k = this.track.crossing; if (!k) return;
    this.train = { k, cars: Array.from({ length: TRAIN.cars }, (_, i) => { const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(k.x, WATER - 30, k.z).setRotation(yawQ(k.yaw + Math.PI / 2)));
      const c = this.world.createCollider(RAPIER.ColliderDesc.cuboid(1.3, 1.6, 4.5).setFriction(0.2).setCollisionGroups(groups(PROP, TRUCK | CARGO)), b); return { b, c, it: this.track_item('car', b, { first: i === 0 }) }; }) };
  }
  // Tren saati oyuncu gaza basınca işler
  trainAt() { const k = this.train.k, a = TRAIN.every - TRAIN.block - 1; return (((this.run + a - k.first) % TRAIN.every) + TRAIN.every) % TRAIN.every; }
  // Trenin geçide varmasına kalan süre; tren geçitteyken 0
  trainIn() { const t = this.trainAt(), a = TRAIN.every - TRAIN.block - 1, b = a + TRAIN.block; return t < a ? a - t : t < b ? 0 : a + TRAIN.every - t; }
  stepTrain() {
    if (!this.train) return; const { k, cars } = this.train, t = this.trainAt(), head = -2 + (t - (TRAIN.every - TRAIN.block - 1)) * TRAIN.speed;
    cars.forEach((c, i) => { let s = head - 4.5 - i * 9.4; if (s < -TRAIN.range) { const s2 = s + TRAIN.every * TRAIN.speed; if (s2 < TRAIN.range) s = s2; } const on = Math.abs(s) < TRAIN.range, x = Math.sin(k.yaw + Math.PI / 2), z = Math.cos(k.yaw + Math.PI / 2);
      c.b.setNextKinematicTranslation(V(k.x + x * s, on ? k.y + 1.95 : WATER - 30, k.z + z * s)); c.on = on; });
    const near = this.trainIn(); if (near < 1.4 && !this.hooted) { this.hooted = true; if (Math.hypot(this.truck.translation().x - k.x, this.truck.translation().z - k.z) < 60) this.events.push({ type: 'train' }); } if (near > 5) this.hooted = false; this.alarm = near < 3.2;
    if (this.alarm && this.clock > (this.bellT || 0)) { this.bellT = this.clock + 0.45; if (Math.hypot(this.truck.translation().x - k.x, this.truck.translation().z - k.z) < 60) this.events.push({ type: 'bell' }); }
    if (!this.result) for (const c of cars) if (c.on) this.world.contactPairsWith(c.c, o => { if ((o.collisionGroups() >>> 16) === TRUCK && !this.result) this.world.contactPair(c.c, o, m => { if (m.numSolverContacts() > 0 && !this.result) { this.events.push({ type: 'crash', v: 9, p: c.b.translation() }); this.finish({ win: false, why: 'Trene çarptın!' }); } }); });
  }
  loose(kind, o, size, off, mass, data, shape = RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2)) {
    const q = yawQ(o.yaw), p = add(o, rot(q, V(...off)));
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setSleeping(true));
    this.world.createCollider(shape.setMass(mass).setFriction(0.6).setCollisionGroups(groups(PROP, ALL)), b);
    const it = this.track_item(kind, b, { size, v: 0, home: p, ...data });
    this.loosen.push(it);
    return it;
  }
  buildTruck() {
    const s = this.track.start, w = this.world, q = yawQ(s.yaw);
    this.units = []; this.wheels = [];
    let at = V(s.x, s.y + 0.72, s.z), prev = null;
    for (const name of RIGS[this.rig]) {
      const u = UNITS[name], m = u.mass, I = V(...u.inertia.map(i => i * m));
      if (prev) at = sub(add(at, rot(q, V(...UNITS[prev.name].back))), rot(q, V(...u.front)));
      const b = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(q).setCanSleep(false)
        .setAdditionalMassProperties(m, V(...u.com), I, { x: 0, y: 0, z: 0, w: 1 }).setLinearDamping(0.02).setAngularDamping(0.15).setCcdEnabled(name === 'tractor'));
      const unit = { name, u, b, cols: [], invI: V(1 / I.x, 1 / I.y, 1 / I.z), im: 1 / m, up: V(0, 1, 0) };
      const col = (hx, hy, hz, x, y, z) => { const c = w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
        .setDensity(0).setFriction(0.3).setCollisionGroups(groups(TRUCK, ALL & ~TRUCK)), b); unit.cols.push(c); };
      u.boxes.forEach(a => col(...a));
      if (u.bed) {
        const { floor, z0, z1, half, rail } = u.bed, zc = (z0 + z1) / 2, hl = (z1 - z0) / 2;
        col(half, 0.1, hl, 0, floor - 0.1, zc);
        col(0.06, rail / 2, hl, half - 0.06, floor + rail / 2, zc); col(0.06, rail / 2, hl, -half + 0.06, floor + rail / 2, zc);
        col(half, rail / 2, 0.06, 0, floor + rail / 2, z0 + 0.06);
        const h = name === 'trailer' ? 0.65 : rail / 2; col(half, h, 0.06, 0, floor + h, z1);
      }
      if (prev) { const j = w.createImpulseJoint(RAPIER.JointData.spherical(V(...UNITS[prev.name].back), V(...u.front)), prev.b, b, true); j.setContactsEnabled(false); }
      for (const [side, z] of u.wheels) this.wheels.push({ unit, x: side * 1.02, z, len: CFG.travel - 0.12, spin: 0, contact: false, lost: false, hp: 1, front: name === 'tractor' && z > 0, driven: name === 'tractor' && z < 0, steer: 0, slip: 0 });
      this.track_item(name, b, { unit });
      this.units.push(unit); prev = unit;
    }
    this.truck = this.units[0].b;
    this.wheelShape = new RAPIER.Cylinder(CFG.wheelW / 2, CFG.wheelR);
  }
  buildCargo() {
    this.cargo = this.level.cargo.map(([type, x, z, layer = 0, ui = 1]) => {
      const { b: ub, u } = this.units[ui], floor = u.bed.floor, tp = ub.translation(), tq = ub.rotation();
      const d = CARGO_TYPES[type], h = d.shape === 'box' ? d.size[1] : d.shape === 'cyl' ? d.size[1] : d.size[0] * 2;
      const p = add(tp, rot(tq, V(-x, floor + h / 2 + 0.02 + layer * (h + 0.01), z)));
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(tq).setCanSleep(false)
        .setAngularDamping(d.shape === 'ball' ? 0.8 : 0.1).setCcdEnabled(true));
      const cd = d.shape === 'box' ? RAPIER.ColliderDesc.roundCuboid(d.size[0] / 2 - 0.03, d.size[1] / 2 - 0.03, d.size[2] / 2 - 0.03, 0.03)
        : d.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(d.size[1] / 2, d.size[0]) : RAPIER.ColliderDesc.ball(d.size[0]);
      this.world.createCollider(cd.setMass(d.mass).setFriction(0.5).setRestitution(0.05).setCollisionGroups(groups(CARGO, ALL)), b);
      return this.track_item(type, b, { cargo: true, on: true });
    });
    this.cargoOn = this.cargo.length;
  }

  velAt(b, com, p) { return add(b.linvel(), cross(b.angvel(), sub(p, com))); }
  // Noktaya n yönünde itme uygulayınca oluşan etkin kütle
  effMass(un, q, com, p, n) {
    const rn = rot(conj(q), cross(sub(p, com), n)), I = un.invI;
    return 1 / (un.im + rn.x * rn.x * I.x + rn.y * rn.y * I.y + rn.z * rn.z * I.z);
  }

  drive(input) {
    const c = CFG;
    for (const un of this.units) {
      const b = un.b; un.pos = b.translation(); un.q = b.rotation(); un.com = b.worldCom();
      un.up = rot(un.q, V(0, 1, 0)); un.fwd = rot(un.q, V(0, 0, 1)); un.left = rot(un.q, V(1, 0, 0));
    }
    const T = this.units[0];
    const v = this.speed = dot(T.b.linvel(), T.fwd), av = Math.abs(v);
    // Direksiyon: hız arttıkça daha az kırılır
    const max = c.steerMax + (c.steerFast - c.steerMax) * clamp(av / 13, 0, 1) ** 0.7;
    const target = clamp(input.steer, -1, 1) * max;
    this.steer += clamp(target - this.steer, -c.steerRate * DT, c.steerRate * DT);
    // Gaz ve fren. Ağır hasarda motor güçten düşer
    const weak = 1 - 0.45 * clamp((this.damage - 0.6) / 0.4, 0, 1);
    let engine = 0, brake = 0; const t = this.result ? 0 : clamp(input.throttle, -1, 1);
    if (input.brake || this.result) brake = 1;
    else if (t > 0) { if (v < -0.4) brake = 1; else if (v < c.maxSpeed) engine = t * weak * Math.min(c.engine, c.power / Math.max(av, 1)); }
    else if (t < 0) { if (v > 0.4) brake = -t; else if (v > -c.maxReverse) engine = t * c.reverse; }
    else brake = av < 1 ? 0.6 : c.coast; // gaz bırakılınca motor freni
    this.braking = brake > 0.2; this.reversing = v < -0.3 && t <= 0; this.engineLoad = Math.abs(engine) / c.engine;
    const driven = this.wheels.filter(w => w.driven && !w.lost && w.contact).length || 1;
    const inContact = this.wheels.filter(w => w.contact).length || 1;

    // Sıra her adımda ters çevrilir, yoksa TIR hafifçe bir yana çeker
    this.odd = !this.odd;
    for (const w of this.odd ? this.wheels : [...this.wheels].reverse()) {
      if (w.lost) { w.contact = false; w.ground = null; continue; }
      const un = w.unit, { b, q, pos, com, up, fwd } = un, down = mul(up, -1);
      w.steer = w.front ? -this.steer : 0;
      const top = add(pos, rot(q, V(w.x, c.mountY, w.z)));
      const wq = mulQ(w.front ? mulQ(q, axisQ(0, 1, 0, w.steer)) : q, axisQ(0, 0, 1, Math.PI / 2));
      const hit = this.world.castShape(top, wq, down, this.wheelShape, 0, c.travel, false, undefined, groups(ALL, GROUND));
      const was = w.contact;
      w.contact = !!hit; w.slip = 0; w.ground = hit ? hit.collider.handle : null;
      if (!hit) { w.len = Math.min(c.travel, w.len + 3 * DT); w.spin += w.w0 * DT || 0; continue; }
      // Çukur: tekerlek çukurun içindeyken zemin o kadar aşağıda sayılır
      let deep = 0; const hp = hit.witness1; for (const h of this.pits) { const dx = hp.x - h.x, dz = hp.z - h.z, d2 = (dx * dx + dz * dz) / (h.r * h.r); if (d2 < 1 && Math.abs(hp.y - h.y) < 1) deep = Math.max(deep, CFG.pit * Math.min(1, (1 - d2) * 2)); }
      if (deep > 0.08 && !w.pit) { w.pit = true; if (av > 1.5) this.events.push({ type: 'land', v: 1.2 + av * 0.25 }); if (av > CFG.pitSpeed && !this.result) this.hurt(w, 0.05 + (av - CFG.pitSpeed) * 0.08); if (w.lost) continue; } else if (!deep) w.pit = false;
      const L = hit.time_of_impact + deep; if (L > c.travel) { w.len = c.travel; w.contact = false; continue; }
      w.len = L;
      let n = hit.normal1; if (dot(n, up) < 0) n = mul(n, -1);
      if (len(n) < 0.5) n = up;
      const p = hit.witness1;
      const gb = hit.collider.parent(), dyn = gb && gb.isDynamic();
      const gv = gb ? this.velAt(gb, gb.worldCom(), p) : V(0, 0, 0);
      let rv = sub(this.velAt(b, com, p), gv);
      const vn = dot(rv, n);
      if (!was && -vn > 2.5) this.events.push({ type: 'land', v: -vn });
      if (!was && -vn > c.landSpeed && !this.result) { this.hurt(w, (-vn - c.landSpeed) / c.landRange); if (w.lost) continue; }
      const x = c.travel - L;
      let F = un.u.k * x - un.u.c * vn;
      if (L < 0.12) F += un.u.k * 4 * (0.12 - L); // dayanma takozu
      F = clamp(F, 0, 140000) * Math.max(0.2, dot(n, up));
      const jn = F * DT;
      const push = (j) => { b.applyImpulseAtPoint(j, p, true); if (dyn) gb.applyImpulseAtPoint(mul(j, -1), p, true); };
      push(mul(n, jn));
      // Sürtünme: yanal kaymayı ve frenleri tekerleğin tutuşu kadar uygula
      const wf = w.front ? rot(q, V(Math.sin(w.steer), 0, Math.cos(w.steer))) : fwd;
      const f = norm(sub(wf, mul(n, dot(wf, n)))), s = cross(n, f);
      rv = sub(this.velAt(b, com, p), gv);
      const share = Math.min(1, 2 / un.u.wheels.length), gdt = V(0, -G * DT, 0);
      let js = -(dot(rv, s) + dot(gdt, s)) * this.effMass(un, q, com, p, s) * share;
      const vf = dot(rv, f);
      let jf = 0;
      if (brake > 0) {
        const want = -(vf + dot(gdt, f)) * this.effMass(un, q, com, p, f) * share, cap = c.brake * brake * DT / inContact;
        jf = clamp(want, -cap, cap);
      } else if (w.driven) jf = engine * DT / driven;
      const cap = c.grip * (this.iceOn.has(w.ground) ? c.ice : brake > 0.2 ? c.brakeGrip : 1) * jn, mag = Math.hypot(js, jf);
      if (mag > cap) { const k = cap / mag; js *= k; jf *= k; w.slip = 1 - k; }
      push(add(mul(s, js), mul(f, jf)));
      w.w0 = vf / c.wheelR; w.spin += w.w0 * DT;
    }
    // Mafsallar: çekici tablası dorsenin yana yatmasını paylaşır, dönüş açısı sınırlıdır
    for (let i = 1; i < this.units.length; i++) {
      const A = this.units[i - 1], B = this.units[i], wr = sub(B.b.angvel(), A.b.angvel());
      const apply = (axis, tq) => { const j = mul(axis, tq * DT); B.b.applyTorqueImpulse(j, true); A.b.applyTorqueImpulse(mul(j, -1), true); };
      if (B.u.plate) {
        const ax = norm(cross(B.up, A.left)), err = dot(B.up, A.left); // dönme ekseni ve hata açısı
        apply(ax, clamp(-450000 * err - 32000 * dot(wr, ax), -170000, 170000));
      }
      const yaw = Math.atan2(dot(cross(A.fwd, B.fwd), A.up), dot(A.fwd, B.fwd)), lim = 1.4;
      if (i === 1) this.hitch = yaw;
      if (Math.abs(yaw) > lim) apply(A.up, clamp(-(yaw - Math.sign(yaw) * lim) * 400000 - dot(wr, A.up) * 25000, -160000, 160000));
    }
    this.sway(); this.sounds();
    this.up = T.up; this.fwd = T.fwd;
  }
  // Çekici ya da dorse belli bir açıdan fazla yana yatınca körükler uzun bir "tısss" ile hava atar.
  // Aynı yana yeniden ses çıkması için önce doğrulması gerekir.
  sway() {
    this.hissT = (this.hissT || 0) - DT;
    for (const un of this.units) {
      const roll = Math.asin(clamp(un.left.y, -1, 1)); un.roll = (un.roll ?? roll) + (roll - (un.roll ?? roll)) * 0.06;
      const a = Math.abs(un.roll), side = Math.sign(un.roll);
      if (a < CFG.leanOff) un.leaned = 0;
      if (a > CFG.leanOn && un.leaned !== side && Math.abs(this.speed) > 0.5) {
        un.leaned = side;
        if (this.hissT <= 0) { this.hissT = 1.6; this.events.push({ type: 'hiss', v: clamp(a / CFG.leanOn - 0.6, 0.4, 1), side }); }
      }
    }
  }
  // Lastik sesi: yalnızca süratli ya da ani dönüşte (yana savrulma ivmesi yüksekken).
  // Havalı fren: hız belirgin düşünce hava boşalır; hafif dokunuşta ve arka arkaya çalmaz.
  sounds() {
    const T = this.units[0], lat = Math.abs(this.speed * dot(T.b.angvel(), T.up));
    const want = Math.abs(this.speed) > 4 ? clamp((lat - CFG.squeal) / 3, 0, 1) : 0;
    this.skid += (want - this.skid) * (want > this.skid ? 0.05 : 0.03);
    const v = Math.abs(this.speed); this.airT = (this.airT || 0) - DT;
    if (this.braking && !this.result) { if (!this.brakeFrom) this.brakeFrom = v; }
    else this.brakeFrom = 0;
    if (this.brakeFrom && this.brakeFrom - v > 2.6 && this.airT <= 0) { this.airT = 5; this.events.push({ type: 'air', v: clamp(this.brakeFrom / 12, 0.4, 1) }); }
  }
  // Tekerleğe hasar ver; canı bitince kopar
  hurt(w, amount) {
    if (amount <= 0) return;
    this.damage = Math.min(1, this.damage + amount * 0.35);
    w.hp -= amount;
    if (w.hp <= 0 && !w.lost) this.loseWheel(w, add(w.unit.b.translation(), rot(w.unit.b.rotation(), V(w.x, CFG.mountY - w.len, w.z))));
  }
  // Çarpmanın olduğu noktaya en yakın tekerlek zarar görür
  crash(un, dv, vf) {
    let point = null, near = false;
    for (const c of un.cols) this.world.contactPairsWith(c, o => {
      if (point) return;
      const g = o.collisionGroups() >>> 16; if (g & (CARGO | TRUCK)) return; near = true;
      this.world.contactPair(c, o, m => { if (!point && m.numSolverContacts() > 0) { const s = m.solverContactPoint(0); if (s) point = { x: s.x, y: s.y, z: s.z }; } });
    });
    // Çok hızlı çarpmada temas aynı adımda bitebilir; o zaman gidiş yönündeki uç alınır
    if (!point && near && dv > 1.2) point = add(un.b.translation(), rot(un.b.rotation(), un.name === 'tractor' ? V(0, 0.4, vf >= 0 ? 3.2 : -1.8) : V(0, 0.6, vf >= 0 ? 0 : un.u.bed.z0)));
    if (!point) return;
    this.events.push({ type: 'crash', v: dv, p: point });
    if (this.result || dv < CFG.hitSpeed) return;
    let best = null, bd = 1e9;
    for (const w of this.wheels) { if (w.unit !== un || w.lost) continue; const d = len(sub(add(un.b.translation(), rot(un.b.rotation(), V(w.x, 0, w.z))), point)); if (d < bd) { bd = d; best = w; } }
    const k = (dv - CFG.hitSpeed) / CFG.hitRange;
    if (best) this.hurt(best, bd < 2.6 ? k : k * 0.4); else this.damage = Math.min(1, this.damage + k * 0.35);
    if (un.name === 'tractor' && this.damage > 0.22 && !this.bumperOff) {
      this.bumperOff = true;
      const p = add(un.b.translation(), rot(un.b.rotation(), V(0, 0.3, 3.6))), v = un.b.linvel();
      const it = this.loose('bumper', { ...p, yaw: Math.atan2(un.fwd.x, un.fwd.z) }, [2.4, 0.3, 0.28], [0, 0, 0], 40, {});
      it.body.setLinvel(V(v.x, 2.5, v.z), true);
    }
  }
  loseWheel(w, at) {
    w.lost = true; w.contact = false;
    const v = w.unit.b.linvel(), q = w.unit.b.rotation(), c = CFG;
    const out = rot(q, V(Math.sign(w.x), 0, 0)), p = add(at, mul(out, 0.6));
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z)
      .setRotation(mulQ(q, axisQ(0, 0, 1, Math.PI / 2))).setLinvel(v.x + out.x * 3, 2.5, v.z + out.z * 3));
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(c.wheelW / 2, c.wheelR).setMass(60).setRestitution(0.5).setFriction(0.8).setCollisionGroups(groups(PROP, ALL)), b);
    this.track_item('wheel', b);
    this.events.push({ type: 'wheel' });
  }
  // O an çalışan taşıyıcı (asansör, feribot, döner tabla)
  get lift() { return this.lifts.find(l => l.wait > 0 || l.t > 0) || this.lifts[0]; }
  // Geçidin kapanmasına kalan süre; kapalıyken 0
  gateIn(i) { const g = this.track.gates[i], C = g.kind === 'gulle' ? HAMMER : BRIDGE, t = (this.run + g.phase) % C.every; return Math.max(0, C.free - t); }
  stepMovers() {
    this.lifts.forEach(l => this.stepLift(l)); let bell = false; const p = this.truck.translation();
    for (const { b, o } of this.movers) {
      const q = yawQ(o.yaw);
      if (o.kind === 'gulle') { // her çevrimde bir kez öbür yana savrulur, aralarda vincin yanında bekler
        const u = this.run + o.phase, n = Math.floor(u / HAMMER.every), t = u % HAMMER.every - HAMMER.free, k = clamp(t / (HAMMER.every - HAMMER.free), 0, 1), a = (n & 1 ? -1 : 1) * Math.cos(k * Math.PI) * HAMMER.angle;
        b.setNextKinematicTranslation(add(o, rot(q, V(Math.sin(a) * HAMMER.len, HAMMER.top - Math.cos(a) * HAMMER.len, 0))));
        if (k > 0 && !o.whoosh) { o.whoosh = true; if (Math.hypot(p.x - o.x, p.z - o.z) < 45) this.events.push({ type: 'whoosh' }); } else if (!k) o.whoosh = false;
      } else if (o.kind === 'kapak') {
        const t = (this.run + o.phase) % BRIDGE.every, s = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, a = BRIDGE.angle * s((t - BRIDGE.free) / 2.4) * (1 - s((t - BRIDGE.every + 2.4) / 2.4));
        b.setNextKinematicRotation(mulQ(q, axisQ(1, 0, 0, -a))); if ((t > BRIDGE.free - 2.5 && t < BRIDGE.every - 2) && Math.hypot(p.x - o.x, p.z - o.z) < 40) bell = true;
      } else b.setNextKinematicRotation(mulQ(q, axisQ(0, 0, 1, o.deg * Math.PI / 180 * Math.sin(this.run * 2 * Math.PI / o.every))));
    }
    if (this.movers.length) { this.bridgeBell = bell; if (bell && this.clock > (this.bellT || 0)) { this.bellT = this.clock + 0.5; this.events.push({ type: 'bell' }); } }
    this.blow();
  }
  // Yandan esen sert rüzgâr: önce uyarır, sonra bir süre iter
  blow() {
    const W = this.level.wind; if (!W) return; const n = Math.floor(this.run / W.every), t = this.run % W.every - (W.every - W.dur), dir = (n * 7 + 3) % 5 < 2 ? -1 : 1;
    this.gustDir = t > -1.6 ? dir : 0; const was = this.gust; this.gust = t > 0 ? dir * Math.sin(Math.PI * t / W.dur) ** 0.6 : 0; if (this.gust && !was) this.events.push({ type: 'wind', v: W.dur });
    if (!this.gust) return;
    const push = (b, f, h) => { const q = b.rotation(), r = rot(q, V(-1, 0, 0)), p = add(b.translation(), V(0, h, 0)); b.applyImpulseAtPoint(mul(norm(V(r.x, 0, r.z)), f * this.gust * DT), p, true); };
    for (const u of this.units) push(u.b, u.name === 'tractor' ? W.f * 0.6 : W.f, u.name === 'tractor' ? 1.2 : 1.5);
  }
  stepLift(l) {
    const g = this.wheels.filter(w => !w.lost), on = g.filter(w => w.ground === l.c.handle).length;
    const inside = on === g.length, near = on > 0;
    if (inside && Math.abs(this.speed) < 0.4 && !l.up) l.wait += DT; else if (!l.up) l.wait = 0;
    if (l.wait > 0.5) l.up = true;
    if (l.up && !near) { l.up = false; l.wait = 0; }
    l.t = clamp(l.t + (l.up ? DT : -DT) / l.o.time, 0, 1);
    const k = l.t * l.t * (3 - 2 * l.t);
    l.moving = l.t > 0 && l.t < 1;
    const go = (l.o.go || 0) * k; l.b.setNextKinematicTranslation(V(l.o.x + Math.sin(l.o.yaw) * go, l.o.y + l.o.dh * k, l.o.z + Math.cos(l.o.yaw) * go));
    if (l.o.spin) l.b.setNextKinematicRotation(yawQ(l.o.yaw + l.o.spin * k));
  }

  step(input) {
    for (const it of this.items) { it.p0 = it.p1; it.q0 = it.q1; }
    this.clock += DT;
    if (!this.started && (input.throttle || input.steer)) this.started = true;
    if (this.started) this.run += DT;
    if (this.started && !this.result) this.time += DT;
    this.drive(input);
    this.stepMovers(); this.stepTrain();
    const before = this.units.map(u => u.b.linvel()), cb = this.cargo.map(c => c.body.linvel());
    this.world.step();
    this.units.forEach((u, i) => { const dv = len(sub(u.b.linvel(), add(before[i], V(0, -G * DT, 0)))); if (dv > 0.12) this.crash(u, dv, dot(before[i], u.fwd)); });
    for (const it of this.loosen) { const v = it.body.linvel(), d = Math.abs(len(v) - it.v); it.v = len(v); if (d > 0.8) this.events.push({ type: 'knock', v: d, kind: it.kind });
      if (it.kind === 'brick' && !it.down && len(sub(it.p1, it.home)) > 0.35) { it.down = true; if (!this.result) this.damage = Math.min(1, this.damage + 0.025); } } // devrilen her tuğla biraz hasar
    this.cargo.forEach((c, i) => { const dv = len(sub(c.body.linvel(), cb[i])); if (dv > 0.9) this.events.push({ type: 'knock', v: dv, kind: c.kind }); });
    for (const it of this.items) { it.p1 = { ...it.body.translation() }; it.q1 = { ...it.body.rotation() }; }
    this.judge();
  }
  judge() {
    const pos = this.truck.translation(), beds = this.units.filter(u => u.u.bed).map(u => ({ b: u.u.bed, p: u.b.translation(), inv: conj(u.b.rotation()) }));
    let on = 0;
    for (const c of this.cargo) {
      c.on = beds.some(({ b, p, inv }) => { const l = rot(inv, sub(c.body.translation(), p)); return Math.abs(l.x) < b.half + 0.15 && l.z > b.z0 - 0.1 && l.z < b.z1 + 0.1 && l.y > b.floor && l.y < 5; });
      if (c.on) on++;
      if (!c.splashed && c.body.translation().y < WATER) { c.splashed = true; this.events.push({ type: 'splash', p: c.body.translation() }); }
    }
    if (on < this.cargoOn && !this.result) this.events.push({ type: 'lost' });
    this.cargoOn = on;
    if (this.result) return;
    const z = this.track.zoneData, s = Math.sin(z.yaw), k = Math.cos(z.yaw);
    const wheels = this.wheels.filter(w => !w.lost);
    let inside = 0;
    for (const w of wheels) {
      const p = add(w.unit.b.translation(), rot(w.unit.b.rotation(), V(w.x, 0, w.z))), dx = p.x - z.x, dz = p.z - z.z;
      if (Math.abs(dx * k - dz * s) < z.w / 2 && Math.abs(dx * s + dz * k) < z.l / 2 && Math.abs(p.y - z.y) < 2) inside++;
    }
    const f = this.fwd, face = f.x * s + f.z * k;
    this.inside = inside; this.wheelCount = wheels.length;
    this.inZone = wheels.length > 3 && inside === wheels.length;
    this.wrongWay = this.inZone && z.dir && face < 0.8;
    const still = Math.abs(this.speed) < 0.15 && wheels.every(w => w.contact);
    this.hold = this.inZone && !this.wrongWay && still && on >= this.level.need ? this.hold + DT : 0;
    if (this.hold > 1.5) {
      const lost = this.wheels.some(w => w.lost) || this.damage > 0.3, full = on === this.cargo.length;
      return this.finish({ win: true, stars: 1 + (full && !lost ? 1 : 0) + (this.time <= this.level.par ? 1 : 0), full, lost, fast: this.time <= this.level.par });
    }
    if (pos.y < WATER + 0.5) { this.events.push({ type: 'splash', p: pos }); return this.finish({ win: false, why: 'TIR suya düştü' }); }
    for (const it of this.glass) {
      const o = it.body.translation(), moved = len(sub(o, it.home)) > 0.12;
      if (this.units.some(u => len(sub(u.b.translation(), o)) < 12 && u.cols.some(c => {
        let hit = false;
        this.world.contactPairsWith(c, x => { if (x.parent()?.handle === it.body.handle) { hit = hit || moved; this.world.contactPair(c, x, m => { hit = hit || m.numSolverContacts() > 0; }); } });
        return hit;
      }))) { it.broken = true; this.events.push({ type: 'glass', it }); return this.finish({ win: false, why: 'Camı kırdın!' }); }
    }
    this.flip = this.units.some(u => u.up.y < 0.35) && len(this.truck.linvel()) < 2 ? this.flip + DT : 0;
    if (this.flip > 1.2) return this.finish({ win: false, why: 'TIR devrildi' });
    this.short = on < this.level.need ? this.short + DT : 0;
    if (this.short > 2) return this.finish({ win: false, why: 'Yükün çoğu düştü' });
  }
  finish(r) { this.result = { ...r, time: this.time, cargo: this.cargoOn, total: this.cargo.length, damage: this.damage }; this.events.push({ type: r.win ? 'win' : 'fail' }); }
  free() { this.world.free(); }
}
