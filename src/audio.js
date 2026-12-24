// Sesler: dosya yok, hepsi tarayıcıda üretiliyor.
export class Audio {
  constructor() { this.on = localStorage.getItem('devirme.ses') !== '0'; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(), m = this.master = c.createGain(); m.gain.value = this.on ? 0.5 : 0; m.connect(c.destination);
    const lp = this.lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    this.eng = c.createGain(); this.eng.gain.value = 0; lp.connect(this.eng).connect(m);
    this.osc = [[1, 'sawtooth'], [0.5, 'square'], [1.51, 'triangle']].map(([k, type]) => { const o = c.createOscillator(); o.type = type; o.connect(lp); o.start(); o.k = k; return o; });
    const b = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.beepT = 0; this.last = {};
  }
  toggle() { this.on = !this.on; localStorage.setItem('devirme.ses', this.on ? '1' : '0'); if (this.ctx) this.master.gain.value = this.on ? 0.5 : 0; return this.on; }
  engine(speed, load, rev, active) {
    if (!this.ctx) return; const t = this.ctx.currentTime, a = Math.abs(speed), f = 42 + (a % 5.5) * 9 + a * 2.2 + load * 14;
    for (const o of this.osc) o.frequency.setTargetAtTime(f * o.k, t, 0.08);
    this.lp.frequency.setTargetAtTime(220 + load * 500 + a * 18, t, 0.1); this.eng.gain.setTargetAtTime(active ? 0.1 + load * 0.12 : 0, t, 0.1);
    if (rev && active && t > this.beepT) { this.beepT = t + 0.9; this.tone(1050, 0.35, 0.05, 'square'); }
  }
  tone(f, d, v = 0.2, type = 'triangle', at = 0, f2 = f) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(this.master); o.start(t); o.stop(t + d);
  }
  hiss(f, d, v, type = 'lowpass') {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(b).connect(g).connect(this.master); s.start(t, Math.random() * 0.4, d);
  }
  event(e) {
    if (!this.ctx) return; const t = this.ctx.currentTime; if (t - (this.last[e.type] || -9) < 0.13) return; this.last[e.type] = t;
    const v = Math.min(1, (e.v || 1) / 5);
    if (e.type === 'hit') { this.hiss(700, 0.22, v); this.tone(110, 0.2, v * 0.5, 'sine', 0, 45); }
    else if (e.type === 'land') this.tone(85, 0.25, v * 0.7, 'sine', 0, 38);
    else if (e.type === 'lost') this.tone(520, 0.35, 0.2, 'triangle', 0, 190);
    else if (e.type === 'wheel') { this.hiss(1800, 0.4, 0.8); this.tone(300, 0.5, 0.3, 'square', 0, 60); }
    else if (e.type === 'splash') this.hiss(1100, 0.9, 0.8);
    else if (e.type === 'win') [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 0.25, 'triangle', i * 0.12));
    else if (e.type === 'fail') [330, 262, 196].forEach((f, i) => this.tone(f, 0.4, 0.22, 'triangle', i * 0.17));
  }
}
