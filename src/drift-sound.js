(function () {
  'use strict';
  const { Sfx, Save, DriftEras: Eras } = window.PS;
  const LAYER = {
    hell: 'bugs', cerrejon: 'bugs', whales: 'sea', nebraska: 'bugs', ellesmere: 'cold',
    australia: 'wind', jura: 'cold', sands: 'wind', gobekli: 'wind', sahara: 'river',
    uruk: 'river', giza: 'river', mohenjo: 'bugs', knossos: 'bugs', anyang: 'river',
    ming: 'river', florence: 'bell', tenochtitlan: 'river', istanbul: 'sea', padua: 'bell',
    manchester: 'train', london: 'wind', ginza: 'bell', chicago: 'sea', kitty: 'sea',
    calder: 'wind', baikonur: 'beep', florida: 'bugs', tokyo: 'train', atacama: 'wind',
    niagara: 'fall', island: 'sea', california: 'sea', oneland: 'wind', coast: 'sea',
  };
  const MIX = {
    bugs: { f: 4300, q: 7, v: 0.03, beat: 6.5, deep: 0.9 }, wind: { f: 420, q: 0.8, v: 0.12, beat: 0.11, deep: 0.55 }, cold: { f: 720, q: 1.6, v: 0.085, beat: 0.09, deep: 0.7 },
    sea: { f: 520, q: 0.5, v: 0.15, beat: 0.12, deep: 0.8 }, river: { f: 1300, q: 0.7, v: 0.05, beat: 0.7, deep: 0.25 }, fall: { f: 700, q: 0.4, v: 0.13, beat: 0.4, deep: 0.1 },
    bell: { f: 380, q: 0.8, v: 0.05, beat: 0.1, deep: 0.5 }, train: { f: 300, q: 0.9, v: 0.06, beat: 0.1, deep: 0.3 }, beep: { f: 420, q: 0.8, v: 0.07, beat: 0.1, deep: 0.5 },
  };
  const BEAT = 203.870975 / 316, S = { on: false, live: null, id: '', want: '', wait: 0, level: 1 };
  const allowed = () => { const d = Save.data; return !d.muted && d.music; };

  function drop() {
    const v = S.live; S.live = null; S.id = '';
    if (!v) return;
    const t = v.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t); v.gain.gain.setTargetAtTime(0, t, 0.5);
    v.src.stop(t + 3); v.lfo.stop(t + 3);
  }
  function raise(kind) {
    const desk = Sfx.desk(); if (!desk) return false;
    const { ctx, master, noise } = desk, m = MIX[kind], t = ctx.currentTime, src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), swell = ctx.createGain(), gain = ctx.createGain(), lfo = ctx.createOscillator(), amount = ctx.createGain();
    src.buffer = noise; src.loop = true; src.playbackRate.value = 0.9;
    band.type = kind === 'sea' || kind === 'wind' || kind === 'fall' ? 'lowpass' : 'bandpass'; band.frequency.value = m.f; band.Q.value = m.q;
    swell.gain.value = 1 - m.deep / 2; lfo.frequency.value = m.beat; lfo.type = kind === 'bugs' ? 'square' : 'sine'; amount.gain.value = m.deep / 2;
    lfo.connect(amount); amount.connect(swell.gain); src.connect(band); band.connect(swell); swell.connect(gain); gain.connect(master);
    gain.gain.setValueAtTime(0, t); gain.gain.setTargetAtTime(m.v, t, 1.2);
    src.start(t); lfo.start(t);
    S.live = { ctx, src, lfo, gain, v: m.v, kind }; S.id = kind; S.wait = 1;
    return true;
  }

  const Sound = {
    begin() { S.on = true; S.want = ''; },
    stop() { S.on = false; S.want = ''; drop(); },
    place(id) { S.want = LAYER[id] || ''; },
    tick(dt, sim, flying) {
      if (!S.on || !dt) return;
      const want = sim.cross || !flying || !allowed() ? '' : S.want;
      if (want !== S.id) { drop(); if (want) raise(want); }
      if (!S.live || (S.wait -= dt) > 0) return;
      const kind = S.live.kind;
      if (kind === 'bell') { S.wait = 9; for (const [f, v] of [[392, 0.035], [784, 0.018], [1178, 0.01]]) Sfx.tone(f, 2.6, 'sine', v); }
      else if (kind === 'beep') { S.wait = 0.6; Sfx.tone(1040, 0.28, 'sine', 0.016); }
      else if (kind === 'train') { S.wait = BEAT * 2; for (const at of [0, 0.13]) Sfx.noise(0.07, 0.05, 240, 150, 2, at); }
      else S.wait = 1;
    },
    shutter() { Sfx.noise(0.035, 0.4, 5200, 2600, 1.2); Sfx.noise(0.05, 0.34, 2600, 900, 1.4, 0.075); Sfx.tone(1900, 0.03, 'square', 0.03, 0.01); Sfx.tone(1318, 0.3, 'triangle', 0.09, 0.16); Sfx.tone(1976, 0.42, 'sine', 0.06, 0.23); },
    year(back) { Sfx.tone(back ? 620 : 880, 0.022, 'square', 0.011, 0, back ? 480 : 980); },
    arrive() { Sfx.tone(196, 1.3, 'sine', 0.09, 0, 294); Sfx.tone(392, 1, 'triangle', 0.035, 0.12, 440); },
    door() { Sfx.tone(90, 2.2, 'sine', 0.16, 0, 420); Sfx.noise(1.9, 0.07, 300, 3400, 1); },
    peek: () => ({ on: S.on, id: S.id, want: S.want }), LAYER, places: () => Object.keys(Eras.SPOT),
  };
  window.PS.DriftSound = Sound;
})();
