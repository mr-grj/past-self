const assert = require('assert');
const { Sim, TRAPS, PERKS, RULES } = require('../src/sim.js');
const { STAGES, GOALS, STAGE_RULES, stageMedal } = require('../src/stages.js');
const { play, attempt, trackOf } = require('../tools/stages.js');

const mem = {};
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const St = require('../src/storage.js');
const { Save, MISSIONS, ERAS } = St;
const run = (o) => Object.assign({ score: 0, gems: 0, grazes: 0, time: 10, bestChain: 0, ghosts: 0, rewinds: 0, killers: [], nemesisN: 0, nemesisSpawnSec: -1 }, o);
const fresh = (raw) => { mem[St.KEY] = JSON.stringify(Object.assign({ v: 2 }, raw)); return Save.load(); };
const GRABS = ['gem', 'rewind', 'phase', 'stasis', 'warp', 'spare', 'hunt'];

{
  assert.strictEqual(STAGE_RULES, RULES, 'stages use the newest rules');
  assert.strictEqual(STAGES.length, 15);
  assert.strictEqual(new Set(STAGES.map((s) => s.id)).size, STAGES.length, 'ids are unique');
  for (const s of STAGES) {
    assert(GOALS[s.goal] && ERAS[s.era], s.id + ' has a goal and an era');
    assert(s.at.length === 3 && s.at[0] > 0 && s.at[0] < s.at[1] && s.at[1] < s.at[2], s.id + ' targets climb');
    assert(s.deal.every((x) => GRABS.includes(x) || TRAPS.includes(x)), s.id + ' deals known items');
    assert(s.name.length <= 14 && s.tip.length <= 80 && !/\u2014/.test(s.name + s.tip), s.id + ' copy is short');
    assert(s.boss ? !s.tip : s.tip, s.id + ' teaches something');
    for (const n of s.at) assert(GOALS[s.goal].text(n).length <= 32);
  }
  for (const e of [0, 1, 2]) assert.deepStrictEqual(STAGES.filter((s) => s.era === e).map((s) => !!s.boss), [false, false, false, false, true], 'four stages, then a boss');
  assert.strictEqual(stageMedal(STAGES[0], 0), 0);
  assert.deepStrictEqual(STAGES[0].at.map((n) => stageMedal(STAGES[0], n)), [1, 2, 3]);
  console.log('stage table ok');
}

{
  const rows = [];
  for (const s of STAGES) {
    let gold = 0, bronze = 0;
    const n = 40;
    for (let i = 0; i < n; i++) { const v = play(s, s.seed, i, {}); if (v >= s.at[2]) gold++; if (v >= s.at[0]) bronze++; }
    rows.push(`${s.id} ${Math.round((bronze / n) * 100)}/${Math.round((gold / n) * 100)}`);
    assert(gold > 0, s.id + ' gold is within reach');
    assert(bronze / n >= 0.4, `${s.id} bronze is not a wall (${bronze}/${n})`);
    assert(gold / n <= 0.45, `${s.id} gold is not free (${gold}/${n})`);
  }
  console.log('every medal is reachable, bronze/gold %: ' + rows.join(', '));
}

{
  const boss = STAGES.find((s) => s.boss);
  let first = null, k = 0;
  while (!first || !first.sim.alive) first = attempt(boss, boss.seed, k++, { stop: boss.boss });
  const track = trackOf(first.sim);
  assert.strictEqual(track.hx.length, track.end + 1);
  const s = new Sim(boss.seed, STAGE_RULES, '', boss.deal);
  s.haunt = track;
  let same = true;
  const sim = new Sim(boss.seed, STAGE_RULES, '', boss.deal);
  assert(sim.gem.x === s.gem.x && sim.gem.y === s.gem.y, 'round 2 is the same level');
  while (s.alive && s.step < track.end) { s.update(0); same = same && s.hx[s.step] === track.hx[s.step]; s.events.length = 0; }
  assert(!same && s.step > 90, 'the rival is harmless in the first moments');
  console.log('boss rounds ok');
}

