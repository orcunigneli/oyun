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
// Ayıran eksen: A'nın kenar yönlerinden birinde izdüşümler ayrıksa kutular değmiyordur
const split = (A, B) => [0, 1].some(i => { const nx = A[i + 1].z - A[i].z, nz = A[i].x - A[i + 1].x, P = Q => Q.map(p => p.x * nx + p.z * nz), a = P(A), b = P(B); return Math.max(...a) < Math.min(...b) || Math.max(...b) < Math.min(...a); });
// İki dönük dikdörtgenin arasındaki en kısa mesafe (iç içeyse 0)
export function apart(A, B) {
  if (!split(A, B) && !split(B, A)) return 0;
  let d = 1e9; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) d = Math.min(d, seg(A[i], B[j], B[(j + 1) % 4]), seg(B[i], A[j], A[(j + 1) % 4]));
  return d;
}

export class Track {
  // behind: başlangıçta çekicinin arkasında kalan yol (dorse için yer)
  constructor(behind = 11, y = 0) {
    this.x = 0; this.y = y; this.z = 0; this.yaw = 0;
    this.w = 5.4; this.bank = 0;
    this.ribbons = []; this.objects = []; this.path = [];
    this.current = null; this.zoneData = null; this.lots = []; this.pits = []; this.crossing = null; this.gates = []; this.lamps = []; this.slick = false;
    this.start = { x: 0, y, z: behind, yaw: 0 };
    this.road(behind - 5); this.path = [];
  }
  // İmlece göre (sağ, ileri) noktasının dünya konumu
  at(x, z, y = 0) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: this.x + s * z - c * x, y: this.y + y, z: this.z + c * z + s * x };
  }
  sample(extra = {}) {
    if (!this.current) { this.current = { kind: 'road', pts: [], ice: this.slick }; this.ribbons.push(this.current); }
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
  // wall: iki yanına beton duvar örer; dorse içeriden kestiği için biraz dıştan alınmalı
  turn(deg, r = 18, { dh = 0, wall = false, out = wall ? 0.7 : 0 } = {}) {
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
      this.sample(); if (out) this.way(-dir * out, 0); else this.mark();
      if (wall && i % 3 === 2) for (const k of [-1, 1]) this.put('beton', k * (this.w / 2 - 0.2), 0, { size: [0.4, 1.3, (r - k * dir * this.w / 2) * ang / n * 3 + 0.1] });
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
  // Hemzemin geçit. first: ilk trenin geçide varacağı an (sn); hızlı gelen önünden geçer, geç kalan bekler
  train(first = 10.5) {
    this.road(14); this.mark(); this.path.at(-1).train = true; this.road(9); this.current.calm = this.current.pts.length; // geçide kadar tam gaz gidilir, engel konmaz
    this.crossing = { ...this.at(0, 0), yaw: this.yaw, first }; return this.road(16);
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
  // Bundan sonraki yol buzlu (true) ya da kuru (false)
  ice(on = true) { this.end(); this.slick = on; return this; }
  // Yolun üstünden sallanan gülle. phase: çevrimin neresinden başladığı (sn)
  hammer(phase = 0) {
    this.road(8); this.path.at(-1).gate = this.gates.length; this.road(8);
    const g = { kind: 'gulle', ...this.at(0, 0), yaw: this.yaw, phase }; this.gates.push(g); this.objects.push(g); return this.road(10);
  }
  // Belli aralıklarla havaya kalkan köprü
  drawbridge(len = 15, phase = 0) {
    this.road(8); this.path.at(-1).gate = this.gates.length; this.road(5); this.end();
    const g = { kind: 'kapak', ...this.at(0, 0), yaw: this.yaw, len, w: this.w, phase }; this.gates.push(g); this.objects.push(g);
    for (let i = 0; i < 5; i++) { this.move(len / 5); this.mark(); }
    return this.road(12);
  }
  // Beşik gibi sağa sola yatan köprü
  cradle(len = 30, deg = 8, every = 7) {
    this.end(); this.objects.push({ kind: 'besik', ...this.at(0, len / 2), yaw: this.yaw, len: len - 0.2, w: 6.4, deg, every });
    for (let i = 0; i < 10; i++) { this.move(len / 10); this.mark(); }
    return this;
  }
  // Feribot: üstünde durunca dist metre ileri taşır
  ferry(dist = 34, len = 17) {
    this.end(); this.objects.push({ kind: 'lift', ...this.at(0, len / 2), yaw: this.yaw, len: len - 0.2, w: 6.4, dh: 0, go: dist, time: dist / 5 });
    this.move(len / 2 + 1.85); this.stop(); this.move(dist + len / 2 - 1.85); this.mark(); return this;
  }
  // Döner tabla: üstünde durunca deg kadar döndürür (sağa artı), yol o yönden devam eder
  table(deg, r = 8.8) {
    this.end(); const c = this.at(0, r); this.objects.push({ kind: 'lift', ...c, yaw: this.yaw, r, len: r * 2, w: r * 2, dh: 0, spin: -deg * RAD, time: Math.abs(deg) / 13 });
    this.move(r + 1.85); this.stop(); this.x = c.x; this.z = c.z; this.yaw -= deg * RAD; this.move(4); this.mark(); this.move(r - 4 + 0.05); this.mark(); return this;
  }
  // Deneme sürücüsü burada durup taşıyıcının işini bitirmesini bekler
  stop() { this.mark(); this.path.at(-1).lift = this.objects.filter(o => o.kind === 'lift').length - 1; }
  lift(len = 18, dh = 5) {
    this.end();
    const p = this.at(0, len / 2);
    this.objects.push({ kind: 'lift', ...p, yaw: this.yaw, len: len - 0.2, w: 6, dh, time: 5 });
    // Deneme sürücüsü ortada durup yükselmeyi bekler (çekicinin arka dingili ortadan 1.85 m ileride)
    this.move(len / 2 + 1.85); this.stop();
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
  corner(dir, w = 8, { out = 0.8, r = 6.5 } = {}) {
    const keep = this.w, half = w / 2 + 0.05, from = this.path.length;
    this.road(6, { w }); this.move(half); this.yaw -= dir * Math.PI / 4; this.w = w * Math.SQRT2; this.sample();
    this.yaw -= dir * Math.PI / 4; this.w = w; this.move(half); this.sample();
    // Yol: dıştan gir, r yarıçapıyla dön, dıştan çık (x: çıkış yönüne göre sağ)
    const c = r - out, n = 9, o = this.at(0, -half), far = q => Math.hypot(q.x - o.x, q.z - o.z) > c; // c: dönüş merkezinin köşe ortasına uzaklığı
    this.path = this.path.filter((q, i) => i < from - 6 || far(q));
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; this.way(dir * (c - r * Math.sin(a)), -half + c - r * Math.cos(a)); }
    // Virajın dışında beton duvar: burnu fazla uzatan çarpar
    for (const [x, z, rot] of [[-dir * (w / 2 + 0.55), -w / 2 + 1.5, 0], [dir * 1.5, -w - 0.6, 90]]) this.put('beton', x, z, { rot, y: -0.8, size: [0.4, 2.1, w + 3.8] });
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
  // Yılan gibi yol: duvarlar bir sağda (1) bir solda (-1). Karşılarındaki beton kenar geçidi open metreye indirir,
  // aradaki çapraz betonlar da yanlış açıyla geleni sıkıştırır (TIR 2.5 m geniş)
  slalom(sides, { gap = 28, w = 9.6, n = 5, open = 3.8, mid = 4.8 } = {}) {
    this.road(10, { w }); const L = 12 + gap * (sides.length - 1) + 22, x0 = this.path.length, inner = w / 2 - 0.1 - n, off = open / 2 - inner;
    this.road(L); this.path.length = x0;
    const at = i => -L + 12 + i * gap, pts = [[-L, 0], ...sides.map((s, i) => [at(i), -s * off]), [0, 0]];
    sides.forEach((s, i) => {
      if (i % 2) this.put('beton', s * (inner + n / 2), at(i), { size: [n, 1.5, 0.6] }); else this.put('wall', s * (inner + n / 2), at(i), { n });
      this.put('beton', s * (inner - open - 0.25), at(i), { size: [0.5, 1.2, 6] });
      if (!i) return; const lean = Math.atan(3 * off / gap) / RAD * 0.9;
      for (const k of [-1, 1]) this.put('beton', k * (mid / 2 + 0.25), at(i) - gap / 2 - 5, { size: [0.5, 1.1, 5], rot: sides[i - 1] * lean });
    });
    for (let z = -L + 2; z <= 0; z += 2) { let k = 0; while (k < pts.length - 2 && z > pts[k + 1][0]) k++; const [a, xa] = pts[k], [b, xb] = pts[k + 1]; this.way(lerp(xa, xb, smooth(Math.min(1, Math.max(0, (z + 5 - a) / (b - a))))), z); }
    return this;
  }
  // Geniş yolda bir sağa bir sola kıvrılan bariyer koridoru: açılı çiftler yönü değiştirtir, tepelerde kalan genişliği duvar ya da cam kapatır
  makas(n, { half = 28, amp = 3.4, w = 13, open = 4.6, first = 1 } = {}) {
    this.road(12, { w }); const L = n * half + 18, x0 = this.path.length; this.road(L); this.path.length = x0;
    const k = Math.PI / half, f = z => { const u = z + L - 8; return u < 0 || u > n * half ? 0 : first * amp * Math.sin(k * u); }, tilt = z => Math.atan((f(z + 0.5) - f(z - 0.5))) / RAD;
    for (let i = 0; i <= n * 2; i++) {
      const z = -L + 8 + i * half / 2, x = f(z), top = i % 2, o = (open + (top ? 0.5 : 0)) / 2 + 0.25, rot = top ? 0 : tilt(z + (i ? i === n * 2 ? -1 : 0 : 1));
      if (i && i < n * 2) for (const s of [-1, 1]) this.put('beton', x + s * o, z, { size: [0.5, 1.2, 5.5], rot });
      if (top) { // öbür yandan kaçış yok
        const s = -Math.sign(x), a = Math.abs(x) - o - 0.25, len = w / 2 + a - 0.1, c = s * (w / 2 - 0.1 - len / 2), m = (i >> 1) % 3;
        if (m === 0) this.put('beton', c, z, { size: [len, 1.5, 0.6] }); else if (m === 1) this.put('cam', c - 1.4, z, { rot: 180 }).put('cam', c + 1.4, z, { rot: 180 }); else this.put('wall', c, z, { n: Math.floor(len) });
      } else if (i && i < n * 2) for (const s of [-1, 1]) this.put('tires', s * (w / 2 - 1), z, { color: i % 4 ? 1 : 0 });
    }
    for (let z = -L + 2; z <= 0; z += 1.6) this.way(f(z), z);
    return this;
  }
  // Tek hamlede dönülmeyen U: gelen yol dar bir alana çıkar. Önce s yönüne (1 sağ) dönüp ileri git, sonra
  // geri geri karşı uçtaki dar bölmeye gir, oradan ileri çıkıp yandaki yola in. Yön tam tersine döner.
  // exit: çıkış yolunun hangi yanda olduğu. İki yolun arasındaki cam arabaları kestirme dönüşü engeller.
  uturn(s, { exit = s, apart: D = 11.5, w = 6.2, bar = 11, out = 25, r = 7.6 } = {}) {
    const keep = this.w, x0 = this.path.length, X = exit * s * D; this.road(8, { w }); this.end(); // X: s yönünde çıkışın yeri
    const x1 = X - r - 15, x2 = Math.max(0, X) + out + 7, zb = bar / 2 + 0.9, yaw = this.yaw, o = { x: this.x, z: this.z }, home = () => { this.x = o.x; this.z = o.z; this.yaw = yaw; };
    const arc = (cx, cz, a0, a1) => { const n = 9; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; this.way(s * (cx - r * Math.cos(a)), cz + r * Math.sin(a)); } };
    const q = this.at(s * x1, bar / 2 + 0.05); this.x = q.x; this.z = q.z; this.yaw = yaw - s * Math.PI / 2; this.lot(x2 - x1, bar, { path: false }).end(); this.lots.at(-1).bare = true; home();
    // Geliş: dıştan al, dön, alanın ucuna kadar ileri; sonra düz geri
    const far = Math.max(0, X) + out; this.path = this.path.filter((p, i) => i < x0 || Math.hypot(p.x - o.x, p.z - o.z) > r - zb);
    arc(r, zb - r, 0, Math.PI / 2); for (let x = r + 2; x < far; x += 2) this.way(s * x, zb); this.way(s * far, zb);
    this.way(s * (X - r - 1), zb, true);
    arc(X - r, zb - r, Math.PI / 2, Math.PI);
    // Çevre betonları: yolların ağzı dışında her yan kapalı
    const wall = (xa, xb, z) => this.put('beton', s * (xa + xb) / 2, z, { rot: 90, size: [0.5, 1.4, xb - xa] }), lo = Math.min(0, X), hi = Math.max(0, X);
    wall(x1, x2, bar - 0.2); wall(x1, lo - w / 2 - 2.6, 0.35); wall(hi + w / 2 + 2.6, x2, 0.35);
    for (const x of [x1 + 0.3, x2 - 0.3]) this.put('beton', s * x, bar / 2, { size: [0.5, 1.4, bar - 1] });
    const m = s * X / 2; this.put('cam', m, 1.05, { rot: 90 });
    for (const k of [-1, 1]) this.put('cam', s * Math.min(lo - 5, X - r - 3.5), zb + k * 3, { rot: 90 }).put('cam', s * Math.max(hi + 13, 19), zb + k * 3, { rot: 90 });
    this.put('arrow', s * (hi + 6), zb, { rot: s * 90 });
    const e = this.at(s * X, 0); this.x = e.x; this.z = e.z; this.yaw = yaw - Math.PI; this.w = w; const k = this.path.length; this.road(26, { w: keep });
    this.path.splice(k, Math.max(0, Math.ceil(r - zb) + 1));
    for (let i = Math.max(0, x0 - 80); i < this.path.length; i++) this.path[i].tight = true;
    return this;
  }
  // İki cam arabası arasından geçiş; open: aradaki boşluk (TIR 2.5 m geniş)
  gate(x, z, open = 4.4, rot = 180) { return this.put('cam', x - open / 2 - 1.15, z, { rot }).put('cam', x + open / 2 + 1.15, z, { rot }); }
  // Park yerinin iki yanına boydan boya cam arabası dizer; half: ortadan arabaya uzaklık
  aisle(x, z, half = 2.7, along = [-4.5, 0, 4.5]) { for (const a of along) this.put('cam', x - half, z + a, { rot: -90 }).put('cam', x + half, z + a, { rot: 90 }); return this; }
  // Yoldaki çukur: x sağ, z ileri, rad yarıçap (m)
  pit(x, z, rad = 0.8) { const p = this.at(x, z); this.pits.push({ ...p, yaw: this.yaw, r: rad }); return this; }
  // Boş kalan düz yollara çukur, kasis ve kenardan daraltan engel koyar
  busy(rnd) {
    const taken = [...this.objects.filter(o => !o.auto), ...this.pits, { ...this.start, big: true }]; if (this.crossing) taken.push({ ...this.crossing, big: true });
    let turn = Math.floor(rnd() * 4);
    for (const rb of this.ribbons) {
      if (rb.kind !== 'road') continue; const P = rb.pts; let i = 0;
      while (i < P.length - 1) {
        let j = i; while (j < P.length - 1 && Math.abs(P[j + 1].yaw - P[i].yaw) < 1e-6 && Math.hypot(P[j + 1].x - P[j].x, P[j + 1].z - P[j].z) < 1.3) j++;
        for (let k = i + 7, last = -99; k < j - 5; k++) {
          const p = P[k]; if (k < (rb.calm || 0) || k - last < 10 || p.w > 8 || taken.some(o => Math.abs(o.y - p.y) < 4 && Math.hypot(o.x - p.x, o.z - p.z) < (o.big || o.kind === 'gulle' ? 13 : o.kind === 'beton' ? 11 : 8))) continue;
          const slope = (P[k + 1].y - P[k - 1].y) / 2, flat = Math.abs(slope) < 0.012 && Math.abs(p.bank) < 0.5, side = turn & 1 ? 1 : -1, q = (x, z = 0) => ({ x: p.x + Math.sin(p.yaw) * z - Math.cos(p.yaw) * x, y: p.y + slope * z, z: p.z + Math.cos(p.yaw) * z + Math.sin(p.yaw) * x, yaw: p.yaw, slope });
          const kind = this.pitsOnly ? 0 : this.smoothRun ? 1 + turn % 2 * 2 : flat ? turn % 4 : 0, room = k - i > 12 && j - k > 9;
          if (kind === 1 && room) { const o = { kind: 'beton', ...q(side * (p.w / 2 - 0.3)), size: [0.9, 1.1, 3.4], road: true }; this.objects.push(o); }
          else if (kind === 2) this.objects.push({ kind: 'bump', ...q(0), half: p.w / 2 - 0.05 });
          else if (kind === 3 && room) for (const z of [-0.7, 0.7]) this.objects.push({ kind: 'tires', ...q(side * (p.w / 2 - 0.35), z), color: z > 0 ? 1 : 0, road: true });
          else if (!this.smoothRun) for (const [x, z] of [[side * 1.05, -1.6], [-side * 1.0, 1.5]]) this.pits.push({ ...q(x, z), r: 0.62 + rnd() * 0.25, bank: p.bank });
          last = k; turn++;
        }
        i = Math.max(j, i + 1);
      }
    }
  }
  // Manevralı park alanları. s: 1 sağ, -1 sol.
  // yan: 90 derece dönüp yandaki yere gir. u: alanda geri dön, geldiğin yöne bakarak dur.
  // ters: karşı yana dön, sonra dorseyi yandaki yere geri geri sok. geri: ileri geç, yanındaki yere geri geri gir.
  park(mode, s = 1, { gap = 2.85 } = {}) {
    this.move(0.05);
    const p0 = { x: this.x, z: this.z }, arc = (cx, cz, r, a0, a1) => { const n = Math.ceil(Math.abs(a1 - a0) * r / 1.2); for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; this.way(s * (cx - r * Math.cos(a)), cz + r * Math.sin(a)); } };
    const line = (x0, z0, x1, z1, rev) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5); for (let i = 1; i <= n; i++) this.way(s * lerp(x0, x1, i / n), lerp(z0, z1, i / n), rev); };
    const base = (x0, x1, len) => { this.shift(s * (x0 + x1) / 2).lot(len, x1 - x0, { path: false }).end(); this.x = p0.x; this.z = p0.z; };
    const bay = (x, z, along) => { for (const a of along) this.put('cam', s * (x + a), z - gap, { rot: 180 }).put('cam', s * (x + a), z + gap, { rot: 0 }); };
    const H = Math.PI / 2;
    if (mode === 'yan') {
      base(-5, 36, 27); line(0, 0, 0, 7); arc(10, 7, 10, 0, H); line(10, 17, 35, 17);
      bay(24.5, 17, [-1.5, 4]); this.put('container', s * 25, 11.6, { rot: 90 }).put('container', s * 25, 22.4, { rot: 90, color: 1 }).put('barrier', s * 34.6, 17, { rot: 90 }); this.zone(s * 24, 17, s * 90);
    } else if (mode === 'u') {
      base(-5, 25, 40); line(0, 0, 0, 24); arc(9.5, 24, 9.5, 0, 2 * H); line(19, 24, 19, 1);
      for (const a of [5, 11]) this.put('cam', s * 19 - gap, a, { rot: -90 }).put('cam', s * 19 + gap, a, { rot: 90 }); this.put('container', s * 13.4, 8).put('barrier', s * 19, 1.2); this.zone(s * 19, 9.6, 180, { dir: true });
    } else if (mode === 'ters') {
      base(-20, 33, 26); line(0, 0, 0, 6); arc(10, 6, 10, 0, H); line(10, 16, 27, 16); line(27, 16, -6.15, 16, true);
      bay(-9.5, 16, [-4.5, 0.5]); this.put('container', s * -10, 21.6, { rot: 90 }).put('container', s * -10, 10.4, { rot: 90, color: 1 }).put('wall', s * -18.8, 16, { rot: 90 }); this.zone(s * -8, 16, s * 90, { dir: true });
    } else { // geri
      const L = 80; base(-13, 6, L); const w = [[0, 2], [0, 10], [-1, 20], [-4, 32], [-6.6, 40], [-7, 46], [-7, 66]]; for (const [x, z] of w) this.way(s * x, z); this.way(s * -7, 60, true).way(s * -7, 16.6, true);
      for (const a of [10, 14.8, 19.3]) this.put('cam', s * -7 - gap, a, { rot: -90 }).put('cam', s * -7 + gap, a, { rot: 90 }); this.put('wall', s * -7, 4.5).put('barrier', s * -7, 77); this.zone(s * -7, 14.8, 0, { dir: true });
    }
    return this;
  }
  // Bölüm kurulunca: park alanları doldurulur, boş düz yollara engel konur
  finish(wide = 0) {
    let seed = 13 + this.path.length * 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const taken = this.objects.filter(o => !['arrow', 'seesaw', 'lift'].includes(o.kind)).map(o => { const z = o.size || SOLID[o.kind] || (o.kind === 'wall' ? [o.n || 4, 2, 0.5] : o.kind === 'barrier' ? [4, 1, 0.5] : o.kind === 'cam' ? [2.3, 2, 1] : [0.6, 1, 0.6]); return corners(o, z[0], z[2]); });
    const Z = this.zoneData, zone = corners(Z, Z.w + 1.4, Z.l + 3);
    const line = []; this.path.forEach((p, i) => { const q = this.path[i - 1], n = q ? Math.min(40, Math.ceil(Math.hypot(p.x - q.x, p.z - q.z) / 1.5)) : 1; for (let j = 1; j <= n; j++) line.push(q ? { x: lerp(q.x, p.x, j / n), z: lerp(q.z, p.z, j / n) } : p); });
    // Manevra uçlarında kabin ve dorsenin taşan kısmı için de yer kalsın
    this.path.forEach((p, i) => { const q = this.path[i - 1], n = this.path[i + 1]; if (!q || !n || !!p.rev === !!n.rev) return; const d = Math.hypot(p.x - q.x, p.z - q.z) || 1; for (let j = 1; j <= (p.rev ? 11 : 6); j++) line.push({ x: p.x + (p.x - q.x) / d * j, z: p.z + (p.z - q.z) / d * j }); });
    for (const L of this.lots) {
      if (L.bare) continue;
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
    this.busy(rnd); this.poles();
    return this;
  }
  // Sokak lambaları: yalnızca düz yerlerde, yolun açığında; dorsenin süpürdüğü yere denk gelen konmaz
  poles() {
    const all = this.ribbons.flatMap(r => r.pts); let k = 0;
    for (const r of this.ribbons) {
      if (r.kind !== 'road') continue; let acc = 14; const P = r.pts;
      P.forEach((p, i) => {
        const q = P[i - 1]; acc += q ? Math.hypot(p.x - q.x, p.z - q.z) : 0; if (acc < 26 || i < 9 || i > P.length - 9 || Math.abs(p.bank) > 1) return;
        const bend = P.slice(Math.max(0, i - 9), i + 10).reduce((a, n) => Math.max(a, Math.abs(n.yaw - p.yaw)), 0); if (bend > 0.02) return;
        for (const s of k & 1 ? [1, -1] : [-1, 1]) {
          const e = p.w / 2 + 1.3, l = { x: p.x + Math.cos(p.yaw) * s * e, y: p.y, z: p.z - Math.sin(p.yaw) * s * e, yaw: p.yaw, s, w: p.w };
          if (all.some(n => Math.abs(n.y - p.y) < 7 && Math.hypot(n.x - l.x, n.z - l.z) < n.w / 2 + 1.1) || this.objects.some(o => Math.hypot(o.x - l.x, o.z - l.z) < (o.kind === 'gulle' || o.kind === 'lift' ? 12 : 2.5))) continue;
          this.lamps.push(l); acc = 0; k++; return;
        }
      });
    }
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
