const assert = require('assert');
const { Sim, C, RULES, RULES3_DAY, RULES4_DAY, rulesFor, twistFor, dailySeed, dailyNumber } = require('../src/sim.js');
const Replay = require('../src/replay.js');

const drain = (s) => s.drainEvents();
const events = (s, type) => s.events.filter((e) => e.type === type);
function warm(seed, steps) {
  const s = new Sim(seed, 4);
  s.phaseUntil = Infinity;
  for (let i = 0; i < steps; i++) { s.update(i % 240 < 120 ? 1 : 0); s.trap = null; s.gate = null; s.shards = []; s.warpUntil = 0; }
  assert(s.alive && s.step === steps, 'warm-up survives');
  s.gem = null; s.trap = null; s.ghosts = []; s.shards = []; s.phaseUntil = 0; drain(s);
  return s;
}
function grab(s, type) {
  s.gem = { x: s.x, y: s.y, born: s.step, fuse: 9999, type: type || 'gem' };
  s.update(0);
}
function aim(s, h, x, y) { s.h = h; s.x = x; s.y = y; }
const LEFT = C.N_DIR / 2, RIGHT = 0, UP = (3 * C.N_DIR) / 4, DOWN = C.N_DIR / 4;
function hitVolt(s) {
  s.trap = { x: s.x, y: s.y, born: s.step, life: 9999, type: 'volt', near: false };
  s.update(0);
}
function flyUntil(s, cond, max) {
  for (let i = 0; i < (max || 2000) && s.alive && !cond(s); i++) s.update(0);
}

assert.strictEqual(RULES, 5);
assert.strictEqual(rulesFor(RULES4_DAY), 4);
assert(RULES4_DAY > RULES3_DAY);
assert.strictEqual(rulesFor('2026-12-26'), 3, 'rules 3 dailies stay rules 3 up to the cutover');
assert.strictEqual(new Sim(1, 4).rules, 4);
assert.strictEqual(new Sim(1, 6).rules, RULES, 'unknown rules fall back to the latest');
const week = Array.from({ length: 7 }, (_, i) => twistFor(new Date(Date.UTC(2026, 11, 27 + i)).toISOString().slice(0, 10)));
assert.deepStrictEqual(week.filter(Boolean).sort(), ['dark', 'rush', 'short'], 'twists carry on in rules 4: ' + week);
console.log('rules 4 selection ok');

{
  const s = warm(41, 600);
  grab(s, 'warp');
  assert.strictEqual(events(s, 'warp').length, 1);
  assert(s.warping, 'warp starts at once');
  assert.strictEqual(s.warpUntil - s.step, Math.round(C.WARP_TIME * C.HZ));
  assert.strictEqual(s.ghosts.length, 0, 'a warp gem summons no ghost');
  drain(s);
  aim(s, LEFT, 30, 400);
  flyUntil(s, () => events(s, 'wrap').length > 0, 200);
  const w = events(s, 'wrap')[0];
  assert(w, 'flying into the left wall comes out on the right');
  assert(w.fromX < 0 && w.x > C.W - 10 && Math.abs(w.y - 400) < 1e-6, 'the exit is straight across');
  assert.strictEqual(s.h, LEFT, 'heading is kept through a wall');
  assert(!events(s, 'bounce').length, 'no bounce while warping');
  drain(s);
  aim(s, UP, 300, 20);
  flyUntil(s, () => events(s, 'wrap').length > 0, 200);
  assert(events(s, 'wrap')[0].y > C.H - 10, 'top wall leads to the bottom');
  flyUntil(s, () => !s.warping, 2000);
  const hops = s.wraps;
  assert(events(s, 'warpOff').length === 1 && !events(s, 'warpOff')[0].live, 'warp end is announced');
  drain(s);
  aim(s, RIGHT, C.W - 30, 400);
  flyUntil(s, () => events(s, 'bounce').length > 0, 200);
  assert(events(s, 'bounce').length && s.x < C.W && s.wraps === hops, 'walls bounce again after the warp');
  console.log('warp: through walls and back to bouncing ok');
}

{
  const s = warm(42, 600);
  aim(s, RIGHT, 300, 450);
  grab(s, 'warp');
  aim(s, LEFT, 40, 450);
  const startStep = s.step;
  flyUntil(s, () => s.wraps > 0, 200);
  const wrapAt = s.step;
  flyUntil(s, () => !s.warping, 2000);
  drain(s);
  s.ghosts = [{ spawn: s.step - (wrapAt - 6), off: 0, near: false, n: 99, base: 0, pi: 0 }];
  const k = s.gIdx(s.ghosts[0]);
  assert(k < wrapAt && k > startStep, 'ghost is just before the wall');
  let jumped = false;
  for (let i = 0; i < 12; i++) {
    const a = s.gIdx(s.ghosts[0]);
    s.phaseUntil = s.step + 10;
    s.update(0);
    const b = s.gIdx(s.ghosts[0]);
    if (Math.abs(s.hx[b] - s.hx[a]) > C.W / 2) jumped = true;
  }
  assert(jumped, 'your past self goes through the wall exactly where you did');
  console.log('warp: ghosts replay the wall hop ok');
}

