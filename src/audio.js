(function () {
  'use strict';
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  let ctx = null, master = null, noiseBuf = null, muted = false, key = 0;

  function init() {
    if (ctx) { if (ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    applyGain();
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function applyGain() { if (master) master.gain.value = muted ? 0 : 0.55; }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx) return;
    const t = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur, vol, f0, f1, q) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q || 1.2;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur);
  }
  const midi = (n) => 440 * Math.pow(2, (n + key - 69) / 12);

  const Sfx = {
    init,
    setMuted(m) { muted = m; applyGain(); },
    setKey(k) { key = Math.max(-12, Math.min(12, k | 0)); },
    gem(chain) {
      const n = 72 + SCALE[Math.min(chain, SCALE.length - 1)];
      tone(midi(n), 0.22, 'triangle', 0.32);
      tone(midi(n + 12), 0.14, 'sine', 0.12, 0.03);
      if (chain >= 4) tone(midi(n + 19), 0.2, 'sine', 0.08, 0.06);
    },
    graze() { noise(0.22, 0.35, 3000, 600, 2); tone(1200, 0.08, 'sine', 0.06, 0, 1800); },
    ghost() { tone(110, 0.45, 'sine', 0.4, 0, 55); noise(0.3, 0.08, 400, 120, 1); },
    expire() { tone(330, 0.3, 'square', 0.08, 0, 160); this.ghost(); },
    rewind() { tone(300, 0.35, 'sawtooth', 0.09, 0, 1400); tone(900, 0.25, 'sine', 0.12, 0.1, 2200); },
    phase() { for (let i = 0; i < 4; i++) tone(midi(84 + i * 4), 0.25, 'sine', 0.1, i * 0.05); },
    stasis() { [96, 91, 88, 84].forEach((n, i) => tone(midi(n), 0.3, 'sine', 0.1, i * 0.045)); noise(0.35, 0.12, 6000, 2500, 3); tone(midi(60), 0.6, 'triangle', 0.1, 0.05, midi(55)); },
    haste() { tone(90, 0.4, 'sawtooth', 0.12, 0, 420); tone(midi(64), 0.18, 'square', 0.05, 0.12, midi(76)); noise(0.3, 0.1, 300, 2400, 1.4); },
    echo() { this.ghost(); tone(165, 0.4, 'sine', 0.3, 0.13, 70); noise(0.25, 0.06, 500, 150, 1); },
    skim() { noise(0.18, 0.3, 4200, 1200, 2.2); tone(1500, 0.09, 'triangle', 0.07, 0, 2600); },
    trapSpawn() { tone(midi(50), 0.16, 'triangle', 0.07, 0, midi(53)); },
    gateSpawn() { tone(midi(79), 0.22, 'sine', 0.08, 0, midi(86)); tone(midi(91), 0.18, 'sine', 0.05, 0.08); },
    gate() { [0, 7, 12, 19, 24].forEach((s, i) => tone(midi(67 + s), 0.32, 'triangle', 0.13, i * 0.05)); noise(0.4, 0.1, 800, 5000, 1.5); },
    shard() { tone(midi(93), 0.08, 'triangle', 0.1); tone(midi(100), 0.12, 'sine', 0.07, 0.05); },
    fade() { tone(midi(62), 0.35, 'sine', 0.06, 0, midi(50)); },
    bounce() { tone(180, 0.06, 'sine', 0.12, 0, 120); },
    death() { noise(0.6, 0.6, 1500, 80, 0.7); tone(220, 0.7, 'sawtooth', 0.22, 0, 40); },
    revive() { for (let i = 0; i < 6; i++) tone(midi(60 + SCALE[i * 2]), 0.3, 'triangle', 0.14, i * 0.06); },
    pass() { tone(midi(79), 0.09, 'triangle', 0.12); tone(midi(86), 0.16, 'triangle', 0.12, 0.07); },
    click() { tone(880, 0.05, 'sine', 0.1); },
    coin() { tone(midi(88), 0.08, 'square', 0.06); tone(midi(95), 0.14, 'square', 0.06, 0.07); },
    best() { [0, 4, 7, 12, 16].forEach((s, i) => tone(midi(72 + s), 0.35, 'triangle', 0.16, i * 0.08)); },
    era() { [0, 7, 12, 16, 19, 24].forEach((s, i) => { tone(midi(60 + s), 0.5, 'triangle', 0.14, i * 0.1); tone(midi(72 + s), 0.3, 'sine', 0.06, i * 0.1 + 0.03); }); },
    warp() { tone(midi(67), 0.35, 'sine', 0.12, 0, midi(91)); tone(midi(79), 0.3, 'triangle', 0.07, 0.08, midi(98)); noise(0.3, 0.08, 1200, 5000, 2); },
    warpOff() { tone(midi(84), 0.22, 'sine', 0.07, 0, midi(72)); },
    wrap() { noise(0.16, 0.18, 5000, 900, 2.5); tone(midi(86), 0.1, 'sine', 0.06, 0.03, midi(93)); },
    spare() { [0, 4, 7, 12, 16, 19].forEach((s, i) => tone(midi(76 + s), 0.3, 'triangle', 0.12, i * 0.05)); tone(midi(100), 0.5, 'sine', 0.06, 0.3); },
    volt() { tone(70, 0.45, 'sawtooth', 0.14, 0, 55); noise(0.35, 0.22, 7000, 1500, 3); tone(midi(70), 0.12, 'square', 0.05, 0.1, midi(58)); },
    voltLive() { tone(110, 0.3, 'square', 0.07, 0, 98); noise(0.25, 0.16, 6000, 3000, 4); },
    voltOff() { tone(midi(72), 0.2, 'sine', 0.06, 0, midi(64)); },
    zap() { noise(0.25, 0.35, 8000, 2000, 3); tone(140, 0.25, 'square', 0.1, 0, 60); },
    nemesis() { tone(midi(57), 0.35, 'sawtooth', 0.07, 0, midi(52)); tone(midi(64), 0.3, 'triangle', 0.08, 0.12, midi(58)); },
  };
  window.PS = Object.assign(window.PS || {}, { Sfx });
})();
