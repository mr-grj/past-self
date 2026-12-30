'use strict';
const { Drift, D, DRIFT_NEW, handAt, lineY, segD2 } = require('../src/drift.js');
const { Pilot } = require('./drift-pilot.js');

const quant = (a, p) => a[Math.floor((a.length - 1) * p)];
const by = (list, key) => list.map(key).sort((a, b) => a - b);
const QUESTS = [0, 1, 2, 0, 1, 2, 0, 1].map((slot) => ({ slot, id: 'x', fresh: true }));
const seedOf = (i) => (i * 2654435761 + 77) >>> 0;

function fly(i, skill, minutes, opts) {
  const sim = new Drift(seedOf(i), Object.assign({ quests: QUESTS }, opts)), pilot = skill === 'idle' ? { turn: () => 0 } : new Pilot(skill, i);
  const hits = {}, starts = {}, powers = {}, eras = {};
  let first = 0;
  while (sim.alive && sim.time < minutes * 60) {
    sim.update(pilot.turn(sim));
    for (const e of sim.events) {
      if (e.type === 'hit' || e.type === 'end') { hits[e.kind] = (hits[e.kind] || 0) + 1; first = first || sim.time; }
      else if (e.type === 'stretch') { starts[e.n] = sim.time; if (e.fresh) eras[e.era] = sim.time; }
      else if (e.type === 'power') powers[e.power] = (powers[e.power] || 0) + 1;
    }
    sim.events.length = 0;
  }
  return { sim, time: sim.time, n: sim.n, stats: sim.stats, coins: sim.coins, hits, starts, powers, eras, first };
}

const CELL = 10, ROWS = Math.floor(D.H / CELL), TICK = 6, HOLD = 40, REACH = Math.max(1, Math.round((0.9 * D.VY * D.DT * TICK) / CELL));
function blocked(sim) {
  const x = sim.x, touch = (D.PR + D.GR) ** 2, hand = (D.PR + D.HAND_R) ** 2, tip = [0, 0], row = new Uint8Array(ROWS);
  for (let i = 0; i < ROWS; i++) {
    const y = i * CELL + CELL / 2;
    row[i] = y < D.EDGE || y > D.H - D.EDGE
      || sim.ghosts.some((g) => !g.gone && Math.abs(g.x - x) < 60 && segD2(x, y, g.x, g.y, g.x + D.TAIL, lineY(g.line, g.x + D.TAIL - g.x0)) < touch)
      || sim.clocks.some((c) => { if (Math.abs(c.x - x) > c.r + 20) return false; const t = handAt(c, sim.clock, tip); return segD2(x, y, c.x, c.y, t[0], t[1]) < hand; })
      || (sim.space && sim.space.kind === 'hole' && (sim.space.x - x) ** 2 + (sim.space.cy - y) ** 2 < (sim.space.r + D.PR) ** 2)
      || sim.walls.some((w) => Math.abs(w.x - x) <= D.WALL_W + D.PR && y > w.top - D.PR && y < w.bottom + D.PR && Math.abs(y - w.y) > w.gap - D.PR) ? 1 : 0;
  }
  return row;
}
const spread = (open, row) => row.map((bad, i) => { if (bad) return 0; for (let k = -REACH; k <= REACH; k++) if (open[i + k]) return 1; return 0; });
function passable(seed, skill, minutes, opts) {
  const sim = new Drift(seed, Object.assign({ free: true, quests: QUESTS }, opts)), pilot = new Pilot(skill, seed), rows = [];
  while (sim.time < minutes * 60) {
    sim.update(pilot.turn(sim)); sim.events.length = 0;
    if (sim.step % TICK === 0) rows.push(blocked(sim));
  }
  let open = new Uint8Array(ROWS).fill(1), deadEnds = 0, narrowest = 1, trapped = 0, asked = 0;
  for (const row of rows) {
    const next = spread(open, row), n = next.reduce((a, b) => a + b, 0);
    if (!n) { deadEnds++; next.fill(1); }
    narrowest = Math.min(narrowest, n / ROWS); open = next;
  }
  for (let at = 0; at + HOLD < rows.length; at += HOLD) {
    let back = new Uint8Array(ROWS).fill(1);
    for (let j = at + HOLD; j >= at; j--) back = spread(back, rows[j]);
    for (let i = 0; i < ROWS; i++) if (!rows[at][i]) { asked++; if (!back[i]) trapped++; }
  }
  return { n: sim.n, deadEnds, narrowest, trapped: trapped / asked };
}

