const assert = require('assert');
const path = require('path');
const fs = require('fs');
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const PS = require('../src/sim.js');
const Replay = require('../src/replay.js');
const St = require('../src/storage.js');
const F = require('./fingerprint.js');
const { Sim, C } = PS;
const { STAGES } = require('../src/stages.js');
const { Save, ERAS, eraAt, sanitize, formStats, NEMESIS_BONUS, NEMESIS_SEC } = St;
const KEY = 'pastself.v1';
const fresh = (raw) => { mem.clear(); if (raw !== undefined) mem.set(KEY, typeof raw === 'string' ? raw : JSON.stringify(raw)); return Save.load(); };
const run = (o) => Object.assign({ score: 100, gems: 5, grazes: 0, time: 30, bestChain: 1, ghosts: 3, rewinds: 0, replay: '', killers: [], nemesisN: 0, nemesisSpawnSec: -1 }, o);

{
  const fp = F.fingerprint(PS, Replay);
  assert.strictEqual(fp, F.EXPECTED, `determinism fingerprint ${fp} must equal ${F.EXPECTED}`);
  const hf = F.hauntFingerprint(PS, Replay);
  assert.strictEqual(hf, F.EXPECTED_HAUNT, `haunt fingerprint ${hf} must equal ${F.EXPECTED_HAUNT}`);
  console.log(`fingerprint ok (${fp}, haunt ${hf})`);
  const f2 = F.fingerprint(PS, Replay, { rules: 2 });
  assert.strictEqual(f2, F.EXPECTED_R2, `rules 2 fingerprint ${f2} must equal ${F.EXPECTED_R2}`);
  const h2 = F.hauntFingerprint(PS, Replay, { rules: 2 });
  assert.strictEqual(h2, F.EXPECTED_HAUNT_R2, `rules 2 haunt fingerprint ${h2} must equal ${F.EXPECTED_HAUNT_R2}`);
  console.log(`rules 2 fingerprint ok (${f2}, haunt ${h2})`);
  const f3 = F.fingerprint(PS, Replay, { rules: 3 });
  assert.strictEqual(f3, F.EXPECTED_R3, `rules 3 fingerprint ${f3} must equal ${F.EXPECTED_R3}`);
  const h3 = F.hauntFingerprint(PS, Replay, { rules: 3 });
  assert.strictEqual(h3, F.EXPECTED_HAUNT_R3, `rules 3 haunt fingerprint ${h3} must equal ${F.EXPECTED_HAUNT_R3}`);
  console.log(`rules 3 fingerprint ok (${f3}, haunt ${h3})`);
  const f4 = F.fingerprint(PS, Replay, { rules: 4 });
  assert.strictEqual(f4, F.EXPECTED_R4, `rules 4 fingerprint ${f4} must equal ${F.EXPECTED_R4}`);
  const h4 = F.hauntFingerprint(PS, Replay, { rules: 4 });
  assert.strictEqual(h4, F.EXPECTED_HAUNT_R4, `rules 4 haunt fingerprint ${h4} must equal ${F.EXPECTED_HAUNT_R4}`);
  console.log(`rules 4 fingerprint ok (${f4}, haunt ${h4})`);
  const f5 = F.fingerprint(PS, Replay, { rules: 5 });
  assert.strictEqual(f5, F.EXPECTED_R5, `rules 5 fingerprint ${f5} must equal ${F.EXPECTED_R5}`);
  const h5 = F.hauntFingerprint(PS, Replay, { rules: 5 });
  assert.strictEqual(h5, F.EXPECTED_HAUNT_R5, `rules 5 haunt fingerprint ${h5} must equal ${F.EXPECTED_HAUNT_R5}`);
  console.log(`rules 5 fingerprint ok (${f5}, haunt ${h5})`);
}

{
  const s = new Sim(197);
  const seen = [];
  let death = null;
  while (s.alive && s.time < 300) {
    s.update(s.botTurn());
    for (const e of s.drainEvents()) {
      if (e.type === 'ghost') { seen.push(e.n); assert.strictEqual(s.ghosts[s.ghosts.length - 1].n, e.n); }
      if (e.type === 'death') death = e;
    }
  }
  assert.deepStrictEqual(seen, seen.map((_, i) => i + 1), 'ghost ordinals count up from 1 and survive rewinds');
  assert(death && Number.isInteger(death.ghost) && death.ghost >= 1 && death.ghost <= s.spawned, 'death names the ghost that killed you');
  assert(s.ghosts.some((g) => g.n === death.ghost), 'killer is a live ghost');
  console.log(`ghost ordinal ok (killed by #${death.ghost} of ${s.spawned})`);
}

