'use strict';
const path = require('path');
const root = process.env.ROOT ? path.resolve(process.env.ROOT) : path.join(__dirname, '..');
const { Drift, D, CROSSINGS } = require(path.join(root, 'src/drift.js'));
const { Pilot } = require(path.join(root, 'tools/drift-pilot.js'));
const { choice, PLAYERS, KNOWN } = require('./drift-fun.js');

const LEVEL = 40, PER_START = 2;
const seedOf = (i) => (i * 2654435761 + 77) >>> 0;
const fresh = () => ({ steps: 0, still: 0, longest: 0, quiet: 0, last: 0, swept: false, turns: 0, travel: 0 });

function fly(i, era, who, crossings) {
  const p = PLAYERS[who], sim = new Drift(seedOf(i), { era, brisk: p.flights >= 3, known: p.flights >= 10 ? KNOWN : p.flights >= 3 ? KNOWN.slice(0, 6) : [] }), pilot = new Pilot(p.skill, i), out = [];
  let q = null, now = null;
  while (sim.alive && sim.time < 1800) {
    const u = pilot.turn(sim);
    sim.update(u);
    for (const e of sim.events) if (e.type === 'sweep' && now) now.swept = true;
    sim.events.length = 0;
    if (q && !sim.cross) {
      if (!sim.rewinding && sim.x > q.x0 + q.len - 5) { now.longest = Math.max(now.longest, now.quiet) * D.DT; out.push(Object.assign(now, { kind: q.kind, got: q.got, all: q.all, sec: now.steps * D.DT, still: now.still / now.steps })); if (out.length >= crossings) break; }
      q = now = null;
    }
    if (!sim.cross) continue;
    if (!q) { q = sim.cross; now = fresh(); }
    if (sim.rewinding) continue;
    const still = Math.abs(sim.vy) < LEVEL, way = still ? 0 : Math.sign(sim.vy), turned = way && way !== now.last;
    now.steps++; now.travel += Math.abs(sim.vy) * D.DT;
    if (still) now.still++;
    if (turned) { now.last = way; now.turns++; }
    if (turned || (sim.step % 12 === 0 && choice(sim))) { now.longest = Math.max(now.longest, now.quiet); now.quiet = 0; } else now.quiet++;
  }
  return out;
}

function table(runs, who, only) {
  const all = [];
  for (let era = 0; era < 8; era++) if (!only || only.some((k) => [0, 1].some((d) => CROSSINGS[(era + d) % 8] === k))) for (let i = 0; i < runs; i++) all.push(...fly(i, era, who, PER_START));
  return CROSSINGS.filter((k) => !only || only.includes(k)).map((kind) => {
    const list = all.filter((c) => c.kind === kind), mean = (f) => list.reduce((a, r) => a + f(r), 0) / list.length;
    return { kind, n: list.length, still: mean((r) => r.still), taken: mean((r) => r.got / r.all), swept: mean((r) => (r.swept ? 1 : 0)), longest: mean((r) => r.longest), turns: mean((r) => r.turns), travel: mean((r) => r.travel), sec: mean((r) => r.sec), all: list[0].all };
  });
}
module.exports = { table };

if (require.main === module) {
  const runs = +process.argv[2] || 200, only = process.argv[4] && process.argv[4].split(',');
  for (const who of (process.argv[3] || 'casual,good').split(',')) {
    const rows = table(runs, who, only), pc = (v) => `${Math.round(v * 100)}%`.padStart(6);
    console.log(`${who}, ${runs} flights from each era`);
    console.log('  crossing  still  taken  swept  no decision  turns  up+down  seconds  shards  times');
    for (const r of rows.slice().sort((a, b) => b.still - a.still)) console.log(`  ${r.kind.padEnd(8)} ${pc(r.still)} ${pc(r.taken)} ${pc(r.swept)} ${(r.longest.toFixed(1) + 's').padStart(12)} ${r.turns.toFixed(1).padStart(6)} ${Math.round(r.travel).toString().padStart(8)} ${r.sec.toFixed(1).padStart(8)} ${String(r.all).padStart(7)} ${String(r.n).padStart(6)}`);
    const mean = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length;
    console.log(`  all      ${pc(mean('still'))} ${pc(mean('taken'))} ${pc(mean('swept'))} ${(mean('longest').toFixed(1) + 's').padStart(12)}`);
  }
}
