(function (root) {
  'use strict';
  const EXPECTED = '687f5ce4';
  const EXPECTED_HAUNT = 'b77de193';
  const EXPECTED_R2 = 'e95008fd';
  const EXPECTED_HAUNT_R2 = 'bc70d5a6';
  const EXPECTED_R3 = '23dc805d';
  const EXPECTED_HAUNT_R3 = '24d68609';
  const EXPECTED_R4 = '04d06c1a';
  const EXPECTED_HAUNT_R4 = 'da17f406';
  const EXPECTED_R5 = '8b3a4873';
  const EXPECTED_HAUNT_R5 = 'df39c876';
  const DAYS = { 1: ['2026-12-12'], 2: ['2026-12-18'], 3: ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'], 4: ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'], 5: ['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09'] };

  function fingerprint(PS, Replay, opts) {
    const { Sim, mulberry32, dailySeed, dailyNumber, twistFor } = PS;
    const runs = (opts && opts.runs) || 300;
    const maxSec = (opts && opts.maxSec) || 90;
    const rules = (opts && opts.rules) || 1;
    let h = 0x811c9dc5;
    const f64 = new Float64Array(1), b8 = new Uint8Array(f64.buffer);
    const byte = (v) => { h = Math.imul(h ^ (v & 255), 16777619); };
    const u32 = (v) => { for (let i = 0; i < 4; i++) byte(v >>> (8 * i)); };
    const num = (v) => { f64[0] = v; for (let i = 0; i < 8; i++) byte(b8[i]); };
    const str = (s) => { s = String(s); u32(s.length); for (let i = 0; i < s.length; i++) u32(s.charCodeAt(i)); };
    const state = (s) => {
      num(s.x); num(s.y); u32(s.h); u32(s.step); num(s.score); u32(s.gems); u32(s.chain); u32(s.bestChain);
      if (rules > 2) { u32(s.chapter); u32(s.base); u32(s.shardsGot); u32(s.shards.length); u32(s.faded); if (s.gate) { num(s.gate.x); num(s.gate.y); } if (s.gem && s.gem.alt) { num(s.gem.alt.x); num(s.gem.alt.y); } }
      if (rules > 3) { u32(s.warpUntil); u32(s.voltAt); u32(s.voltUntil); u32(s.wraps); u32(s.volts); u32(s.spares); u32(s.sparesUsed); }
      if (rules > 4) { str(s.perks.join()); str(s.deck.join()); u32(s.huntUntil); u32(s.blackUntil); u32(s.caught); u32(s.hunts); u32(s.blackouts); u32(s.netUsed); if (s.gate && s.gate.alt) { num(s.gate.alt.x); num(s.gate.alt.y); } }
      u32(s.grazes); u32(s.rewinds); u32(s.expired); u32(s.maxGhosts); u32(s.phaseUntil); byte(s.alive ? 1 : 0); byte(s.revived ? 1 : 0);
      u32(s.ghosts.length);
      for (const g of s.ghosts) { u32(g.spawn); byte(g.near ? 1 : 0); }
      if (s.gem) { num(s.gem.x); num(s.gem.y); u32(s.gem.born); u32(s.gem.fuse); str(s.gem.type); }
    };
    const events = (s) => {
      for (const e of s.drainEvents()) {
        str(e.type); u32(e.step);
        if (typeof e.x === 'number') { num(e.x); num(e.y); }
        if (typeof e.pts === 'number') num(e.pts);
        if (typeof e.count === 'number') u32(e.count);
        if (e.removed) for (const p of e.removed) { num(p.x); num(p.y); }
      }
    };
    const days = DAYS[rules];
    for (let i = 0; i < runs; i++) {
      const daily = i % 5 === 0;
      const day = days[(i / 5 | 0) % days.length];
      const seed = daily ? dailySeed(day) : (Math.imul(i + 1, 2654435761) >>> 0);
      const rnd = mulberry32(i * 7919 + 13);
      const mode = i % 3;
      const s = new Sim(seed, rules, daily ? twistFor(day) : ''), rec = new Replay.Recorder();
      let hold = 0, ht = 0;
      while (s.time < maxSec) {
        if (!s.alive) { if (!s.revive()) break; events(s); state(s); }
        let t;
        if (mode === 0) t = s.botTurn();
        else if (mode === 1) {
          if (hold <= 0) { hold = 1 + Math.floor(rnd() * 60); ht = Math.floor(rnd() * 3) - 1; }
          hold--; t = ht;
        } else if (rules > 3 && s.trap && (s.trap.type === 'volt' || s.trap.type === 'blackout')) {
          const n = PS.C.N_DIR, want = Math.round((Math.atan2(s.trap.y - s.y, s.trap.x - s.x) / (2 * Math.PI)) * n + n) % n;
          const diff = (((want - s.h) % n) + n + n / 2) % n - n / 2;
          t = diff > 0 ? 1 : diff < 0 ? -1 : 0;
        } else {
          if (s.step % 12 === 0 && rnd() < 0.15) { hold = 12 + Math.floor(rnd() * 30); ht = Math.floor(rnd() * 3) - 1; }
          t = hold-- > 0 ? ht : s.botTurn();
        }
        rec.push(t); s.update(t); events(s);
        if (s.step % 60 === 0) state(s);
      }
      state(s);
      const hist = new Uint8Array(s.hx.buffer, 0, (s.step + 1) * 4);
      for (let k = 0; k < hist.length; k++) byte(hist[k]);
      const hist2 = new Uint8Array(s.hy.buffer, 0, (s.step + 1) * 4);
      for (let k = 0; k < hist2.length; k++) byte(hist2[k]);
      const code = Replay.encode({ rules, daily, seed: s.seed, dailyNumber: daily ? dailyNumber(day) : 0, skin: 'comet', ghost: 'crimson', name: 'Run' + i, score: s.score }, rec);
      str(code);
      if (rules > 1) {
        u32(s.skims); u32(s.freezes); u32(s.trapHits); u32(s.stasisUntil); u32(s.hasteUntil);
        for (const g of s.ghosts) u32(g.off >>> 0);
        if (s.trap) { num(s.trap.x); num(s.trap.y); u32(s.trap.born); str(s.trap.type); }
      }
      const v = Replay.verify(Replay.decode(code));
      byte(v.ok ? 1 : 0); num(v.score); u32(v.gems); num(v.time);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function hauntFingerprint(PS, Replay, opts) {
    const { Sim } = PS;
    const runs = (opts && opts.runs) || 40;
    const rules = (opts && opts.rules) || 1;
    let h = 0x811c9dc5;
    const f64 = new Float64Array(1), b8 = new Uint8Array(f64.buffer);
    const byte = (v) => { h = Math.imul(h ^ (v & 255), 16777619); };
    const num = (v) => { f64[0] = v; for (let i = 0; i < 8; i++) byte(b8[i]); };
    for (let i = 0; i < runs; i++) {
      const seed = Math.imul(i + 77, 2246822519) >>> 0;
      const f = new Sim(seed, rules), frec = new Replay.Recorder();
      while (f.alive && f.time < 60) { const t = f.botTurn(); frec.push(t); f.update(t); f.drainEvents(); }
      const fcode = Replay.encode({ rules, daily: false, seed, dailyNumber: 0, skin: '', ghost: '', name: 'F', score: f.score }, frec);
      const track = Replay.trackSync(Replay.decode(fcode));
      if (!track) { byte(255); continue; }
      const s = new Sim(seed, rules), rec = new Replay.Recorder();
      s.haunt = track;
      let revived = false;
      while (s.time < 90) {
        if (!s.alive) { if (revived || !s.revive()) break; revived = true; }
        const t = i % 2 ? s.botTurn() : (s.step % 97 < 40 ? 1 : 0);
        rec.push(t); s.update(t);
        for (const e of s.drainEvents()) { byte(e.type.length); num(e.step); if (typeof e.x === 'number') { num(e.x); num(e.y); } if (e.haunt) byte(7); }
      }
      num(s.x); num(s.y); num(s.score); num(s.step); byte(s.alive ? 1 : 0); byte(s.hauntNear ? 1 : 0);
      const code = Replay.encode({ rules, daily: false, haunt: true, seed, dailyNumber: 0, skin: '', ghost: '', name: 'M', score: s.score }, rec);
      const v = Replay.verify(Replay.decode(code), track);
      byte(v.ok ? 1 : 0); num(v.score);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function all(PS, Replay) {
    return [1, 2, 3, 4, 5].map((rules) => fingerprint(PS, Replay, { rules }) + '/' + hauntFingerprint(PS, Replay, { rules })).join('/');
  }
  const EXPECTED_ALL = [EXPECTED, EXPECTED_HAUNT, EXPECTED_R2, EXPECTED_HAUNT_R2, EXPECTED_R3, EXPECTED_HAUNT_R3, EXPECTED_R4, EXPECTED_HAUNT_R4, EXPECTED_R5, EXPECTED_HAUNT_R5].join('/');

  const api = { fingerprint, hauntFingerprint, all, EXPECTED, EXPECTED_HAUNT, EXPECTED_R2, EXPECTED_HAUNT_R2, EXPECTED_R3, EXPECTED_HAUNT_R3, EXPECTED_R4, EXPECTED_HAUNT_R4, EXPECTED_R5, EXPECTED_HAUNT_R5, EXPECTED_ALL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PSFingerprint = api;
})(typeof window !== 'undefined' ? window : globalThis);
