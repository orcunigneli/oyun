// Yol kurucu: bölümler buradaki komutlarla (road, turn, gap...) parça parça çizilir.
// x: sağa doğru, z: ileri doğru (metre). Kamyonun ileri yönü yaw=0 iken +Z'dir.
const RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

// Sabit engeller: çarpışma kutusu (en, boy, uzunluk)
export const SOLID = {
  container: [2.4, 2.5, 6], block: [1.2, 1.2, 1.2], tires: [1.15, 1.35, 1.15], pipe: [1.5, 1.45, 3.2], pallet: [1.4, 1.5, 1.4],
  silo: [2.8, 5.2, 2.8], dorse: [2.5, 1.7, 9], beton: [0.4, 1.3, 4],
};
// Bir kutunun köşeleri (sağ/ileri eksenli, dünya konumunda)
export const corners = (o, w, l) => { const s = Math.sin(o.yaw), c = Math.cos(o.yaw); return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => ({ x: o.x - c * a * w / 2 + s * b * l / 2, z: o.z + s * a * w / 2 + c * b * l / 2 })); };
const seg = (p, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const within = (p, q) => { let k = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x); k += Math.sign(c); } return Math.abs(k) === 4; };
// İki dönük dikdörtgenin arasındaki en kısa mesafe (iç içeyse 0)
export function apart(A, B) {
  if (A.some(p => within(p, B)) || B.some(p => within(p, A))) return 0;
  let d = 1e9; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) d = Math.min(d, seg(A[i], B[j], B[(j + 1) % 4]), seg(B[i], A[j], A[(j + 1) % 4]));
  return d;
}

