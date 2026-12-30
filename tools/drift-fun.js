'use strict';
const path = require('path');
const root = process.env.ROOT ? path.resolve(process.env.ROOT) : path.join(__dirname, '..');
const { Drift, D } = require(path.join(root, 'src/drift.js'));
const { Pilot } = require(path.join(root, 'tools/drift-pilot.js'));
const Eras = require(path.join(root, 'src/drift-eras.js')).DriftEras;

const PLAYERS = {
  first: { skill: 'casual', flights: 0 },
  casual: { skill: 'casual', flights: 3 },
  good: { skill: 'good', flights: 10 },
};
const seedOf = (i) => (i * 2654435761 + 77) >>> 0;
const quant = (list, p) => { const a = list.slice().sort((x, y) => x - y); return a.length ? a[Math.floor((a.length - 1) * p)] : 0; };
const REWARD = new Set(['gem', 'shard', 'light', 'power', 'shot', 'graze', 'caught', 'shaken', 'sweep']);
const KNOWN = ['clock', 'amber', 'wall', 'truce', 'warp', 'mirror', 'leap', 'shadow', 'hunt', 'haste', 'echo', 'blackout'];
const KINDS = ['clock', 'amber', 'wall', 'mirror', 'shadow', 'haste', 'echo', 'blackout', 'rewind', 'phase', 'stasis', 'truce', 'warp', 'leap', 'hunt', 'spare'];

function threat(s) {
  const near = (dx, dy, v) => dx > -20 && dx / v < 2.2 && Math.abs(dy) < 150, v = s.spd, gv = v + s.pastV;
  if (s.shadow) return true;
  for (const g of s.ghosts) if (!g.gone && near(g.x - s.x, g.y - s.y, gv)) return true;
  for (const m of s.mirrors) if (!m.gone && m.axis > 0 && m.x > s.x - 20 && (m.x - s.x) / (v + 70) < 2.2) return true;
  for (const c of s.clocks) if (near(Math.max(0, c.x - c.r - s.x), Math.max(0, Math.abs(c.y - s.y) - c.r), v) && c.x + c.r > s.x) return true;
  for (const w of s.walls) if (w.x > s.x && (w.x - s.x) / v < 2.2 && s.y > w.top - 60 && s.y < w.bottom + 60) return true;
  for (const t of s.traps) if (!t.hit && near(t.x - s.x, t.y - s.y, v)) return true;
  const q = s.space;
  return !!q && q.kind === 'hole' && Math.abs(q.x - s.x) < 560 && Math.abs(q.cy - s.y) < 320;
}
function choice(s) {
  let lo = 1e9, hi = -1e9;
  const see = (o) => { const dx = o.x - s.x; if (dx < 20 || dx > s.spd * 2.5 || Math.abs(o.y - s.y) / dx > 1.2) return; lo = Math.min(lo, o.y); hi = Math.max(hi, o.y); };
  for (const g of s.gems) if (!g.taken) see(g);
  for (const f of s.frames) if (!f.taken && !f.waiting) see(f);
  for (const g of s.gates) if (!g.done) { see({ x: g.x, y: g.y1 }); see({ x: g.x, y: g.y2 }); }
  for (const q of s.shards) if (!q.taken) see(q);
  return hi - lo > 150;
}

function fly(i, who, opts) {
  const p = PLAYERS[who], seed = seedOf(i), plan = Eras.plan(seed, {}, [], !p.flights, 4), o = Object.assign({ quests: plan.map((q) => Object.assign(q.quest, { close: p.flights >= 3 })), brisk: p.flights >= 3, known: p.flights >= 10 ? KNOWN : p.flights >= 3 ? KNOWN.slice(0, 6) : [] }, opts), s = new Drift(seed, o), pilot = new Pilot(p.skill, i);
  const marks = [], seen = new Set(), order = [], mix = {}, ids = new Set(), at = {};
  let cell = { threat: 0, choice: 0, reward: 0, fresh: 0, n: 0, hit: 0 }, first = 0, place = '';
  const note = (k, x) => {
    if (!seen.has(k)) { seen.add(k); cell.fresh++; order.push(k); }
    if (KINDS.includes(k)) { const n = Math.max(1, x === undefined ? s.n : s.slotN); (mix[n] = mix[n] || {})[k] = (mix[n][k] || 0) + 1; }
  };
  const watch = (list, k) => { for (const q of list) if (!ids.has(q) && q.x - s.x < 900 && q.x > s.x) { ids.add(q); const kind = k || q.type; if (kind !== 'gem') note(kind, s.n); } };
  while (s.alive && s.time < 2400) {
    s.update(pilot.turn(s));
    for (const e of s.events) {
      if (REWARD.has(e.type) || (e.type === 'gate' && e.perk)) cell.reward++;
      if (e.type === 'hit' || e.type === 'end') { cell.hit++; first = first || s.time; }
      if (e.type === 'shadow') note('shadow');
      if (e.type === 'cross') { cell.fresh++; }
      if (e.type === 'stretch') at[e.n] = s.time;
    }
    s.events.length = 0;
    if (s.step % 12 === 0) {
      if (!s.rewinding) { cell.threat += threat(s) ? 1 : 0; cell.choice += choice(s) ? 1 : 0; }
      cell.n++;
      watch(s.clocks, 'clock'); watch(s.ambers, 'amber'); watch(s.walls, 'wall'); watch(s.mirrors, 'mirror'); watch(s.traps); watch(s.gems);
      const w = s.where(s.x), id = `${w.lap || 0}/${w.era}/${w.f > 0.5 ? w.next : w.spot}`;
      if (id !== place) { place = id; if (!s.rewinding && !seen.has(id)) { seen.add(id); cell.fresh++; } }
      for (const f of s.frames) if (!f.waiting && !ids.has(f) && f.x - s.x < 1500) { ids.add(f); cell.fresh++; }
    }
    if (s.step % 120 === 0) { marks.push(cell); cell = { threat: 0, choice: 0, reward: 0, fresh: 0, n: 0, hit: 0 }; }
  }
  const longest = (ok) => { let run = 0, best = 0, where = 0; marks.forEach((m, k) => { run = ok(m) ? 0 : run + 1; if (run > best) { best = run; where = k - run + 1; } }); return [best, where]; };
  return { s, time: s.time, marks, order, mix, at, first,
    dull: longest((m) => m.threat || m.choice || m.reward), safe: longest((m) => m.threat), same: longest((m) => m.fresh), dry: longest((m) => m.reward) };
}
function apart(a, b) {
  let sum = 0, n = 0;
  for (let k = 2; k <= 40; k++) {
    if (!a.mix[k] || !b.mix[k]) continue;
    let diff = 0, all = 0;
    for (const id of KINDS) { const p = a.mix[k][id] || 0, q = b.mix[k][id] || 0; diff += Math.abs(p - q); all += p + q; }
    sum += diff / all; n++;
  }
  return n ? sum / n : 0;
}
const ORDER = ['clock', 'amber', 'wall', 'mirror', 'shadow', 'haste', 'echo', 'blackout'];
function sameOrder(a, b) { const f = (r) => r.order.filter((k) => ORDER.includes(k)), x = f(a), y = f(b), n = Math.min(x.length, y.length); if (!n) return 1; let same = 0; for (let i = 0; i < n; i++) if (x[i] === y[i]) same++; return same / n; }

