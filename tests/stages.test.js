const assert = require('assert');
const { Sim, TRAPS, PERKS, RULES } = require('../src/sim.js');
const { STAGES, GOALS, MODS, STAGE_RULES, FOREVER, stageMedal, stageMods, stageRounds, roundTarget, stageTags, stageOver, stageSim, roundTrack } = require('../src/stages.js');
const { play } = require('../tools/stages.js');

const mem = {};
global.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
const St = require('../src/storage.js');
const { Save, MISSIONS, ERAS } = St;
const run = (o) => Object.assign({ score: 0, gems: 0, grazes: 0, time: 10, bestChain: 0, ghosts: 0, rewinds: 0, killers: [], nemesisN: 0, nemesisSpawnSec: -1 }, o);
const stage = (id) => STAGES.find((s) => s.id === id);
const win = (id, m) => Save.winStage(id, m).fresh;
const fresh = (raw) => { mem[St.KEY] = JSON.stringify(Object.assign({ v: 2 }, raw)); return Save.load(); };
const GRABS = ['gem', 'rewind', 'phase', 'stasis', 'warp', 'spare', 'hunt'];

{
  assert.strictEqual(STAGE_RULES, RULES, 'stages use the newest rules');
  assert.strictEqual(STAGES.length, 36);
  assert.strictEqual(new Set(STAGES.map((s) => s.id)).size, STAGES.length, 'ids are unique');
  for (const s of STAGES) {
    assert(GOALS[s.goal] && ERAS[s.era], s.id + ' has a goal and an era');
    assert(s.at.length === 3 && s.at[0] > 0 && s.at[0] < s.at[1] && s.at[1] < s.at[2], s.id + ' targets climb');
    assert(s.deal.every((x) => GRABS.includes(x) || TRAPS.includes(x)), s.id + ' deals known items');
    assert(s.name.length <= 15 && s.tip.length <= 80 && !/\u2014/.test(s.name + s.tip), s.id + ' copy is short');
    assert(s.boss ? !s.tip : s.tip, s.id + ' teaches something');
    for (const n of s.at) assert(GOALS[s.goal].text(n).length <= 32);
    for (const m of (s.mods || []).concat(s.last || [])) assert(MODS[m], s.id + ' uses known twists');
    for (const x of s.perks || []) assert(PERKS.includes(x), s.id + ' starts with known perks');
    assert(stageTags(s).join('').length <= 34, s.id + ' tags fit one line');
    assert(!s.boss || s.loop || s.boss > 0 && stageRounds(s) >= 2);
  }
  for (const e of [0, 1, 2, 3, 4, 5, 6]) assert.deepStrictEqual(STAGES.filter((s) => s.era === e).map((s) => !!s.boss), [false, false, false, false, true], 'four stages, then a boss');
  assert(STAGES.filter((s) => s.era === 7).map((s) => s.id).join() === 'loop' && stageRounds(stage('loop')) === Infinity && ERAS.length === 8);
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
    assert(gold > 0 || s.loop, s.id + ' gold is within reach');
    assert(bronze / n >= 0.4, `${s.id} bronze is not a wall (${bronze}/${n})`);
    assert(gold / n <= 0.45, `${s.id} gold is not free (${gold}/${n})`);
  }
  console.log('every medal is reachable, bronze/gold %: ' + rows.join(', '));
}

{
  const fly = (s, n) => { while (s.alive && s.step < n) { s.update(s.botTurn()); s.events.length = 0; } return s; };
  const boss = stage('timelord5'), one = roundTrack(fly(stageSim(Sim, boss, 1, []), 700), 1), two = roundTrack(fly(stageSim(Sim, boss, 2, [one]), 700), 2);
  const solo = stageSim(Sim, boss, 1, []), s = stageSim(Sim, boss, 3, [one, two]);
  assert(!solo.haunt && !solo.pack.length && s.haunt.round === 2 && s.pack.length === 1 && s.pack[0].track.round === 1, 'the newest round leads, older ones follow');
  assert(solo.gem.x === s.gem.x && solo.gem.y === s.gem.y, 'every round is the same level');
  assert(s.haunt.from === 120 && s.pack[0].track.from === 300, 'one second behind you, then a second and a half apart');
  assert(s.haunt.hx[119] === -1000 && s.haunt.hx[120] === two.hx[0] && s.haunt.end === two.end + 120, 'nothing to hit before they leave');

  const hit = stageSim(Sim, boss, 3, [one, two]);
  hit.phaseUntil = 0;
  let death = null;
  while (hit.alive && hit.step < 600) {
    if (hit.step === 420) { hit.haunt = null; hit.x = hit.pack[0].track.hx[421]; hit.y = hit.pack[0].track.hy[421]; }
    hit.update(0);
    death = hit.events.find((e) => e.type === 'death') || death; hit.events.length = 0;
  }
  assert(death && death.haunt && death.rival === 1, 'the second hunter kills and is named');

  const loop = stage('loop'), four = [1, 2, 3, 4].map((n) => Object.assign({}, one, { round: n })), late = stageSim(Sim, loop, 5, four, 99);
  assert([late.haunt.round].concat(late.pack.map((x) => x.track.round)).join() === '4,3,2', 'never more than three hunters');
  assert.deepStrictEqual([1, 3, 4, 7].map((n) => roundTarget(loop, n)), [4, 4, 5, 6]);
  console.log('boss rounds ok');
}