{
  fresh();
  assert.strictEqual(Save.nemesis(), null, 'no nemesis without deaths');
  Save.applyRun(run({ killers: [3] }), false);
  assert.strictEqual(Save.nemesis(), null, 'one kill is not a nemesis yet');
  Save.applyRun(run({ killers: [3] }), false);
  assert.deepStrictEqual([Save.nemesis().n, Save.nemesis().kills], [3, 2]);
  Save.applyRun(run({ killers: [5, 5] }), false);
  assert.strictEqual(Save.nemesis().n, 5, 'ties go to the most recent killer');
  Save.applyRun(run({ killers: [5] }), false);
  assert.deepStrictEqual([Save.nemesis().n, Save.kills(5), Save.kills(3)], [5, 3, 2]);

  const coins = Save.data.coins;
  let r = Save.applyRun(run({ score: 0, gems: 0, time: 40, nemesisN: 5, nemesisSpawnSec: 20 }), false);
  assert.strictEqual(r.nemesisBonus, NEMESIS_BONUS, 'bonus when the nemesis appeared, you outlasted it 10s and it never got you');
  assert.deepStrictEqual(r.logged.map((e) => e.name), ['Old grudge'], 'outlasting the nemesis is a logbook entry');
  assert.strictEqual(Save.data.coins, coins + NEMESIS_BONUS + r.completed.reduce((a, m) => a + m.reward, 0) + r.logged.reduce((a, e) => a + e.reward, 0));
  assert.strictEqual(Save.applyRun(run({ time: 40, nemesisN: 5, nemesisSpawnSec: 20, killers: [5] }), false).nemesisBonus, 0, 'no bonus if it caught you');
  assert.strictEqual(Save.applyRun(run({ time: 20 + NEMESIS_SEC - 0.5, nemesisN: 5, nemesisSpawnSec: 20 }), false).nemesisBonus, 0, 'no bonus under 10s');
  assert.strictEqual(Save.applyRun(run({ time: 40, nemesisN: 5, nemesisSpawnSec: -1 }), false).nemesisBonus, 0, 'no bonus if it never appeared');
  assert.strictEqual(Save.applyRun(run({ time: 40, nemesisN: 9, nemesisSpawnSec: 1 }), false).nemesisBonus, 0, 'no bonus for a ghost that is not your nemesis');
  Save.applyRun(run({ killers: [0, -1, 1.5, 'x', 99999] }), false);
  assert(Object.keys(Save.data.deaths).every((k) => +k >= 1 && +k <= 9999), 'only real ghost numbers are recorded');
  console.log('nemesis ok');
}

{
  const day = Math.floor(Date.now() / 86400000);
  assert.strictEqual(formStats([[10, day], [20, day]]).line, '', 'no claim below 5 runs');
  const up = formStats([[100, day], [120, day], [90, day], [110, day], [300, day]]);
  assert(/highest of these 5/.test(up.line) && up.tone === 'up');
  const tie = formStats([[100, day], [300, day], [90, day], [110, day], [300, day]]);
  assert(!/highest/.test(tie.line), 'a tie is not a new high');
  const week = [];
  for (let i = 0; i < 6; i++) week.push([100, day - 10]);
  for (let i = 0; i < 6; i++) week.push([138, day - 1]);
  week.push([50, day]);
  const w = formStats(week);
  assert(/up \d+% this week/.test(w.line), w.line);
  const wd = formStats(week.map(([s, d]) => [d === day - 10 ? 200 : s, d]));
  assert(/down \d+% this week/.test(wd.line), wd.line);
  const avg = formStats([[100, day], [100, day], [100, day], [100, day], [50, day]]);
  assert.strictEqual(avg.line, '50% below your average of 100');
  const flat = formStats([[100, day], [100, day], [100, day], [100, day], [102, day]]);
  assert(/highest/.test(flat.line));
  assert.strictEqual(formStats(new Array(60).fill(0).map((_, i) => [i, day])).scores.length, 20, 'sparkline shows the last 20');

  fresh();
  Save.applyRun(run({ score: 50 }), false);
  Save.applyRun(run({ score: 70 }), true, PS.dayKey());
  Save.applyRun(run({ score: 999 }), false, '', { haunt: true });
  assert.deepStrictEqual([Save.data.form.normal.length, Save.data.form.daily.length], [1, 1], 'normal and daily kept apart, haunt runs left out');
  assert.strictEqual(Save.data.best, 70, 'haunt runs never set your best');
  for (let i = 0; i < 80; i++) Save.applyRun(run({ score: i }), false);
  assert.strictEqual(Save.data.form.normal.length, 60, 'history is capped');
  console.log('form ok');
}

