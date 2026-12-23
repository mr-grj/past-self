const assert = require('assert');
const { Sim, C, RULES, RULES2_DAY, rulesFor, dailySeed, dailyNumber } = require('../src/sim.js');
const Replay = require('../src/replay.js');

const drain = (s) => s.drainEvents();
const events = (s, type) => s.events.filter((e) => e.type === type);
function warm(seed, steps, rules) {
  const s = new Sim(seed, rules || 2);
  s.phaseUntil = Infinity;
  for (let i = 0; i < steps; i++) { s.update(i % 240 < 120 ? 1 : 0); s.trap = null; }
  assert(s.alive && s.step === steps, 'warm-up survives');
  s.gem = null; s.trap = null; s.ghosts = []; s.phaseUntil = 0; drain(s);
  return s;
}
function grab(s, type) {
  s.gem = { x: s.x, y: s.y, born: s.step, fuse: 9999, type };
  s.update(0);
}

assert.strictEqual(RULES, 5);
assert.strictEqual(rulesFor('2026-12-12'), 1);
assert.strictEqual(rulesFor(RULES2_DAY), 2);
assert.strictEqual(new Sim(1).rules, RULES, 'new runs use the latest rules');
assert.strictEqual(new Sim(1, 1).rules, 1);
assert.strictEqual(new Sim(1, 2).rules, 2);
assert.strictEqual(new Sim(1, 3).rules, 3, 'rules 3 stays rules 3 once a newer version exists');
assert.strictEqual(new Sim(1, 2.5).rules, RULES);
assert.strictEqual(new Sim(1, 7).rules, RULES, 'unknown rules fall back to the latest');
console.log('rules selection ok');

{
  const seen = { 1: new Set(), 2: new Set() };
  for (const rules of [1, 2]) {
    for (let seed = 1; seed <= 150; seed++) {
      const s = new Sim(seed, rules);
      while (s.alive && s.time < 120) {
        s.update(s.botTurn());
        for (const e of drain(s)) {
          if (e.type === 'gemSpawn') seen[rules].add(e.gemType);
          if (e.type === 'trapSpawn') seen[rules].add(e.trapType);
        }
      }
    }
  }
  assert.deepStrictEqual([...seen[1]].sort(), ['gem', 'phase', 'rewind'], 'rules 1 never shows new items');
  for (const id of ['gem', 'phase', 'rewind', 'stasis', 'haste', 'echo']) assert(seen[2].has(id), 'rules 2 shows ' + id);
  console.log('item pools ok');
}

{
  const s = warm(11, 900);
  s.spawnGhost('test'); s.spawnGhost('test', 400);
  for (let i = 0; i < 200; i++) s.update(0);
  drain(s);
  const before = s.ghosts.map((g) => s.gIdx(g));
  grab(s, 'stasis');
  const ev = events(s, 'stasis');
  assert.strictEqual(ev.length, 1, 'stasis event');
  assert.strictEqual(s.freezes, 1);
  assert(s.frozen && !s.hasted);
  const frozenAt = s.ghosts.map((g) => s.gIdx(g));
  assert.deepStrictEqual(frozenAt, before.map((k) => k + 1), 'ghosts stop from the step after the pickup');
  let steps = 0;
  while (s.frozen) { s.update(0); steps++; if (s.frozen) assert.deepStrictEqual(s.ghosts.map((g) => s.gIdx(g)), frozenAt, 'ghosts hold still'); }
  assert.strictEqual(steps, C.STASIS_TIME * C.HZ, 'stasis lasts its full time');
  assert.deepStrictEqual(s.ghosts.map((g) => s.gIdx(g)), frozenAt.map((k) => k + 1), 'ghosts resume one step per step, now behind');
  console.log('stasis freezes and shifts ghosts ok');
}

{
  const s = warm(12, 900);
  s.spawnGhost('test');
  for (let i = 0; i < 200; i++) s.update(0);
  grab(s, 'stasis');
  const g = s.ghosts[0], k = s.gIdx(g);
  s.hx[k] = s.x; s.hy[k] = s.y;
  s.phaseUntil = 0;
  for (let i = 0; i < 3 && s.alive; i++) { s.hx[k] = s.x + 2; s.hy[k] = s.y; s.update(0); }
  assert(!s.alive, 'a frozen ghost still kills');
  console.log('frozen ghosts are deadly ok');
}

