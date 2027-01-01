// أصوات متولّدة بالكود — مفيش ملفات صوت خارجية
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this._ambient = null;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    // ضوضاء بيضاء للضربات
    const len = Math.floor(this.ctx.sampleRate * 0.6);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
  }

  resume() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  get t() { return this.ctx ? this.ctx.currentTime : 0; }

  _noise(dur, freq, q, gain, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain();
    const t = this.t;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  _tone(freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const t = this.t + delay;
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.03);
  }

  swing() { this._noise(0.16, 1700, 1.2, 0.16); }
  // خطوة: grass = حشيش ناعم، dirt = تراب/حجر أصلب
  step(hard, surface) {
    const dirt = surface === 'dirt';
    const f = dirt ? (hard ? 1500 : 1050) : (hard ? 900 : 560);
    this._noise(0.075, f, 1.3, (hard ? 0.13 : 0.075) * (dirt ? 1.15 : 1));
    this._tone(dirt ? 92 : 68, 0.07, hard ? 0.1 : 0.055, 'sine', dirt ? 60 : 40);
    if (dirt) this._noise(0.05, 3400, 2.4, 0.035);
  }
  // طلقة عدت جنب ودنك
  whizz() {
    if (!this.ctx || this.muted) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass'; f.Q.value = 3.2;
    const t = this.t;
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(700, t + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.2);
  }
  // ريح الميدان — لوب هادي
  wind(on) {
    if (!this.ctx) return;
    if (on && !this._wind) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf; src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 620;
      const g = this.ctx.createGain(); g.gain.value = 0;
      g.gain.linearRampToValueAtTime(0.05, this.t + 2.5);
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.09;
      const lg = this.ctx.createGain(); lg.gain.value = 0.022;
      lfo.connect(lg); lg.connect(g.gain);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(); lfo.start();
      this._wind = { src, g, lfo };
    } else if (!on && this._wind) {
      const w = this._wind;
      w.g.gain.linearRampToValueAtTime(0, this.t + 1.2);
      setTimeout(() => { try { w.src.stop(); w.lfo.stop(); } catch (e) {} }, 1500);
      this._wind = null;
    }
  }
  // نبضة قلب — لما الصحة تحت
  heartbeat(hard) {
    this._tone(hard ? 62 : 54, 0.11, hard ? 0.3 : 0.2, 'sine', 38);
    this._tone(hard ? 54 : 46, 0.13, hard ? 0.24 : 0.15, 'sine', 32, 0.19);
  }
  setMuted(on) {
    this.muted = !!on;
    if (this.master) this.master.gain.value = on ? 0 : 0.55;
  }
  shot() {
    this._noise(0.09, 2400, 0.8, 0.42);
    this._noise(0.22, 320, 0.6, 0.3);
    this._tone(120, 0.18, 0.3, 'square', 45);
  }
  hit() {
    this._noise(0.13, 420, 0.9, 0.34);
    this._tone(150, 0.13, 0.3, 'sine', 60);
  }
  head() {
    this._tone(1180, 0.1, 0.22, 'triangle', 1500);
    this._noise(0.06, 2600, 1.6, 0.16);
  }
  kill() {
    this._tone(880, 0.09, 0.2, 'triangle', 1320);
    this._tone(1320, 0.16, 0.18, 'sine', null, 0.07);
  }
  hurt() {
    this._tone(320, 0.18, 0.22, 'square', 140);
    this._noise(0.1, 900, 1.4, 0.14);
  }
  death() {
    this._tone(300, 0.5, 0.26, 'sawtooth', 70);
    this._noise(0.35, 260, 0.7, 0.2);
  }
  ringWarn() {
    this._tone(880, 0.11, 0.16, 'square');
    this._tone(660, 0.13, 0.14, 'square', null, 0.14);
  }
  ui() { this._tone(680, 0.08, 0.16, 'triangle', 900); }
  countdown(last) {
    if (last) { this._tone(660, 0.3, 0.3, 'triangle', 990); }
    else { this._tone(440, 0.14, 0.22, 'triangle', 520); }
  }
  win() {
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, 0.42, 0.26, 'triangle', null, i * 0.13));
  }
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this._tone(f, 0.5, 0.24, 'sawtooth', null, i * 0.16));
  }

  // دندنة خلفية خفيفة
  ambient(on) {
    if (!this.ctx) return;
    if (on && !this._ambient) {
      const g = this.ctx.createGain();
      g.gain.value = 0.0;
      g.gain.linearRampToValueAtTime(0.055, this.t + 2);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = 320;
      const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
      const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.4;
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.12;
      const lg = this.ctx.createGain(); lg.gain.value = 0.03;
      lfo.connect(lg); lg.connect(g.gain);
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.master);
      o1.start(); o2.start(); lfo.start();
      this._ambient = { g, o1, o2, lfo };
    } else if (!on && this._ambient) {
      const a = this._ambient;
      a.g.gain.linearRampToValueAtTime(0, this.t + 0.6);
      setTimeout(() => {
        try { a.o1.stop(); a.o2.stop(); a.lfo.stop(); } catch (e) {}
      }, 800);
      this._ambient = null;
    }
  }
}
