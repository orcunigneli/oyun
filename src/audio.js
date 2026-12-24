// Sesler: kayıt dosyası yok, hepsi tarayıcıda üretiliyor.
// Motorun tını dengesi, gerçek bir ağır dizelin bant ölçümlerine göre ayarlandı.
const BANDS = [[30, 80], [80, 160], [160, 320], [320, 640], [640, 1250], [1250, 2500], [2500, 5000], [5000, 10000]];
const IDLE = [-36, -42, -42, -43, -44, -46, -50, -54], LOAD = [-35, -29, -28, -38, -39, -41, -45, -52]; // dB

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
// Kesintisiz dönen motor sesi: silindir ateşlemeleri tek tek yazılır, sonra bantlar hedefe eşitlenir
export function engineLoop(sr, pulses, target, N = 65536) {
  const re = new Float64Array(N), im = new Float64Array(N), cyl = [1, 0.8, 0.94, 0.74, 1.08, 0.86];
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  for (let k = 0; k < pulses; k++) {
    const at = Math.round((k + rnd() * 0.02) * N / pulses), amp = cyl[k % 6] * (1 + rnd() * 0.06), M = Math.round(sr * 0.09);
    for (let i = 0; i < M; i++) {
      const t = i / sr, a = Math.min(1, t * 900);
      const body = Math.sin(2 * Math.PI * 58 * t) * Math.exp(-t * 32) + 0.8 * Math.sin(2 * Math.PI * 117 * t + 1) * Math.exp(-t * 38) + 0.6 * Math.sin(2 * Math.PI * 214 * t) * Math.exp(-t * 55) + 0.3 * Math.sin(2 * Math.PI * 430 * t) * Math.exp(-t * 80);
      re[(at + i + N) % N] += amp * a * (body + rnd() * (0.5 * Math.exp(-t * 130) + 0.1 * Math.exp(-t * 25)));
    }
  }
  fft(re, im);
  const hz = sr / N, mid = BANDS.map(([a, b]) => Math.log2(Math.sqrt(a * b)));
  for (let pass = 0; pass < 3; pass++) {
    const gain = BANDS.map(([a, b], j) => { let s = 1e-20; for (let i = Math.ceil(a / hz); i < b / hz; i++) s += re[i] ** 2 + im[i] ** 2; return target[j] - 10 * Math.log10(s); });
    for (let i = 0; i <= N / 2; i++) {
      const f = i * hz, l = Math.log2(Math.max(f, 1)); let j = 0; while (j < 6 && l > mid[j + 1]) j++;
      const t = Math.min(1, Math.max(0, (l - mid[j]) / (mid[j + 1] - mid[j]))), g = f < 22 || f > 14000 ? 0 : 10 ** ((gain[j] + (gain[j + 1] - gain[j]) * t) / 20);
      re[i] *= g; im[i] *= g; if (i && i < N / 2) { re[N - i] = re[i]; im[N - i] = -im[i]; }
    }
  }
  fft(re, im, true);
  let e = 0; for (let i = 0; i < N; i++) e += re[i] ** 2; e = Math.sqrt(e / N);
  return Float32Array.from(re, x => Math.tanh(x / e * 0.22));
}