{
  fresh();
  assert(Save.stageOpen(STAGES[0]) && !Save.stageOpen(STAGES[4]) && !Save.stageOpen(STAGES[5]), 'a new player has four stages');
  assert.strictEqual(Save.nextStage().id, 'fossil1');
  assert.strictEqual(Save.winStage('fossil1', 1), 1);
  assert.strictEqual(Save.data.lifeSec, 60, 'a medal counts as a minute');
  assert.strictEqual(Save.winStage('fossil1', 1), 0, 'the same medal pays once');
  assert.strictEqual(Save.winStage('fossil1', 3), 2);
  assert.strictEqual(Save.winStage('fossil1', 2), 0, 'a worse run changes nothing');
  assert(Save.stageMedal('fossil1') === 3 && Save.data.lifeSec === 180 && Save.stageCount() === 3);
  assert.strictEqual(Save.winStage('nope', 3), 0, 'unknown stages are ignored');
  assert.strictEqual(Save.nextStage(STAGES[0]).id, 'fossil2');
  for (const id of ['fossil2', 'fossil3', 'fossil4']) Save.winStage(id, 1);
  assert(Save.stageOpen(STAGES[4]), 'four bronzes open the boss');
  assert.strictEqual(Save.nextStage(STAGES[3]).id, 'fossil5');
  const before = Save.data.era;
  assert.strictEqual(Save.data.lifeSec, 360);
  const res = Save.applyRun(run({ score: 5000, gems: 9, time: 1, replay: '' }), false, '', { stage: true });
  assert(before === 0 && res.eraUp && res.eraUp.id === 'stone' && res.ships.map((x) => x.id).join() === 'flint', 'medals push the era, which unlocks its ship');
  assert(!res.newBest && Save.data.best === 0 && Save.data.hall.length === 0 && Save.data.form.normal.length === 0, 'stage runs never touch best, records or form');
  for (const s of STAGES) Save.winStage(s.id, 3);
  assert(Save.stageCount() === 45);
  Save.data.era = 2;
  assert.strictEqual(Save.nextStage(STAGES[14]), null, 'nothing comes after the last stage');
  const again = Save.load();
  assert.strictEqual(Object.keys(again.stages).length, 15, 'medals survive a reload');

  const odd = St.sanitize(JSON.parse('{"v":2,"stages":{"fossil1":9,"fossil2":-1,"fossil3":"x","fossil4":2.9,"nope":3,"__proto__":{"stone1":3}}}'));
  assert.deepStrictEqual(odd.stages, { fossil1: 3, fossil4: 2 }, 'tampered medals are clamped or dropped');
  for (const bad of [null, 7, [], 'x']) assert.deepStrictEqual(St.sanitize({ v: 2, stages: bad }).stages, {});
  console.log('stage medals ok');
}

