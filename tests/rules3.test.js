const assert = require('assert');
const { Sim, C, RULES, RULES3_DAY, TWIST_DAYS, rulesFor, twistFor, dailySeed, dailyNumber } = require('../src/sim.js');
const Replay = require('../src/replay.js');

const drain = (s) => s.drainEvents();
const events = (s, type) => s.events.filter((e) => e.type === type);
function warm(seed, steps, twist) {
  const s = new Sim(seed, 3, twist);
  s.phaseUntil = Infinity;
  for (let i = 0; i < steps; i++) { s.update(i % 240 < 120 ? 1 : 0); s.trap = null; s.gate = null; s.shards = []; }
  assert(s.alive && s.step === steps, 'warm-up survives');
  s.gem = null; s.trap = null; s.ghosts = []; s.shards = []; s.phaseUntil = 0; drain(s);
  return s;
}
function grab(s, type) {
  s.gem = { x: s.x, y: s.y, born: s.step, fuse: 9999, type: type || 'gem' };
  s.update(0);
}
function passGate(s) {
  s.gate.x = s.x; s.gate.y = s.y;
  s.update(0);
}

assert.strictEqual(RULES, 4);
assert.strictEqual(rulesFor(RULES3_DAY), 3);
assert.strictEqual(rulesFor('2026-12-18'), 2);
assert.strictEqual(twistFor('2026-12-18'), '', 'no twists before rules 3');
const week = Array.from({ length: 7 }, (_, i) => twistFor(new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10)));
assert.deepStrictEqual(week.filter(Boolean).sort(), ['dark', 'rush', 'short'], 'three twist days a week: ' + week);
assert.strictEqual(new Sim(1, 2, 'rush').twist, '', 'twists need rules 3');
assert.strictEqual(new Sim(1, 3, 'nope').twist, '', 'unknown twists are ignored');
assert(TWIST_DAYS.length === 7);
console.log('rules 3 selection and twist calendar ok');

{
  const s = warm(21, 900);
  s.gems = C.GATE_GEMS - 2;
  grab(s);
  assert(!s.gate, 'no gate before enough gems');
  grab(s);
  assert.strictEqual(events(s, 'gateSpawn').length, 1, 'gate appears when the gem count is reached');
  const gt = s.gate;
  assert(gt && Math.hypot(gt.x - s.x, gt.y - s.y) >= 130, 'gate is not on top of you');
  assert(gt.x >= 60 && gt.x <= C.W - 60 && gt.y >= 80 && gt.y <= C.H - 80, 'gate inside the arena');
  drain(s);
  s.spawnGhost('test');
  const before = s.ghosts[0];
  for (let i = 0; i < 30; i++) s.update(0);
  const mult = s.mult, score = s.score, at = [s.x, s.y];
  passGate(s);
  const ev = events(s, 'gate');
  assert.strictEqual(ev.length, 1, 'gate event');
  assert.strictEqual(s.chapter, 2);
  assert.strictEqual(s.gate, null);
  assert.strictEqual(s.base, s.step, 'rift now starts at the pass');
  assert(Math.abs(s.ox - s.x) < 1e-9 && Math.abs(s.oy - s.y) < 1e-9, 'rift moved to you');
  assert.strictEqual(s.score, score + C.GATE_BONUS * mult, 'gate bonus uses the multiplier');
  assert.strictEqual(ev[0].pts, C.GATE_BONUS * mult);
  assert.strictEqual(s.nextGate, s.gems + C.GATE_GEMS, 'next gate after another round of gems');
  assert.strictEqual(before.base, 0, 'older ghosts keep their start');
  void at;
  for (let i = 0; i < 400; i++) s.update(i % 200 < 100 ? -1 : 0);
  drain(s);
  s.phaseUntil = Infinity;
  s.spawnGhost('test');
  const g = s.ghosts[s.ghosts.length - 1];
  assert.strictEqual(g.base, s.base, 'new ghosts start at the gate');
  assert.strictEqual(events(s, 'ghost')[0].x, s.hx[s.base], 'the spawn event names the new rift');
  assert.strictEqual(s.gIdx(g), s.base, 'a fresh ghost stands on the new rift');
  for (let i = 0; i < 50; i++) s.update(0);
  assert.strictEqual(s.gIdx(g), s.base + 50, 'and replays forward from there');
  console.log('time gate: chapter, bonus and moving rift ok');
}

{
  const s = warm(22, 900);
  s.gems = C.GATE_GEMS;
  s.spawnGate();
  passGate(s);
  assert.strictEqual(s.chapter, 2);
  for (let i = 0; i < 10; i++) s.update(0);
  s.phaseUntil = Infinity;
  s.spawnGhost('test');
  s.spawnGhost('echo', C.ECHO_GAP);
  for (const g of s.ghosts) {
    assert(g.spawn - g.base >= C.GATE_GAP, 'a ghost never starts closer than the gap behind you');
    assert(s.gIdx(g) <= s.step, 'never ahead of history');
  }
  console.log('ghosts right after a gate keep a safe gap ok');
}