const TOPS = [3.2, 5.6, 8.6, 12.2, 19]; // vites başına son hız (m/sn)
export class Audio {
  constructor(ctx) { this.on = globalThis.localStorage?.getItem('devirme.ses') !== '0'; if (ctx) this.build(ctx); }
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
    const N = 65536, sr = c.sampleRate, near = f => Math.round(f * N / sr / 6) * 6; // tam 6 silindirlik turlar
    this.pi = near(28); this.pl = near(56); this.fi = this.pi * sr / N; this.fl = this.pl * sr / N;
    this.gi = gain(); this.gl = gain(); this.idle = loop(buf(engineLoop(sr, this.pi, IDLE)), this.gi); this.load = loop(buf(engineLoop(sr, this.pl, LOAD)), this.gl);
    this.roll = gain(); loop(this.noise, filt('lowpass', 240, 0.5, this.roll));
    this.skid = gain(); const sk = loop(this.noise, filt('bandpass', 1050, 5, this.skid)); sk.connect(filt('bandpass', 1500, 7, this.skid)); this.sk = sk;
    this.horn = gain(); const hp = filt('lowpass', 2600, 0.7, this.horn), pk = filt('peaking', 1300, 1, hp); pk.gain.value = 14;
    for (const f of [411.5, 457]) { const o = c.createOscillator(), g = gain(0.13, pk); o.type = 'sawtooth'; o.frequency.value = f; o.connect(g); o.start(); }
    this.gear = 0; this.rpm = 600; this.shift = 0; this.ld = 0; this.wasBrake = false; this.last = {}; this.beepT = 0; this.prevT = c.currentTime;
  }
  toggle() { this.on = !this.on; localStorage.setItem('devirme.ses', this.on ? '1' : '0'); if (this.ctx) this.master.gain.value = this.on ? 0.85 : 0; return this.on; }
  // Her karede: devir, vites, yük, yuvarlanma, lastik ve hava freni
  engine(s, active, horn) {
    if (!this.ctx) return; const t = this.ctx.currentTime, dt = Math.min(0.1, Math.max(0.001, t - this.prevT)), v = Math.abs(s.speed); this.prevT = t;
    const set = (p, x, k = 0.06) => p.setTargetAtTime(x, t, k);
    if (this.gear < 4 && v > TOPS[this.gear] * 0.93) { this.gear++; this.shift = 0.32; } else if (this.gear > 0 && v < TOPS[this.gear - 1] * 0.6) { this.gear--; this.shift = 0.2; }
    this.shift = Math.max(0, this.shift - dt);
    const on = active && this.shift === 0 ? Math.min(1, s.engineLoad * 1.4) : 0; this.ld += (on - this.ld) * Math.min(1, dt * 9);
    const want = Math.max(590 + this.ld * 380 * Math.exp(-v), 1750 * v / TOPS[this.gear]); this.rpm += (want - this.rpm) * Math.min(1, dt * 7);
    const f = this.rpm / 20, mix = Math.min(1, Math.max(0, this.ld * 0.9 + (this.rpm - 600) / 2600));
    set(this.idle.playbackRate, f / this.fi); set(this.load.playbackRate, f / this.fl);
    set(this.gi.gain, active ? 0.34 * (1 - mix * 0.8) : 0); set(this.gl.gain, active ? 0.95 * mix ** 1.3 : 0);
    set(this.roll.gain, active ? Math.min(0.35, v * 0.022) : 0); set(this.skid.gain, active && s.skid > 0.12 ? Math.min(0.5, s.skid * 0.7) : 0, 0.04);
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
    const v = Math.min(1, (e.v || 1) / 7), r = 0.88 + Math.random() * 0.24;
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
    else if (e.type === 'lost') this.tone(392, 0.3, 0.08, 'triangle', 0.05, 262);
    else if (e.type === 'splash') { this.burst('lowpass', 700, 0.6, 1, 0.9); this.burst('bandpass', 2400, 0.6, 0.45, 1.3, 0.08); this.tone(120, 0.5, 0.5, 'sine', 0, 40); }
    else if (e.type === 'win') [[293.7, 0], [370, 0.09], [440, 0.18], [587.3, 0.3], [880, 0.3]].forEach(([f, a]) => { this.tone(f, 1.3, 0.14, 'sine', a); this.tone(f * 2.01, 0.6, 0.04, 'sine', a); });
    else if (e.type === 'fail') { this.tone(196, 0.6, 0.18, 'triangle', 0.15, 185); this.tone(147, 1, 0.2, 'triangle', 0.5, 110); }
  }
}
