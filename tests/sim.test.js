// node tests/sim.test.js — headless sanity + determinism checks for the core sim
const assert = require('assert');
const { Sim, C, dailySeed, dailyNumber } = require('../src/sim.js');

function play(seed, maxSec = 240) {
  const s = new Sim(seed);
  const log = [];
  while (s.alive && s.time < maxSec) { const t = s.botTurn(); log.push(t); s.update(t); s.drainEvents(); }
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
console.log(`bot over 30 runs: avg time ${avg(s => s.time)}s, gems ${avg(s => s.gems)}, score ${avg(s => s.score)}, grazes ${avg(s => s.grazes)}, ghosts ${avg(s => s.ghosts.length)}, died ${results.filter(s => !s.alive).length}/30`);

// 2. determinism: replaying the same inputs on the same seed gives identical results
const { s: a, log } = play(42);
const b = new Sim(42);
for (const t of log) b.update(t);
assert.strictEqual(a.score, b.score); assert.strictEqual(a.step, b.step); assert.strictEqual(a.alive, b.alive);
console.log('determinism ok');

// 3. ghost replays history exactly
const g = new Sim(7);
for (let i = 0; i < 600; i++) g.update(i % 200 < 100 ? 1 : -1);
g.spawnGhost('test');
for (let i = 0; i < 300; i++) g.update(0);
const gh = g.ghosts[0], k = g.gIdx(gh);
assert.strictEqual(k, 300); assert.strictEqual(g.hx[k], g.hx[300]);
console.log('ghost replay ok');

// 4. sitting on a ghost's path kills you; phasing protects
const d = new Sim(3);
d.gem = null;
d.ghosts.push({ spawn: -1000, near: false }); // ghost already far along
d.step = 0;
// force ghost head onto player: put history so that ghost index points at player pos
for (let i = 0; i < 5; i++) d.update(0);
d.ghosts = [{ spawn: d.step - 2, near: false }];
d.spawn = 0; d.ghosts[0].spawn = d.step - C.GRACE - 1; // ghost idx = GRACE+1 -> any history point
const idx = d.gIdx(d.ghosts[0]);
d.hx[idx + 1] = d.x + Math.cos(d.a) * d.speed * C.DT; d.hy[idx + 1] = d.y + Math.sin(d.a) * d.speed * C.DT;
d.update(0);
assert.strictEqual(d.alive, false, 'collision kills');
assert(d.revive() && d.alive && d.phasing, 'revive works once');
assert(!d.revive(), 'revive only once');
console.log('collision/revive ok');

console.log('daily', dailyNumber(), dailySeed());
console.log('ALL TESTS PASSED');
