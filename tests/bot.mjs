// Deneme sürücüsü: her bölümü kendi başına oynar ve bitirilebildiğini kontrol eder.
// Çalıştırmak için: node tests/bot.mjs [bölüm no] [-v]
import { initPhysics, Sim, DT, CFG, UNITS, RIGS, rot } from '../src/sim.js';
import { LEVELS } from '../src/levels.js';

const AXLE = -1.3, BASE = 3.3; // çekicinin arka dingili ve dingil aralığı
// Çekici merkezine göre bütün tekerleklerin orta noktası
const middle = { tir: -3.15, cift: (2.0 + (-1.1 - 8.2 - 5.3)) / 2 };

export function makeBot(sim, limit) {
  const pts = sim.track.path.map(p => ({ ...p })), z = sim.track.zoneData, off = AXLE - middle[sim.rig];
  if (!pts.at(-1).rev) { // yolun sonunu park yerine bağla
    const s = Math.sin(z.yaw), c = Math.cos(z.yaw);
    for (let i = pts.length; i--;) if ((pts[i].x - z.x) * s + (pts[i].z - z.z) * c > off - 0.5) pts.splice(i, 1); else break;
    pts.push({ x: z.x + s * off, z: z.z + c * off });
  }
  let i = 0;
  return () => {
    const p = sim.truck.translation(), q = sim.truck.rotation();
    const ax = rot(q, { x: 0, y: 0, z: AXLE }), rx = p.x + ax.x, rz = p.z + ax.z;
    const f = rot(q, { x: 0, y: 0, z: 1 }), h = Math.hypot(f.x, f.z), fx = f.x / h, fz = f.z / h;
    const local = t => { const dx = t.x - rx, dz = t.z - rz; return { f: dx * fx + dz * fz, r: -dx * fz + dz * fx, d: Math.hypot(dx, dz) }; };
    const rev = !!pts[i].rev, last = j => j === pts.length - 1 || !!pts[j + 1].rev !== rev;
    const look = rev ? 4 : 4.5 + Math.abs(sim.speed) * 0.35;
    const busy = q => q.lift >= 0 && sim.lifts[q.lift].t < 1 || q.gate >= 0 && !q.go; // beklenecek nokta
    if (pts[i].lift >= 0) { if (!busy(pts[i])) i++; else if (local(pts[i]).f < 0.6) return { throttle: 0, steer: 0, brake: true }; }
    if (pts[i].gate >= 0 && !pts[i].go) { const g = sim.track.gates[pts[i].gate], d = local(pts[i]).f; if (sim.gateIn(pts[i].gate) > (g.kind === 'gulle' ? 7.3 : 8.3) - Math.min(2, Math.abs(sim.speed) * 0.5) && d < 6) pts[i].go = true; else if (d < 4.6) return { throttle: 0, steer: 0, brake: true }; }
    if (pts[i].train && !pts[i].go) { const d = local(pts[i]).f; if (d < 1 && sim.trainIn() > 11.5) pts[i].go = true; else if (d < 1) return { throttle: 0, steer: 0, brake: true }; }
    while (!last(i) && !(pts[i].train && !pts[i].go) && !busy(pts[i]) && local(pts[i]).d < look) i++;
    const l = local(pts[i]), dir = rev ? -1 : 1, left = l.f * dir;
    if (last(i) && left < 0.3) { if (i < pts.length - 1 && Math.abs(sim.speed) < 0.3) i++; return { throttle: 0, steer: 0, brake: true }; }
    let end = left; for (let j = i; !last(j) && end < 60 && !busy(pts[j]) && !(pts[j].train && !pts[j].go); j++) end += Math.hypot(pts[j + 1].x - pts[j].x, pts[j + 1].z - pts[j].z);
    let steer, bend = 0;
    if (rev) { // geri giderken dorseyi çizgi üstünde tut
      let k = i; while (!last(k)) k++; const a = pts[k], b = pts[k - 1], n = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / n, dz = (b.z - a.z) / n;
      const tu = sim.units[1], tp = tu.b.translation(), tf = rot(tu.b.rotation(), { x: 0, y: 0, z: 1 }), bx = tp.x - tf.x * 6.1, bz = tp.z - tf.z * 6.1;
      const e = -(bx - a.x) * dz + (bz - a.z) * dx, ang = (ux, uz, vx, vz) => Math.atan2(-ux * vz * -1 - uz * vx, ux * vx + uz * vz) * -1;
      const head = (x, zz) => Math.atan2(-x * dz + zz * dx, x * dx + zz * dz), aT = head(tf.x, tf.z), g = head(fx, fz) - aT;
      const gd = Math.max(-0.5, Math.min(0.5, 1.4 * (aT - Math.max(-0.35, Math.min(0.35, 0.12 * e)))));
      steer = BASE * (g / 6.1 + 0.6 * (g - gd));
    } else {
      let ahead = i; while (!last(ahead) && Math.hypot(pts[ahead].x - rx, pts[ahead].z - rz) < 16) ahead++;
      bend = Math.abs(Math.atan2(local(pts[ahead]).r, Math.abs(local(pts[ahead]).f)));
      steer = Math.atan(BASE * 2 * l.r / Math.max(l.d * l.d, 9));
    }
    let want = Math.min(limit, bend > 0.5 ? 3.8 : bend > 0.15 ? 6 : 99, Math.sqrt(2 * 1.8 * Math.max(0, end - 0.2)) + 0.25);
    if (rev) want = Math.min(want, 1.8);
    const e = want - sim.speed * dir;
    const max = CFG.steerMax + (CFG.steerFast - CFG.steerMax) * Math.min(1, Math.abs(sim.speed) / 13) ** 0.7;
    return { steer: Math.max(-1, Math.min(1, steer / max)), throttle: dir * (e > 0 ? Math.min(1, e * 0.8) : e < -0.4 ? Math.max(-1, e * 0.5) : 0), brake: false };
  };
}
// Bölüm başına hız sınırları (m/sn)
export const LIMITS = [6, 5, 6, 5, 3.4, 6, 4, 5, 17, 6, 5, 5, 5, 6, 6, 5, 6, 5, 6, 5, 6, 4.5, 5, 5, 4.5];