export class Track {
  // behind: başlangıçta çekicinin arkasında kalan yol (dorse için yer)
  constructor(behind = 11) {
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0;
    this.w = 7; this.bank = 0;
    this.ribbons = []; this.objects = []; this.path = [];
    this.current = null; this.zoneData = null; this.lots = []; this.coins = []; this.crossing = null;
    this.start = { x: 0, y: 0, z: behind, yaw: 0 };
    this.road(behind - 5); this.path = [];
  }
  // İmlece göre (sağ, ileri) noktasının dünya konumu
  at(x, z, y = 0) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: this.x + s * z - c * x, y: this.y + y, z: this.z + c * z + s * x };
  }
  sample(extra = {}) {
    if (!this.current) { this.current = { kind: 'road', pts: [] }; this.ribbons.push(this.current); }
    this.current.pts.push({ x: this.x, y: this.y, z: this.z, yaw: this.yaw, w: this.w, bank: this.bank, ...extra });
  }
  mark(rev = false) { this.path.push({ x: this.x, y: this.y, z: this.z, rev }); }
  end() { this.current = null; return this; }

  road(len, { dh = 0, w = this.w, bank = this.bank, shape = 'smooth' } = {}) {
    const a = { x: this.x, y: this.y, z: this.z, w: this.w, bank: this.bank };
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    if (!this.current) this.sample();
    const n = Math.max(1, Math.round(len));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.x = a.x + s * len * t; this.z = a.z + c * len * t;
      this.y = a.y + dh * (shape === 'kick' ? t * t : shape === 'linear' ? t : smooth(t));
      this.w = lerp(a.w, w, smooth(t)); this.bank = lerp(a.bank, bank, smooth(t));
      this.sample(); this.mark();
    }
    return this;
  }
  // deg > 0 sağa, deg < 0 sola
  turn(deg, r = 18, { dh = 0 } = {}) {
    const dir = Math.sign(deg), ang = Math.abs(deg) * RAD, y0 = this.y, yaw0 = this.yaw;
    const cen = this.at(dir * r, 0);
    if (!this.current) this.sample();
    const n = Math.max(3, Math.round(ang * r / 1.2));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.yaw = yaw0 - dir * ang * t;
      this.x = cen.x + Math.cos(this.yaw) * dir * r;
      this.z = cen.z - Math.sin(this.yaw) * dir * r;
      this.y = y0 + dh * smooth(t);
      this.sample(); this.mark();
    }
    return this;
  }
  move(len, dh = 0) { const p = this.at(0, len, dh); this.x = p.x; this.y = p.y; this.z = p.z; return this; }
  gap(len, dh = 0) { this.end(); this.move(len, dh); this.mark(); return this; }

  // Geniş alan (park yeri)
  lot(len, w, { path = true } = {}) {
    const w0 = this.w; this.end();
    this.move(0.05); this.w = w; this.sample({ lot: true }); this.current.kind = 'lot';
    const n = Math.round(len / 2), p0 = { x: this.x, z: this.z };
    for (let i = 1; i <= n; i++) {
      this.x = p0.x + Math.sin(this.yaw) * len * i / n; this.z = p0.z + Math.cos(this.yaw) * len * i / n;
      this.sample({ lot: true }); if (path) this.mark();
    }
    this.lots.push({ x: (p0.x + this.x) / 2, z: (p0.z + this.z) / 2, y: this.y, yaw: this.yaw, w, len });
    this.end().move(0.05); this.w = w0;
    return this;
  }
  // Hemzemin geçit: tren belli aralıklarla geçer
  train() {
    this.road(14); this.mark(); this.path.at(-1).train = true; this.road(9); this.crossing = { ...this.at(0, 0), yaw: this.yaw }; return this.road(16);
  }
  // Yan yana iki tahta
  rails(len, { dh = 0, w = 1.1 } = {}) {
    this.end();
    const p0 = { x: this.x, y: this.y, z: this.z }, n = Math.round(len);
    const rib = [-1, 1].map(() => ({ kind: 'rail', pts: [] }));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.x = p0.x; this.y = p0.y; this.z = p0.z; this.move(len * t, dh * smooth(t));
      [-1, 1].forEach((s, k) => { const p = this.at(s * 1.0, 0); rib[k].pts.push({ ...p, yaw: this.yaw, w, bank: 0 }); });
      this.mark();
    }
    this.ribbons.push(...rib);
    return this;
  }
  seesaw(len = 20, h = 1) {
    this.end();
    const p = this.at(0, len / 2, h);
    this.objects.push({ kind: 'seesaw', ...p, yaw: this.yaw, len, h, w: 5 });
    this.move(len); this.mark();
    return this;
  }
  lift(len = 18, dh = 5) {
    this.end();
    const p = this.at(0, len / 2);
    this.objects.push({ kind: 'lift', ...p, yaw: this.yaw, len: len - 0.2, w: 6, dh });
    // Deneme sürücüsü ortada durup yükselmeyi bekler (çekicinin arka dingili ortadan 1.85 m ileride)
    this.move(len / 2 + 1.85); this.mark();
    Object.assign(this.path[this.path.length - 1], { wait: dh, waitY: this.y + dh });
    this.move(len / 2 - 1.85); this.mark();
    this.y += dh;
    return this;
  }
  put(kind, x, z, opt = {}) {
    const p = this.at(x, z, opt.y || 0);
    this.objects.push({ ...opt, kind, ...p, yaw: this.yaw - (opt.rot || 0) * RAD });
    return this;
  }
  // Art arda sağ-sol viraj; ara: aradaki düzlük
  snake(degs, r = 21, gap = 6) { for (const d of degs) this.turn(d, r).road(gap); return this; }
  shift(x) { const p = this.at(x, 0); this.x = p.x; this.z = p.z; return this; }
  // Keskin L viraj: yol genişlemeden, tek parça halinde 90 derece kırılır. dir: 1 sağ, -1 sol
  // Dorse içeriden keser; iç taraftaki tekerlekler kısa bir süre boşluğa sarkar.
  // out: deneme sürücüsünün dışarıdan alma payı
  corner(dir, w = 8, { out = 0.9, r = 6.5 } = {}) {
    const keep = this.w, half = w / 2 + 0.05, from = this.path.length;
    this.road(6, { w }); this.move(half); this.yaw -= dir * Math.PI / 4; this.w = w * Math.SQRT2; this.sample();
    this.yaw -= dir * Math.PI / 4; this.w = w; this.move(half); this.sample();
    // Yol: dıştan gir, r yarıçapıyla dön, dıştan çık (x: çıkış yönüne göre sağ)
    const c = r - out, n = 9, o = this.at(0, -half), far = q => Math.hypot(q.x - o.x, q.z - o.z) > c; // c: dönüş merkezinin köşe ortasına uzaklığı
    this.path = this.path.filter((q, i) => i < from - 6 || far(q));
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; this.way(dir * (c - r * Math.sin(a)), -half + c - r * Math.cos(a)); }
    const after = this.path.length; this.road(6, { w: keep }); this.path = this.path.filter((q, i) => i < after || far(q));
    return this;
  }
  // Yolun iki yanında (ya da tek yanında) sabit beton duvar; open: aradaki boşluk (TIR 2.5 m geniş)
  walls(len, open = 3.6, { side = 0, h = 1.3 } = {}) {
    const z = -len / 2; for (const s of side ? [side] : [-1, 1]) this.put('beton', s * (open / 2 + 0.2), z, { size: [0.4, h, len] });
    return this;
  }
  // Zikzak: çıkmaz alana gir, yandaki yoldan geri geri in (ya da çık), sonra ileri devam et
  zigzag(dir, len, { dh = 0, off = 11, w = 6.5, area = 54 } = {}) {
    const x0 = this.path.length, ws = (z0, z1, xa, xb, za, zb) => { for (let z = z0; z <= z1; z += 2) this.way(lerp(xa, xb, smooth(Math.min(1, Math.max(0, (z - za) / (zb - za))))), z); };
    this.end().w = w; this.shift(dir * off / 2).lot(area, off + 9, { path: false }).end();
    const h = dir * off / 2; ws(-area + 2, -6, -h, h, -area + 2, -area + 28);
    this.put('barrier', -h, -1).put('barrier', h, -1).put('arrow', h, -area + 6, { rot: 180 }).put('arrow', -h, -area + 9, { rot: dir * 25 });
    this.shift(h).move(-area); this.way(0, 0, true); // arka yol
    this.yaw += Math.PI; this.road(len, { dh, w }); this.path.length -= Math.max(1, Math.round(len)); this.end(); this.yaw -= Math.PI;
    this.shift(h).move(-area).lot(area, off + 9, { path: false }).end();
    this.way(-h, -area + 13, true); this.put('barrier', -h, -area + 1).put('barrier', h, -area + 1).put('arrow', h, -8);
    ws(-area + 22, 0, -h, h, -area + 20, -6);
    this.shift(h); for (let i = x0; i < this.path.length; i++) this.path[i].tight = true;
    return this;
  }
  // Yılan gibi yol: duvarlar bir sağda (1) bir solda (-1), kalan boşluktan geçilir
  slalom(sides, { gap = 28, w = 11, n = 6, off = n / 2 } = {}) {
    this.road(14, { w }); const L = 12 + gap * (sides.length - 1) + 22, x0 = this.path.length;
    this.road(L); this.path.length = x0;
    const at = i => -L + 12 + i * gap, pts = [[-L, 0], ...sides.map((s, i) => [at(i), -s * off]), [0, 0]];
    sides.forEach((s, i) => this.put('wall', s * (w / 2 - n / 2 - 0.1), at(i), { n }));
    for (let z = -L + 2; z <= 0; z += 2) { let k = 0; while (k < pts.length - 2 && z > pts[k + 1][0]) k++; const [a, xa] = pts[k], [b, xb] = pts[k + 1]; this.way(lerp(xa, xb, smooth(Math.min(1, Math.max(0, (z + 5 - a) / (b - a))))), z); }
    return this;
  }
  // İki poster arasından geçiş; open: aradaki boşluk (TIR 2.5 m geniş)
  gate(x, z, open = 4.4, rot = 180) { return this.put('poster', x - open / 2 - 1.15, z, { rot }).put('poster', x + open / 2 + 1.15, z, { rot }); }
  // Park yerinin iki yanına boydan boya poster dizer; half: ortadan postere uzaklık
  aisle(x, z, half = 2.7, along = [-4.5, 0, 4.5]) { for (const a of along) this.put('poster', x - half, z + a, { rot: -90 }).put('poster', x + half, z + a, { rot: 90 }); return this; }
  // Bölüm kurulunca: park alanları doldurulur, yola altınlar dizilir
  finish(wide = 0) {
    let seed = 13 + this.path.length * 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const taken = this.objects.filter(o => !['arrow', 'seesaw', 'lift'].includes(o.kind)).map(o => { const z = o.size || SOLID[o.kind] || (o.kind === 'wall' ? [o.n || 4, 2, 0.5] : o.kind === 'barrier' ? [4, 1, 0.5] : o.kind === 'poster' ? [2.4, 2, 0.8] : [0.6, 1, 0.6]); return corners(o, z[0], z[2]); });
    const Z = this.zoneData, zone = corners(Z, Z.w + 1.4, Z.l + 3);
    const line = []; this.path.forEach((p, i) => { const q = this.path[i - 1], n = q ? Math.min(40, Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 1.5)) : 1; for (let j = 1; j <= n; j++) line.push(q ? { x: lerp(q.x, p.x, j / n), z: lerp(q.z, p.z, j / n) } : p); });
    // Manevra uçlarında kabin ve dorsenin taşan kısmı için de yer kalsın
    this.path.forEach((p, i) => { const q = this.path[i - 1], n = this.path[i + 1]; if (!q || !n || !!p.rev === !!n.rev) return; const d = Math.hypot(p.x - q.x, p.z - q.z) || 1; for (let j = 1; j <= (p.rev ? 11 : 6); j++) line.push({ x: p.x + (p.x - q.x) / d * j, z: p.z + (p.z - q.z) / d * j }); });
    for (const L of this.lots) {
      const near = line.filter(p => Math.hypot(p.x - L.x, p.z - L.z) < L.len / 2 + 12), s = Math.sin(L.yaw), c = Math.cos(L.yaw);
      const kinds = ['container', 'dorse', 'container', 'silo', 'pipe', 'tires', 'pallet', 'tires', 'pallet', 'pipe'];
      for (let i = 0; i < 260; i++) {
        const kind = kinds[Math.min(9, Math.floor(i / 26))], turn = kind === 'tires' || kind === 'pallet' || kind === 'dorse' ? 0 : rnd() < 0.3 ? 1 : 0, z = SOLID[kind];
        const hw = (turn ? z[2] : z[0]) / 2 + 0.25, hl = (turn ? z[0] : z[2]) / 2 + 0.4; if (hw * 2 > L.w - 1) continue;
        const side = rnd() < 0.5 ? -1 : 1, x = side * (L.w / 2 - hw - (rnd() < 0.7 ? 0 : rnd() * (L.w / 2 - hw))), f = (rnd() - 0.5) * (L.len - hl * 2);
        const o = { kind, x: L.x + s * f - c * x, y: L.y, z: L.z + c * f + s * x, yaw: L.yaw + (turn ? Math.PI / 2 : 0), color: rnd() < 0.5 ? 1 : 0, auto: true }, q = corners(o, z[0], z[2]);
        if (near.some(p => apart(q, corners({ ...p, yaw: L.yaw }, 0.1, 0.1)) < 2.7 + wide) || apart(q, zone) < 0.3 || taken.some(t => apart(q, t) < 0.35)) continue;
        taken.push(q); this.objects.push(o);
      }
    }
    // Altınlar doğru çizgiyi de gösterir
    const P = this.path.filter(p => !p.rev && Math.hypot(p.x - Z.x, p.z - Z.z) > 14); let run = 0, next = 14, total = 0;
    for (let i = 1; i < P.length; i++) total += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z);
    for (let i = 1; i < P.length && this.coins.length < 10; i++) { run += Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); if (run >= next) { next += (total - 20) / 10; this.coins.push({ x: P[i].x, y: P[i].y, z: P[i].z }); } }
    return this;
  }
  way(x, z, rev = false) { const p = this.at(x, z); this.path.push({ ...p, rev }); return this; }
  // Park yeri. dir: true ise ok yönüne bakmak gerekir
  zone(x, z, rot = 0, { dir = false, w = 3.9, l = 13.4 } = {}) {
    this.zoneData = { ...this.at(x, z), yaw: this.yaw - rot * RAD, w, l, dir };
    return this;
  }
}

// Şeridi üçgenlere çevirir (fizik ve görüntü aynı şekli kullanır)
export function ribbonMesh(pts, thick = 0.8) {
  const v = [], top = [], side = [];
  for (const p of pts) {
    const rx = -Math.cos(p.yaw), rz = Math.sin(p.yaw), cb = Math.cos(p.bank * RAD), sb = Math.sin(p.bank * RAD);
    const h = p.w / 2;
    for (const [s, d] of [[-1, 0], [1, 0], [-1, thick], [1, thick]])
      v.push(p.x + rx * s * h * cb, p.y - s * h * sb - d, p.z + rz * s * h * cb);
  }
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const a = i * 4, b = a + 4;
    top.push(a, b + 1, b, a, a + 1, b + 1);
    side.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3); // alt
    side.push(a, b, b + 2, a, b + 2, a + 2);             // sol
    side.push(a + 1, b + 3, b + 1, a + 1, a + 3, b + 3); // sağ
  }
  const e = (n - 1) * 4;
  side.push(0, 2, 3, 0, 3, 1, e, e + 3, e + 2, e, e + 1, e + 3);
  return { v: new Float32Array(v), top, side };
}