{
  assert.strictEqual(eraAt(0), 0);
  for (let i = 1; i < ERAS.length; i++) {
    assert(ERAS[i].at > ERAS[i - 1].at, 'thresholds increase');
    assert.strictEqual(eraAt(ERAS[i].at - 1), i - 1);
    assert.strictEqual(eraAt(ERAS[i].at), i);
  }
  assert.strictEqual(eraAt(1e12), ERAS.length - 1);
  assert.deepStrictEqual(ERAS.map((e) => e.name), ['Fossil', 'Stone Age', 'Bronze Age', 'Renaissance', 'Industrial', 'Atomic Age', 'Time Lord', 'End of Time']);

  fresh();
  assert.strictEqual(Save.era().name, 'Fossil');
  let r = Save.applyRun(run({ time: 299 }), false);
  assert.strictEqual(r.eraUp, null);
  r = Save.applyRun(run({ time: 1 }), false);
  assert.strictEqual(r.eraUp && r.eraUp.name, 'Stone Age', 'era up is reported once');
  assert.strictEqual(Save.applyRun(run({ time: 1 }), false).eraUp, null);
  Save.applyRun(run({ time: 1e9 }), false);
  assert.strictEqual(Save.data.lifeSec, 301 + 1800, 'one run adds at most 30 minutes');
  Save.applyRun(run({ time: -50 }), false);
  Save.applyRun(run({ time: NaN }), false);
  assert(Save.data.lifeSec >= 300, 'time never goes backwards');
  const p = Save.eraProgress();
  assert(p.frac >= 0 && p.frac <= 1 && p.era.name === 'Bronze Age' && p.next.name === 'Renaissance');

  const t = sanitize({ v: 2, lifeSec: 10, era: 4 });
  assert.strictEqual(ERAS[t.era].name, 'Industrial', 'a stored era is never lowered');
  assert.strictEqual(sanitize({ v: 2, lifeSec: 10, era: 99 }).era, ERAS.length - 1);
  console.log('eras ok');
}