export function play(k, v = false, limit = LIMITS[k]) {
  const sim = new Sim(LEVELS[k]), bot = makeBot(sim, limit);
  for (let n = 0; n < 260 / DT && !sim.result; n++) {
    sim.step(bot());
    if (v && n % 120 === 0) { const p = sim.truck.translation(); console.log(sim.time.toFixed(0), 'p', p.x.toFixed(1), p.y.toFixed(2), p.z.toFixed(1), 'v', sim.speed.toFixed(1), 'up', sim.units.map(u => u.up.y.toFixed(2)).join('/'), 'mafsal', sim.hitch.toFixed(2), 'yük', sim.cargoOn, 'hasar', sim.damage.toFixed(2), 'teker', sim.wheels.map(w => w.lost ? 'X' : w.contact ? 1 : 0).join(''), sim.inside); }
  }
  const r = sim.result; sim.free(); return r;
}
if (globalThis.process?.argv[1]?.endsWith('bot.mjs')) {
  await initPhysics();
  const only = process.argv[2] > 0 ? [process.argv[2] - 1] : LEVELS.map((_, i) => i), v = process.argv.includes('-v');
  let bad = 0;
  // Yol kendi üstünden ya da çok yakınından geçmesin
  for (const k of only) {
    const sim = new Sim(LEVELS[k]), P = sim.track.path; let run = 0; const at = P.map((p, i) => (run += i ? Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) : 0));
    for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (at[j] - at[i] > 45 && !P[j].rev && !(P[i].tight && P[j].tight) && Math.abs(P[i].y - P[j].y) < 6 && Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z) < (P[i].tight || P[j].tight ? 10.4 : 16)) { console.log('ÇAKIŞMA', k + 1, LEVELS[k].name, at[i].toFixed(0), at[j].toFixed(0)); bad++; i = j = 1e9; }
    // Şeritler başka bir yolun ya da alanın içine girmesin
    const R = sim.track.ribbons, hit = new Set(); R.forEach((a, i) => R.forEach((b, j) => { if (j <= i + 1 || ((a.kind === 'rail' || b.kind === 'rail') && j <= i + 2)) return; for (const p of a.pts) for (const q of b.pts) if (Math.abs(p.y - q.y) < 5 && Math.hypot(p.x - q.x, p.z - q.z) < (a.kind === 'lot' || b.kind === 'lot' ? 0 : (p.w + q.w) / 2 - 0.3)) hit.add(i + '-' + j);
      for (const [l, m] of [[a, b], [b, a]]) if (l.kind === 'lot') { const o = l.pts[0], e = l.pts.at(-1), s = Math.sin(o.yaw), c = Math.cos(o.yaw), len = Math.hypot(e.x - o.x, e.z - o.z); for (const q of m.pts) { const dx = q.x - o.x, dz = q.z - o.z, f = dx * s + dz * c, x = Math.abs(-dx * c + dz * s); if (f > 0.5 && f < len - 0.5 && x < o.w / 2 + q.w / 2 - 0.3 && Math.abs(q.y - o.y) < 5) hit.add(i + '-' + j); } } }));
    if (hit.size) { console.log('YOL İÇ İÇE', k + 1, LEVELS[k].name, [...hit].join(' ')); bad++; }
    sim.free();
  }
  for (const k of only) {
    const r = play(k, v); if (!r?.win) bad++;
    console.log(r?.win ? 'GEÇTİ' : 'KALDI', k + 1, LEVELS[k].name, r ? (r.win ? `${r.stars} yıldız` : r.why) + `, süre ${r.time.toFixed(1)} / ${LEVELS[k].par}, yük ${r.cargo}/${r.total}, hasar ${r.damage.toFixed(2)}` : 'süre doldu');
  }
  process.exit(bad ? 1 : 0);
}
