'use strict';
const path = require('path');
const root = process.env.ROOT ? path.resolve(process.env.ROOT) : path.join(__dirname, '..');
const { Drift, D } = require(path.join(root, 'src/drift.js'));
const { Pilot } = require(path.join(root, 'tools/drift-pilot.js'));
const { seedOf } = require('./drift-fun.js');

const NEAR = 60, SOON = 50;

function first(i, skill) {
  const s = new Drift(seedOf(i), { quests: [0, 1, 2].map((slot) => ({ slot, id: 'x', fresh: true })) }), pilot = new Pilot(skill, i), out = { met: 0, seen: 0, hit: 0, hits: 0, gems: 0, second: 0, minute: 0 };
  while (s.alive && s.time < 180) {
    s.update(pilot.turn(s));
    for (const e of s.events) { if (e.type === 'hit' || e.type === 'end') { out.hit = out.hit || s.time; if (s.time < 60) out.minute++; out.hits++; } if (e.type === 'stretch' && e.n === 2) { out.second = s.time; out.gems = s.stats.gems; } }
    s.events.length = 0;
    if (s.rewinding) continue;
    for (const g of s.ghosts) {
      if (g.gone) continue;
      if (!out.seen && g.x - s.x < 700 && g.x > s.x) out.seen = s.time;
      if (!out.met && Math.hypot(g.x - s.x, g.y - s.y) < NEAR) out.met = s.time;
    }
  }
  return out;
}
module.exports = { first, SOON };

if (require.main === module) {
  const runs = +process.argv[2] || 200;
  for (const skill of (process.argv[3] || 'casual,good').split(',')) {
    const list = Array.from({ length: runs }, (_, i) => first(i, skill)), mid = (f, p) => { const a = list.map((r) => f(r) || 999).sort((x, y) => x - y); return a[Math.floor((a.length - 1) * (p || 0.5))].toFixed(0); };
    console.log(`${skill}: first past self in sight ${mid((r) => r.seen)}s, closer than ${NEAR}: median ${mid((r) => r.met)}s, p25 ${mid((r) => r.met, 0.25)}s, p75 ${mid((r) => r.met, 0.75)}s, before ${SOON}s in ${Math.round((list.filter((r) => r.met && r.met < SOON).length / runs) * 100)}%`);
    console.log(`  second stretch at ${mid((r) => r.second)}s with ${mid((r) => r.gems)} gems, first hit ${mid((r) => r.hit)}s, hit in the first minute ${Math.round((list.filter((r) => r.minute).length / runs) * 100)}%, hits in three minutes ${(list.reduce((a, r) => a + r.hits, 0) / runs).toFixed(2)}`);
  }
}