{
  const gemT = 0, totalT = MISSIONS.findIndex((m) => m.kind === 'total' && m.stat === 'gems');
  const d = fresh({ missionLevel: { [gemT]: 5 } });
  d.missions = [{ t: gemT, target: 38, progress: 0, reward: 165, age: 0 }, { t: totalT, target: 400, progress: 0, reward: 40, age: 0 }, { t: 3, target: 9e6, progress: 0, reward: 40, age: 0 }];
  for (let i = 0; i < 7; i++) Save.applyRun(run({ gems: 4 }), false, '');
  assert(d.missions.some((m) => m.t === gemT), 'still there after 7 runs');
  Save.applyRun(run({ gems: 5 }), false, '');
  assert.strictEqual(d.missions.find((m) => m.t === gemT).age, 0, 'getting closer buys more time');
  for (let i = 0; i < 8; i++) Save.applyRun(run({ gems: 4 }), false, '');
  assert(!d.missions.some((m) => m.t === gemT) && d.missionLevel[gemT] === 3, 'then it is swapped and drops two levels');
  assert(!d.missions.some((m) => m.t === totalT), 'totals get twice as long, then go too');
  assert(d.missions.length === 3 && new Set(d.missions.map((m) => m.t)).size === 3, 'always three different missions');
  assert.strictEqual(St.sanitize({ v: 2, missions: [{ t: 0, target: 8, progress: 1, reward: 40, age: 'x' }] }).missions[0].age, 0);

  const e = fresh();
  e.missions = [{ t: gemT, target: 8, progress: 0, reward: 40, age: 3 }, { t: totalT, target: 40, progress: 35, reward: 40, age: 0 }, { t: 7, target: 5, progress: 4, reward: 40, age: 0 }];
  const coins = e.coins;
  assert.strictEqual(Save.checkMissions(run({ gems: 4 })).length, 0);
  const done = Save.checkMissions(run({ gems: 8 }));
  assert.strictEqual(done.length, 2, 'missions finish in the middle of a run');
  assert(e.coins === coins + 80 && Save.checkMissions(run({ gems: 9 })).length === 0, 'and pay once, right away');
  assert.strictEqual(St.sanitize(JSON.parse(mem[St.KEY])).missions.length, 1, 'closing the game after that keeps the coins and drops the mission');
  const res = Save.applyRun(run({ gems: 9, score: 0 }), false, '');
  assert.strictEqual(res.completed.length, 3, 'the end screen lists all of them, with the run counter');
  assert.strictEqual(e.coins, coins + 120 + res.coins + res.logged.reduce((a, x) => a + x.reward, 0));
  const perkT = MISSIONS.findIndex((m) => m.stat === 'perks');
  assert(perkT > 13, 'new missions are appended');
  e.missionLevel[perkT] = 40; e.missions = [];
  Save.fillMissions();
  for (let i = 0; i < 200; i++) { const m = Save.newMission(); if (m.t === perkT) assert(m.target <= PERKS.length, 'never asks for more perks than exist'); }
  console.log('missions adapt ok');
}

{
  const d = fresh({ lifeSec: 280 });
  d.missions = [{ t: 0, target: 10, progress: 2, reward: 40 }, { t: 3, target: 1250, progress: 100, reward: 40 }, { t: 7, target: 5, progress: 1, reward: 40 }];
  assert(Save.closest().kind === 'era' && /Stone Age, with the Flint ship/.test(Save.closest().text));
  d.missions[1].progress = 1240;
  const g = Save.closest();
  assert(g.kind === 'mission' && g.note === '1,240 / 1,250' && g.reward === 40, 'the nearest goal wins: ' + JSON.stringify(g));

  assert.strictEqual(St.sanitize({ v: 2, skins: ['comet', 'lord'], skin: 'lord' }).skin, 'comet', 'the Time Lord trail cannot be faked');
  assert(!St.sanitize({ v: 2, skins: ['comet', 'lord'] }).skins.includes('lord'));
  const lord = St.sanitize({ v: 2, lifeSec: 21600, skin: 'lord' });
  assert(lord.skin === 'lord' && lord.skins.includes('lord'), 'players who are already there get it');
  assert.strictEqual(St.sanitize({ v: 2, ship: 'rocket' }).ship, 'orb');
  assert.strictEqual(St.sanitize({ v: 2, ship: 'rocket', era: 5 }).ship, 'rocket');
  assert.strictEqual(St.sanitize({ v: 2, riftShape: 'compass', lifeSec: 2400 }).riftShape, 'compass');
  const e = fresh({ lifeSec: 21590, era: 5 });
  const res = Save.applyRun(run({ time: 12 }), false, '');
  assert(res.skins.map((x) => x.id).join() === 'lord' && e.skins.includes('lord'), 'the last era hands over its trail');
  assert(ERAS.slice(1).every((x, i) => St.ERA_GIFT[i + 1] && [St.SHIPS, St.SHAPES, St.SKINS, St.TRACKS].some((l) => l.some((y) => y.era === i + 1))), 'every era after the first brings something');
  console.log('era rewards and closest goal ok');
}
console.log('STAGE TESTS PASSED');
