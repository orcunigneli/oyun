// Sesler: kayıt dosyası yok, hepsi tarayıcıda üretiliyor.
// Motor tek tek patlama değil, dolgun bir uğultudur: gürültü zemini + tur frekansının katları.
// Seviyeler ağır bir dizelin ölçümlerine göre ayarlandı.
const BANDS = [[14, 30], [30, 80], [80, 160], [160, 320], [320, 640], [640, 1250], [1250, 2500], [2500, 5000], [5000, 10000]];
// hz: motor turu, bands: bant seviyeleri (dB), lines: tur frekansının katları (dB)
export const IDLE = { hz: 16, bands: [-41, -36, -42, -44, -45, -46, -47, -49, -52], lines: { 1: -43, 2: -46, 3: -50, 4: -40, 5: -48, 8: -49, 9: -50 } };
export const LOAD = { hz: 25, bands: [-39, -38, -32, -32, -39, -42, -43, -46, -52], lines: { 1: -41, 2: -43, 3: -49, 4: -36, 5: -46, 6: -46, 7: -39, 8: -44, 9: -40, 10: -41, 11: -43, 12: -45, 14: -47, 16: -48 } };

function fft(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = 2 * Math.PI / len * (inv ? -1 : 1), h = len >> 1, C = new Float64Array(h), S = new Float64Array(h);
    for (let k = 0; k < h; k++) { C[k] = Math.cos(a * k); S[k] = Math.sin(a * k); }
    for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
      const p = i + k, q = p + h, x = re[q] * C[k] - im[q] * S[k], y = re[q] * S[k] + im[q] * C[k];
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  }
}
// Kesintisiz dönen motor sesi, doğrudan frekanslardan kurulur
export function engineLoop(sr, spec, N = 131072) {
  const re = new Float64Array(N), im = new Float64Array(N), hz = sr / N, k0 = Math.round(spec.hz / hz);
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, P = d => 10 ** (d / 10);
  const free = spec.bands.map(P), put = (k, p) => { const a = Math.sqrt(p), f = rnd() * 2 * Math.PI; re[k] += a * Math.cos(f); im[k] += a * Math.sin(f); };
  for (const [h, d] of Object.entries(spec.lines)) {
    const k = h * k0, f = k * hz, j = BANDS.findIndex(([a, b]) => f >= a && f < b); free[j] = Math.max(free[j] * 0.35, free[j] - P(d));
    [0.07, 0.2, 0.46, 0.2, 0.07].forEach((w, i) => put(k + i - 2, P(d) * w)); // hafif dalgalanma için çizgiler biraz yayılır
  }
  const mid = BANDS.map(([a, b]) => Math.log2(Math.sqrt(a * b))), den = BANDS.map(([a, b], j) => Math.log2(free[j] / ((b - a) / hz)));
  for (let k = Math.ceil(12 / hz); k < Math.min(N / 2, 13000 / hz); k++) {
    const l = Math.log2(k * hz); let j = 0; while (j < BANDS.length - 2 && l > mid[j + 1]) j++;
    const t = Math.min(1.5, Math.max(-0.5, (l - mid[j]) / (mid[j + 1] - mid[j]))); put(k, 2 ** (den[j] + (den[j + 1] - den[j]) * t) * -Math.log(rnd() + 1e-9));
  }
  for (let k = 1; k < N / 2; k++) { re[N - k] = re[k]; im[N - k] = -im[k]; }
  fft(re, im, true);
  let e = 0; for (let i = 0; i < N; i++) e += re[i] ** 2; e = Math.sqrt(e / N);
  // Ateşlemelerin hafif nabzı; fazlası traktör sesi verir
  return Float32Array.from(re, (x, i) => { const w = 2 * Math.PI * k0 * i / N; return x / e * 0.2 * (1 + 0.24 * Math.cos(4 * w) + 0.16 * Math.cos(w)); });
}