{
  const s = warm(23, 900);
  s.gems = C.GATE_GEMS;
  s.spawnGate();
  const life = s.gate.life;
  s.gate.x = 30; s.gate.y = 30;
  s.x = C.W - 100; s.y = C.H - 100;
  s.phaseUntil = Infinity;
  for (let i = 0; i < life && s.gate; i++) s.update(i % 120 < 60 ? 1 : -1);
  assert.strictEqual(s.gate, null);
  assert.strictEqual(events(s, 'gateGone').length, 1, 'a missed gate closes');
  assert.strictEqual(s.chapter, 1);
  assert.strictEqual(s.nextGate, s.gems + C.GATE_RETRY, 'and comes back a few gems later');
  console.log('missed gate retries ok');
}

{
  const s = warm(24, 1200);
  s.phaseUntil = Infinity;
  s.spawnGhost('test');
  for (let i = 0; i < 200; i++) s.update(i % 160 < 80 ? 1 : 0);
  grab(s);
  const pick = s.picks[s.picks.length - 1];
  assert.strictEqual(pick, s.step, 'the pickup step is remembered');
  drain(s);
  const g = s.ghosts[0];
  let spawned = null;
  while (!spawned && s.gIdx(g) <= pick + 2) {
    s.update(0); s.trap = null; s.gate = null;
    spawned = events(s, 'shardSpawn')[0] || null;
  }
  assert(spawned, 'a shard drops when your past reaches the old pickup');
  assert(Math.abs(spawned.x - s.hx[pick]) < 1e-6 && Math.abs(spawned.y - s.hy[pick]) < 1e-6, 'right where you grabbed it');
  assert.strictEqual(s.shards.length, 1);
  const sh = s.shards[0], score = s.score, mult = s.mult;
  sh.x = s.x; sh.y = s.y;
  s.update(0);
  assert.strictEqual(s.shards.length, 0, 'shard collected');
  assert.strictEqual(s.shardsGot, 1);
  assert.strictEqual(s.score, score + C.SHARD_PTS * mult);
  assert.strictEqual(events(s, 'shard')[0].pts, C.SHARD_PTS * mult);
  console.log('shards drop and pay ok');
}

{
  const s = warm(25, 1500);
  s.phaseUntil = Infinity;
  for (let i = 0; i < 6; i++) { for (let j = 0; j < 40; j++) s.update(j % 30 < 15 ? 1 : 0); grab(s); }
  for (let i = 0; i < 6; i++) s.spawnGhost('test', s.picks[0] - 40 - i * 3);
  for (const g of s.ghosts) g.pi = 0;
  assert(s.ghosts.every((g) => s.gIdx(g) < s.picks[0]), 'ghosts start just before the first pickup');
  let maxLive = 0, last = -1e9, minGap = Infinity;
  for (let i = 0; i < 1200; i++) {
    s.update(0);
    for (const e of drain(s)) if (e.type === 'shardSpawn') { minGap = Math.min(minGap, e.step - last); last = e.step; }
    maxLive = Math.max(maxLive, s.shards.length);
  }
  assert(maxLive === C.SHARD_MAX, 'busy pasts fill up to the cap and no more: ' + maxLive);
  assert(minGap >= C.SHARD_GAP * C.HZ, 'shards are spaced out: ' + minGap);
  assert(s.shards.every((sh) => s.step - sh.born < sh.life), 'shards expire');
  console.log(`shard cap and spacing ok (max ${maxLive} live, gap ${minGap} steps)`);
}

{
  const s = warm(26, 900);
  s.chapter = C.FORK_CHAPTER;
  let forks = 0;
  for (let i = 0; i < 30; i++) {
    s.spawnGem();
    if (s.gem.type === 'gem') {
      assert(s.gem.alt, 'plain gems fork from chapter ' + C.FORK_CHAPTER);
      assert(Math.hypot(s.gem.x - s.gem.alt.x, s.gem.y - s.gem.alt.y) >= C.FORK_D - 1e-9, 'fork arms are apart');
      forks++;
    } else assert(!s.gem.alt, 'power-ups never fork');
    s.trap = null; s.gate = null;
  }
  assert(forks > 10);
  drain(s);
  while (s.gem.type !== 'gem') { s.spawnGem(); s.trap = null; s.gate = null; }
  const alt = s.gem.alt, gems = s.gems, ghosts = s.ghosts.length;
  s.gem.born = s.step; s.gem.fuse = 9999;
  alt.x = s.x; alt.y = s.y;
  drain(s);
  s.phaseUntil = Infinity;
  s.update(0);
  const ev = events(s, 'gem')[0];
  assert(ev && ev.fork && ev.x === alt.x && ev.y === alt.y, 'either arm can be taken');
  assert.strictEqual(s.gems, gems + 1, 'counts once');
  assert.strictEqual(s.ghosts.length, ghosts + 1, 'one ghost, not two');
  const early = warm(27, 900);
  for (let i = 0; i < 30; i++) { early.spawnGem(); assert(!early.gem.alt, 'no forks before chapter ' + C.FORK_CHAPTER); early.trap = null; early.gate = null; }
  console.log('forks ok');
}

