const path = require('path');
const PS = require(path.join(__dirname, '../../src/sim.js'));
const Replay = require(path.join(__dirname, '../../src/replay.js'));
const { Sim, mulberry32, dailySeed, dailyNumber, dayKey, rulesFor, twistFor, C } = PS;
module.exports = function fixtures() {
const day = dayKey();
const enc = (o, rec) => Replay.encode(Object.assign({ daily: false, dailyNumber: 0, skin: 'comet', ghost: 'crimson', name: 'Alex' }, o), rec);
function botRun(seed, perturb, maxSec, rules, twist) {
  const rnd = mulberry32(perturb * 7919 + 13);
  const s = new Sim(seed, rules, twist), rec = new Replay.Recorder();
  let wild = 0, wt = 0;
  const kills = [], spawns = {};
  while (s.alive && s.time < (maxSec || 300)) {
    if (perturb && s.step % 12 === 0 && rnd() < 0.05) { wild = 6 + Math.floor(rnd() * 12); wt = Math.floor(rnd() * 3) - 1; }
    const t = wild-- > 0 ? wt : s.botTurn();
    rec.push(t); s.update(t);
    for (const e of s.drainEvents()) { if (e.type === 'death') kills.push(e.ghost); if (e.type === 'ghost') spawns[e.n] = e.step; }
  }
  return { s, rec, kills, spawns };
}
const out = { day };
{
  let best = null;
  for (let i = 1; i < 30; i++) { const r = botRun(dailySeed(day), i, 300, rulesFor(day), twistFor(day)); if (r.s.score > 0 && (!best || r.s.score > best.s.score) && r.s.time < 90) best = r; }
  out.todayBest = { code: enc({ daily: true, seed: best.s.seed, dailyNumber: dailyNumber(day), name: 'Me', score: best.s.score }, best.rec), score: best.s.score, time: best.s.time };
  out.friendDaily = { code: enc({ daily: true, seed: best.s.seed, dailyNumber: dailyNumber(day), score: best.s.score }, best.rec), time: best.s.time };
}
{
  const s = new Sim(4242), rec = new Replay.Recorder();
  while (s.alive) { rec.push(0); s.update(0); }
  out.friendStraight = { code: enc({ seed: 4242, score: s.score }, rec), time: s.time };
}
{
  for (let seed = 1; seed < 400; seed++) {
    const f = botRun(seed, 0, 300);
    if (f.s.time < 3 || f.s.time > 15) continue;
    const code = enc({ seed, score: f.s.score }, f.rec);
    const tr = Replay.trackSync(Replay.decode(code));
    const s = new Sim(seed); s.haunt = tr;
    while (s.alive && s.time < 300) { s.update(s.botTurn()); s.drainEvents(); }
    if (s.step > tr.end + 360) { out.friendShort = { code, time: f.s.time, seed, mine: s.time }; break; }
  }
}
{
  const r = botRun(197, 0, 300);
  const first = new Sim(197);
  let killer = 0;
  const spawns = {};
  while (first.alive) { first.update(first.botTurn()); for (const e of first.drainEvents()) { if (e.type === 'death') killer = e.ghost; if (e.type === 'ghost') spawns[e.n] = e.step; } }
  const dodge = Object.keys(spawns).map(Number).find((n) => n !== killer && first.step - spawns[n] >= 10 * C.HZ);
  out.seed197 = { killer, dodge, time: first.time, score: first.score, ghosts: first.spawned };
  void r;
}
{
  const hs = new Sim(9), rec = new Replay.Recorder();
  for (let i = 0; hs.alive; i++) { const t = i % 50 < 25 ? 1 : 0; rec.push(t); hs.update(t); }
  out.hostile = { code: enc({ seed: 9, score: hs.score, name: '<img src=x onerror=alert(1)>' }, rec) };
  const s = new Sim(11), r2 = new Replay.Recorder();
  while (s.alive) { r2.push(0); s.update(0); }
  for (let i = 0; i < Replay.HAUNT_STEPS + 10; i++) r2.push(i % 4000 < 2000 ? 1 : 0);
  out.tooLong = { code: enc({ seed: 11, score: s.score }, r2) };
}
{
  const s = new Sim(4040, 1), rec = new Replay.Recorder();
  while (s.alive && s.time < 300) { const t = s.botTurn(); rec.push(t); s.update(t); }
  out.rules1 = { code: enc({ rules: 1, seed: 4040, score: s.score, name: 'Oldie' }, rec), score: s.score };
}
{
  const s = new Sim(4041, 2), rec = new Replay.Recorder();
  while (s.alive && s.time < 300) { const t = s.botTurn(); rec.push(t); s.update(t); }
  out.rules2 = { code: enc({ rules: 2, seed: 4041, score: s.score, name: 'Twoie' }, rec), score: s.score };
}
{
  const s = new Sim(4043, 3), rec = new Replay.Recorder();
  while (s.alive && s.time < 300) { const t = s.botTurn(); rec.push(t); s.update(t); }
  out.rules3 = { code: enc({ rules: 3, seed: 4043, score: s.score, name: 'Threeie' }, rec), score: s.score };
}
{
  const s = new Sim(119, 4), rec = new Replay.Recorder();
  while (s.time < 400) { if (!s.alive && !s.revive()) break; const t = s.botTurn(); rec.push(t); s.update(t); s.drainEvents(); }
  out.spare = { code: enc({ rules: 4, seed: 119, score: s.score, name: 'Spare' }, rec), score: s.score, used: s.sparesUsed, wraps: s.wraps };
}
for (let seed = 1; seed < 400 && !out.rich; seed++) {
  const r = botRun(seed, 0, 120);
  if (r.s.gates >= 1 && r.s.shardsGot >= 1 && r.s.time < 60) out.rich = { seed, chapter: r.s.chapter, shards: r.s.shardsGot, score: r.s.score };
}
return out;
};