{
  const s = warm(43, 600);
  s.gems = 20;
  aim(s, RIGHT, 300, 450);
  hitVolt(s);
  assert.strictEqual(events(s, 'volt').length, 1);
  assert.strictEqual(events(s, 'trap')[0].trapType, 'volt');
  assert(s.voltOn && !s.wallsLive, 'walls arm first');
  assert.strictEqual(s.voltAt - s.step, Math.round(C.VOLT_ARM * C.HZ));
  assert.strictEqual(s.voltUntil - s.voltAt, Math.round(C.VOLT_TIME * C.HZ));
  assert.strictEqual(s.ghosts.length, 0, 'volt summons no ghost');
  drain(s);
  aim(s, RIGHT, C.W - 20, 450);
  flyUntil(s, () => events(s, 'bounce').length > 0, 30);
  assert(s.alive && events(s, 'bounce').length, 'a wall touched while arming still bounces');
  flyUntil(s, () => s.wallsLive, 200);
  assert(events(s, 'voltLive').length === 1, 'going live is announced');
  aim(s, LEFT, 30, 450);
  s.phaseUntil = s.step + 500;
  flyUntil(s, () => !s.alive, 200);
  assert(!s.alive, 'touching a live wall ends the run, even while phasing');
  const d = events(s, 'death')[0];
  assert(d.wall && d.ghost === 0, 'death names the wall');
  assert(s.x >= C.PR && s.x <= C.W - C.PR, 'you stop at the wall');
  assert(s.canRevive, 'a wall death can be revived');
  assert(s.revive(), 'revive');
  assert(!s.voltOn, 'reviving turns the walls off');
  drain(s);
  for (let i = 0; i < 20; i++) s.update(0);
  assert(s.alive && events(s, 'bounce').length, 'after a revive you bounce off the same wall');
  console.log('volt: arming, live walls, wall death and revive ok');
}

{
  const s = warm(44, 600);
  s.gems = 20;
  aim(s, RIGHT, 300, 450);
  hitVolt(s);
  flyUntil(s, () => s.wallsLive, 200);
  const end = s.voltUntil;
  aim(s, DOWN, 300, 450);
  for (let i = 0; s.alive && s.step < end + 2; i++) s.update(s.edgeD(s.x, s.y) < 80 ? 1 : 0);
  assert(s.alive, 'you can circle away from live walls');
  assert(!s.voltOn && events(s, 'voltOff').length === 1, 'walls go safe again and say so');
  drain(s);
  aim(s, LEFT, 30, 450);
  flyUntil(s, () => events(s, 'bounce').length > 0, 100);
  assert(s.alive, 'walls bounce after a volt');
  console.log('volt: walls go safe after 4s ok');
}

{
  const s = warm(45, 600);
  s.gems = 20;
  aim(s, RIGHT, 300, 450);
  hitVolt(s);
  flyUntil(s, () => s.wallsLive, 200);
  grab(s, 'warp');
  assert(s.warping && !s.wallsLive, 'warp beats volt');
  aim(s, LEFT, 30, 450);
  flyUntil(s, () => s.wraps > 0, 100);
  assert(s.alive && s.wraps === 1, 'live walls are portals while warping');
  s.warpUntil = s.step + 1;
  aim(s, LEFT, 3, 450);
  drain(s);
  s.update(0);
  assert(events(s, 'warpOff')[0].live, 'warp end warns that the walls are live again');
  s.update(0);
  assert(s.alive && events(s, 'bounce').length, 'a short grace after the warp bounces instead of killing');
  for (let i = 0; i < C.WALL_GRACE + 2; i++) s.update(0);
  assert(s.wallsLive || !s.voltOn, 'walls are live again after the grace');
  console.log('volt with warp ok');
}