{
  const at = (o) => Object.assign({ step: 0, expired: 0 }, o);
  assert(stageOver(stage('industrial4'), at({ step: 45 * 120 - 1 })) === '' && stageOver(stage('industrial4'), at({ step: 45 * 120 })) === 'time', 'the clock');
  assert(stageOver(stage('industrial3'), at({}), 1) === '' && stageOver(stage('industrial3'), at({ expired: 1 }), 1) === 'miss', 'one miss');
  assert.strictEqual(stageOver(stage('fossil1'), at({ expired: 5, step: 1e6 }), 1), '');
  assert.deepStrictEqual([1, 2].map((n) => stageMods(stage('atomic5'), n).includes('live')), [false, true], 'live walls only in the last round');
  const mk = (id) => stageSim(Sim, stage(id), 1, []);
  assert(mk('renaissance3').warpUntil === FOREVER && mk('industrial2').voltUntil === FOREVER && mk('atomic2').huntUntil === FOREVER && mk('atomic3').hasteUntil === FOREVER, 'twists last');
  const full = mk('timelord3');
  assert(full.perks.length === PERKS.length && full.deck.length === 0, 'no perk is offered twice');
  const wall = mk('industrial2');
  while (wall.alive && wall.step < 900) { wall.update(0); wall.events.length = 0; }
  assert(!wall.alive, 'live walls kill');
  console.log('stage twists ok');
}

{
  fresh();
  assert(Save.stageOpen(STAGES[0]) && !Save.stageOpen(STAGES[4]) && !Save.stageOpen(STAGES[5]), 'a new player has four stages');
  assert.strictEqual(Save.nextStage().id, 'fossil1');
  assert.strictEqual(win('fossil1', 1), 1);
  assert.strictEqual(Save.data.lifeSec, 60, 'a medal counts as a minute');
  assert.strictEqual(win('fossil1', 1), 0, 'the same medal pays once');
  assert.strictEqual(win('fossil1', 3), 2);
  assert.strictEqual(win('fossil1', 2), 0, 'a worse run changes nothing');
  assert(Save.stageMedal('fossil1') === 3 && Save.data.lifeSec === 180 && Save.stageCount() === 3);
  assert.strictEqual(win('nope', 3), 0, 'unknown stages are ignored');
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
  assert(Save.stageCount() === 108);
  assert.strictEqual(Save.nextStage(STAGES[35]), null, 'nothing comes after the last stage');
  const again = Save.load();
  assert.strictEqual(Object.keys(again.stages).length, 36, 'medals survive a reload');

  const odd = St.sanitize(JSON.parse('{"v":2,"stages":{"fossil1":9,"fossil2":-1,"fossil3":"x","fossil4":2.9,"nope":3,"__proto__":{"stone1":3}}}'));
  assert.deepStrictEqual(odd.stages, { fossil1: 3, fossil4: 2 }, 'tampered medals are clamped or dropped');
  for (const bad of [null, 7, [], 'x']) assert.deepStrictEqual(St.sanitize({ v: 2, stages: bad }).stages, {});
  console.log('stage medals ok');
}