{
  const s = warm(13, 1400);
  s.spawnGhost('test', 1300); s.spawnGhost('test', 400); s.spawnGhost('test');
  drain(s);
  s.trap = { x: s.x, y: s.y, born: s.step, life: 9999, type: 'haste', near: false };
  const before = s.ghosts.map((g) => s.gIdx(g));
  s.update(0);
  assert.strictEqual(events(s, 'trap').length, 1, 'trap hit');
  assert.strictEqual(events(s, 'haste').length, 1);
  assert(s.hasted && s.trap === null && s.trapHits === 1);
  let n = 1;
  while (s.hasted) {
    s.update(0); n++;
    for (const g of s.ghosts) assert(s.gIdx(g) <= s.step - C.HASTE_GAP || g.spawn + g.off <= C.HASTE_GAP, 'haste never brings a ghost closer than the gap');
  }
  const gained = s.ghosts.map((g, i) => s.gIdx(g) - before[i] - n);
  assert(gained[2] > 150 && gained[2] <= (C.HASTE_TIME * C.HZ) / 2 + 1, 'ghosts far behind gain about half the haste time: ' + gained[2]);
  assert(gained[1] === gained[2], 'every ghost far enough behind gains the same');
  assert.strictEqual(gained[0], 1400 - 1300 - C.HASTE_GAP, 'a ghost close behind stops at the gap');
  console.log(`haste rushes ghosts ok (gained ${gained.join(', ')} steps)`);
}

{
  const s = warm(14, 900);
  s.spawnGhost('test'); drain(s);
  const n0 = s.ghosts.length;
  s.trap = { x: s.x, y: s.y, born: s.step, life: 9999, type: 'echo', near: false };
  s.update(0);
  const ghosts = events(s, 'ghost');
  assert.strictEqual(ghosts.length, 2, 'echo summons two');
  assert(ghosts.every((e) => e.cause === 'echo'));
  assert.strictEqual(s.ghosts.length, n0 + 2);
  const idx = s.ghosts.slice(-2).map((g) => s.gIdx(g));
  assert.deepStrictEqual(idx, [0, C.ECHO_GAP], 'echo ghosts trail each other');
  assert(idx.every((k) => k < C.GRACE), 'both start harmless');
  console.log('echo summons two staggered ghosts ok');
}

{
  const s = warm(15, 600);
  s.chain = 2;
  const off = C.PR + C.TRAP_R + 4;
  s.trap = { x: s.x + off, y: s.y - 40, born: s.step, life: 9999, type: 'echo', near: false };
  s.h = (3 * C.N_DIR) / 4;
  const score0 = s.score;
  for (let i = 0; i < 120 && s.trap; i++) s.update(0);
  const sk = s.events.filter((e) => e.type === 'skim');
  assert.strictEqual(sk.length, 1, 'one skim for passing close');
  assert.strictEqual(sk[0].pts, 5 * s.mult);
  assert.strictEqual(s.score - score0, sk[0].pts);
  assert.strictEqual(s.skims, 1);
  assert.strictEqual(events(s, 'trap').length, 0, 'skimming does not trigger the trap');
  s.trap.near = true; s.trap.x = s.x + 300; s.update(0);
  assert.strictEqual(s.skims, 1, 'a trap can only be skimmed once');
  console.log('skim scores once ok');
}

{
  const s = warm(16, 600);
  s.phaseUntil = s.step + 100; s.phaseLen = 100;
  s.trap = { x: s.x, y: s.y, born: s.step, life: 9999, type: 'haste', near: false };
  s.update(0);
  assert(s.trap && !s.hasted && s.trapHits === 0, 'phase passes through traps');
  const t = warm(17, 600);
  t.trap = { x: 20, y: 20, born: t.step, life: 30, type: 'echo', near: false };
  for (let i = 0; i < 29; i++) t.update(0);
  assert(t.trap, 'trap lasts its life');
  t.update(0);
  assert(!t.trap && events(t, 'trapGone').length === 1, 'trap fades after its life');
  console.log('phase and trap lifetime ok');
}

{
  const s = warm(18, 600);
  s.hasteUntil = s.step + 200;
  s.gems = C.REVIVE_GEMS; s.alive = false;
  assert(s.revive() && !s.hasted, 'revive ends haste');
  console.log('revive clears haste ok');
}

{
  let spawns = 0, hits = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = new Sim(seed, 2);
    while (s.alive && s.time < 200) {
      const tp = s.trap; s.trap = null; const t = s.botTurn(); s.trap = tp;
      s.update(t);
      for (const e of drain(s)) {
        if (e.type === 'trapSpawn') {
          spawns++;
          assert(Math.hypot(e.x - s.x, e.y - s.y) >= 140, 'traps never appear on top of you');
          assert(Math.hypot(e.x - s.gem.x, e.y - s.gem.y) >= 70, 'traps never cover the gem');
          assert(e.x >= 45 && e.x <= C.W - 45 && e.y >= 70 && e.y <= C.H - 50, 'traps stay inside');
        }
        if (e.type === 'trap') hits++;
      }
    }
  }
  assert(spawns > 100, 'traps appear: ' + spawns);
  console.log(`trap placement fair ok (${spawns} traps, ${hits} hit by a trap-blind bot)`);
}

