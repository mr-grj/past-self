const assert = require('assert');
const { Sim, C, RULES, RULES4_DAY, RULES5_DAY, PERKS, TRAPS, rulesFor, twistFor, dailySeed, dailyNumber } = require('../src/sim.js');
const Replay = require('../src/replay.js');

const drain = (s) => s.drainEvents();
const events = (s, type) => s.events.filter((e) => e.type === type);
const RIGHT = 0;
function warm(seed, steps, deal) {
  const s = new Sim(seed, 5, '', deal);
  s.phaseUntil = Infinity;
  for (let i = 0; i < steps; i++) { s.update(i % 240 < 120 ? 1 : 0); s.trap = null; s.gate = null; s.shards = []; s.warpUntil = 0; s.huntUntil = 0; }
  assert(s.alive && s.step === steps, 'warm-up survives');
  s.gem = null; s.trap = null; s.ghosts = []; s.shards = []; s.phaseUntil = 0; s.perks = []; drain(s);
  return s;
}
function grab(s, type, age) {
  s.gem = { x: s.x, y: s.y, born: s.step - (age || 0), fuse: 9999, type: type || 'gem' };
  s.update(0);
}
function ghostAt(s, ahead, n) {
  const k = 400, g = { spawn: s.step - k, off: 0, near: false, n: n || 1, base: 0, pi: 1e9 };
  s.x = s.hx[k + ahead]; s.y = s.hy[k + ahead];
  s.ghosts.push(g);
  return g;
}

assert.strictEqual(RULES, 5);
assert(RULES5_DAY > RULES4_DAY);
assert.strictEqual(rulesFor(RULES5_DAY), 5);
assert.strictEqual(rulesFor('2027-01-02'), 4, 'rules 4 dailies stay rules 4 up to the cutover');
const week = Array.from({ length: 7 }, (_, i) => twistFor(new Date(Date.UTC(2027, 0, 3 + i)).toISOString().slice(0, 10)));
assert.deepStrictEqual(week.filter(Boolean).sort(), ['dark', 'rush', 'short'], 'twists carry on in rules 5');
console.log('rules 5 selection ok');

{
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const a = new Sim(seed, 5), b = new Sim(seed, 5);
    assert.deepStrictEqual(a.deck, b.deck, 'perk order depends only on the seed');
    assert.deepStrictEqual(a.deck.slice().sort(), PERKS.slice().sort(), 'every perk is in the deck once');
    seen.add(a.deck.slice(0, 2).sort().join());
  }
  assert(seen.size >= 10, 'different seeds open with different pairs: ' + seen.size);
  assert.deepStrictEqual(new Sim(3, 4).deck, [], 'older rules have no perks');

  const paths = [[0, 0, 0], [1, 1, 1], [0, 1, 0], [1, 0, 1]].map((picks) => {
    const s = warm(77, 600), offers = [];
    for (const pick of picks) {
      s.spawnGate();
      offers.push([s.gate.perk, s.gate.alt.perk].join());
      const at = pick ? s.gate.alt : s.gate;
      s.x = at.x; s.y = at.y;
      s.update(0);
      assert.strictEqual(s.gate, null, 'one pick closes both gates');
    }
    assert.strictEqual(new Set(s.perks).size, 3, 'three different perks');
    return { offers: offers.join('|'), perks: s.perks.join(), s };
  });
  assert.strictEqual(new Set(paths.map((p) => p.offers)).size, 1, 'whatever you pick, the first three offers are the same');
  assert.strictEqual(new Set(paths.map((p) => p.perks)).size, 4, 'and the picks differ');
  const s = paths[0].s;
  const missed = s.spawnGate() || [s.gate.perk, s.gate.alt.perk].join();
  s.gate = null; s.spawnGate();
  assert.strictEqual([s.gate.perk, s.gate.alt.perk].join(), missed, 'a missed pair comes back');
  let singles = 0, plain = 0;
  for (let i = 0; i < 5; i++) {
    s.gate = null; s.spawnGate();
    if (!s.gate.alt) singles++;
    if (!s.gate.perk) { plain++; assert(!s.gate.alt); }
    s.x = s.gate.x; s.y = s.gate.y; s.phaseUntil = s.step + 10; s.update(0);
  }
  assert.strictEqual(s.perks.length, PERKS.length, 'a long run collects every perk');
  assert(singles === 3 && plain === 2, `then one gate, then plain gates (${singles}, ${plain})`);
  console.log('perk offers ok');
}