function print(i, seconds) {
  const sim = new Drift(seedOf(i), { quests: i % 2 ? QUESTS : QUESTS.map((q) => Object.assign({}, q, { close: true })), era: i > 2 ? i + 3 : 0, known: i % 2 ? [] : Object.values(DRIFT_NEW) }), pilot = new Pilot(i % 2 ? 'good' : 'casual', i);
  let h = 2166136261;
  const eat = (v) => { h = Math.imul(h ^ Math.round(v * 1000), 16777619); };
  while (sim.alive && sim.time < seconds) {
    sim.update(pilot.turn(sim));
    if (sim.step % 60 === 0) { eat(sim.x); eat(sim.y); eat(sim.lights); eat(sim.ghosts.length); eat(sim.spark); eat(sim.coins); }
    for (const e of sim.events) { eat(e.type.length); eat(e.x); }
    sim.events.length = 0;
  }
  return (h >>> 0).toString(16);
}
function fingerprint(seconds) { return [1, 2, 3, 4].map((i) => print(i, seconds)).join('-'); }

module.exports = { QUESTS, fly, passable, fingerprint, seedOf };

if (require.main === module) {
  const runs = +process.argv[2] || 40;
  const era = +process.argv[5] || 0;
  for (const skill of (process.argv[3] || 'casual,good,idle').split(',')) {
    const list = Array.from({ length: runs }, (_, i) => fly(i, skill, +process.argv[4] || 40, { era })), sum = (f) => list.reduce((a, r) => a + f(r), 0), min = sum((r) => r.time) / 60;
    const kinds = {}, powers = {};
    for (const r of list) { for (const k in r.hits) kinds[k] = (kinds[k] || 0) + r.hits[k]; for (const k in r.powers) powers[k] = (powers[k] || 0) + r.powers[k]; }
    console.log(`${skill}: minutes p10/25/50/75/90 ${[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => (quant(by(list, (r) => r.time), p) / 60).toFixed(1)).join('/')}, stretch ${quant(by(list, (r) => r.n), 0.5)}, first hit ${quant(by(list, (r) => r.first), 0.5).toFixed(0)}s`);
    console.log(`  per minute: hits ${(sum((r) => r.stats.hits) / min).toFixed(2)}, gems ${(sum((r) => r.stats.gems) / min).toFixed(1)}, shards ${(sum((r) => r.stats.shards) / min).toFixed(1)}, close ${(sum((r) => r.stats.grazes) / min).toFixed(1)}, coins ${(sum((r) => r.coins) / min).toFixed(0)}`);
    const reach = [0, 1, 2, 3, 4, 5, 6, 7].filter((e) => e >= era), asked = sum((r) => Object.keys(r.eras).length), done = [0, 1, 2, 3, 4, 5, 6, 7].map((e) => list.filter((r) => r.eras[e + 1] !== undefined).length);
    console.log(`  reach ${reach.map((e) => `${e}:${Math.round((list.filter((r) => r.eras[e] !== undefined).length / runs) * 100)}%`).join(' ')}, pictures ${sum((r) => r.stats.shots)} of ${asked} eras entered (${done.reduce((a, b) => a + b, 0)} finished), with past you ${sum((r) => r.stats.bombs)}`);
    console.log(`  hits ${JSON.stringify(kinds)} powers ${JSON.stringify(powers)} best ride ${quant(by(list, (r) => r.stats.bestRide), 0.5)} rings ${quant(by(list, (r) => r.stats.rings), 0.5)} six allies ${list.filter((r) => r.stats.allies >= 6).length}/${runs} steady ${list.filter((r) => r.stats.steady).length}/${runs}`);
  }
}