{
  let hits = 0, deaths = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = new Sim(seed, 2);
    while (s.alive && s.time < 200) { s.update(s.botTurn()); for (const e of drain(s)) if (e.type === 'trap') hits++; }
    deaths++;
  }
  assert(hits <= deaths * 0.05, 'the demo bot steers around traps: ' + hits);
  console.log(`bot avoids traps ok (${hits} hits in ${deaths} runs)`);
}

{
  const want = { stasis: 0, haste: 0, echo: 0, skim: 0 };
  let checked = 0;
  for (let seed = 1; seed < 3000 && Object.values(want).some((v) => v < 2); seed++) {
    const rec = new Replay.Recorder();
    const s = new Sim(seed, 2);
    const kinds = new Set();
    let revived = false;
    while (s.time < 600) {
      if (!s.alive) { if (revived || !s.revive()) break; revived = true; }
      const tp = s.trap; if (seed % 2) s.trap = null;
      const t = s.botTurn(); s.trap = tp;
      rec.push(t); s.update(t);
      for (const e of drain(s)) {
        if (e.type === 'stasis' || e.type === 'skim') kinds.add(e.type);
        if (e.type === 'trap') kinds.add(e.trapType);
      }
    }
    if (![...kinds].some((k) => want[k] < 2)) continue;
    kinds.forEach((k) => want[k]++);
    const rep = Replay.decode(Replay.encode({ rules: s.rules, daily: false, seed, dailyNumber: 0, skin: '', ghost: '', name: 'R2', score: s.score }, rec));
    assert.strictEqual(rep.rules, 2);
    const v = Replay.verify(rep);
    assert(v.ok && v.score === s.score && v.sim.skims === s.skims && v.sim.freezes === s.freezes && v.sim.trapHits === s.trapHits, 'rules 2 replay reproduces seed ' + seed);
    assert(!Replay.verify(Object.assign({}, rep, { rules: 1 })).ok || s.freezes + s.trapHits + s.skims === 0, 'the same inputs under rules 1 do not verify');
    const tr = Replay.trackSync(rep);
    assert(tr && tr.end === s.step, 'track of a rules 2 run');
    checked++;
  }
  assert(Object.values(want).every((v) => v >= 2), 'found runs with every effect: ' + JSON.stringify(want));
  console.log(`rules 2 replays ok (${checked} runs with stasis, haste, echo and skims re-simulated)`);
}

{
  const enc = (rules, day) => {
    const s = new Sim(dailySeed(day), rules), rec = new Replay.Recorder();
    while (s.alive) { const t = s.botTurn(); rec.push(t); s.update(t); }
    return Replay.decode(Replay.encode({ rules, daily: true, seed: s.seed, dailyNumber: dailyNumber(day), skin: '', ghost: '', name: '', score: s.score }, rec));
  };
  const old = '2026-12-12', fresh = RULES2_DAY;
  assert(Replay.verify(enc(1, old)).ok, 'old days verify under rules 1');
  assert(Replay.verify(enc(2, fresh)).ok, 'new days verify under rules 2');
  const a = Replay.verify(enc(2, old)), b = Replay.verify(enc(1, fresh));
  assert(!a.ok && a.reason === 'rules' && !b.ok && b.reason === 'rules', 'a daily must use the rules of its day');
  const meta = { daily: true, seed: dailySeed(fresh), dailyNumber: dailyNumber(fresh), skin: '', ghost: '', name: '', score: 0 };
  assert.strictEqual(Replay.decode(Replay.encode(meta, new Replay.Recorder())).rules, 2, 'daily encode defaults to the rules of its day');
  const oldMeta = Object.assign({}, meta, { seed: dailySeed(old), dailyNumber: dailyNumber(old) });
  assert.strictEqual(Replay.decode(Replay.encode(oldMeta, new Replay.Recorder())).rules, 1);
  const bytes = Buffer.from(Replay.encode(meta, new Replay.Recorder()), 'base64url'); bytes[0] = 9;
  assert.throws(() => Replay.decode(bytes.toString('base64url')), /version/, 'unknown versions refused');
  console.log('daily rules cutover ok');
}

{
  const s = new Sim(5, 2), t = new Sim(5, 2);
  const log = [];
  while (s.alive && s.time < 300) { const x = s.botTurn(); log.push(x); s.update(x); }
  for (const x of log) t.update(x);
  assert.strictEqual(s.score, t.score); assert.strictEqual(s.step, t.step); assert.strictEqual(s.skims, t.skims); assert.strictEqual(s.freezes, t.freezes);
  console.log('rules 2 determinism ok');
}