{
  const old = { best: 812, coins: 2300, games: 140, totalGems: 1100, skins: ['comet', 'lime'], skin: 'lime', ghostSkins: ['crimson', 'hex'], ghostSkin: 'hex',
    muted: true, tutorialDone: true, missions: [{ t: 1, target: 6, progress: 2, reward: 65 }], missionLevel: { 1: 1 },
    daily: { day: PS.dayKey(), best: 400, tries: 3, replay: 'AQE' }, streak: { last: '2026-12-11', count: 4 }, deathsSinceAd: 2, lastAdAt: 1765000000000,
    name: 'Alex', player: '6f1c2a9e-1b2c-4d3e-8f00-112233445566', freeCoinsDay: '2026-12-12', freeCoinsUsed: 2 };
  const d = fresh(old);
  for (const k of ['best', 'coins', 'games', 'totalGems', 'skin', 'ghostSkin', 'muted', 'name', 'player']) assert.deepStrictEqual(d[k], old[k], `${k} survives migration`);
  for (const k of ['deathsSinceAd', 'lastAdAt', 'freeCoinsDay', 'freeCoinsUsed']) assert(!(k in d), `old ad counter ${k} is dropped`);
  assert.deepStrictEqual(d.skins, old.skins); assert.deepStrictEqual(d.streak, old.streak); assert.strictEqual(d.daily.best, 400);
  assert.strictEqual(d.missions[0].progress, 2);
  assert.strictEqual(d.lifeSec, 1100 * 3 + 140 * 2, 'veterans are seeded from gems and games');
  assert.strictEqual(Save.era().name, 'Renaissance');
  assert.strictEqual(d.v, 2);
  const again = fresh(mem.get(KEY));
  assert.strictEqual(again.lifeSec, d.lifeSec, 'seeding happens once');
  assert.strictEqual(fresh({ games: 3, totalGems: 10 }).era, 0, 'new-ish players start at Fossil');

  const junk = [
    'not json', '[]', 'null', '42', '"x"', '{"__proto__":{"polluted":1},"coins":5}',
    { coins: 'lots', best: -5, skins: null, skin: 'void', ghostSkins: 'x', daily: [], streak: 7, missions: [{}, null, { t: 999 }], missionLevel: [], deaths: { a: 1, 3: 'x', 4: [1e20, 'y'], '-2': [3, 3] }, form: { normal: [[1, 2, 3], 'x', [NaN, 1], [5, 1]], daily: {} }, seen: { race: 'yes', evil: true }, era: 'x', lifeSec: {} },
    { v: 2, lifeSec: -100, era: -3, coins: Infinity, games: 1e30 },
  ];
  for (const j of junk) {
    const x = fresh(j);
    assert(Number.isFinite(x.coins) && x.coins >= 0 && Array.isArray(x.skins) && x.skins.includes('comet') && x.missions.length === 3, 'junk save loads safely: ' + JSON.stringify(j).slice(0, 40));
    assert(x.era >= 0 && x.era < ERAS.length && Number.isFinite(x.lifeSec));
    Save.applyRun(run({ killers: [2] }), false);
    assert.strictEqual(({}).polluted, undefined);
  }
  const x = fresh(junk[6]);
  assert.deepStrictEqual(x.form.normal, [[5, 1]]);
  assert.deepStrictEqual(Object.keys(x.deaths), ['4']);
  assert.deepStrictEqual(x.seen, {});
  assert.strictEqual(x.skin, 'comet', 'unowned skins are not equipped');
  console.log('save migration and sanitizing ok');
}

function botReplay(seed, maxSec, name) {
  const s = new Sim(seed), rec = new Replay.Recorder();
  while (s.alive && s.time < (maxSec || 300)) { const t = s.botTurn(); rec.push(t); s.update(t); s.drainEvents(); }
  return Replay.encode({ daily: false, seed, dailyNumber: 0, skin: 'comet', ghost: 'crimson', name: name || 'Friend', score: s.score }, rec);
}
const pause = () => Promise.resolve();