module.exports = { fly, apart, sameOrder, threat, choice, seedOf, PLAYERS, KNOWN };

if (require.main === module) {
  const runs = +process.argv[2] || 60, era = +process.argv[4] || 0;
  for (const who of (process.argv[3] || 'first,casual,good').split(',')) {
    const list = Array.from({ length: runs }, (_, i) => fly(i, who, { era })), med = (f) => quant(list.map(f), 0.5), all = list.flatMap((r) => r.marks), min = list.reduce((a, r) => a + r.time, 0) / 60, sum = (f) => list.reduce((a, r) => a + f(r), 0);
    console.log(`${who} from ${era}: minutes ${[0.1, 0.5, 0.9].map((p) => (quant(list.map((r) => r.time), p) / 60).toFixed(1)).join('/')}, stretch ${med((r) => r.s.n)}, first hit ${med((r) => r.first).toFixed(0)}s, second stretch ${med((r) => r.at[2] || 0).toFixed(0)}s`);
    console.log(`  a minute: hits ${(sum((r) => r.s.stats.hits) / min).toFixed(2)}, coins ${(sum((r) => r.s.coins) / min).toFixed(1)}, pictures ${sum((r) => r.s.stats.shots)}, with past you ${sum((r) => r.s.stats.bombs)}`);
    console.log(`  pictures in ${Math.round((sum((r) => r.s.stats.shots) / sum((r) => Object.values(r.s.asked).filter(Boolean).length)) * 100)}% of quests, past you in ${Math.round((sum((r) => r.s.stats.bombs) / Math.max(1, sum((r) => r.s.stats.shots))) * 100)}% of them, crossings swept ${sum((r) => r.s.stats.sweeps || 0)} of ${sum((r) => Math.floor((r.s.n - 1) / 2))}`);
    console.log(`  longest seconds, median/p90: nothing ${med((r) => r.dull[0])}/${quant(list.map((r) => r.dull[0]), 0.9)}, no danger ${med((r) => r.safe[0])}/${quant(list.map((r) => r.safe[0]), 0.9)} (at ${med((r) => r.safe[1])}s), no reward ${med((r) => r.dry[0])}/${quant(list.map((r) => r.dry[0]), 0.9)}, nothing new ${med((r) => r.same[0])}/${quant(list.map((r) => r.same[0]), 0.9)} (at ${med((r) => r.same[1])}s)`);
    console.log(`  share of seconds: danger ${Math.round((all.filter((m) => m.threat).length / all.length) * 100)}%, choice ${Math.round((all.filter((m) => m.choice).length / all.length) * 100)}%, reward ${Math.round((all.filter((m) => m.reward).length / all.length) * 100)}%`);
    let diff = 0, same = 0; for (let i = 1; i < runs; i++) { diff += apart(list[i - 1], list[i]); same += sameOrder(list[i - 1], list[i]); }
    console.log(`  two flights in a row: ${Math.round((diff / (runs - 1)) * 100)}% different inside a stretch, obstacles arrive in the same order ${Math.round((same / (runs - 1)) * 100)}%`);
    const line = []; for (let k = 0; k < 60; k++) { const c = list.map((r) => r.marks.slice(k * 10, k * 10 + 10)).flat(); if (c.length < runs * 2) break; line.push(`${k * 10}s ${Math.round((c.filter((m) => m.threat).length / c.length) * 100)}/${Math.round((c.filter((m) => m.reward).length / c.length) * 100)}/${(c.reduce((a, m) => a + m.hit, 0) / c.length * 60).toFixed(1)}`); }
    if (process.env.LINE) console.log('  danger% / reward% / hits a minute: ' + line.join(' | '));
  }
}