{
  let far = 0, all = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const s = warm(seed, 500);
    s.gem = { x: 100 + (seed * 37) % 400, y: 100 + (seed * 91) % 700, born: s.step, fuse: 900, type: 'gem' };
    s.spawnGate();
    const g = s.gate, d = Math.hypot(g.x - g.alt.x, g.y - g.alt.y);
    all++; if (d >= C.GATE_D) far++;
    assert(d > 2 * (C.GATE_R + C.PR), 'gates never overlap');
    for (const at of [g, g.alt]) assert(at.x >= 60 && at.x <= C.W - 60 && at.y >= 80 && at.y <= C.H - 80, 'gates stay inside');
  }
  assert(far / all > 0.99, `gates are well apart (${far}/${all})`);
  console.log(`gate placement ok (${far}/${all} at least ${C.GATE_D} apart)`);
}

{
  const s = warm(41, 900);
  s.perks = ['net']; s.chain = 4; s.chapter = 2;
  grab(s, 'gem', 9000);
  assert(s.chain === 4 && events(s, 'gem')[0].saved, 'the safety net keeps a chain once');
  drain(s); s.ghosts = [];
  grab(s, 'gem', 9000);
  assert(s.chain === 0 && !events(s, 'gem')[0].saved, 'but only once per chapter');
  s.chain = 3; s.chapter = 3; drain(s); s.ghosts = [];
  grab(s, 'gem', 9000);
  assert(s.chain === 3, 'and again in the next one');
  s.chapter = 4; s.chain = 0; s.ghosts = [];
  grab(s, 'gem', 9000);
  assert(s.netUsed === 3, 'no chain, nothing to save');

  const m = warm(42, 600), d = C.PR + C.GEM_R + 8;
  m.gem = { x: m.x + d, y: m.y, born: m.step, fuse: 9999, type: 'gem' }; m.h = C.N_DIR / 2;
  m.update(0);
  assert(m.gems === 0, 'out of reach without a magnet');
  m.perks = ['magnet']; m.gem.x = m.x + d;
  m.update(0);
  assert(m.gems === 1, 'in reach with one');

  const p = warm(43, 600), f0 = p.fuseSteps();
  p.perks = ['patience'];
  assert.strictEqual(p.fuseSteps(), Math.round(C.FUSE_START * C.HZ * C.PATIENCE), 'patience stretches the fuse');
  assert(p.fuseSteps() > f0 * 1.3);

  const g = warm(44, 900);
  g.graze(); const plain = g.score; g.score = 0; g.perks = ['dare']; g.graze();
  assert.strictEqual(g.score, plain * C.DARE, 'daredevil pays triple');

  const l = warm(45, 900);
  l.perks = ['long'];
  grab(l, 'phase');
  assert.strictEqual(l.phaseUntil - l.step, Math.round(C.PHASE_TIME * C.HZ * C.LONG));
  grab(l, 'stasis');
  assert.strictEqual(l.stasisUntil - l.step, Math.round(C.STASIS_TIME * C.HZ * C.LONG));
  grab(l, 'warp');
  assert.strictEqual(l.warpUntil - l.step, Math.round(C.WARP_TIME * C.HZ * C.LONG));
  grab(l, 'hunt');
  assert.strictEqual(l.huntUntil - l.step, Math.round(C.HUNT_TIME * C.HZ * C.LONG), 'long powers stretches all four');
  assert.strictEqual(l.huntLen, l.huntUntil - l.step);

  const t = warm(46, 900);
  ghostAt(t, -(C.TAIL + 3)); t.h = 0;
  const at = [t.x, t.y];
  t.update(0);
  const hit = !t.alive;
  const u = warm(46, 900);
  u.perks = ['short'];
  ghostAt(u, -(C.TAIL + 3)); u.h = 0; [u.x, u.y] = at;
  u.update(0);
  assert(hit && u.alive, 'a short tail leaves room behind a ghost');
  console.log('every perk does what it says ok');
}