{
  const a = new Sim(31, 3, ''), b = new Sim(31, 3, 'rush');
  assert(b.speed > a.speed, 'rush hour starts faster');
  assert.strictEqual(b.speed, C.SPEED * (1 + C.RUSH_GEMS * C.SPEED_GAIN));
  const c = new Sim(31, 3, 'dark');
  while (a.alive && a.time < 200) { const t = a.botTurn(); a.update(t); c.update(c.botTurn()); a.drainEvents(); c.drainEvents(); }
  assert.deepStrictEqual([a.score, a.step, a.gems], [c.score, c.step, c.gems], 'lights out is visual only');
  const s = warm(32, 600, 'short');
  s.phaseUntil = Infinity;
  s.spawnGhost('test');
  for (let i = 0; i < 4 * C.HZ; i++) s.update(i % 200 < 100 ? 1 : 0);
  s.spawnGhost('test');
  let faded = [];
  for (let i = 0; i < C.FADE_TIME * C.HZ - 4 * C.HZ - 1; i++) { s.update(i % 200 < 100 ? 1 : 0); faded = faded.concat(events(s, 'fade')); s.events.length = 0; }
  assert.strictEqual(faded.length, 0, 'not before its time');
  assert.strictEqual(s.ghosts.length, 2);
  s.update(0);
  assert.strictEqual(events(s, 'fade').length, 1, 'oldest past self fades after 20s');
  assert.strictEqual(s.ghosts.length, 1);
  assert.strictEqual(s.faded, 1);
  console.log('twists ok (rush, lights out, short memory)');
}

{
  let gates = 0, shards = 0, forks = 0, checked = 0, maxRate = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const day = new Date(Date.UTC(2026, 11, 19 + (seed % 7))).toISOString().slice(0, 10);
    const daily = seed % 3 === 0;
    const s = new Sim(daily ? dailySeed(day) : seed, 3, daily ? twistFor(day) : ''), rec = new Replay.Recorder();
    let revived = false;
    while (s.time < 400) {
      if (!s.alive) { if (revived || !s.revive()) break; revived = true; }
      const t = s.botTurn(); rec.push(t); s.update(t);
      for (const e of drain(s)) if (e.type === 'gemSpawn' && e.alt) forks++;
    }
    gates += s.gates; shards += s.shardsGot;
    maxRate = Math.max(maxRate, s.score / Math.max(1, s.time));
    const rep = Replay.decode(Replay.encode({ rules: 3, daily, seed: s.seed, dailyNumber: daily ? dailyNumber(day) : 0, skin: '', ghost: '', name: 'R3', score: s.score }, rec));
    assert.strictEqual(rep.rules, 3);
    assert.strictEqual(rep.twist, daily ? twistFor(day) : '');
    const v = Replay.verify(rep);
    assert(v.ok && v.score === s.score && v.sim.chapter === s.chapter && v.sim.shardsGot === s.shardsGot, 'rules 3 replay reproduces seed ' + seed);
    if (daily && rep.twist && rep.twist !== 'dark' && s.time > 3) assert(!Replay.verify(Object.assign({}, rep, { twist: '' })).ok, 'a daily must use the twist of its day');
    checked++;
  }
  assert(gates > 0 && shards > 0, `bot passed gates (${gates}) and took shards (${shards})`);
  assert(maxRate < 200, 'scores stay under the server plausibility rate: ' + maxRate.toFixed(1));
  console.log(`rules 3 replays ok (${checked} runs, ${gates} gates, ${shards} shards, ${forks} forks, max ${maxRate.toFixed(1)} pts/s)`);
}

{
  const a = Replay.verify(Replay.decode(Replay.encode({ rules: 2, daily: true, seed: dailySeed(RULES3_DAY), dailyNumber: dailyNumber(RULES3_DAY), skin: '', ghost: '', name: '', score: 0 }, new Replay.Recorder())));
  assert(!a.ok && a.reason === 'rules', 'rules 2 dailies are refused from the rules 3 day');
}

module.exports = (async () => {
  const p1 = await Replay.par(RULES3_DAY), p2 = await Replay.par(RULES3_DAY, () => Promise.resolve());
  assert.deepStrictEqual(p1, p2, 'medal targets are deterministic');
  assert(p1[0] < p1[1] && p1[1] < p1[2] && p1[1] >= 500 && p1[1] <= 1500 && p1.every((v) => v % 10 === 0), 'medal targets are ordered, bounded and round: ' + p1);
  console.log('medal targets ok', p1.join('/'));
})().catch((e) => { console.error(e); process.exitCode = 1; });
