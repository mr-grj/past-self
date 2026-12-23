const assert = require('assert');
const { Sim, C, RULES, RULES2_DAY, rulesFor, dailySeed, dailyNumber, dayKey } = require('../src/sim.js');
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

const results = [];
for (let seed = 1; seed <= 30; seed++) {
  const { s } = play(seed);
  assert(s.x >= 0 && s.x <= C.W && s.y >= 0 && s.y <= C.H, 'player stays in arena');
  results.push(s);
}
const avg = (f) => (results.reduce((a, s) => a + f(s), 0) / results.length).toFixed(1);
console.log(`bot over 30 runs: avg time ${avg((s) => s.time)}s, gems ${avg((s) => s.gems)}, score ${avg((s) => s.score)}, ghosts ${avg((s) => s.maxGhosts)}`);

const { s: a, log } = play(42);
const b = new Sim(42);
for (const t of log) b.update(t);
assert.strictEqual(a.score, b.score); assert.strictEqual(a.step, b.step); assert.strictEqual(a.alive, b.alive);
console.log('determinism ok');

const sim0 = new Sim(1);
assert(Math.abs(sim0.angle - (3 * Math.PI) / 2) < 1e-12, 'starts pointing up');
console.log('heading ok');

const g = new Sim(7);
for (let i = 0; i < 600; i++) g.update(i % 200 < 100 ? 1 : -1);
g.spawnGhost('test');
for (let i = 0; i < 300; i++) g.update(0);
assert.strictEqual(g.gIdx(g.ghosts[0]), 300);
console.log('ghost replay ok');

{
  const rec = new Replay.Recorder();
  const s = new Sim(dailySeed('2026-12-12'), rulesFor('2026-12-12'));
  let revived = false;
  while (s.time < 600) {
    if (!s.alive) { if (revived || !s.revive()) break; revived = true; }
    const t = s.botTurn(); rec.push(t); s.update(t); s.drainEvents();
  }
  assert(!s.alive, 'run ended');
  const code = Replay.encode({ daily: true, seed: s.seed, dailyNumber: dailyNumber('2026-12-12'), skin: 'comet', ghost: 'crimson', name: 'Tester', score: s.score }, rec);
  const rep = Replay.decode(code);
  assert.strictEqual(rep.name, 'Tester'); assert.strictEqual(rep.day, '2026-12-12'); assert.strictEqual(rep.steps, rec.steps);
  const v = Replay.verify(rep);
  assert(v.ok, 'replay reproduces score'); assert.strictEqual(v.score, s.score);
  console.log(`replay ok: ${s.time.toFixed(1)}s run (revived=${revived}) → ${code.length} chars`);

  assert(!Replay.verify(Object.assign({}, rep, { score: rep.score + 10 })).ok, 'tampered score rejected');
  assert(!Replay.verify(Object.assign({}, rep, { day: '2026-12-11' })).ok, 'wrong day rejected');
  assert.throws(() => Replay.decode('AAAA'), 'garbage rejected');
  assert.throws(() => Replay.decode(code + '<img>'), 'non-base64url rejected');
  assert.throws(() => Replay.decode('A'.repeat(60001)), 'oversized rejected');
  const low = Replay.verify(Object.assign({}, rep, { score: 10 }));
  assert(!low.ok && low.score > 10 && low.score < s.score, 'verify stops once the claimed score is exceeded');
  console.log('anti-tamper ok');

  const botRun = (seed) => { const r = new Replay.Recorder(); play(seed, Infinity, r); return r; };
  let seed = 1, lrec = botRun(seed);
  while (lrec.steps < 6000) lrec = botRun(++seed);
  const long = play(seed).s;
  const lrep = Replay.decode(Replay.encode({ daily: false, seed: long.seed, dailyNumber: 0, skin: '', ghost: '', name: '', score: long.score }, lrec));
  let pauses = 0;
  Replay.verifyAsync(lrep, () => { pauses++; return Promise.resolve(); }).then((av) => {
    assert(av.ok && av.score === long.score && pauses >= 3, 'async verify matches and yields');
    console.log(`async verify ok (${pauses} yields)`);
  }).catch((e) => { console.error(e); process.exitCode = 1; });
}

const d = new Sim(3);
for (let i = 0; i < 5; i++) d.update(0);
d.gem = null;
d.ghosts = [{ spawn: d.step - C.GRACE - 1, off: 0, near: false, base: 0, pi: 0 }];
const idx = d.gIdx(d.ghosts[0]);
d.hx[idx + 1] = d.x; d.hy[idx + 1] = d.y - 3;
d.update(0);
assert.strictEqual(d.alive, false, 'collision kills');
assert(!d.revive() && !d.alive, 'no revive below the gem threshold');
d.gems = C.REVIVE_GEMS;
assert(d.revive() && d.alive && d.phasing, 'revive works once');
assert(!d.revive(), 'revive only once');
console.log('collision/revive ok');

{
  const s = new Sim(7), rec = new Replay.Recorder();
  while (s.alive) { rec.push(0); s.update(0); s.drainEvents(); }
  assert(s.gems < C.REVIVE_GEMS);
  for (let i = 0; i < 5000; i++) rec.push(i % 400 < 200 ? 1 : 0);
  const meta = { daily: false, seed: 7, dailyNumber: 0, skin: '', ghost: '', name: '', score: s.score };
  assert(Replay.verify(Replay.decode(Replay.encode(meta, rec))).ok, 'extra inputs after a final death are ignored');
  for (let extra = 1; extra <= 30; extra++) assert(!Replay.verify(Replay.decode(Replay.encode(Object.assign({}, meta, { score: s.score + extra }), rec))).ok, 'replay cannot revive without enough gems');
  console.log('revive rule enforced in replays ok');
}

for (const rules of [3, 5]) {
  for (let seed = 1; seed <= 400; seed++) {
    const s = new Sim(seed, rules, ['', 'rush', 'dark', 'short'][seed % 4]);
    let sum = 0, chain = 0, ghosts = 0;
    while (s.alive && s.time < 300) {
      s.update(s.botTurn());
      for (const e of s.drainEvents()) {
        if (e.type === 'gem') {
          if (!e.saved) chain = e.fast ? chain + 1 : 0;
          assert.strictEqual(e.pts, 10 * Math.min(1 + chain, C.MAX_MULT), 'gem points follow the multiplier');
          sum += e.pts; if (e.gemType === 'gem') ghosts++;
        } else if (e.type === 'graze' || e.type === 'skim' || e.type === 'gate' || e.type === 'shard') sum += e.pts;
        else if (e.type === 'caught') { sum += e.pts; ghosts--; }
        else if (e.type === 'fade') ghosts--;
        else if (e.type === 'expire') { ghosts++; chain = 0; }
        else if (e.type === 'ghost' && e.cause === 'echo') ghosts++;
        else if (e.type === 'rewind') ghosts--;
      }
      assert.strictEqual(s.score, sum, 'score equals awarded points');
      assert.strictEqual(s.ghosts.length, ghosts, 'ghost accounting');
      assert(s.mult >= 1 && s.mult <= C.MAX_MULT && s.gems * 10 <= s.score);
    }
  }
  console.log(`scoring invariants ok (rules ${rules})`);
}

require('./rules2.test.js');
require('./rules3.test.js');
require('./rules4.test.js');
require('./rules5.test.js');

assert.strictEqual(dailyNumber('2026-12-01'), 1);
assert.strictEqual(Replay.dayFromNumber(12), '2026-12-12');
console.log('daily', dayKey(), '#' + dailyNumber(), dailySeed());
console.log('ALL TESTS PASSED');