{
  const d = fresh({ coins: 0 });
  assert(!Save.eraOpen(1) && !Save.stageOpen(stage('stone1')));
  for (const id of ['fossil1', 'fossil2', 'fossil3', 'fossil4']) win(id, 1);
  assert.strictEqual(d.coins, 100, 'a bronze is worth 25 coins');
  const key = Save.winStage('fossil5', 1);
  assert(key.opened === 1 && key.gifts.map((x) => x.name).join() === 'Lancer,Boss Battle Loop', 'a boss opens the next era and hands over its prize: ' + JSON.stringify(key));
  assert(d.era === 0 && Save.eraOpen(1) && Save.stageOpen(stage('stone1')) && !Save.stageOpen(stage('stone5')) && !Save.eraOpen(2), 'only the stages open, your own era still follows your time');
  assert(Save.hasShape(St.SHIPS.find((x) => x.id === 'lancer')) && Save.hasTrack(St.TRACKS.find((x) => x.id === 'boss')));
  const more = Save.winStage('fossil5', 3);
  assert(more.coins === 125 && more.opened === 0 && !more.gifts.length, 'silver and gold pay 50 and 75, prizes come once');
  Save.data.era = 2;
  for (const id of ['stone1', 'stone2', 'stone3', 'stone4']) win(id, 1);
  const st = Save.winStage('stone5', 2);
  assert(st.opened === 0 && st.gifts[0].name === 'Ash' && d.ghostSkins.includes('ash'), 'no news about an era that was open anyway');

  const prizes = [St.SHIPS, St.SHAPES, St.GHOSTS, St.SKINS].flat().filter((x) => x.won).map((x) => x.won[0]);
  assert.deepStrictEqual(prizes.slice().sort(), STAGES.filter((s) => s.boss).map((s) => s.id).sort(), 'every boss has exactly one prize');
  const fake = St.sanitize({ v: 2, skins: ['loop'], skin: 'loop', ghostSkins: ['ash', 'molten'], ghostSkin: 'molten', ship: 'warden', riftShape: 'reactor', track: 'boss' });
  assert.deepStrictEqual([fake.skin, fake.skins.join(), fake.ghostSkin, fake.ghostSkins.join(), fake.ship, fake.riftShape, fake.track], ['comet', 'comet', 'crimson', 'crimson', 'orb', 'ring', 'auto'], 'prizes cannot be faked');
  const old = St.sanitize({ v: 2, stages: { stone5: 1, industrial5: 1, loop: 3, atomic5: 2, timelord5: 1 }, ghostSkin: 'molten', skin: 'loop', ship: 'warden', riftShape: 'reactor' });
  assert.deepStrictEqual([old.ghostSkin, old.skin, old.ship, old.riftShape], ['molten', 'loop', 'warden', 'reactor'], 'bosses beaten before the update pay too');
  assert(!St.sanitize({ v: 2, stages: { loop: 2 } }).skins.includes('loop'), 'the last trail needs gold');

  fresh({ stages: { fossil1: 2 }, stageBest: { fossil2: 3, fossil3: 'x', nope: 5, fossil4: -2 } });
  assert.deepStrictEqual(Save.data.stageBest, { fossil2: 3 }, 'odd bests are dropped');
  assert.strictEqual(Save.stageBest('fossil1'), stage('fossil1').at[1], 'a medal implies a best');
  assert(!Save.noteStage('fossil1', 2) && Save.noteStage('fossil1', 13) && Save.stageBest('fossil1') === 13 && !Save.noteStage('nope', 9), 'bests only climb');
  assert.strictEqual(Save.track(stage('fossil5')).id, 'boss', 'bosses have their song');
  assert.strictEqual(Save.track(stage('timelord1')).id, 'midnight', 'stages play the song of their era');
  assert.strictEqual(Save.track(stage('loop')).id, 'echoes');
  Save.data.tracks.push('prowler'); Save.data.track = 'prowler';
  assert.strictEqual(Save.track(stage('fossil5')).id, 'prowler', 'unless you chose one yourself');
  console.log('boss keys, prizes and bests ok');
}

