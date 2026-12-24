// Yol kurucu: bölümler buradaki komutlarla (road, turn, gap...) parça parça çizilir.
// x: sağa doğru, z: ileri doğru (metre). Kamyonun ileri yönü yaw=0 iken +Z'dir.
const RAD = Math.PI / 180;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

export class Track {
  // behind: başlangıçta çekicinin arkasında kalan yol (dorse için yer)
  constructor(behind = 11) {
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0;
    this.w = 7; this.bank = 0;
    this.ribbons = []; this.objects = []; this.path = [];
    this.current = null; this.zoneData = null;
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
    const w0 = this.w;
    this.move(0.05); this.w = w; this.sample({ lot: true });
    const n = Math.round(len / 2), p0 = { x: this.x, z: this.z };
    for (let i = 1; i <= n; i++) {
      this.x = p0.x + Math.sin(this.yaw) * len * i / n; this.z = p0.z + Math.cos(this.yaw) * len * i / n;
      this.sample({ lot: true }); if (path) this.mark();
    }
    this.move(0.05); this.w = w0;
    return this;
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
  // Keskin L köşe: kare bir alana girilir, 90 derece dönülüp yandan çıkılır. dir: 1 sağ, -1 sol
  corner(dir, size = 16) {
    const w = this.w, r = size / 2; this.end();
    this.lot(size, size, { path: false }); this.w = w;
    for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; this.way(dir * r * (1 - Math.cos(a)), -size + r * Math.sin(a)); }
    this.put('container', -dir * (r - 1.5), -1.6, { rot: 90, color: dir > 0 ? 1 : 0 });
    this.end().move(-r); this.yaw -= dir * Math.PI / 2;
    return this.move(r);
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
  slalom(sides, { gap = 28, w = 11, n = 5, off = 2.7 } = {}) {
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