{
  let placed = 0, edgeMin = Infinity, early = 0, double = 0, close = 0, gems = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = warm(seed, 300);
    s.gems = C.VOLT_GEMS - 1 + (seed % 3);
    s.gem = { x: 300, y: 200, born: s.step, fuse: 9999, type: 'gem' };
    for (let i = 0; i < 40; i++) {
      s.trap = null;
      s.rollTrap();
      if (s.trap && s.trap.type === 'volt') {
        placed++;
        edgeMin = Math.min(edgeMin, s.edgeD(s.trap.x, s.trap.y));
        if (s.gems < C.VOLT_GEMS) early++;
      }
    }
    s.voltAt = s.step; s.voltUntil = s.step + 400;
    for (let i = 0; i < 60; i++) { s.trap = null; s.rollTrap(); if (s.trap && s.trap.type === 'volt') double++; }
    s.trap = null;
    for (let i = 0; i < 6; i++) { s.spawnGem(); gems++; if (s.edgeD(s.gem.x, s.gem.y) < C.VOLT_CLEAR) close++; s.trap = null; }
  }
  assert(placed > 100, 'volt traps appear: ' + placed);
  assert.strictEqual(early, 0, 'no volt before ' + C.VOLT_GEMS + ' gems');
  assert(edgeMin >= C.VOLT_EDGE, 'volt traps sit away from the walls: ' + edgeMin.toFixed(1));
  assert.strictEqual(double, 0, 'no second volt while the walls are live');
  assert(close / gems < 0.03, `gems keep clear of live walls (${close}/${gems} close)`);
  console.log(`volt placement ok (${placed} placed, closest ${edgeMin.toFixed(0)} from a wall, ${close}/${gems} gems near a live wall)`);
}

{
  const s = warm(46, 600);
  s.gems = 20;
  grab(s, 'spare');
  assert.strictEqual(s.spares, 1);
  assert.strictEqual(events(s, 'spare').length, 1);
  assert.strictEqual(s.ghosts.length, 0, 'a spare summons no ghost');
  const die = () => { s.alive = false; };
  die();
  assert(s.canRevive && s.revive(), 'free revive first');
  assert.strictEqual(s.spares, 1, 'the free revive keeps the spare');
  assert(!events(s, 'revive')[0].spare);
  drain(s);
  die();
  assert(s.canRevive && s.revive(), 'spare revive second');
  assert(events(s, 'revive')[0].spare && s.spares === 0 && s.sparesUsed === 1);
  die();
  assert(!s.canRevive && !s.revive(), 'no third revive');
  console.log('spare revive ok');
}

{
  let spawned = 0, early = 0, twice = 0, rolls = 0, other = { warp: 0 }, warpEarly = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const s = warm(seed, 300);
    s.ghosts = [{ spawn: 0, off: 0, near: false, n: 1, base: 0, pi: 0 }, { spawn: 0, off: 0, near: false, n: 2, base: 0, pi: 0 }, { spawn: 0, off: 0, near: false, n: 3, base: 0, pi: 0 }];
    let mine = 0;
    for (let g = 4; g < 60; g++) {
      s.gems = g; s.trap = null;
      s.spawnGem(); rolls++;
      if (s.gem.type === 'spare') { spawned++; mine++; if (g < C.SPARE_GEMS) early++; }
      if (s.gem.type === 'warp') { other.warp++; if (g < C.WARP_GEMS) warpEarly++; }
    }
    if (mine > 1) twice++;
  }
  assert.strictEqual(early, 0, 'no spare before ' + C.SPARE_GEMS + ' gems');
  assert.strictEqual(twice, 0, 'at most one spare per run');
  assert.strictEqual(warpEarly, 0, 'no warp before ' + C.WARP_GEMS + ' gems');
  assert(spawned > 30 && spawned < 220, 'spares are rare: ' + spawned + ' in 300 long runs');
  assert(other.warp > rolls * 0.02, 'warps show up: ' + other.warp);
  console.log(`item rates ok (spare in ${spawned}/300 runs of 60 gems, ${other.warp} warps in ${rolls} gems)`);
}

{
  for (let seed = 1; seed <= 40; seed++) {
    for (const rules of [1, 2, 3]) {
      const s = new Sim(seed, rules);
      s.phaseUntil = Infinity;
      for (let i = 0; i < 4000; i++) {
        s.update(i % 300 < 90 ? 1 : 0);
        for (const e of drain(s)) {
          assert(!(e.type === 'gemSpawn' && (e.gemType === 'warp' || e.gemType === 'spare')), 'rules ' + rules + ' never spawns new gems');
          assert(!(e.type === 'trapSpawn' && e.trapType === 'volt'), 'rules ' + rules + ' never spawns volt');
          assert(e.type !== 'wrap' && !e.wall, 'rules ' + rules + ' walls always bounce');
        }
      }
    }
  }
  console.log('older rules never see the new items ok');
}

