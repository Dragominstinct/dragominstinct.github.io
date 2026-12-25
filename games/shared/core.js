/* shared core: WebAudio synth + best-score storage. No assets, no network. */
window.GC = (function () {
  var AC = window.AudioContext || window.webkitAudioContext;
  var ctx = null, master = null, muted = false;

  function ready() {
    if (!AC) return null;
    if (!ctx) {
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.55;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') { ctx.resume(); }
    return ctx;
  }

  function beep(o) {
    var c = ready(); if (!c || muted) return;
    o = o || {};
    var t0 = c.currentTime + (o.at || 0);
    var dur = o.dur || 0.12;
    var osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f || 440, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(24, o.f2), t0 + dur);
    var peak = (o.gain == null ? 0.2 : o.gain);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.018, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  function noise(o) {
    var c = ready(); if (!c || muted) return;
    o = o || {};
    var dur = o.dur || 0.08;
    var t0 = c.currentTime + (o.at || 0);
    var n = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, n, c.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, o.decay || 2);
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    f.frequency.value = o.freq || 1200;
    f.Q.value = o.q || 0.8;
    var g = c.createGain(); g.gain.value = (o.gain == null ? 0.16 : o.gain);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t0);
  }

  function save(k, v) { try { localStorage.setItem('gc:' + k, String(v)); } catch (e) {} }
  function load(k, d) {
    try { var v = localStorage.getItem('gc:' + k); return v == null ? d : +v; } catch (e) { return d; }
  }

  if (document.addEventListener) {
    document.addEventListener('pointerdown', function () { ready(); }, true);
    document.addEventListener('keydown', function () { ready(); }, true);
  }

  return { beep: beep, noise: noise, save: save, load: load, ready: ready };
})();
