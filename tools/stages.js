'use strict';
const { Sim, C, mulberry32 } = require('../src/sim.js');
const { STAGES, GOALS, STAGE_RULES } = require('../src/stages.js');

const MAX_SEC = 150;
const SEEK_R = 30;

function lure(sim, goal) {
  if (goal === 'wraps' && sim.warping) {
    const d = [[-60, sim.y, sim.x], [C.W + 60, sim.y, C.W - sim.x], [sim.x, -60, sim.y], [sim.x, C.H + 60, C.H - sim.y]].sort((a, b) => a[2] - b[2])[0];
    return { x: d[0], y: d[1] };
  }
  if (goal === 'shards' && sim.shards.length) return sim.shards[0];
  if (goal === 'skims' && sim.trap && !sim.trap.skimmed) {
    const dx = sim.x - sim.trap.x, dy = sim.y - sim.trap.y, d = Math.hypot(dx, dy) || 1;
    return d < SEEK_R + 8 ? null : { x: sim.trap.x - (dy / d) * SEEK_R, y: sim.trap.y + (dx / d) * SEEK_R };
  }
  if (goal === 'grazes' && sim.phasing) {
    let best = null, bd = Infinity;
    for (const g of sim.ghosts) {
      const k = sim.gIdx(g), d = Math.hypot(sim.hx[k] - sim.x, sim.hy[k] - sim.y);
      if (d < bd && !g.near) { bd = d; best = { x: sim.hx[k], y: sim.hy[k] }; }
    }
    return best;
  }
  return null;
}
function think(sim, goal) {
  const to = lure(sim, goal);
  if (!to) return sim.botTurn();
  const gate = sim.gate;
  sim.gate = { x: to.x, y: to.y };
  const turn = sim.botTurn();
  sim.gate = gate;
  return turn;
}
function attempt(stage, seed, player, opts) {
  const sim = new Sim(seed, STAGE_RULES, stage.twist, stage.deal), rnd = mulberry32(player * 7919 + 13), get = GOALS[stage.goal].get;
  const slip = opts.slip === undefined ? 0.06 : opts.slip, lag = opts.lag === undefined ? 6 : opts.lag, buf = [];
  if (opts.track) sim.haunt = opts.track;
  let wild = 0, wt = 0;
  while (sim.alive && sim.time < MAX_SEC && !(opts.stop && get(sim) >= opts.stop)) {
    if (sim.step % 12 === 0 && rnd() < slip) { wild = 6 + Math.floor(rnd() * 12); wt = Math.floor(rnd() * 3) - 1; }
    buf.push(wild-- > 0 ? wt : think(sim, stage.goal));
    sim.update(buf.length > lag ? buf.shift() : 0);
    sim.events.length = 0;
  }
  return { sim, value: get(sim) };
}
const trackOf = (sim) => ({ hx: sim.hx.slice(0, sim.step + 1), hy: sim.hy.slice(0, sim.step + 1), end: sim.step });
function play(stage, seed, player, opts) {
  if (!stage.boss) return attempt(stage, seed, player, opts || {}).value;
  const first = attempt(stage, seed, player, Object.assign({ stop: stage.boss }, opts));
  if (!first.sim.alive) return -1;
  return attempt(stage, seed, player + 500, Object.assign({ track: trackOf(first.sim) }, opts)).value;
}
module.exports = { play, attempt, trackOf };

if (require.main === module) {
  const quant = (a, p) => a[Math.floor((a.length - 1) * p)];
  const only = process.argv[2];
  for (const stage of STAGES.filter((s) => !only || s.id === only)) {
    let best = null;
    for (let k = 1; k <= 40; k++) {
      const seed = (k * 2654435761 + stage.id.length * 977 + STAGES.indexOf(stage) * 7919) >>> 0;
      const quick = Array.from({ length: 16 }, (_, i) => play(stage, seed, i, {})).sort((a, b) => a - b);
      const worth = quant(quick, 0.25) + quant(quick, 0.5);
      if (!best || worth > best.worth) best = { seed, worth };
    }
    const all = Array.from({ length: 120 }, (_, i) => play(stage, best.seed, i, {})).filter((v) => v >= 0).sort((a, b) => a - b);
    console.log(stage.id.padEnd(8), stage.goal.padEnd(7), 'seed', best.seed, 'finished round 1', all.length, 'p10/30/50/65/80/93/max', [0.1, 0.3, 0.5, 0.65, 0.8, 0.93, 1].map((p) => quant(all, p)).join('/'));
  }
}