const TOPS = [3.2, 5.6, 8.6, 12.2, 19]; // vites başına son hız (m/sn)
export class Audio {
  constructor(ctx) { this.on = globalThis.localStorage?.getItem('devirme.ses') !== '0'; this.musOn = false; if (ctx) this.build(ctx); }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (AC) this.build(new AC());
  }
  build(c) {
    this.ctx = c; const m = this.master = c.createGain(), comp = c.createDynamicsCompressor();
    m.gain.value = this.on ? 0.85 : 0; comp.threshold.value = -14; comp.ratio.value = 12; comp.attack.value = 0.001; m.connect(comp).connect(c.destination);
    const buf = (d) => { const b = c.createBuffer(1, d.length, c.sampleRate); b.copyToChannel(d, 0); return b; };
    const n = new Float32Array(c.sampleRate * 2); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1; this.noise = buf(n);
    const loop = (b, dest) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(dest); s.start(); return s; };
    const gain = (v = 0, dest = m) => { const g = c.createGain(); g.gain.value = v; g.connect(dest); return g; };
    const filt = (type, f, q, dest) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(dest); return b; };
    this.gi = gain(); this.gl = gain(); this.idle = loop(buf(engineLoop(c.sampleRate, IDLE)), this.gi); this.load = loop(buf(engineLoop(c.sampleRate, LOAD)), this.gl);
    this.roll = gain(); loop(this.noise, filt('lowpass', 240, 0.5, this.roll));
    this.skid = gain(); const sk = loop(this.noise, filt('bandpass', 1050, 5, this.skid)); sk.connect(filt('bandpass', 1500, 7, this.skid)); this.sk = sk;
    // TIR kornası: üç kalın hava borusu, hafif akortsuz; kısa bir hava üflemesiyle başlar
    this.horn = gain(); this.hornO = []; const hp = filt('lowpass', 1900, 0.8, this.horn), pk = filt('peaking', 520, 0.9, hp), p2 = filt('peaking', 1150, 1.4, pk); pk.gain.value = 9; p2.gain.value = 7;
    for (const [f, v] of [[138.6, 0.13], [139.9, 0.07], [174.6, 0.11], [207.7, 0.1], [69.3, 0.08]]) { const o = c.createOscillator(), g = gain(v, p2); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(); this.hornO.push([o, f]); }
    loop(this.noise, filt('bandpass', 900, 0.6, gain(0.02, hp)));
    this.gear = 0; this.rev = 16; this.shift = 0; this.ld = 0; this.wasBrake = false; this.last = {}; this.beepT = 0; this.prevT = c.currentTime;
  }
  toggle() { this.on = !this.on; localStorage.setItem('devirme.ses', this.on ? '1' : '0'); if (this.ctx) this.master.gain.value = this.on ? 0.85 : 0; return this.on; }
  // Her karede: devir, vites, yük, yuvarlanma, lastik ve hava freni
  engine(s, active, horn) {
    if (!this.ctx) return; const t = this.ctx.currentTime, dt = Math.min(0.1, Math.max(0.001, t - this.prevT)), v = Math.abs(s.speed); this.prevT = t;
    const set = (p, x, k = 0.06) => { if (Number.isFinite(x)) p.setTargetAtTime(x, t, k); };
    if (!Number.isFinite(this.ld + this.rev)) { this.ld = 0; this.rev = 16; } // bozuk bir sayı kalıcı olmasın
    if (this.gear < 4 && v > TOPS[this.gear] * 0.93) { this.gear++; this.shift = 0.32; } else if (this.gear > 0 && v < TOPS[this.gear - 1] * 0.6) { this.gear--; this.shift = 0.2; }
    this.shift = Math.max(0, this.shift - dt);
    const on = active && this.shift === 0 ? Math.min(1, (s.engineLoad || 0) ** 0.7 * 1.1) : 0; this.ld += (on - this.ld) * Math.min(1, dt * (on > this.ld ? 7 : 11));
    this.still = v < 0.3 && !on ? (this.still || 0) + dt : 0; // beklerken rölanti iyice kısılır
    // Tur frekansı: boşta 16, tam devirde 28. Traktör gibi tek tek vurmaz, uğultu incelip kalınlaşır
    const inGear = Math.min(1, v / TOPS[this.gear]), want = 15.5 + 12 * inGear + this.ld * 4 * (1 - inGear) + Math.sin(t * 2.3) * 0.12 + Math.sin(t * 5.1) * 0.08;
    this.rev += (want - this.rev) * Math.min(1, dt * (this.shift ? 5 : 3.2));
    const mix = Math.min(1, Math.max(0, this.ld));
    set(this.idle.playbackRate, this.rev / IDLE.hz); set(this.load.playbackRate, this.rev / LOAD.hz);
    // Rölanti kısık bir fondur, gaza basınca tamamen kaybolur; motorun sesini gaz belirler
    const idle = 0.15 * Math.max(0, 1 - mix * 1.6) * (this.still > 1.5 ? 0.55 : 1);
    set(this.gi.gain, active ? idle : 0, 0.09); set(this.gl.gain, active ? 0.6 * mix ** 0.8 : 0);
    set(this.roll.gain, active ? Math.min(0.2, v * 0.012) : 0); set(this.skid.gain, active && s.skid > 0.08 ? Math.min(0.26, s.skid * 0.3) : 0, 0.08);
    const h = horn && active; if (h && !this.honk) for (const [o, f] of this.hornO) { o.frequency.cancelScheduledValues(t); o.frequency.setValueAtTime(f * 0.86, t); o.frequency.setTargetAtTime(f, t, 0.045); }
    if (!h && this.honk) { for (const [o, f] of this.hornO) o.frequency.setTargetAtTime(f * 0.93, t, 0.06); this.air(0.06, 0.25, 3000, 0.5); }
    this.honk = h; set(this.horn.gain, h ? 0.85 : 0, h ? 0.03 : 0.05);
    if (s.reversing && active && t > this.beepT) { this.beepT = t + 1; this.tone(1180, 0.4, 0.035, 'triangle'); }
  }
  tone(f, d, v = 0.2, type = 'sine', at = 0, f2 = f) {
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g).connect(this.master); o.start(t); o.stop(t + d);
  }
  burst(type, f, q, v, d, at = 0) {
    const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = 0.85 + Math.random() * 0.3; b.type = type; b.frequency.value = f; b.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); s.connect(b).connect(g).connect(this.master); s.start(t, Math.random(), d + 0.02);
  }
  // Hava boşalması. Gerçek kayıtlarda ses 5-8 kHz'de tepe yapar, üstü hızla düşer, altında da dolgun bir gövde vardır.
  // top: üflemenin perdesi, body: kalınlık, d: süre
  air(v, d, top, body, attack = 0.025) {
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), out = c.createGain(), cut = c.createBiquadFilter();
    s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.12; cut.type = 'lowpass'; cut.frequency.value = 7600; cut.Q.value = 0.5; cut.connect(out).connect(this.master);
    for (const [type, f, q, g] of [['bandpass', top, 0.8, 1], ['bandpass', 1700, 0.5, body], ['bandpass', 620, 0.6, body * 0.9]]) {
      const b = c.createBiquadFilter(), k = c.createGain(); b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * 0.62, t + d); k.gain.value = g; s.connect(b).connect(k).connect(cut);
    }
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(v, t + attack); out.gain.setTargetAtTime(v * 0.55, t + 0.05, d * 0.2); out.gain.setTargetAtTime(0, t + d * 0.5, d * 0.17);
    s.start(t, Math.random()); s.stop(t + d * 1.5);
  }
  crash(v) { // sac + moloz + gövde gümlemesi
    const r = 0.92 + Math.random() * 0.16; this.tone(95 * r, 0.45, v * 0.45, 'sine', 0, 38); this.burst('lowpass', 260, 0.7, v * 0.8, 0.4);
    this.burst('bandpass', 620 * r, 0.6, v * 1.5, 0.4); this.burst('bandpass', 1900 * r, 0.7, v * 1.6, 0.34); this.burst('highpass', 4200, 0.5, v * 0.5, 0.25);
    [381, 510, 955, 1330].forEach((f, i) => this.tone(f * r, 0.5 - i * 0.07, v * 0.09, 'triangle'));
    for (let i = 0; i < 2 + v * 5; i++) this.burst('bandpass', 500 + Math.random() * 2600, 3, v * 0.5 * Math.random(), 0.09, 0.1 + Math.random() * 0.7);
  }
  event(e) {
    if (!this.ctx) return; const t = this.ctx.currentTime, gap = e.type === 'crash' ? 0.16 : 0.07; if (t - (this.last[e.type] ?? -9) < gap) return; this.last[e.type] = t;
    const v = Math.min(1, (e.v || 1) / 7), v7 = Math.min(1, e.v || 0), r = 0.88 + Math.random() * 0.24;
    if (e.type === 'crash') { if (e.v > 1) this.crash(0.2 + v * 0.55); else this.burst('bandpass', 800 * r, 1, 0.15 + e.v * 0.3, 0.12); }
    else if (e.type === 'knock') {
      const k = Math.min(0.6, 0.08 + (e.v || 1) / 9);
      if (e.kind === 'barrel') [236, 587, 1090, 1720].forEach((f, i) => this.tone(f * r, 0.32 - i * 0.05, k * 0.22, 'sine')); 
      else if (e.kind === 'ball') this.tone(150 * r, 0.14, k * 0.8, 'sine', 0, 70);
      else { this.tone(215 * r, 0.09, k * 0.6, 'triangle', 0, 150); this.tone(470 * r, 0.05, k * 0.25, 'triangle'); }
      this.burst('bandpass', (e.kind === 'brick' ? 1500 : 700) * r, 1.2, k * 0.8, 0.07);
    }
    else if (e.type === 'land') { this.tone(78 * r, 0.3, v, 'sine', 0, 36); this.burst('lowpass', 420, 0.7, v * 0.9, 0.18); this.burst('bandpass', 2300, 2, v * 0.18, 0.14, 0.03); }
    else if (e.type === 'glass') { // cam: sert çatlama, sonra yere dökülen parçalar
      this.burst('highpass', 3200, 0.6, 0.9, 0.16); this.burst('bandpass', 1500, 0.8, 0.6, 0.1);
      for (let i = 0; i < 26; i++) { const a = 0.02 + Math.random() ** 1.6 * 0.9; this.tone(2200 + Math.random() * 4800, 0.05 + Math.random() * 0.16, 0.05 * (1.1 - a), 'sine', a); if (i % 3 === 0) this.burst('highpass', 4500, 1, 0.22 * (1.1 - a), 0.05, a); }
    }
    else if (e.type === 'whoosh') this.burst('bandpass', 420, 0.8, 0.5, 1.3);
    else if (e.type === 'wind') { this.burst('bandpass', 520, 0.7, 0.45, e.v || 2.5); this.burst('bandpass', 1150, 1.2, 0.2, (e.v || 2.5) * 0.8, 0.3); }
    else if (e.type === 'wheel') { this.crash(0.8); this.burst('highpass', 2500, 0.5, 0.5, 0.7); }
    else if (e.type === 'hiss') this.air(0.14 + 0.14 * v7, 0.85 + 0.3 * v7, 4600 * r, 0.6); // yana yatınca: "tısss"
    else if (e.type === 'air') this.air(0.3 + 0.14 * v7, 0.62, 5600 * r, 0.42, 0.005); // havalı fren: keskin başlayan "tşşş"
    else if (e.type === 'bell') { this.tone(740, 0.4, 0.09, 'triangle'); this.tone(1480 * 1.02, 0.25, 0.04, 'sine'); }
    else if (e.type === 'train') { [311, 370, 466].forEach(f => this.tone(f, 1.1, 0.06, 'sawtooth')); this.burst('lowpass', 300, 0.6, 0.5, 2.2); }
    else if (e.type === 'lost') this.tone(392, 0.3, 0.08, 'triangle', 0.05, 262);
    else if (e.type === 'splash') { this.burst('lowpass', 700, 0.6, 1, 0.9); this.burst('bandpass', 2400, 0.6, 0.45, 1.3, 0.08); this.tone(120, 0.5, 0.5, 'sine', 0, 40); }
    else if (e.type === 'win') [[293.7, 0], [370, 0.09], [440, 0.18], [587.3, 0.3], [880, 0.3]].forEach(([f, a]) => { this.tone(f, 1.3, 0.14, 'sine', a); this.tone(f * 2.01, 0.6, 0.04, 'sine', a); });
    else if (e.type === 'fail') { this.tone(196, 0.6, 0.18, 'triangle', 0.15, 185); this.tone(147, 1, 0.2, 'triangle', 0.5, 110); }
  }
  // Oyuncunun kendi bilgisayarından seçtiği şarkı; hiçbir yere gönderilmez
  setSong(blob) {
    if (blob === (this.blob ?? null)) return; this.blob = blob;
    if (this.song) { this.song.pause(); URL.revokeObjectURL(this.song.src); this.song = null; }
    if (blob) { this.song = new window.Audio(URL.createObjectURL(blob)); this.song.loop = true; this.song.volume = 0.5; this.song.ontimeupdate = () => this.clip(); this.clip(); }
  }
  // from verilirse şarkının yalnızca o saniyeden sonraki 40 saniyesi döner
  clip(from = this.from) {
    this.from = from; const s = this.song; if (!s || !(from >= 0)) return; const at = Math.min(from, Math.max(0, (s.duration || 1e9) - 5));
    if (s.currentTime < at - 0.5 || s.currentTime > at + 40) s.currentTime = at;
  }
  // Menü müziği: orta tempolu, saz ve darbukalı bir yol havası
  music(on) {
    this.wantMusic = on; if (!this.ctx) return; const c = this.ctx, t = c.currentTime, want = on && this.musOn;
    if (this.song) { if (want && this.on) this.song.play().catch(() => {}); else this.song.pause(); }
    if (!this.mus) {
      this.mus = c.createGain(); this.mus.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.3;
      const d = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); d.delayTime.value = 0.3; fb.gain.value = 0.25; wet.gain.value = 0.16;
      this.mus.connect(lp).connect(this.master); lp.connect(d).connect(fb).connect(d); d.connect(wet).connect(this.master);
    }
    const play = want && !this.song; this.mus.gain.cancelScheduledValues(t); this.mus.gain.setTargetAtTime(play ? 0.8 : 0, t, play ? 0.3 : 0.2);
    if (play && !this.musTimer) { this.beat = 0; this.nextBeat = t + 0.1; this.musTimer = setInterval(() => this.compose(), 200); this.compose(); }
    if (!play && this.musTimer) { clearInterval(this.musTimer); this.musTimer = null; }
  }
  // Tel sesi (saz, bas): kısa bir gürültü, telin boyunda dönerek sönümlenir
  pluck(m, at, v, d = 1.1) {
    const c = this.ctx, sr = c.sampleRate; this.strings = this.strings || {}; let b = this.strings[m];
    if (!b) {
      const P = sr / (440 * 2 ** ((m - 69) / 12)) - 0.5, N = Math.floor(P), fr = P - N, n = Math.floor(sr * 1.6), y = new Float32Array(n), k = m < 55 ? 0.997 : 0.9945; let lp = 0;
      for (let i = 0; i <= N; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.45; y[i] = lp; }
      for (let i = N + 2; i < n; i++) { const x = y[i - N] * (1 - fr) + y[i - N - 1] * fr, z = y[i - N - 1] * (1 - fr) + y[i - N - 2] * fr; y[i] = k * 0.5 * (x + z); }
      let pk = 0; for (const x of y) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i < n; i++) y[i] *= Math.min(1, (n - i) / 4000) / pk;
      b = this.strings[m] = c.createBuffer(1, n, sr); b.copyToChannel(y, 0);
    }
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.setValueAtTime(v, at); g.gain.setTargetAtTime(0, at + d * 0.6, d * 0.2); s.connect(g).connect(this.mus); s.start(at); s.stop(at + 1.6);
  }
  drum(low, at, v) { // düm ya da tek
    const c = this.ctx, g = c.createGain(); g.connect(this.mus); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + (low ? 0.3 : 0.09));
    if (low) { const o = c.createOscillator(); o.frequency.setValueAtTime(135, at); o.frequency.exponentialRampToValueAtTime(72, at + 0.09); o.connect(g); o.start(at); o.stop(at + 0.32); }
    else { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = 1900; b.Q.value = 1.6; s.connect(b).connect(g); s.start(at, Math.random()); s.stop(at + 0.1); }
  }
  compose() {
    const _ = 0, TUNE = [69, _, 73, 74, 76, _, 76, _, 77, 76, 74, 73, 74, _, _, _, 74, _, 73, 70, 73, _, 74, _, 73, 70, 69, _, 69, _, _, _,
      76, _, 79, 77, 76, _, 74, _, 77, 76, 74, 73, 76, _, _, _, 74, 76, 74, 73, 70, _, 73, _, 70, 69, 67, 70, 69, _, _, _],
      BASS = [45, 45, 50, 45, 45, 50, 43, 45], E = 60 / 104 / 2;
    if (this.nextBeat < this.ctx.currentTime) this.nextBeat = this.ctx.currentTime + 0.05;
    while (this.nextBeat < this.ctx.currentTime + 0.6) {
      const b = this.beat % 128, i = b % 8, root = BASS[(b >> 3) % 8], t = this.nextBeat, n = TUNE[b % 64], low = b >= 64;
      if (i === 0 || i === 4) this.drum(true, t, i ? 0.4 : 0.5); if (i === 1 || i === 3 || i === 6) this.drum(false, t, i === 6 ? 0.3 : 0.22);
      if (i === 0 || i === 3 || i === 4 || i === 6) this.pluck(i === 6 ? root + 7 : root, t, 0.34, 0.7);
      if (i === 2 || i === 5) for (const m of [12, 19]) this.pluck(root + m, t, 0.1, 0.4);
      if (n) { this.pluck(low ? n - 12 : n, t, 0.42); if (low) this.pluck(n, t + 0.012, 0.16); if (!TUNE[(b + 1) % 64]) this.pluck(low ? n - 12 : n, t + E, 0.2, 0.6); } // uzun notalarda mızrap tekrarı
      this.beat++; this.nextBeat += E;
    }
  }
}
