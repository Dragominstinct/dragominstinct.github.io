// صوت مولّد بالكود بالكامل (WebAudio): محرك، رمل، رياح، صواعق، تصادم.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.ready = false;
    this.muted = false;
    this.master = null;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);

    // ضوضاء بيضاء طويلة للرمل والرياح
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // ---- المحرك ----
    const engGain = ctx.createGain(); engGain.gain.value = 0;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 900; engFilter.Q.value = 3.5;
    engGain.connect(engFilter); engFilter.connect(this.master);
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 55.7;
    const o3 = ctx.createOscillator(); o3.type = 'square'; o3.frequency.value = 27.5;
    const g1 = ctx.createGain(); g1.gain.value = 0.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.34;
    const g3 = ctx.createGain(); g3.gain.value = 0.18;
    o1.connect(g1); o2.connect(g2); o3.connect(g3);
    g1.connect(engGain); g2.connect(engGain); g3.connect(engGain);
    o1.start(); o2.start(); o3.start();
    this.eng = { gain: engGain, filter: engFilter, o1, o2, o3 };

    // ---- الرياح ----
    const windSrc = ctx.createBufferSource(); windSrc.buffer = buf; windSrc.loop = true;
    const windF = ctx.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 700; windF.Q.value = 0.7;
    const windG = ctx.createGain(); windG.gain.value = 0;
    windSrc.connect(windF); windF.connect(windG); windG.connect(this.master); windSrc.start();
    this.wind = { gain: windG, filter: windF };

    // ---- رمل تحت العجل ----
    const sandSrc = ctx.createBufferSource(); sandSrc.buffer = buf; sandSrc.loop = true;
    const sandF = ctx.createBiquadFilter(); sandF.type = 'highpass'; sandF.frequency.value = 1800;
    const sandG = ctx.createGain(); sandG.gain.value = 0;
    sandSrc.connect(sandF); sandF.connect(sandG); sandG.connect(this.master); sandSrc.start();
    this.sand = { gain: sandG, filter: sandF };

    // ---- صرير/انزلاق ----
    const skidSrc = ctx.createBufferSource(); skidSrc.buffer = buf; skidSrc.loop = true;
    const skidF = ctx.createBiquadFilter(); skidF.type = 'bandpass'; skidF.frequency.value = 2200; skidF.Q.value = 5;
    const skidG = ctx.createGain(); skidG.gain.value = 0;
    skidSrc.connect(skidF); skidF.connect(skidG); skidG.connect(this.master); skidSrc.start();
    this.skid = { gain: skidG, filter: skidF };

    this.ready = true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  _ramp(param, value, t = 0.08) {
    if (!this.ctx) return;
    param.setTargetAtTime(value, this.ctx.currentTime, t);
  }

  update(dt, s) {
    if (!this.ready || this.muted) return;
    const rpm = s.rpm || 0;
    const spd = Math.abs(s.speed || 0);
    const f = 42 + rpm * 128;
    this._ramp(this.eng.o1.frequency, f, 0.05);
    this._ramp(this.eng.o2.frequency, f * 1.012, 0.05);
    this._ramp(this.eng.o3.frequency, f * 0.5, 0.05);
    this._ramp(this.eng.filter.frequency, 420 + rpm * 2300, 0.08);
    this._ramp(this.eng.gain.gain, s.paused ? 0 : 0.10 + rpm * 0.10, 0.1);

    this._ramp(this.wind.gain.gain, 0.02 + Math.min(0.13, spd / 46 * 0.13), 0.15);
    this._ramp(this.wind.filter.frequency, 480 + spd * 12, 0.2);
    const sandAmt = s.surface === 'sand' ? Math.min(0.16, spd / 30 * 0.16) : s.surface === 'water' ? 0.05 : 0.012;
    this._ramp(this.sand.gain.gain, s.paused ? 0 : sandAmt, 0.12);
    this._ramp(this.skid.gain.gain, s.paused ? 0 : Math.min(0.12, Math.abs(s.slip || 0) * 0.4), 0.1);
  }

  thunder(distance = 1) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(1400, t);
    f.frequency.exponentialRampToValueAtTime(140, t + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 2.4);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 2.5);
    // رعشة تحت
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 42;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, t);
    og.gain.exponentialRampToValueAtTime(0.22, t + 0.08);
    og.gain.exponentialRampToValueAtTime(0.0005, t + 1.8);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 1.9);
  }

  crack() {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 1.6;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + 0.4);
  }

  blip(freq = 660, dur = 0.09, vol = 0.16) {
    if (!this.ready || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  gate() { this.blip(880, 0.12, 0.2); setTimeout(() => this.blip(1320, 0.14, 0.16), 90); }
  finishSound() { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => this.blip(f, 0.16, 0.18), i * 120)); }
}