(async () => {
  const friendCode = botReplay(197, 300, 'Alex');
  const friend = Replay.decode(friendCode);
  const tr = await Replay.track(friend, pause);
  const solo = Replay.verify(friend);
  assert(solo.ok && tr.end === solo.sim.step && tr.score === friend.score, 'track ends where the friend died');
  assert(tr.hx instanceof Float32Array && tr.hx.length === tr.end + 1);
  const sync = Replay.trackSync(friend);
  assert(sync.scores.length === tr.end + 1 && sync.scores[tr.end] === tr.score && sync.scores[0] === 0, 'best-run track records score at every step');
  for (let k = 1; k <= tr.end; k++) assert(sync.scores[k] >= sync.scores[k - 1]);

  {
    const p = new Replay.Player(friend, tr);
    let death = null;
    while (p.sim.alive && p.step()) for (const e of p.sim.drainEvents()) if (e.type === 'death') death = e;
    assert(death && death.haunt && death.ghost === 0 && p.sim.step === C.GRACE, 'copying the friend exactly kills you when their ghost turns deadly');
  }

  {
    let out = null;
    for (let seed = 1; seed < 400 && !out; seed++) {
      const fc = botReplay(seed, 300, 'Short'), fr = Replay.decode(fc);
      const ftr = await Replay.track(fr, pause);
      if (ftr.end < C.GRACE + 240) continue;
      const s = new Sim(seed); s.haunt = ftr;
      const rec = new Replay.Recorder();
      const evs = [];
      while (s.alive && s.time < 400) { const t = s.botTurn(); rec.push(t); s.update(t); for (const e of s.drainEvents()) evs.push(e); }
      const ended = evs.find((e) => e.type === 'hauntEnd');
      if (!ended || s.step <= ftr.end) continue;
      out = { fc, fr, ftr, s, rec, ended };
    }
    assert(out, 'found a haunt run that outlived the friend');
    const { fc, fr, ftr, s, rec, ended } = out;
    assert.strictEqual(ended.step, ftr.end, 'haunt end fires on the friend\'s last step');
    const code = Replay.encode({ daily: false, haunt: true, seed: s.seed, dailyNumber: 0, skin: 'comet', ghost: 'crimson', name: 'Me', score: s.score }, rec);
    const mine = Replay.decode(code);
    assert(mine.haunt && !mine.daily, 'haunt replays are flagged and never daily');
    assert.strictEqual(require('buffer').Buffer.from(code.replace(/-/g, '+').replace(/_/g, '/'), 'base64')[1] & 1, 0, 'server sees a non-daily replay');
    assert(Replay.verify(mine, ftr).ok, 'haunt replay verifies with the friend track');
    assert(!Replay.verify(mine).ok, 'haunt replay never verifies on its own');
    assert(!(await Replay.verifyAsync(mine, pause)).ok, 'leaderboard verification rejects haunt replays');
    const link = Replay.encodeHaunt(fc, code);
    const back = Replay.decodeHaunt(link);
    assert(back.friend.seed === back.mine.seed && back.code === code && back.friendCode === fc);
    assert.throws(() => Replay.decodeHaunt(code + '.' + code), 'friend may not itself be a haunt run');
    assert.throws(() => Replay.decodeHaunt(fc + '.' + fc), 'second half must be a haunt run');
    assert.throws(() => Replay.decodeHaunt(botReplay(fr.seed + 1, 5) + '.' + code), 'seeds must match');
    assert.throws(() => Replay.decodeHaunt(fc + '.' + code + '.' + code));
    assert.throws(() => Replay.decodeHaunt('A'.repeat(Replay.MAX_CODE * 2 + 2)));
    await assert.rejects(Replay.track(mine, pause), 'cannot haunt a haunt run');
    console.log(`haunt ok (friend ${ftr.time.toFixed(1)}s, you ${s.time.toFixed(1)}s, ${link.length} char link)`);
  }

  {
    const big = Replay.decode(botReplay(197, 300));
    await assert.rejects(Replay.track(big, pause, { maxSteps: 100 }), /too long/);
    await assert.rejects(Replay.track(big, pause, { maxMs: -1 }), /too heavy/);
    const rec = new Replay.Recorder();
    for (let i = 0; i < 2000; i++) rec.push(0);
    const alive = Replay.decode(Replay.encode({ daily: false, seed: 1, dailyNumber: 0, skin: '', ghost: '', name: '', score: 0 }, (() => { const r = new Replay.Recorder(); r.push(1); return r; })()));
    await assert.rejects(Replay.track(alive, pause), /unfinished/, 'a run that never ends cannot be haunted');
    const evil = Replay.decode(Replay.encode({ daily: false, seed: 1, dailyNumber: 0, skin: '', ghost: '', name: '<img src=x onerror=alert(1)>', score: 0 }, rec));
    assert.strictEqual(/^[A-Za-z0-9 _.-]{2,14}$/.test(evil.name), false, 'hostile names are decoded as data and rejected by the name rule');
    console.log('haunt budget ok');
  }

  {
    const s1 = new Sim(42), s2 = new Sim(42);
    s2.haunt = { hx: new Float32Array(1), hy: new Float32Array(1), end: 0 };
    for (let i = 0; i < 3000 && s1.alive; i++) { const t = s1.botTurn(); s1.update(t); s2.update(t); }
    assert.deepStrictEqual([s1.score, s1.step, s1.alive, s1.x, s1.y], [s2.score, s2.step, s2.alive, s2.x, s2.y], 'a finished friend run changes nothing');
    console.log('haunt end is inert ok');
  }

  {
    const d = fresh({ seen: { stasis: true, haste: 'yes', echo: true, junk: true, race: true } });
    assert(d.seen.stasis === true && d.seen.echo === true && !d.seen.haste && !('junk' in d.seen) && d.seen.race, 'seen flags sanitized');
    const skimT = St.MISSIONS.findIndex((m) => m.stat === 'skims'), freezeT = St.MISSIONS.findIndex((m) => m.stat === 'freezes');
    assert(skimT > 8 && freezeT > 8, 'new missions are appended so stored indexes keep their meaning');
    d.missions = [{ t: skimT, target: 2, progress: 0, reward: 40 }, { t: freezeT, target: 3, progress: 1, reward: 40 }, { t: 7, target: 99, progress: 0, reward: 40 }];
    let res = Save.applyRun(run({ skims: 1, freezes: 1 }), false, '');
    assert(!res.completed.length && Save.data.missions[0].progress === 1 && Save.data.missions[1].progress === 2, 'skims are per run, freezes add up');
    res = Save.applyRun(run({ skims: 2, freezes: 1 }), false, '');
    assert.strictEqual(res.completed.length, 2, 'both new missions complete');
    assert(Save.applyRun(run({}), false, '') && Save.data.missions.every((m) => m.progress >= 0), 'old run objects without the new stats still work');
    assert.strictEqual(St.MISSIONS[skimT].text(1), 'Skim past a trap without touching it');
    assert.strictEqual(St.MISSIONS[skimT].text(3), 'Skim past 3 traps in one run');
    const ids = St.ITEMS.map((i) => i.id).join();
    assert.strictEqual(ids, 'gem,rewind,phase,stasis,hunt,warp,spare,shard,fork,gate,haste,echo,volt,blackout');
    assert(St.ITEMS.every((i) => /^#[0-9a-f]{6}$/.test(i.color) && i.text.length <= 28 && !/\u2014/.test(i.text)), 'item copy is short and has no em dashes');
    assert(St.ITEMS.every((i) => !i.fresh || /^(after \d+ gems|in chapter \d+)$/.test(i.from)), 'undiscovered items say when they can appear');
    const sql = require('fs').readFileSync(require('path').join(__dirname, '../supabase/schema.sql'), 'utf8');
    assert(sql.includes(`when p_day >= date '${PS.RULES5_DAY}' then 5 when p_day >= date '${PS.RULES4_DAY}' then 4 when p_day >= date '${PS.RULES3_DAY}' then 3 when p_day >= date '${PS.RULES2_DAY}' then 2`), 'server and client switch rules on the same days');
    const parsed = (sql.match(/get_byte\(b, 0\) not in \(([\d, ]+)\)/) || [])[1];
    assert(parsed === Array.from({ length: PS.RULES }, (_, i) => i + 1).join(', '), 'the server parses replays of every rules version: ' + parsed);
    console.log('items, seen flags and new missions ok');
  }

  {
    const d = fresh({ hall: [{ score: 50, gems: 2, time: 9, at: 1, code: 'AAAA' }, { score: 'x', code: 'AAAA' }, { score: 70, code: '<script>' }, { score: 90, code: 'A'.repeat(30000) }],
      log: { gate: true, nope: true, gold: 'yes' }, rifts: ['echo', 'solar', 'fake'], rift: 'fake', daily: { day: St.today(), par: [300, 200, 100], medal: 9 } });
    assert(d.hall.length === 1 && d.hall[0].score === 50 && d.hall[0].chapter === 1, 'hall keeps only clean entries');
    assert.deepStrictEqual(Object.keys(d.log), ['gate'], 'logbook keeps known, true entries');
    assert(d.rifts.join() === 'echo,solar' && d.rift === 'echo', 'rifts sanitized');
    assert(d.daily.par.length === 0 && d.daily.medal === 3, 'bad medal targets dropped, medal clamped');

    fresh();
    for (let i = 1; i <= 7; i++) Save.applyRun(run({ score: i * 100, replay: 'R' + i, chapter: i % 3 + 1 }), false, '');
    assert.deepStrictEqual(Save.data.hall.map((h) => h.score), [700, 600, 500, 400, 300], 'hall keeps the five best runs');
    let r = Save.applyRun(run({ score: 450, replay: 'R8' }), false, '');
    assert.strictEqual(r.hallRank, 4, 'a new entry reports its place');
    r = Save.applyRun(run({ score: 10, replay: 'R9' }), false, '');
    assert.strictEqual(r.hallRank, 0, 'weak runs do not enter');
    r = Save.applyRun(run({ score: 5000, replay: 'H' }), false, '', { haunt: true });
    assert(r.hallRank === 0 && Save.data.hall[0].score === 700, 'haunt runs never enter the hall');

    fresh();
    const coins = Save.data.coins;
    r = Save.applyRun(run({ score: 1200, chapter: 2, shards: 9, replay: 'X' }), false, '');
    const names = r.logged.map((e) => e.name).sort();
    assert.deepStrictEqual(names, ['Four digits', 'Gatecrasher', 'Scavenger'], 'logbook entries earned: ' + names);
    const paid = r.logged.reduce((a, e) => a + e.reward, 0);
    assert.strictEqual(Save.data.coins, coins + r.coins + paid + r.completed.reduce((a, m) => a + m.reward, 0), 'logbook pays coins');
    r = Save.applyRun(run({ score: 1200, chapter: 2, shards: 9, replay: 'Y' }), false, '');
    assert.strictEqual(r.logged.length, 0, 'each entry pays once');
    assert(St.LOG.every((e) => e.text.length <= 32 && !/\u2014/.test(e.text + e.name)), 'logbook copy is short');
    r = Save.applyRun(run({ wraps: 0, spares: 0, replay: 'Z' }), false, '');
    assert(!r.logged.length, 'no wall hop, no spare, no entry');
    r = Save.applyRun(run({ wraps: 2, spares: 1, replay: 'Z2' }), false, '');
    assert.deepStrictEqual(r.logged.map((e) => e.name).sort(), ['Spare self', 'Wormhole'], 'rules 4 feats are logged');
    assert(Save.applyRun(run({ replay: 'Z3' }), false, '').logged.length === 0, 'old run objects without the new stats still work');

    fresh();
    const day = St.today();
    Save.data.daily.par = [100, 300, 600];
    r = Save.applyRun(run({ score: 350, replay: 'D' }), true, day);
    assert(r.medal === 2 && r.medalUp && Save.data.daily.medal === 2, 'silver for beating the silver target');
    r = Save.applyRun(run({ score: 120, replay: 'E' }), true, day);
    assert(r.medal === 1 && !r.medalUp && Save.data.daily.medal === 2, 'the best medal of the day sticks');
    r = Save.applyRun(run({ score: 700, replay: 'F' }), true, day);
    assert(r.medal === 3 && r.logged.some((e) => e.name === 'Gold standard'), 'gold earns its logbook entry');
    assert.deepStrictEqual(Save.data.dailyMedals, [0, 0, 1], 'a day counts once, as its best medal');
    Save.data.daily.day = '2026-01-01';
    Save.rollDaily(day);
    assert(Save.data.daily.medal === 0 && Save.data.dailyMedals.join() === '0,0,1', 'the count outlives the day');
    Save.data.daily.par = [100, 300, 600];
    Save.applyRun(run({ score: 120, replay: 'G' }), true, day);
    assert.deepStrictEqual(Save.data.dailyMedals, [1, 0, 1], 'the next day adds its own medal');
    Save.applyRun(run({ score: 9999, replay: 'G2' }), false, '');
    assert.deepStrictEqual(Save.data.dailyMedals, [1, 0, 1], 'normal runs never win daily medals');
    assert.strictEqual(St.medalFor(50, []), 0, 'no targets, no medal');

    fresh();
    Save.applyRun(run({ score: 700, replay: 'L' }), true, day);
    Save.applyRun(run({ score: 90, replay: 'L2' }), true, day);
    assert(Save.data.daily.medal === 0 && !Save.data.log.gold, 'no medal before the targets are known');
    const before = Save.data.coins;
    let late = Save.judgeDaily(day, [100, 300, 600]);
    assert(late.medalUp && Save.data.daily.medal === 3 && Save.data.dailyMedals.join() === '0,0,1', 'late targets judge the best run of the day');
    assert(late.logged.length === 1 && Save.data.log.gold && Save.data.coins === before + 200, 'a late gold still pays its logbook entry');
    late = Save.judgeDaily(day, [100, 300, 600]);
    assert(!late.medalUp && !late.logged.length && Save.data.coins === before + 200 && Save.data.dailyMedals.join() === '0,0,1', 'judging again pays nothing');

    const kept = (raw) => fresh(raw).dailyMedals.join();
    assert.strictEqual(kept({ daily: { day, medal: 2 } }), '0,1,0', 'an old save keeps the medal it already has today');
    assert.strictEqual(kept({ log: { gold: true }, daily: { day, medal: 1 } }), '1,0,1', 'an old save with the gold feat had at least one gold');
    assert.strictEqual(kept({ log: { gold: true }, daily: { day, medal: 3 } }), '0,0,1', 'and it is not counted twice');
    assert.strictEqual(kept({ dailyMedals: [4, 'x', -2], log: { gold: true } }), '4,0,0', 'bad counts are dropped');
    assert.strictEqual(kept({ dailyMedals: 'lots' }), '0,0,0', 'a broken list starts over');
    const chapT = St.MISSIONS.findIndex((m) => m.stat === 'chapter'), shardT = St.MISSIONS.findIndex((m) => m.stat === 'shards');
    assert(chapT > 10 && shardT > 10, 'new missions appended');
    console.log('hall, logbook, medals and rifts ok');

    fresh();
    assert(Save.data.music === true && Save.data.track === 'auto' && Save.data.riftShape === 'ring', 'music on, matching the era, plain ring');
    assert.strictEqual(St.sanitize({ v: 2, coins: 5 }).music, true, 'older saves start with music on');
    assert.strictEqual(St.sanitize({ v: 2, music: false }).music, false, 'music off is kept');
    assert.strictEqual(Save.track().id, 'orbital', 'first era plays the first song');
    const odd = St.sanitize({ v: 2, tracks: ['prowler', 'portal', 'nope', 7, 'prowler', '__proto__'], track: 'portal', riftShape: 'sigil', era: 0 });
    assert.deepStrictEqual([odd.tracks, odd.track, odd.riftShape], [['prowler'], 'auto', 'ring'], 'a tampered save cannot use locked songs or shapes');
    const good = St.sanitize({ v: 2, tracks: ['spacelife'], track: 'spacelife', log: { gate: true }, riftShape: 'swirl' });
    assert.deepStrictEqual([good.track, good.riftShape], ['spacelife', 'swirl'], 'earned songs and shapes are kept');
    for (const bad of [{ tracks: 'x' }, { tracks: {} }, { track: {} }, { track: null, riftShape: [] }]) assert.strictEqual(St.sanitize(Object.assign({ v: 2 }, bad)).track, 'auto');
    assert.strictEqual(St.sanitize({ v: 2, ship: 'dart' }).ship, 'orb', 'a tampered save cannot fly a locked ship');
    assert.strictEqual(St.sanitize({ v: 2, ship: 'dart', log: { x10: true } }).ship, 'dart', 'feats earned before ships existed count');
    for (const bad of [7, {}, null, '__proto__']) assert.strictEqual(St.sanitize({ v: 2, ship: bad }).ship, 'orb');
    r = Save.applyRun(run({ bestChain: 9, skims: 5, time: 121, replay: 'SH' }), false, '');
    assert.deepStrictEqual(r.ships.map((x) => x.id), ['dart', 'manta', 'needle'], 'feats unlock ships');
    assert(Save.applyRun(run({ bestChain: 9, skims: 5, time: 121, replay: 'SH2' }), false, '').ships.length === 0, 'ships are announced once');
    fresh();
    r = Save.applyRun(run({ chapter: 5, replay: 'S' }), false, '');
    assert.deepStrictEqual(r.shapes.map((x) => x.id), ['swirl', 'sigil'], 'chapters unlock rift shapes');
    assert.strictEqual(Save.applyRun(run({ chapter: 5, replay: 'S2' }), false, '').shapes.length, 0, 'announced once');
    Save.data.lifeSec = 890; Save.data.era = 1;
    r = Save.applyRun(run({ time: 30, replay: 'S3' }), false, '');
    assert.deepStrictEqual(r.songs.map((x) => x.id), ['synthwave'], 'Bronze Age brings a new song');
    assert.strictEqual(Save.track().id, 'synthwave', 'and auto switches to it');
    assert(St.TRACKS.every((t) => [t.price > 0, t.era >= 0, !!t.won].filter(Boolean).length === 1 && fs.existsSync(path.join(__dirname, '..', t.file))), 'every song is either earned or bought, and exists');
    assert(St.SHAPES.concat(St.SHIPS).slice(1).every((x) => !x.file || ((x.finds ? x.finds <= St.DRIFT_FINDS.flat().length : x.won ? STAGES.some((e) => e.id === x.won[0] && e.boss) : x.era ? x.era < St.ERAS.length : St.LOG.some((e) => e.id === x.log)) && fs.existsSync(path.join(__dirname, '..', x.file)))), 'every shape has a feat and a sprite');
    console.log('songs, ships and rift shapes ok');
  }

  console.log('FEATURE TESTS PASSED');
})().catch((e) => { console.error(e); process.exitCode = 1; });
