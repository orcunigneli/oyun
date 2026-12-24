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
  constructor(ctx) { this.on = globalThis.localStorage?.getItem('devirme.ses') !== '0'; this.musOn = globalThis.localStorage?.getItem('devirme.muzik') !== '0'; if (ctx) this.build(ctx); }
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
    this.horn = gain(); const hp = filt('lowpass', 2600, 0.7, this.horn), pk = filt('peaking', 1300, 1, hp); pk.gain.value = 14;
    for (const f of [411.5, 457]) { const o = c.createOscillator(), g = gain(0.13, pk); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(); }
    this.gear = 0; this.rev = 16; this.shift = 0; this.ld = 0; this.wasBrake = false; this.last = {}; this.beepT = 0; this.prevT = c.currentTime;
  }
  toggle() { this.on = !this.on; localStorage.setItem('devirme.ses', this.on ? '1' : '0'); if (this.ctx) this.master.gain.value = this.on ? 0.85 : 0; return this.on; }
  // Her karede: devir, vites, yük, yuvarlanma, lastik ve hava freni
  engine(s, active, horn) {
    if (!this.ctx) return; const t = this.ctx.currentTime, dt = Math.min(0.1, Math.max(0.001, t - this.prevT)), v = Math.abs(s.speed); this.prevT = t;
    const set = (p, x, k = 0.06) => p.setTargetAtTime(x, t, k);
    if (this.gear < 4 && v > TOPS[this.gear] * 0.93) { this.gear++; this.shift = 0.32; } else if (this.gear > 0 && v < TOPS[this.gear - 1] * 0.6) { this.gear--; this.shift = 0.2; }
    this.shift = Math.max(0, this.shift - dt);
    const on = active && this.shift === 0 ? Math.min(1, s.engineLoad ** 0.7 * 1.1) : 0; this.ld += (on - this.ld) * Math.min(1, dt * (on > this.ld ? 7 : 11));
    this.still = v < 0.3 && !on ? (this.still || 0) + dt : 0; // beklerken rölanti iyice kısılır
    // Tur frekansı: boşta 16, tam devirde 28. Traktör gibi tek tek vurmaz, uğultu incelip kalınlaşır
    const inGear = Math.min(1, v / TOPS[this.gear]), want = 15.5 + 12 * inGear + this.ld * 4 * (1 - inGear) + Math.sin(t * 2.3) * 0.12 + Math.sin(t * 5.1) * 0.08;
    this.rev += (want - this.rev) * Math.min(1, dt * (this.shift ? 5 : 3.2));
    const mix = Math.min(1, Math.max(0, this.ld));
    set(this.idle.playbackRate, this.rev / IDLE.hz); set(this.load.playbackRate, this.rev / LOAD.hz);
    // Rölanti kısık bir fondur, gaza basınca tamamen kaybolur; motorun sesini gaz belirler
    const idle = 0.15 * Math.max(0, 1 - mix * 1.6) * (this.still > 1.5 ? 0.55 : 1);
    set(this.gi.gain, active ? idle : 0, 0.09); set(this.gl.gain, active ? 0.6 * mix ** 0.8 : 0);
    set(this.roll.gain, active ? Math.min(0.2, v * 0.012) : 0); set(this.skid.gain, active && s.skid > 0.12 ? Math.min(0.5, s.skid * 0.7) : 0, 0.04);
    set(this.horn.gain, horn && active ? 0.6 : 0, 0.02);
    if (active) { const b = s.braking && v > 0.4; if (this.wasBrake && !b && t - (this.last.air || -9) > 1.2) { this.last.air = t; this.burst('highpass', 3800, 0.5, 0.17, 0.4); this.burst('bandpass', 7000, 1, 0.12, 0.25); } this.wasBrake = b; }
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
    else if (e.type === 'wheel') { this.crash(0.8); this.burst('highpass', 2500, 0.5, 0.5, 0.7); }
    else if (e.type === 'hiss') { // körük tıslaması: tiz hava + kısa gıcırtı
      const h = 0.16 + 0.3 * v7; this.burst('highpass', 5200, 0.6, h, 0.26); this.burst('bandpass', 3300, 1.2, h * 0.5, 0.18); this.tone(690 * r, 0.12, h * 0.1, 'triangle', 0, 650 * r);
    }
    else if (e.type === 'lost') this.tone(392, 0.3, 0.08, 'triangle', 0.05, 262);
    else if (e.type === 'splash') { this.burst('lowpass', 700, 0.6, 1, 0.9); this.burst('bandpass', 2400, 0.6, 0.45, 1.3, 0.08); this.tone(120, 0.5, 0.5, 'sine', 0, 40); }
    else if (e.type === 'win') [[293.7, 0], [370, 0.09], [440, 0.18], [587.3, 0.3], [880, 0.3]].forEach(([f, a]) => { this.tone(f, 1.3, 0.14, 'sine', a); this.tone(f * 2.01, 0.6, 0.04, 'sine', a); });
    else if (e.type === 'fail') { this.tone(196, 0.6, 0.18, 'triangle', 0.15, 185); this.tone(147, 1, 0.2, 'triangle', 0.5, 110); }
  }
  toggleMusic() { this.musOn = !this.musOn; localStorage.setItem('devirme.muzik', this.musOn ? '1' : '0'); this.music(true); return this.musOn; }
  // Menü müziği: ağır tempolu, yumuşak elektro piyano ve bas
  music(on) {
    this.wantMusic = on; if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (!this.mus) {
      this.mus = c.createGain(); this.mus.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.3;
      const d = c.createDelay(1), fb = c.createGain(), wet = c.createGain(); d.delayTime.value = 0.42; fb.gain.value = 0.32; wet.gain.value = 0.3;
      this.mus.connect(lp).connect(this.master); lp.connect(d).connect(fb).connect(d); d.connect(wet).connect(this.master);
    }
    const play = on && this.musOn; this.mus.gain.cancelScheduledValues(t); this.mus.gain.setTargetAtTime(play ? 1.3 : 0, t, play ? 0.8 : 0.25);
    if (play && !this.musTimer) { this.beat = 0; this.nextBeat = t + 0.15; this.musTimer = setInterval(() => this.compose(), 200); this.compose(); }
    if (!play && this.musTimer) { clearInterval(this.musTimer); this.musTimer = null; }
  }
  key(m, at, d, v) {
    const c = this.ctx, f = 440 * 2 ** ((m - 69) / 12), g = c.createGain(); g.connect(this.mus);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 0.03); g.gain.setTargetAtTime(0, at + 0.05, d / 3);
    for (const [k, a] of [[1, 1], [2.003, 0.18], [3, 0.05]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = f * k; q.gain.value = a; o.connect(q).connect(g); o.start(at); o.stop(at + d * 1.8); }
  }
  compose() {
    const CH = [[41, 57, 60, 64, 67], [40, 55, 59, 62, 67], [38, 53, 57, 60, 64], [36, 55, 59, 60, 64]], // Fa, Mi m, Re m, Do
      TUNE = [72, 0, 0, 76, 0, 0, 74, 0, 71, 0, 0, 0, 67, 0, 0, 0, 69, 0, 0, 72, 0, 0, 76, 0, 74, 0, 72, 0, 67, 0, 0, 0], E = 60 / 72 / 2;
    if (this.nextBeat < this.ctx.currentTime) this.nextBeat = this.ctx.currentTime + 0.05;
    while (this.nextBeat < this.ctx.currentTime + 0.6) {
      const b = this.beat % 64, ch = CH[(b >> 3) % 4], t = this.nextBeat, i = b % 8;
      if (i === 0) { this.key(ch[0], t, 3.2, 0.2); ch.slice(1).forEach((m, k) => this.key(m, t + k * 0.035, 3, 0.055)); }
      if (i === 5) { this.key(ch[0] + 12, t, 0.8, 0.08); ch.slice(2).forEach(m => this.key(m, t, 1.2, 0.03)); }
      const n = b >= 32 ? TUNE[b - 32] : i === 3 ? ch[3] + 12 : i === 6 ? ch[4] + 12 : 0; if (n) this.key(n, t + (b & 1 ? 0.03 : 0), 1.7, 0.075);
      this.beat++; this.nextBeat += E;
    }
  }
}