{
  let wallDeaths = 0, hits = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const s = warm(seed * 7, 300 + seed * 13);
    s.gems = 15;
    s.gem = { x: 300, y: 300, born: s.step, fuse: 9999, type: 'gem' };
    s.x = 150 + (seed * 37) % 300; s.y = 150 + (seed * 53) % 600; s.h = (seed * 29) % C.N_DIR;
    hitVolt(s); hits++;
    for (let i = 0; i < 30 && s.alive; i++) s.update(0);
    while (s.alive && s.voltOn) { s.update(s.botTurn()); if (!s.alive && events(s, 'death')[0].wall) wallDeaths++; }
  }
  assert(wallDeaths / hits < 0.1, `the bot survives live walls after a late reaction (${wallDeaths}/${hits} wall deaths)`);
  console.log(`bot and live walls ok (${wallDeaths}/${hits} wall deaths)`);
}

{
  let wraps = 0, volts = 0, maxRate = 0, checked = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const day = new Date(Date.UTC(2026, 11, 27 + (seed % 7))).toISOString().slice(0, 10);
    const daily = seed % 3 === 0;
    const s = new Sim(daily ? dailySeed(day) : seed, 4, daily ? twistFor(day) : ''), rec = new Replay.Recorder();
    while (s.time < 300) {
      if (!s.alive && !s.revive()) break;
      const t = s.trap && s.trap.type === 'volt' ? (Math.atan2(s.trap.y - s.y, s.trap.x - s.x) - s.angle + 3 * Math.PI) % (2 * Math.PI) - Math.PI > 0 ? 1 : -1 : s.botTurn();
      rec.push(t); s.update(t); drain(s);
    }
    wraps += s.wraps; volts += s.volts;
    maxRate = Math.max(maxRate, s.score / Math.max(1, s.time));
    const rep = Replay.decode(Replay.encode({ rules: 4, daily, seed: s.seed, dailyNumber: daily ? dailyNumber(day) : 0, skin: '', ghost: '', name: 'R4', score: s.score }, rec));
    assert.strictEqual(rep.rules, 4);
    const v = Replay.verify(rep);
    assert(v.ok && v.score === s.score && v.sim.wraps === s.wraps && v.sim.volts === s.volts, 'rules 4 replay reproduces seed ' + seed);
    checked++;
  }
  assert(wraps > 0 && volts > 0, `runs used warps (${wraps}) and volts (${volts})`);
  assert(maxRate < 200, 'scores stay under the server plausibility rate: ' + maxRate.toFixed(1));
  console.log(`rules 4 replays ok (${checked} runs, ${wraps} wall hops, ${volts} volts, max ${maxRate.toFixed(1)} pts/s)`);
}

{
  const s = new Sim(119, 4), rec = new Replay.Recorder();
  let revives = 0;
  while (s.time < 400) {
    if (!s.alive) { if (!s.revive()) break; revives++; }
    const t = s.botTurn(); rec.push(t); s.update(t); drain(s);
  }
  assert(s.sparesGot === 1 && s.sparesUsed === 1 && revives === 2, `pinned seed 119 finds and spends a spare (${s.sparesGot}/${s.sparesUsed}/${revives})`);
  const rep = Replay.decode(Replay.encode({ rules: 4, seed: 119, skin: '', ghost: '', name: '', score: s.score }, rec));
  const v = Replay.verify(rep);
  assert(v.ok && v.sim.sparesUsed === 1, 'a replay with a spare revive verifies');
  const cut = Replay.decode(Replay.encode({ rules: 4, seed: 119, skin: '', ghost: '', name: '', score: s.score + 10 }, rec));
  assert(!Replay.verify(cut).ok, 'a replay that claims more than it earns fails');
  console.log(`spare revive in a real replay ok (${s.score} pts, ${s.time.toFixed(1)}s)`);
}

{
  const day = RULES4_DAY;
  const a = Replay.verify(Replay.decode(Replay.encode({ rules: 3, daily: true, seed: dailySeed(day), dailyNumber: dailyNumber(day), skin: '', ghost: '', name: '', score: 0 }, new Replay.Recorder())));
  assert(!a.ok && a.reason === 'rules', 'rules 3 dailies are refused from the rules 4 day');
}

module.exports = (async () => {
  const p1 = await Replay.par(RULES4_DAY), p2 = await Replay.par(RULES4_DAY, () => Promise.resolve());
  assert.deepStrictEqual(p1, p2, 'medal targets are deterministic');
  assert(p1[0] < p1[1] && p1[1] < p1[2] && p1[1] >= 500 && p1[1] <= 1500, 'rules 4 medal targets are ordered and bounded: ' + p1);
  console.log('rules 4 medal targets ok', p1.join('/'));
})().catch((e) => { console.error(e); process.exitCode = 1; });