{
  const s = warm(51, 900);
  s.chain = 2;
  grab(s, 'hunt');
  assert(s.hunting && events(s, 'hunt').length === 1 && s.ghosts.length === 0, 'hunt starts and summons nobody');
  drain(s);
  const before = s.score, mult = s.mult;
  ghostAt(s, 0, 7); ghostAt(s, 0, 8);
  s.update(0);
  assert(s.alive && s.ghosts.length === 0 && s.caught === 2, 'touching ghosts catches them');
  const c = events(s, 'caught');
  assert.deepStrictEqual(c.map((e) => [e.n, e.count]), [[7, 1], [8, 2]], 'each catch names its ghost and counts up');
  assert.strictEqual(s.score - before, 2 * C.HUNT_PTS * mult);
  ghostAt(s, 0, 9);
  s.ghosts[0].spawn = s.step - 30; s.ghosts[0].base = 0;
  s.x = s.hx[30]; s.y = s.hy[30];
  s.update(0);
  assert(s.ghosts.length === 1 && s.alive, 'ghosts still stepping out cannot be caught');
  s.ghosts = [];
  while (s.hunting) { s.phaseUntil = s.step + 3; s.update(1); s.gem = null; s.ghosts = []; s.gate = null; s.trap = null; }
  s.phaseUntil = 0;
  ghostAt(s, 0, 10);
  s.update(0);
  assert(!s.alive, 'after the hunt they are deadly again');

  const v = warm(52, 900);
  grab(v, 'hunt');
  v.voltAt = 1; v.voltUntil = v.step + 500; v.x = C.W - 12; v.h = RIGHT;
  v.update(0); v.update(0); v.update(0);
  assert(!v.alive && events(v, 'death')[0].wall, 'live walls still kill a hunter');

  const h = warm(53, 900);
  grab(h, 'hunt');
  h.haunt = { hx: new Float32Array(h.step + 60).fill(h.x), hy: new Float32Array(h.step + 60).fill(h.y), end: h.step + 50 };
  h.update(0);
  assert(h.alive, 'a rival run cannot hurt a hunter');
  h.huntUntil = 0; h.update(0);
  assert(!h.alive, 'and can right after');
  console.log('hunt ok');
}

{
  const s = warm(61, 900);
  s.trap = { x: s.x, y: s.y, born: s.step, life: 999, type: 'blackout', near: false };
  s.update(0);
  assert(s.blacked && s.blackouts === 1 && s.ghosts.length === 0 && events(s, 'blackout').length === 1);
  assert.strictEqual(s.blackUntil - s.step, Math.round(C.BLACKOUT_TIME * C.HZ));
  s.gems = 9; s.alive = false;
  assert(s.revive() && !s.blacked, 'a revive brings the light back');
  const dark = new Sim(1, 5, 'dark');
  for (let t = 0; t < 1; t += 0.01) assert(dark.rollTrapType(t) !== 'blackout', 'no blackout when the lights are already out');
  const kinds = new Set();
  s.gems = 12;
  for (let t = 0; t < 1; t += 0.01) kinds.add(s.rollTrapType(t));
  assert.deepStrictEqual([...kinds].sort(), TRAPS.slice().sort(), 'all four traps can appear');
  s.gems = 7;
  for (let t = 0; t < 1; t += 0.01) assert(s.rollTrapType(t) !== 'volt', 'no volt before 10 gems');
  console.log('blackout ok');
}

{
  let worst = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = new Sim(seed, 5);
    let run = 0;
    s.phaseUntil = Infinity;
    while (s.gems < 24 && s.time < 60) {
      s.phaseUntil = Infinity;
      s.update(s.botTurn());
      for (const e of drain(s)) {
        if (e.type !== 'gemSpawn') continue;
        run = e.gemType === 'gem' ? run + 1 : 0;
        if (s.gems > C.PITY_GEMS + 2 && s.ghosts.length >= 2) worst = Math.max(worst, run);
      }
    }
  }
  assert(worst <= C.PITY + 2, 'plain gems never run on for long: ' + worst);
  const g = new Sim(9, 5);
  g.phaseUntil = Infinity;
  let gateAt = 0;
  while (!gateAt && g.time < 120) { g.phaseUntil = Infinity; g.update(g.botTurn()); if (events(g, 'gateSpawn').length) gateAt = g.gems; drain(g); }
  assert.strictEqual(gateAt, C.GATE_FIRST, 'the first gate opens after 5 gems');
  console.log(`pacing ok (at most ${worst} plain gems in a row)`);
}

