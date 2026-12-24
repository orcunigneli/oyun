// Fizik: kamyon, yük, yol. Ekrandan bağımsızdır, bu yüzden testlerde tarayıcısız da çalışır.
import RAPIER from '../lib/rapier.mjs';
import { Track, ribbonMesh } from './track.js';

export const DT = 1 / 120;
const G = 9.81;
export const WATER = -11;
const GROUND = 1, TRUCK = 2, CARGO = 4, PROP = 8, ALL = 0xffff;
const groups = (m, f) => ((m << 16) | f) >>> 0;

// ---- Kamyon ayarları (oynanışı değiştirmek için buraya bak) ----
export const TRUCK_CFG = {
  mass: 6000, comY: 1.15, comZ: -0.35,
  wheelR: 0.52, wheelW: 0.36, mountY: 0.35, travel: 0.55,
  stiffness: 72000, damping: 5000, grip: 1.0,
  engine: 36000, power: 230000, reverse: 24000, brake: 48000, maxSpeed: 17, maxReverse: 5,
  steerMax: 0.62, steerFast: 0.25, steerRate: 1.7,
  breakSpeed: 9,
  wheels: [[1, 3.1], [-1, 3.1], [1, -2.0], [-1, -2.0], [1, -3.3], [-1, -3.3]], // [yan, ileri]
  bed: { floor: 0.5, z0: -4.6, z1: 1.85, half: 1.25, rail: 0.36 },
};
export const CARGO_TYPES = {
  crate: { shape: 'box', size: [1, 1, 1], mass: 220 },
  fridge: { shape: 'box', size: [0.95, 2.1, 0.95], mass: 280 },
  barrel: { shape: 'cyl', size: [0.45, 1.15], mass: 180 },
  ball: { shape: 'ball', size: [0.52], mass: 120 },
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
    this.track = new Track();
    level.build(this.track);
    this.world = new RAPIER.World(V(0, -G, 0));
    this.world.timestep = DT;
    this.items = [];   // hareketli nesneler (görüntü bunları izler)
    this.events = [];  // ses ve efektler için
    this.time = 0; this.clock = 0; this.started = false;
    this.steer = 0; this.speed = 0; this.hold = 0; this.flip = 0; this.short = 0;
    this.parked = false; this.result = null; this.lastV = V(0, 0, 0);
    this.buildTrack();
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
    for (const r of this.track.ribbons) {
      const m = ribbonMesh(r.pts);
      w.createCollider(RAPIER.ColliderDesc.trimesh(m.v, new Uint32Array([...m.top, ...m.side]), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(0.9).setCollisionGroups(g));
    }
    const fixed = (desc, o, dy) => w.createCollider(desc.setTranslation(o.x, o.y + dy, o.z).setRotation(yawQ(o.yaw)).setFriction(0.5).setCollisionGroups(g));
    for (const o of this.track.objects) {
      if (o.kind === 'container') fixed(RAPIER.ColliderDesc.cuboid(1.2, 1.25, 3), o, 1.25);
      else if (o.kind === 'barrier') fixed(RAPIER.ColliderDesc.cuboid(2, 0.45, 0.25), o, 0.45);
      else if (o.kind === 'bump') {
        const c = w.createCollider(RAPIER.ColliderDesc.cylinder(3.4, 0.7).setTranslation(o.x, o.y - 0.43, o.z)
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
        const c = w.createCollider(RAPIER.ColliderDesc.cuboid(o.w / 2, 0.2, o.len / 2).setTranslation(0, -0.2, 0).setFriction(0.9)
          .setCollisionGroups(groups(GROUND, ALL & ~GROUND)), b);
        this.lift = { b, c, o, t: 0, wait: 0, up: false };
        this.track_item('lift', b, { len: o.len, w: o.w, dh: o.dh });
      }
    }
  }
  buildTruck() {
    const c = TRUCK_CFG, s = this.track.start, m = c.mass, w = this.world;
    const desc = RAPIER.RigidBodyDesc.dynamic().setTranslation(s.x, s.y + 0.72, s.z).setRotation(yawQ(s.yaw)).setCanSleep(false)
      .setAdditionalMassProperties(m, V(0, c.comY, c.comZ), V(m * 6.6, m * 6.8, m * 0.95), { x: 0, y: 0, z: 0, w: 1 }).setLinearDamping(0.02).setAngularDamping(0.15);
    const b = this.truck = w.createRigidBody(desc);
    this.invI = V(1 / (m * 6.6), 1 / (m * 6.8), 1 / (m * 0.95));
    const col = (hx, hy, hz, x, y, z) => w.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
      .setDensity(0).setFriction(0.45).setCollisionGroups(groups(TRUCK, ALL)), b);
    const { floor, z0, z1, half, rail } = c.bed, zc = (z0 + z1) / 2, hl = (z1 - z0) / 2;
    col(0.85, 0.14, 4.5, 0, 0.04, 0);                          // şasi
    col(half, 0.12, hl, 0, floor - 0.12, zc);                  // kasa tabanı
    col(0.06, rail / 2, hl, half - 0.06, floor + rail / 2, zc); // yan kapaklar
    col(0.06, rail / 2, hl, -half + 0.06, floor + rail / 2, zc);
    col(half, rail / 2, 0.06, 0, floor + rail / 2, z0 + 0.06);  // arka kapak
    col(half, 0.95, 0.06, 0, floor + 0.95, z1);                 // ön siper
    col(1.2, 1.15, 1.2, 0, 1.25, 3.3);                          // kabin
    col(1.2, 0.25, 0.2, 0, 0.15, 4.5);                          // tampon
    this.truckItem = this.track_item('truck', b);
    this.wheelShape = new RAPIER.Cylinder(c.wheelW / 2, c.wheelR);
    this.wheels = c.wheels.map(([side, z]) => ({ x: side * 1.02, z, len: c.travel - 0.12, spin: 0, contact: false, lost: false, front: z > 0, steer: 0, slip: 0 }));
  }
  buildCargo() {
    const { floor } = TRUCK_CFG.bed, tp = this.truck.translation(), tq = this.truck.rotation();
    this.cargo = this.level.cargo.map(([type, x, z, layer = 0]) => {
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
  effMass(q, com, p, n) {
    const rn = rot(conj(q), cross(sub(p, com), n));
    return 1 / (1 / TRUCK_CFG.mass + rn.x * rn.x * this.invI.x + rn.y * rn.y * this.invI.y + rn.z * rn.z * this.invI.z);
  }

  drive(input) {
    const c = TRUCK_CFG, b = this.truck, pos = b.translation(), q = b.rotation(), com = b.worldCom();
    const up = rot(q, V(0, 1, 0)), fwd = rot(q, V(0, 0, 1)), left = rot(q, V(1, 0, 0));
    const v = this.speed = dot(b.linvel(), fwd), av = Math.abs(v);
    // Direksiyon: hız arttıkça daha az kırılır
    const max = c.steerMax + (c.steerFast - c.steerMax) * clamp(av / 13, 0, 1) ** 0.7;
    const target = clamp(input.steer, -1, 1) * max;
    this.steer += clamp(target - this.steer, -c.steerRate * DT, c.steerRate * DT);
    // Gaz ve fren
    let engine = 0, brake = 0; const t = this.result ? 0 : clamp(input.throttle, -1, 1);
    if (input.brake || this.result) brake = 1;
    else if (t > 0) { if (v < -0.4) brake = 1; else if (v < c.maxSpeed) engine = t * Math.min(c.engine, c.power / Math.max(av, 1)); }
    else if (t < 0) { if (v > 0.4) brake = -t; else if (v > -c.maxReverse) engine = t * c.reverse; }
    else brake = av < 0.6 ? 1 : 0.07;
    this.braking = brake > 0.2; this.reversing = v < -0.3 && t <= 0; this.engineLoad = Math.abs(engine) / c.engine;
    const driven = this.wheels.filter(w => !w.front && !w.lost && w.contact).length || 1;
    const inContact = this.wheels.filter(w => w.contact).length || 1;
    const spinQ = mulQ(q, axisQ(0, 0, 1, Math.PI / 2));
    const down = mul(up, -1);

    for (const w of this.wheels) {
      if (w.lost) { w.contact = false; continue; }
      w.steer = w.front ? -this.steer : 0;
      const top = add(pos, rot(q, V(w.x, c.mountY, w.z)));
      const wq = w.front ? mulQ(mulQ(q, axisQ(0, 1, 0, w.steer)), axisQ(0, 0, 1, Math.PI / 2)) : spinQ;
      const hit = this.world.castShape(top, wq, down, this.wheelShape, 0, c.travel, false, undefined, groups(ALL, GROUND));
      const was = w.contact;
      w.contact = !!hit; w.slip = 0;
      if (!hit) { w.len = Math.min(c.travel, w.len + 3 * DT); w.spin += w.w0 * DT || 0; continue; }
      const L = hit.time_of_impact;
      w.len = L;
      let n = hit.normal1; if (dot(n, up) < 0) n = mul(n, -1);
      if (len(n) < 0.5) n = up;
      const p = hit.witness1.x === undefined ? add(top, mul(down, L + c.wheelR)) : hit.witness1;
      const gb = hit.collider.parent(), dyn = gb && gb.isDynamic();
      const gv = gb ? this.velAt(gb, gb.worldCom(), p) : V(0, 0, 0);
      let rv = sub(this.velAt(b, com, p), gv);
      const vn = dot(rv, n);
      if (!was && -vn > c.breakSpeed && !this.result) { this.loseWheel(w, top); continue; }
      if (!was && -vn > 2.5) this.events.push({ type: 'land', v: -vn });
      const x = c.travel - L;
      let F = c.stiffness * x - c.damping * vn;
      if (L < 0.12) F += c.stiffness * 4 * (0.12 - L); // dayanma takozu
      F = clamp(F, 0, 120000) * Math.max(0.2, dot(n, up));
      const jn = F * DT;
      const push = (j) => { b.applyImpulseAtPoint(j, p, true); if (dyn) gb.applyImpulseAtPoint(mul(j, -1), p, true); };
      push(mul(n, jn));
      // Sürtünme: yanal kaymayı ve frenleri tekerleğin tutuşu kadar uygula
      const wf = w.front ? rot(q, V(Math.sin(w.steer), 0, Math.cos(w.steer))) : fwd;
      const f = norm(sub(wf, mul(n, dot(wf, n)))), s = cross(n, f);
      rv = sub(this.velAt(b, com, p), gv);
      const share = Math.min(1, 2 / inContact), gdt = V(0, -G * DT, 0);
      let js = -(dot(rv, s) + dot(gdt, s)) * this.effMass(q, com, p, s) * share;
      const vf = dot(rv, f);
      let jf = 0;
      if (brake > 0) {
        const want = -(vf + dot(gdt, f)) * this.effMass(q, com, p, f) * share, cap = c.brake * brake * DT / inContact;
        jf = clamp(want, -cap, cap);
      } else if (!w.front) jf = engine * DT / driven;
      const cap = c.grip * jn, mag = Math.hypot(js, jf);
      if (mag > cap) { const k = cap / mag; js *= k; jf *= k; w.slip = 1 - k; }
      push(add(mul(s, js), mul(f, jf)));
      w.w0 = vf / c.wheelR; w.spin += w.w0 * DT; w.p = p;
    }
    this.up = up; this.fwd = fwd; this.left = left;
  }
  loseWheel(w, at) {
    w.lost = true; w.contact = false;
    const v = this.truck.linvel(), q = this.truck.rotation(), c = TRUCK_CFG;
    const out = rot(q, V(Math.sign(w.x), 0, 0)), p = add(at, mul(out, 0.6));
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z)
      .setRotation(mulQ(q, axisQ(0, 0, 1, Math.PI / 2))).setLinvel(v.x + out.x * 3, 2.5, v.z + out.z * 3));
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(c.wheelW / 2, c.wheelR).setMass(60).setRestitution(0.5).setFriction(0.8).setCollisionGroups(groups(PROP, ALL)), b);
    this.track_item('wheel', b);
    this.events.push({ type: 'wheel' });
  }
  stepLift() {
    const l = this.lift; if (!l) return;
    const g = this.wheels.filter(w => !w.lost);
    const d = sub(this.truck.translation(), l.b.translation());
    const inside = Math.abs(dot(d, V(Math.sin(l.o.yaw), 0, Math.cos(l.o.yaw)))) < l.o.len / 2 - 3.6 && g.every(w => w.contact);
    const near = Math.hypot(d.x, d.z) < l.o.len / 2 + 6;
    if (inside && Math.abs(this.speed) < 0.4 && !l.up) l.wait += DT; else if (!l.up) l.wait = 0;
    if (l.wait > 0.5) l.up = true;
    if (l.up && !near) { l.up = false; l.wait = 0; }
    l.t = clamp(l.t + (l.up ? DT : -DT) / 5, 0, 1);
    const k = l.t * l.t * (3 - 2 * l.t);
    l.moving = l.t > 0 && l.t < 1;
    l.b.setNextKinematicTranslation(V(l.o.x, l.o.y + l.o.dh * k, l.o.z));
  }

  step(input) {
    for (const it of this.items) { it.p0 = it.p1; it.q0 = it.q1; }
    this.clock += DT;
    if (!this.started && (input.throttle || input.steer)) this.started = true;
    if (this.started && !this.result) this.time += DT;
    this.drive(input);
    this.stepLift();
    const before = this.truck.linvel();
    this.world.step();
    const after = this.truck.linvel(), dv = len(sub(after, add(before, V(0, -G * DT, 0))));
    if (dv > 0.35) this.events.push({ type: 'hit', v: dv });
    for (const it of this.items) { it.p1 = { ...it.body.translation() }; it.q1 = { ...it.body.rotation() }; }
    this.judge();
  }
  judge() {
    const pos = this.truck.translation(), inv = conj(this.truck.rotation()), b = TRUCK_CFG.bed;
    let on = 0;
    for (const c of this.cargo) {
      const l = rot(inv, sub(c.body.translation(), pos));
      c.on = Math.abs(l.x) < b.half + 0.15 && l.z > b.z0 - 0.1 && l.z < b.z1 + 0.1 && l.y > b.floor && l.y < 5;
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
      const p = add(pos, rot(this.truck.rotation(), V(w.x, 0, w.z))), dx = p.x - z.x, dz = p.z - z.z;
      if (Math.abs(dx * k - dz * s) < z.w / 2 && Math.abs(dx * s + dz * k) < z.l / 2 && Math.abs(p.y - z.y) < 2) inside++;
    }
    const f = this.fwd, face = f.x * s + f.z * k;
    this.inZone = inside === wheels.length;
    this.wrongWay = this.inZone && z.dir && face < 0.8;
    const still = Math.abs(this.speed) < 0.15 && wheels.every(w => w.contact);
    this.hold = this.inZone && !this.wrongWay && still && on >= this.level.need ? this.hold + DT : 0;
    if (this.hold > 1.5) {
      const lost = this.wheels.some(w => w.lost), full = on === this.cargo.length;
      return this.finish({ win: true, stars: 1 + (full && !lost ? 1 : 0) + (this.time <= this.level.par ? 1 : 0), full, lost, fast: this.time <= this.level.par });
    }
    if (pos.y < WATER + 0.5) { this.events.push({ type: 'splash', p: pos }); return this.finish({ win: false, why: 'Kamyon suya düştü' }); }
    this.flip = this.up.y < 0.35 && len(this.truck.linvel()) < 2 ? this.flip + DT : 0;
    if (this.flip > 1.2) return this.finish({ win: false, why: 'Kamyon devrildi' });
    this.short = on < this.level.need ? this.short + DT : 0;
    if (this.short > 2) return this.finish({ win: false, why: 'Yükün çoğu düştü' });
  }
  finish(r) { this.result = { ...r, time: this.time, cargo: this.cargoOn, total: this.cargo.length }; this.events.push({ type: r.win ? 'win' : 'fail' }); }
  free() { this.world.free(); }
}
