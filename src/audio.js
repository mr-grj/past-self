(function () {
  'use strict';
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  let ctx = null, master = null, noiseBuf = null, muted = false, asleep = false, key = 0, eraKey = 0;
  const samples = {};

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
    wire();
  }
  function applyGain() { if (master) master.gain.value = muted ? 0 : 0.55; }

  function sleep(on) {
    asleep = on;
    if (!ctx || ctx.state === 'closed') return;
    (on ? ctx.suspend() : ctx.resume()).catch(() => {});
  }
  async function decode(file) {
    const r = await fetch(file, { priority: 'low' });
    if (!r.ok) throw new Error(file + ' ' + r.status);
    return ctx.decodeAudioData(await r.arrayBuffer());
  }
  function loadSamples() {
    for (const id of ['boom', 'field']) {
      if (samples[id] !== undefined) continue;
      samples[id] = null;
      decode(`assets/sfx/${id}.mp3`).then((b) => { samples[id] = b; }, () => { delete samples[id]; });
    }
  }
  function sample(id, vol) {
    if (!ctx || asleep || !samples[id]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = samples[id]; g.gain.value = vol;
    s.connect(g); g.connect(master); s.start();
  }

  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx || asleep) return;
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
  function noise(dur, vol, f0, f1, q, when) {
    if (!ctx || asleep) return;
    const t = ctx.currentTime + (when || 0);
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q || 1.2;
    bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur);
  }
  const midi = (n) => 440 * Math.pow(2, (n + key - 69) / 12);

  const PAD = 0.1, VOL = 0.36, OPEN = 17000, REV = 1.15;
  const M = { on: false, armed: false, eager: false, track: null, out: null, lp: null, hp: null, cur: null, bufs: new Map(), loading: '', want: -1, kind: 'menu', heat: 1, slow: false, tense: false, dark: false, dead: false, lift: 0, cutoff: 0, level: 0, rev: null };

  function wire() {
    M.lp = ctx.createBiquadFilter(); M.lp.type = 'lowpass'; M.lp.frequency.value = 900; M.lp.Q.value = 0.5;
    M.hp = ctx.createBiquadFilter(); M.hp.type = 'highpass'; M.hp.frequency.value = 20; M.hp.Q.value = 0.5;
    M.out = ctx.createGain(); M.out.gain.value = VOL;
    M.lp.connect(M.hp); M.hp.connect(M.out); M.out.connect(ctx.destination);
  }
  const glide = (param, v, tau, at) => { const t = at || ctx.currentTime; param.cancelScheduledValues(t); param.setTargetAtTime(v, t, tau); };
  const nextBeat = (v) => { const beat = v.beat / v.rate, now = ctx.currentTime; return v.beat ? now + beat - (posAt(v, now) % v.beat) / v.rate : now; };
  const eased = (v, d) => Math.exp(-d / v.tau);
  function posAt(v, t) {
    const d = Math.max(0, t - v.t);
    return v.pos + v.rate * d + (v.from - v.rate) * v.tau * (1 - eased(v, d));
  }
  function bend(rate, tau) {
    const v = M.cur, t = ctx.currentTime;
    if (!v || v.rate === rate) return;
    const pos = posAt(v, t) % v.len, from = v.rate + (v.from - v.rate) * eased(v, Math.max(0, t - v.t));
    v.pos = pos; v.from = from; v.rate = rate; v.tau = tau; v.t = t;
    glide(v.src.playbackRate, rate, tau);
    if (v.over) glide(v.over.src.playbackRate, rate, tau);
  }
  function drop(v, tau) {
    if (!v) return;
    glide(v.gain.gain, 0, tau);
    v.src.stop(ctx.currentTime + tau * 6);
    if (v.over) v.over.src.stop(ctx.currentTime + tau * 6);
  }
  function retune() { key = M.on && M.cur ? M.cur.key : eraKey; }
  function voice(buf, len, into, vol, now) {
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = PAD; src.loopEnd = PAD + len;
    gain.gain.value = vol;
    src.connect(gain); gain.connect(into);
    src.start(now, PAD);
    return { src, gain, buf };
  }
  function startTrack(t, bufs) {
    const now = ctx.currentTime + (bufs[1] ? 0.03 : 0), gain = ctx.createGain();
    drop(M.cur, 0.35); stopReverse();
    gain.gain.value = 0; gain.connect(M.lp);
    const base = voice(bufs[0], t.len, gain, 1, now), over = bufs[1] ? voice(bufs[1], t.len, gain, 0, now) : null;
    M.cur = { id: t.id, key: t.key, len: t.len, beat: t.beat || 0, src: base.src, base, over, blend: 0, gain, buf: base.buf, t: now, pos: 0, rate: 1, from: 1, tau: 0.1 };
    for (const id of M.bufs.keys()) if (id !== t.id) M.bufs.delete(id);
    retune();
    M.want = -1;
    shape();
    glide(gain.gain, M.dead ? 0 : 1, 0.7);
  }
  function sync() {
    if (!ctx || !M.track) return;
    if (!M.on) { drop(M.cur, 0.08); stopReverse(); M.cur = null; retune(); return; }
    if (!M.armed || (M.cur && M.cur.id === M.track.id)) return;
    const t = M.track, buf = M.bufs.get(t.id);
    if (buf) { startTrack(t, buf); return; }
    if (M.loading === t.id) return;
    M.loading = t.id;
    Promise.all([t.file].concat(t.over || []).map(decode)).then((b) => { M.bufs.set(t.id, b); }).then(() => { if (M.loading === t.id) M.loading = ''; sync(); }, () => { if (M.loading === t.id) M.loading = ''; });
  }
  function playReverse(v) {
    const sr = v.buf.sampleRate, n = Math.floor(REV * sr), size = Math.floor(v.len * sr), pad = Math.floor(PAD * sr);
    const end = Math.floor((posAt(v, ctx.currentTime) % v.len) * sr);
    const b = ctx.createBuffer(v.buf.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) {
      const to = b.getChannelData(c), head = Math.max(0, n - end);
      if (head) v.buf.copyFromChannel(to.subarray(0, head), c, pad + size - head);
      v.buf.copyFromChannel(to.subarray(head), c, pad + end - (n - head));
      to.reverse();
    }
    const src = ctx.createBufferSource(), gain = ctx.createGain(), t = ctx.currentTime + 0.22;
    src.buffer = b;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.9, t + 0.18);
    gain.gain.setValueAtTime(0.9, t + REV - 0.35);
    gain.gain.linearRampToValueAtTime(0, t + REV);
    src.connect(gain); gain.connect(M.lp);
    src.start(t);
    M.rev = { src, gain };
  }
  function stopReverse() {
    if (!M.rev) return;
    const r = M.rev, t = ctx.currentTime;
    M.rev = null;
    r.gain.gain.cancelScheduledValues(t);
    r.gain.gain.setTargetAtTime(0, t, 0.03);
    try { r.src.stop(t + 0.2); } catch (e) {}
  }
  function shape() {
    const v = M.cur;
    if (!v) return;
    const lifted = ctx.currentTime < M.lift;
    const play = M.kind === 'play';
    let f = M.dead ? 5200 : play ? (lifted ? OPEN : 900 * Math.pow(OPEN / 900, Math.pow((M.heat - 1) / 9, 1.35))) : M.kind === 'menu' ? 1500 : 420;
    if (play && M.dark && !M.dead) f = Math.min(f, 2200);
    if (v.over && play && !M.dead) f = M.slow ? 620 : lifted ? OPEN : 420 * Math.pow(OPEN / 420, Math.min(1, (M.heat - 1) / 5.8));
    const level = play || M.dead ? VOL : M.kind === 'menu' ? VOL * 0.8 : VOL * 0.6, soft = !!v.over && play && !M.dead && !M.slow && M.want >= 0;
    if (f !== M.cutoff || M.want < 0) glide(M.lp.frequency, f, soft ? 0.9 : f > M.cutoff ? 0.3 : 0.15, soft ? nextBeat(v) : 0);
    if (v.over) {
      const blend = play && !M.dead ? Math.max(0, Math.min(1, (M.heat - 4.8) / 4)) : 0;
      if (blend !== v.blend) { const at = soft ? nextBeat(v) : 0; glide(v.over.gain.gain, blend, 0.8, at); glide(v.base.gain.gain, 1 - blend * 0.85, 0.8, at); v.blend = blend; }
    }
    if (level !== M.level || M.want < 0) glide(M.out.gain, level, 0.2);
    glide(M.hp.frequency, M.tense && play && !M.dead ? 340 : 20, 0.12);
    M.cutoff = f; M.level = level;
    if (M.dead) return;
    bend(M.slow && play ? 0.7 : 1, 0.18);
  }

  const Music = {
    use(track, on) { M.track = track; M.on = on; sync(); },
    arm(eager) {
      if (eager) M.eager = true;
      if (!ctx || (!M.eager && navigator.connection && navigator.connection.saveData)) return;
      M.armed = true;
      if (!muted) loadSamples();
      sync();
    },
    mood(kind, heat, slow, tense, dark, dead) {
      if (!M.cur) { M.kind = kind; M.heat = heat; M.slow = slow; M.tense = tense; M.dark = dark; M.dead = dead; return; }
      const lifted = M.lift > 0 && ctx.currentTime < M.lift;
      const want = heat + (kind === 'play' ? 16 : kind === 'menu' ? 32 : 48) + (slow ? 64 : 0) + (tense ? 128 : 0) + (dark ? 256 : 0) + (dead ? 512 : 0) + (lifted ? 1024 : 0);
      if (want === M.want) return;
      const died = dead && !M.dead, back = !dead && M.dead;
      M.kind = kind; M.heat = heat; M.slow = slow; M.tense = tense; M.dark = dark; M.dead = dead;
      if (died) {
        playReverse(M.cur);
        bend(0.02, 0.1);
        glide(M.cur.gain.gain, 0, 0.12);
      } else if (back) {
        stopReverse();
        glide(M.cur.gain.gain, 1, 0.25);
      }
      shape();
      M.want = want;
    },
    rewind() {
      const v = M.cur;
      if (!v || M.dead || !M.on || muted) return;
      const from = v.blend > 0.5 ? v.over.buf : v.buf, sr = from.sampleRate, n = Math.floor(sr * 0.72), t = ctx.currentTime;
      const pos = Math.floor((PAD + (posAt(v, t) % v.len)) * sr), b = ctx.createBuffer(from.numberOfChannels, n, sr);
      for (let c = 0; c < b.numberOfChannels; c++) { const to = b.getChannelData(c); from.copyFromChannel(to, c, Math.max(0, pos - n)); to.reverse(); }
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = b; s.playbackRate.setValueAtTime(1, t); s.playbackRate.linearRampToValueAtTime(1.6, t + 0.42);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.05); g.gain.setValueAtTime(1, t + 0.36); g.gain.linearRampToValueAtTime(0, t + 0.5);
      s.connect(g); g.connect(M.out); s.start(t);
      glide(v.gain.gain, 0, 0.03); glide(v.gain.gain, 1, 0.12, t + 0.5);
    },
    lift() { if (M.cur) M.lift = ctx.currentTime + 0.9; },
    peek() {
      return { on: M.on, armed: M.armed, loading: M.loading, id: M.cur ? M.cur.id : '', want: M.track ? M.track.id : '', cutoff: Math.round(M.cutoff), rate: M.cur ? M.cur.rate : 0, pos: M.cur ? posAt(M.cur, ctx.currentTime) % M.cur.len : 0, reverse: !!M.rev, blend: M.cur ? M.cur.blend : 0, key, buffers: M.bufs.size, state: ctx ? ctx.state : '', samples: Object.keys(samples).filter((k) => samples[k]).length };
    },
  };

  const Sfx = {
    init, sleep, tone, noise,
    desk() { return ctx && !asleep && ctx.state !== 'closed' ? { ctx, master, noise: noiseBuf, muted } : null; },
    setMuted(m) { muted = m; applyGain(); },
    setKey(k) { eraKey = Math.max(-12, Math.min(12, k | 0)); retune(); },
    gem(chain) {
      const n = 72 + SCALE[Math.min(chain, SCALE.length - 1)];
      tone(midi(n), 0.22, 'triangle', 0.32);
      tone(midi(n + 12), 0.14, 'sine', 0.12, 0.03);
      if (chain >= 4) tone(midi(n + 19), 0.2, 'sine', 0.08, 0.06);
    },
    graze() { noise(0.22, 0.35, 3000, 600, 2); tone(1200, 0.08, 'sine', 0.06, 0, 1800); },
    ghost() { tone(110, 0.45, 'sine', 0.4, 0, 55); noise(0.3, 0.08, 400, 120, 1); },
    expire() { tone(330, 0.3, 'square', 0.08, 0, 160); this.ghost(); },
    rewind() {
      let t = 0;
      for (let i = 0; i < 9; i++) {
        tone(midi(64 + i * 3), 0.05, 'square', 0.055, t, midi(70 + i * 3));
        noise(0.04, 0.16, 1200 + i * 450, 2400 + i * 500, 3, t);
        t += 0.062 - i * 0.004;
      }
      tone(midi(91), 0.22, 'sine', 0.12, t);
    },
    phase() {
      [76, 83, 88, 95].forEach((n, i) => { tone(midi(n), 0.55, 'sine', 0.07, i * 0.06); tone(midi(n) * 1.007, 0.55, 'sine', 0.07, i * 0.06); });
      noise(0.55, 0.09, 2500, 9000, 0.8);
    },
    phaseEnd() { [95, 88, 83].forEach((n, i) => { tone(midi(n), 0.16, 'sine', 0.07, i * 0.22); tone(midi(n) * 1.007, 0.16, 'sine', 0.07, i * 0.22); }); },
    stasis() {
      [0, 0.035, 0.06, 0.11, 0.17, 0.26].forEach((t, i) => noise(0.035, 0.5 - i * 0.06, 7500, 5000, 5, t));
      [96, 103.2, 109.6].forEach((n, i) => tone(midi(n), 0.7, 'sine', 0.08 - i * 0.02, 0.02 * i));
      tone(midi(60), 0.6, 'triangle', 0.12, 0.05, midi(55));
    },
    stasisEnd() { [0, 0.24, 0.44].forEach((t, i) => noise(0.035, 0.14 + i * 0.06, 5000, 7500, 5, t)); tone(midi(55), 0.25, 'triangle', 0.09, 0.42, midi(60)); },
    haste() {
      let t = 0;
      for (let i = 0; i < 6; i++) { tone(110 + i * 28, 0.09, 'sawtooth', 0.12, t, 150 + i * 34); t += 0.1 - i * 0.012; }
      tone(260, 0.35, 'sawtooth', 0.1, t, 620); noise(0.35, 0.12, 400, 2600, 1.4, t);
    },
    hasteEnd() { tone(420, 0.35, 'sawtooth', 0.05, 0, 90); },
    echo() {
      tone(110, 0.4, 'sine', 0.45, 0, 55);
      for (let i = 0; i < 4; i++) { const v = Math.pow(0.55, i); tone(midi(69), 0.13, 'triangle', 0.26 * v, i * 0.15, midi(62)); noise(0.1, 0.14 * v, 900, 400, 2, i * 0.15); }
    },
    skim() { noise(0.18, 0.3, 4200, 1200, 2.2); tone(1500, 0.09, 'triangle', 0.07, 0, 2600); },
    trapSpawn() { tone(midi(50), 0.16, 'triangle', 0.07, 0, midi(53)); },
    gateSpawn() { tone(midi(79), 0.22, 'sine', 0.08, 0, midi(86)); tone(midi(91), 0.18, 'sine', 0.05, 0.08); },
    gate() { sample('field', 0.3); [0, 7, 12, 19, 24].forEach((s, i) => tone(midi(67 + s), 0.32, 'triangle', 0.13, i * 0.05)); noise(0.4, 0.1, 800, 5000, 1.5); },
    shard() { tone(midi(93), 0.08, 'triangle', 0.1); tone(midi(100), 0.12, 'sine', 0.07, 0.05); },
    fade() { tone(midi(62), 0.35, 'sine', 0.06, 0, midi(50)); },
    bounce() { tone(180, 0.06, 'sine', 0.12, 0, 120); },
    death() { sample('boom', 0.55); noise(0.6, 0.6, 1500, 80, 0.7); tone(220, 0.7, 'sawtooth', 0.22, 0, 40); },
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
    volt() {
      [0, 0.04, 0.07, 0.15, 0.19, 0.31, 0.36, 0.45].forEach((t, i) => noise(0.03, i % 3 ? 0.22 : 0.36, 6500 - (i % 4) * 900, 2600, 1.6, t));
      tone(100, 0.5, 'square', 0.07, 0, 97); tone(200, 0.5, 'sawtooth', 0.05, 0, 192);
    },
    voltLive() { tone(110, 0.3, 'square', 0.07, 0, 98); noise(0.25, 0.16, 6000, 3000, 4); },
    voltOff() { tone(midi(72), 0.2, 'sine', 0.06, 0, midi(64)); },
    hunt() { [0, 0.09, 0.18].forEach((t, i) => tone(midi(55 + i * 5), 0.16, 'sawtooth', 0.09, t, midi(57 + i * 5))); tone(midi(79), 0.4, 'triangle', 0.14, 0.27, midi(82)); noise(0.3, 0.08, 600, 3200, 2, 0.2); },
    caught(n) { const k = 76 + SCALE[Math.min(n * 2, SCALE.length - 1)]; noise(0.12, 0.28, 900, 4200, 2); tone(midi(k), 0.14, 'triangle', 0.2); tone(midi(k + 7), 0.22, 'triangle', 0.15, 0.06); },
    huntEnd() { [0, 0.2, 0.4].forEach((t) => tone(midi(70), 0.1, 'triangle', 0.09, t, midi(67))); },
    perk() { [0, 7, 14, 19].forEach((n, i) => { tone(midi(69 + n), 0.45, 'sine', 0.1, 0.16 + i * 0.07); tone(midi(69 + n) * 1.005, 0.45, 'triangle', 0.05, 0.16 + i * 0.07); }); },
    blackout() { tone(midi(62), 0.7, 'sine', 0.24, 0, midi(38)); noise(0.55, 0.22, 3200, 120, 0.8); },
    blackoutEnd() { tone(midi(62), 0.3, 'sine', 0.07, 0, midi(74)); },
    mission() { [0, 4, 7].forEach((n, i) => tone(midi(84 + n), 0.2, 'triangle', 0.1, i * 0.06)); tone(midi(96), 0.35, 'sine', 0.07, 0.18); },
    medal(m) { for (let i = 0; i <= m; i++) { tone(midi(72 + [0, 4, 7, 12][i]), 0.35, 'triangle', 0.15, i * 0.1); tone(midi(84 + [0, 4, 7, 12][i]), 0.25, 'sine', 0.06, i * 0.1 + 0.02); } },
    win() { [0, 4, 7, 12, 7, 12, 16, 24].forEach((n, i) => tone(midi(67 + n), i === 7 ? 0.9 : 0.24, 'triangle', 0.16, i * 0.1)); [0, 7, 12, 16].forEach((n) => tone(midi(55 + n), 1, 'sine', 0.08, 0.7)); },
    boss() { [0, 0.34].forEach((t) => { tone(midi(38), 0.5, 'sawtooth', 0.13, t, midi(36)); tone(midi(44), 0.5, 'sine', 0.16, t, midi(43)); }); noise(0.8, 0.14, 200, 900, 1, 0.1); },
    round(n) { const k = 64 + SCALE[Math.min(n, SCALE.length - 1)]; [0, 7, 12].forEach((v, i) => tone(midi(k + v), 0.32, 'triangle', 0.15, i * 0.07)); tone(midi(40), 0.6, 'sine', 0.18, 0.1, midi(38)); noise(0.5, 0.1, 5000, 500, 1.2, 0.1); },
    tick(left) { tone(midi(left > 1 ? 84 : 91), 0.07, 'square', 0.07); },
    timeUp() { [0, 0.12].forEach((t) => tone(midi(79), 0.1, 'square', 0.08, t)); tone(midi(67), 0.7, 'triangle', 0.18, 0.24, midi(55)); noise(0.5, 0.12, 2400, 200, 0.9, 0.24); },
    zap() { noise(0.25, 0.35, 8000, 2000, 3); tone(140, 0.25, 'square', 0.1, 0, 60); },
    nemesis() { tone(midi(57), 0.35, 'sawtooth', 0.07, 0, midi(52)); tone(midi(64), 0.3, 'triangle', 0.08, 0.12, midi(58)); },
  };
  window.PS = Object.assign(window.PS || {}, { Sfx, Music });
})();
