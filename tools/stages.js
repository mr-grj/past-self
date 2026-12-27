'use strict';
const { Sim, C, mulberry32 } = require('../src/sim.js');
const { STAGES, GOALS, stageMods, stageRounds, roundTarget, roundGoal, stageOver, stageSim, roundTrack } = require('../src/stages.js');

const MAX_SEC = 150;
const SEEK_R = 30;

function lure(sim, goal, wantEcho) {
  if (wantEcho && sim.trap && sim.trap.type === 'echo') return sim.trap;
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
function think(sim, goal, wantEcho) {
  const to = lure(sim, goal, wantEcho);
  if (!to) return sim.botTurn();
  const gate = sim.gate, trap = sim.trap;
  sim.gate = { x: to.x, y: to.y };
  if (to === trap) sim.trap = null;
  const turn = sim.botTurn();
  sim.gate = gate; sim.trap = trap;
  return turn;
}
function attempt(stage, seed, player, opts) {
  opts = opts || {};
  const round = opts.round || 1, sim = stageSim(Sim, stage, round, opts.tracks, seed), rnd = mulberry32(player * 7919 + 13);
  const get = roundGoal(stage).get, wantEcho = stage.goal === 'crowd' || stageMods(stage, round).includes('hunt');
  const slip = opts.slip === undefined ? 0.06 : opts.slip, lag = opts.lag === undefined ? 6 : opts.lag, buf = [];
  let wild = 0, wt = 0, value = 0, end = '';
  while (sim.alive && !end && sim.time < MAX_SEC && !(opts.stop && value >= opts.stop)) {
    if (sim.step % 12 === 0 && rnd() < slip) { wild = 6 + Math.floor(rnd() * 12); wt = Math.floor(rnd() * 3) - 1; }
    buf.push(wild-- > 0 ? wt : think(sim, stage.goal, wantEcho));
    sim.update(buf.length > lag ? buf.shift() : 0);
    sim.events.length = 0;
    value = Math.max(value, get(sim));
    end = stageOver(stage, sim, round);
  }
  return { sim, value, end };
}
function play(stage, seed, player, opts) {
  opts = opts || {};
  if (!stage.boss) return attempt(stage, seed, player, opts).value;
  if (stage.loop) seed = (player * 2654435761 + 77) >>> 0;
  const tracks = [], last = Math.min(stageRounds(stage), 40);
  for (let round = 1; round < last; round++) {
    const stop = roundTarget(stage, round);
    const r = attempt(stage, seed, player + (round - 1) * 500, Object.assign({}, opts, { round, tracks, stop }));
    if (!r.sim.alive || r.value < stop) return stage.loop ? round - 1 : -1;
    tracks.push(roundTrack(r.sim, round));
  }
  return stage.loop ? last - 1 : attempt(stage, seed, player + (last - 1) * 500, Object.assign({}, opts, { round: last, tracks })).value;
}
module.exports = { play, attempt };

if (require.main === module) {
  const quant = (a, p) => a[Math.floor((a.length - 1) * p)];
  const only = process.argv[2] && new RegExp(process.argv[2]), keep = process.argv[3] === 'keep';
  for (const stage of STAGES.filter((s) => !only || only.test(s.id))) {
    let best = keep || stage.loop ? { seed: stage.seed } : null;
    for (let k = 1; !keep && !stage.loop && k <= 40; k++) {
      const seed = (k * 2654435761 + stage.id.length * 977 + STAGES.indexOf(stage) * 7919) >>> 0;
      const quick = Array.from({ length: 16 }, (_, i) => play(stage, seed, i)).sort((a, b) => a - b);
      const worth = quant(quick, 0.25) + quant(quick, 0.5);
      if (!best || worth > best.worth) best = { seed, worth };
    }
    const row = [{ slip: 0.12, lag: 14 }, {}].map((skill) => {
      const all = Array.from({ length: 160 }, (_, i) => play(stage, best.seed, i, skill)).sort((a, b) => a - b);
      const share = stage.at.map((n) => Math.round((all.filter((v) => v >= n).length / all.length) * 100)).join('/');
      return `p10/30/50/70/85/95 ${[0.1, 0.3, 0.5, 0.7, 0.85, 0.95].map((p) => quant(all, p)).join('/')} medals ${share}%`;
    });
    console.log(stage.id.padEnd(13), stage.goal.padEnd(8), 'seed', String(best.seed).padEnd(11), 'casual', row[0], '| good', row[1]);
  }
}
