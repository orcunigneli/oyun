// Deneme sürücüsü: her bölümü kendi başına oynar ve bitirilebildiğini kontrol eder.
// Çalıştırmak için: node tests/bot.mjs [bölüm no] [-v]
import { initPhysics, Sim, DT, rot } from '../src/sim.js';
import { LEVELS } from '../src/levels.js';

export function makeBot(sim, speedLimit) {
  const pts = [...sim.track.path], z = sim.track.zoneData;
  if (!pts.at(-1).rev) { // yolun sonunu park yerine bağla
    const s = Math.sin(z.yaw), c = Math.cos(z.yaw);
    for (let i = pts.length; i--;) if ((pts[i].x - z.x) * s + (pts[i].z - z.z) * c > -3) pts.splice(i, 1); else break;
    pts.push({ x: z.x - s * 2.65, z: z.z - c * 2.65 });
  }
  let i = 0;
  return () => {
    const p = sim.truck.translation(), q = sim.truck.rotation();
    const ax = rot(q, { x: 0, y: 0, z: -2.65 }), rx = p.x + ax.x, rz = p.z + ax.z;
    const f = rot(q, { x: 0, y: 0, z: 1 }), h = Math.hypot(f.x, f.z), fx = f.x / h, fz = f.z / h;
    const local = t => { const dx = t.x - rx, dz = t.z - rz; return { f: dx * fx + dz * fz, r: -dx * fz + dz * fx, d: Math.hypot(dx, dz) }; };
    const rev = !!pts[i].rev, last = j => j === pts.length - 1 || !!pts[j + 1].rev !== rev;
    const look = rev ? 4 : 5 + Math.abs(sim.speed) * 0.35;
    if (pts[i].wait) { // asansör: dur ve yukarı çıkana kadar bekle
      const l = local(pts[i]);
      if (l.f < 1.5 && p.y < pts[i].waitY) return { throttle: 0, steer: 0, brake: true };
    }
    while (!last(i) && !(pts[i].wait && p.y < pts[i].waitY) && local(pts[i]).d < look) i++;
    const l = local(pts[i]), dir = rev ? -1 : 1, left = l.f * dir;
    if (last(i) && left < 0.3) { if (i < pts.length - 1) { if (Math.abs(sim.speed) < 0.3) i++; } return { throttle: 0, steer: 0, brake: true }; }
    // hedef noktadan geçen yay
    let end = left; for (let j = i; !last(j) && end < 60 && !pts[j].wait; j++) end += Math.hypot(pts[j + 1].x - pts[j].x, pts[j + 1].z - pts[j].z);
    let ahead = i; while (!last(ahead) && Math.hypot(pts[ahead].x - rx, pts[ahead].z - rz) < 16) ahead++;
    const bend = Math.abs(Math.atan2(local(pts[ahead]).r, Math.abs(local(pts[ahead]).f)));
    const steer = Math.atan(5.75 * 2 * l.r / Math.max(l.d * l.d, 9)) ;
    let want = Math.min(speedLimit(i, pts), bend > 0.15 ? 7.5 : 99, Math.sqrt(2 * 2.2 * Math.max(0, end - 0.2)) + 0.25);
    if (rev) want = Math.min(want, 2.2);
    const e = want - sim.speed * dir;
    const max = 0.62 + (0.25 - 0.62) * Math.min(1, Math.abs(sim.speed) / 13) ** 0.7;
    return { steer: Math.max(-1, Math.min(1, steer / max)), throttle: dir * (e > 0 ? Math.min(1, e * 0.8) : Math.max(-1, e * 0.5) * (e < -0.4 ? 1 : 0)), brake: false };
  };
}
// Bölüm başına hız sınırları (m/sn)
export const LIMITS = [9, 6, 8, 5.5, 5, 6, 0, 7];
export const limitFor = k => k === 6 ? () => 14 : () => LIMITS[k];

export function play(k, v = false, limit = limitFor(k)) {
  const sim = new Sim(LEVELS[k]), bot = makeBot(sim, limit);
  for (let n = 0; n < 200 / DT && !sim.result; n++) {
    sim.step(bot());
    if (v && n % 120 === 0) { const p = sim.truck.translation(); console.log(sim.time.toFixed(0), 'p', p.x.toFixed(1), p.y.toFixed(2), p.z.toFixed(1), 'v', sim.speed.toFixed(1), 'up', sim.up.y.toFixed(2), 'yük', sim.cargoOn, 'teker', sim.wheels.map(w => w.lost ? 'X' : w.contact ? 1 : 0).join(''), sim.inZone ? 'ALAN' : ''); }
  }
  const r = sim.result; sim.free(); return r;
}
if (globalThis.process?.argv[1]?.endsWith('bot.mjs')) {
  await initPhysics();
  const only = process.argv[2] > 0 ? [process.argv[2] - 1] : LEVELS.map((_, i) => i), v = process.argv.includes('-v');
  let bad = 0;
  for (const k of only) {
    const t = Date.now(), r = play(k, v); if (!r?.win) bad++;
    console.log(r?.win ? 'GEÇTİ ' : 'KALDI ', k + 1, LEVELS[k].name, JSON.stringify(r), 'par', LEVELS[k].par, `(${Date.now() - t}ms)`);
  }
  process.exit(bad ? 1 : 0);
}
