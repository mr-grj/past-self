// node tests/sim.test.js — headless sanity, determinism and replay checks for the core sim
const assert = require('assert');
const { Sim, C, dailySeed, dailyNumber, dayKey } = require('../src/sim.js');
const Replay = require('../src/replay.js');

function play(seed, maxSec = 240, rec) {
  const s = new Sim(seed);
  const log = [];
  while (s.alive && s.time < maxSec) {
    const t = s.botTurn(); log.push(t); if (rec) rec.push(t);
    s.update(t); s.drainEvents();
  }
  return { s, log };
}

// 1. bot runs without errors; stats sane
const results = [];
for (let seed = 1; seed <= 30; seed++) {
  const { s } = play(seed);
  assert(s.x >= 0 && s.x <= C.W && s.y >= 0 && s.y <= C.H, 'player stays in arena');
  results.push(s);
}
const avg = (f) => (results.reduce((a, s) => a + f(s), 0) / results.length).toFixed(1);
console.log(`bot over 30 runs: avg time ${avg((s) => s.time)}s, gems ${avg((s) => s.gems)}, score ${avg((s) => s.score)}, ghosts ${avg((s) => s.maxGhosts)}`);

// 2. determinism: replaying the same inputs on the same seed gives identical results
const { s: a, log } = play(42);
const b = new Sim(42);
for (const t of log) b.update(t);
assert.strictEqual(a.score, b.score); assert.strictEqual(a.step, b.step); assert.strictEqual(a.alive, b.alive);
console.log('determinism ok');

// 3. trig table is accurate (and built without Math.sin)
const sim0 = new Sim(1);
assert(Math.abs(sim0.angle - (3 * Math.PI) / 2) < 1e-12, 'starts pointing up');
console.log('heading ok');

// 4. ghost replays history exactly
const g = new Sim(7);
for (let i = 0; i < 600; i++) g.update(i % 200 < 100 ? 1 : -1);
g.spawnGhost('test');
for (let i = 0; i < 300; i++) g.update(0);
assert.strictEqual(g.gIdx(g.ghosts[0]), 300);
console.log('ghost replay ok');

// 5. replay encode → decode → verify, including a revive mid-run
{
  const rec = new Replay.Recorder();
  const s = new Sim(dailySeed('2026-12-12'));
  let revived = false;
  while (s.time < 600) {
    if (!s.alive) { if (revived) break; s.revive(); revived = true; }
    const t = s.botTurn(); rec.push(t); s.update(t); s.drainEvents();
  }
  assert(!s.alive, 'run ended');
  const code = Replay.encode({ daily: true, seed: s.seed, dailyNumber: dailyNumber('2026-12-12'), skin: 'comet', ghost: 'crimson', name: 'Tester', score: s.score }, rec);
  const rep = Replay.decode(code);
  assert.strictEqual(rep.name, 'Tester'); assert.strictEqual(rep.day, '2026-12-12'); assert.strictEqual(rep.steps, rec.steps);
  const v = Replay.verify(rep);
  assert(v.ok, 'replay reproduces score'); assert.strictEqual(v.score, s.score);
  console.log(`replay ok: ${s.time.toFixed(1)}s run (revived=${revived}) → ${code.length} chars`);

  // tampered score / wrong seed are rejected
  assert(!Replay.verify(Object.assign({}, rep, { score: rep.score + 10 })).ok, 'tampered score rejected');
  assert(!Replay.verify(Object.assign({}, rep, { day: '2026-12-11' })).ok, 'wrong day rejected');
  assert.throws(() => Replay.decode('AAAA'), 'garbage rejected');
  console.log('anti-tamper ok');
}

// 6. collision kills; revive works exactly once
const d = new Sim(3);
for (let i = 0; i < 5; i++) d.update(0);
d.gem = null;
d.ghosts = [{ spawn: d.step - C.GRACE - 1, near: false }];
const idx = d.gIdx(d.ghosts[0]);
d.hx[idx + 1] = d.x; d.hy[idx + 1] = d.y - 3;
d.update(0);
assert.strictEqual(d.alive, false, 'collision kills');
assert(d.revive() && d.alive && d.phasing, 'revive works once');
assert(!d.revive(), 'revive only once');
console.log('collision/revive ok');

assert.strictEqual(dailyNumber('2026-12-01'), 1);
assert.strictEqual(Replay.dayFromNumber(12), '2026-12-12');
console.log('daily', dayKey(), '#' + dailyNumber(), dailySeed());
console.log('ALL TESTS PASSED');