{
  const deal = ['gem', 'warp', 'haste', 'hunt'], s = new Sim(5, 5, '', deal), got = [], traps = [];
  s.phaseUntil = Infinity;
  got.push(s.gem.type); drain(s);
  while (got.length < 12 && s.time < 200) {
    s.phaseUntil = Infinity; s.update(s.botTurn()); s.warpUntil = 0;
    for (const e of drain(s)) { if (e.type === 'gemSpawn') got.push(e.gemType); if (e.type === 'trapSpawn') traps.push(e.trapType); }
  }
  assert.deepStrictEqual(got.slice(0, 12), ['gem', 'warp', 'gem', 'hunt', 'gem', 'warp', 'gem', 'hunt', 'gem', 'warp', 'gem', 'hunt'], 'a dealt level repeats its items');
  assert(traps.length && traps.every((t) => t === 'haste'), 'dealt traps come with a plain gem');
  assert.strictEqual(new Sim(5, 4, '', deal).deal, null, 'older rules ignore a deal');
  assert.strictEqual(new Sim(5, 5, '', []).deal, null);
  console.log('dealt items ok');
}

{
  for (let seed = 1; seed <= 30; seed++) {
    const s = new Sim(seed, 4);
    s.phaseUntil = Infinity;
    for (let i = 0; i < 4000; i++) {
      s.update(i % 300 < 90 ? 1 : 0);
      for (const e of drain(s)) assert(e.gemType !== 'hunt' && e.trapType !== 'blackout' && !e.perk && !(e.type === 'gateSpawn' && e.alt), 'rules 4 never sees rules 5 items');
    }
    assert(s.perks.length === 0 && s.tail === C.TAIL);
  }
  console.log('older rules never see perks, hunt or blackout ok');
}

{
  const sum = { perks: 0, caught: 0, blackouts: 0, hunts: 0 };
  let maxRate = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const day = new Date(Date.UTC(2027, 0, 3 + (seed % 7))).toISOString().slice(0, 10);
    const daily = seed % 3 === 0;
    const s = new Sim(daily ? dailySeed(day) : seed, 5, daily ? twistFor(day) : ''), rec = new Replay.Recorder();
    while (s.time < 300) {
      if (!s.alive && !s.revive()) break;
      const t = s.trap && s.trap.type === 'blackout' ? (Math.atan2(s.trap.y - s.y, s.trap.x - s.x) - s.angle + 3 * Math.PI) % (2 * Math.PI) - Math.PI > 0 ? 1 : -1 : s.botTurn();
      rec.push(t); s.update(t); drain(s);
    }
    sum.perks += s.perks.length; sum.caught += s.caught; sum.blackouts += s.blackouts; sum.hunts += s.hunts;
    maxRate = Math.max(maxRate, s.score / Math.max(1, s.time));
    assert(s.score >= s.gems * 10, 'the server gem check holds');
    const rep = Replay.decode(Replay.encode({ daily, seed: s.seed, dailyNumber: daily ? dailyNumber(day) : 0, skin: '', ghost: '', name: 'R5', score: s.score }, rec));
    assert.strictEqual(rep.rules, 5);
    const v = Replay.verify(rep);
    assert(v.ok && v.score === s.score && v.sim.perks.join() === s.perks.join() && v.sim.caught === s.caught, 'rules 5 replay reproduces seed ' + seed);
  }
  assert(sum.perks > 20 && sum.caught > 10 && sum.blackouts > 2 && sum.hunts > 10, 'runs used the new items: ' + JSON.stringify(sum));
  assert(maxRate < 150, 'scores stay well under the server plausibility rate: ' + maxRate.toFixed(1));
  const old = Replay.verify(Replay.decode(Replay.encode({ rules: 4, daily: true, seed: dailySeed(RULES5_DAY), dailyNumber: dailyNumber(RULES5_DAY), skin: '', ghost: '', name: '', score: 0 }, new Replay.Recorder())));
  assert(!old.ok && old.reason === 'rules', 'rules 4 dailies are refused from the rules 5 day');
  console.log(`rules 5 replays ok (${JSON.stringify(sum)}, max ${maxRate.toFixed(1)} pts/s)`);
}

module.exports = (async () => {
  const p1 = await Replay.par(RULES5_DAY), p2 = await Replay.par(RULES5_DAY, () => Promise.resolve());
  assert.deepStrictEqual(p1, p2, 'medal targets are deterministic');
  assert(p1[0] < p1[1] && p1[1] < p1[2] && p1[1] >= 600 && p1[1] <= 2400, 'rules 5 medal targets are ordered and bounded: ' + p1);
  console.log('rules 5 medal targets ok', p1.join('/'));
})().catch((e) => { console.error(e); process.exitCode = 1; });