{
  const at = (stat) => MISSIONS.findIndex((m) => m.stat === stat);
  const d = fresh();
  assert.deepStrictEqual(['clean', 'early', 'combo', 'wraps', 'crowd', 'burst', 'powers', 'medals', 'dailies'].filter((x) => at(x) < 0), [], 'nine new missions');
  assert(at('clean') === 25 || at('clean') > at('perks'), 'appended, so saved missions keep their meaning');
  d.missions = [{ t: at('dailies'), target: 2, progress: 0, reward: 40, age: 0 }, { t: at('medals'), target: 2, progress: 0, reward: 40, age: 0 }, { t: at('clean'), target: 200, progress: 0, reward: 40, age: 0 }];
  Save.applyRun(run({ score: 900 }), false, '');
  assert.deepStrictEqual(d.missions.map((m) => m.progress), [0, 0, 0], 'old style runs never count for the new ones');
  Save.applyRun(run({ medals: 1, clean: 150 }), true, '2026-12-27');
  assert.deepStrictEqual(d.missions.map((m) => m.progress), [1, 1, 150]);
  Save.data.missions = []; Save.data.recent = [];
  const line = [];
  for (let i = 0; i < 400; i++) { const m = Save.newMission(); assert(!line.slice(-6).includes(m.t), 'no mission comes back within six'); line.push(m.t); }
  assert(line.includes(at('medals')), 'Journey medals are asked for');
  for (const s of STAGES) d.stages[s.id] = 3;
  for (let i = 0; i < 300; i++) assert(Save.newMission().t !== at('medals'), 'but not when there are none left');
  assert.deepStrictEqual(St.sanitize({ v: 2, recent: [1, 'x', 999, -1, 2, 3, 4, 5, 6, 7, 1.5] }).recent, [2, 3, 4, 5, 6, 7]);
  assert.deepStrictEqual(St.sanitize({ v: 2, recent: 'x' }).recent, []);
  const e = fresh({ coins: 0 });
  e.missions.forEach((m) => { m.target = 9e6; });
  const res = Save.applyRun(run({ score: 80, gems: 2, time: 10, earlierSec: 50, earlierScore: 160, earlierGems: 5 }), false, '', { stage: true });
  assert(res.coins === 37 && e.lifeSec === 60, 'earlier rounds count for coins and time: ' + res.coins + ' ' + e.lifeSec);
  console.log('new missions ok');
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
  const d = fresh({ lifeSec: 280, seen: { journey: true } });
  d.missions = [{ t: 0, target: 10, progress: 2, reward: 40 }, { t: 3, target: 1250, progress: 100, reward: 40 }, { t: 7, target: 5, progress: 1, reward: 40 }];
  assert(Save.closest().kind === 'era' && /Stone Age, with the Flint ship/.test(Save.closest().text));
  d.missions[1].progress = 1240;
  const g = Save.closest();
  assert(g.kind === 'mission' && g.note === '1,240 / 1,250' && g.reward === 40, 'the nearest goal wins: ' + JSON.stringify(g));

  d.stageBest.fossil2 = stage('fossil2').at[0] - 0.02;
  assert(Save.closest().kind === 'stage' && Save.closest().id === 'fossil2' && Save.closest('fossil2').kind === 'mission', 'a stage you nearly passed can be the closest goal');
  fresh({ games: 5 });
  assert(Save.closest().kind === 'stage' && /Journey: First steps/.test(Save.closest().text), 'players who never opened the Journey are pointed to it');

  assert.strictEqual(St.sanitize({ v: 2, skins: ['comet', 'lord'], skin: 'lord' }).skin, 'comet', 'the Time Lord trail cannot be faked');
  assert(!St.sanitize({ v: 2, skins: ['comet', 'lord'] }).skins.includes('lord'));
  const lord = St.sanitize({ v: 2, lifeSec: 21600, skin: 'lord' });
  assert(lord.skin === 'lord' && lord.skins.includes('lord'), 'players who are already there get it');
  assert.strictEqual(St.sanitize({ v: 2, ship: 'rocket' }).ship, 'orb');
  assert.strictEqual(St.sanitize({ v: 2, ship: 'rocket', era: 5 }).ship, 'rocket');
  assert.strictEqual(St.sanitize({ v: 2, riftShape: 'compass', lifeSec: 2400 }).riftShape, 'compass');
  const e = fresh({ lifeSec: 21590, era: 5 });
  const res = Save.applyRun(run({ time: 12 }), false, '');
  assert(res.skins.map((x) => x.id).join() === 'lord' && e.skins.includes('lord'), 'the Time Lord era hands over its trail');
  assert(ERAS.slice(1).every((x, i) => St.ERA_GIFT[i + 1] && [St.SHIPS, St.SHAPES, St.SKINS, St.TRACKS].some((l) => l.some((y) => y.era === i + 1))), 'every era after the first brings something');
  console.log('era rewards and closest goal ok');
}
console.log('STAGE TESTS PASSED');
