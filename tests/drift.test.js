const assert = require('assert');
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { Drift, D, DRIFT_NEW, lineY } = require('../src/drift.js');
const { Pilot } = require('../tools/drift-pilot.js');
const { fly, passable, fingerprint } = require('../tools/drift.js');
const { Save, sanitize, MISSIONS, LOG, SKINS, DRIFT_ITEMS, DRIFT_SONG, ERAS } = require('../src/storage.js');
const KEY = 'pastself.v1', EXPECTED = 'feb51b06-fb8917a-e69ba184-9abfac73';
const fresh = (raw) => { mem.clear(); if (raw !== undefined) mem.set(KEY, typeof raw === 'string' ? raw : JSON.stringify(raw)); return Save.load(); };
const flight = (o) => Object.assign({ far: 1200, era: 1, sec: 60, coins: 40, ride: 3, rings: 1, allies: 0, steady: 0 }, o);
const run = (s, seconds, u) => { for (let i = 0; i < seconds * D.HZ && s.alive; i++) s.update(typeof u === 'function' ? u(s) : u || 0); return s; };

{
  const fp = fingerprint(300);
  assert.strictEqual(fp, EXPECTED, `drift fingerprint ${fp} must equal ${EXPECTED}`);
  assert.strictEqual(fingerprint(300), fp);
  console.log('drift fingerprint ok (' + fp + ')');
}

{
  const s = new Drift(1);
  run(s, 1, -1);
  const up = s.y;
  assert(up < D.H / 2 - 200 && s.vy < -300, 'climbs');
  run(s, 1, 0);
  assert(Math.abs(s.vy) < 2, 'levels out when released');
  run(s, 9, -1);
  assert.strictEqual(s.y, D.EDGE, 'the edge stops you and does not hurt');
  assert.strictEqual(s.stats.hits, 0);
  const calm = new Drift(1);
  while (calm.n === 1) { calm.update(0); assert(calm.lights === 3 && calm.alive); }
  assert(calm.time > 38 && calm.time < 50, 'the first stretch is calm: ' + calm.time);
  console.log('steering and calm start ok');
}

{
  const s = new Drift(3, { free: true }), y = [], pilot = new Pilot('good', 3);
  while (s.n === 1) { s.update(pilot.turn(s)); y.push([s.x, s.y]); }
  const line = s.lineOf(1);
  for (const [x, v] of y.filter((_, i) => i % 40 === 0)) assert(Math.abs(lineY(line, x) - v) < 4, 'the line is the path you flew');
  assert.strictEqual(line.gems.length, s.stats.gems, 'every gem is remembered');
  const ids = new Set();
  while (s.n === 2) { s.update(0); for (const g of s.ghosts) { if (g.line === line) ids.add(g.id); assert(Math.abs(g.y - lineY(g.line, g.x - g.x0)) < 1e-6, 'past selves stay on the line'); } }
  const met = ids.size;
  assert(met > 0 && met <= line.gems.length, 'and at most one comes back per gem');
  console.log(`your line comes back ok (${line.gems.length} gems, ${met} past selves)`);
}

{
  const s = new Drift(7, { from: 5 }), pilot = new Pilot('casual', 7);
  while (!s.undo && s.alive) s.update(pilot.turn(s));
  const x = s.x, clock = s.clock, lights = s.lights;
  assert(s.scar && s.scar.x === x);
  while (s.undo) s.update(0);
  assert(s.x < x - 150 && clock - s.clock >= 100, 'time really went back');
  assert.strictEqual(s.lights, lights, 'one hit costs one light');
  assert(s.step < s.safeUntil, 'and gives a moment to breathe');
  const last = new Drift(7, { from: 5 });
  last.lights = 0;
  while (last.alive) last.update(0);
  assert(last.killer && !last.undo, 'no lights left ends it');
  let false0 = 0, hits = 0;
  for (let i = 0; i < 8; i++) {
    const f = new Drift(i * 77 + 1, { from: 6 }), hand = new Pilot('casual', i), hurt = new Map();
    while (f.alive && f.time < 240) {
      f.update(hand.turn(f));
      for (const e of f.events) if (e.type === 'hit' && e.at && (e.kind === 'ghost' || e.kind === 'mirror') && !e.at.grazed) { hurt.set(e.at, false); hits++; }
      for (const g of hurt.keys()) { if (Math.hypot(g.x - f.x, g.y - f.y) < D.GRAZE + D.TAIL && !f.undo) hurt.set(g, true); if (g.grazed) { if (!hurt.get(g)) false0++; hurt.delete(g); } }
      f.events.length = 0;
    }
  }
  assert(hits > 10 && false0 === 0, `a crash is not a close call (${false0} of ${hits})`);
  console.log('rewind ok');
}

{
  const s = new Drift(11, { from: 3, free: true });
  run(s, 2, 0);
  s.warpUntil = s.clock + 600;
  const before = s.stats.wraps;
  while (s.stats.wraps === before) s.update(-1);
  assert(s.y > D.H - D.EDGE - 20, 'warp comes out on the other side');
  run(s, 1, 0);
  const at = s.x - s.line.x0;
  for (let k = 5; k < at; k += 1) { const jump = Math.abs(lineY(s.line, k) - lineY(s.line, k - 1)); assert(jump < 5 || jump > D.JUMP, 'the line hops, it is never drawn across the sky'); }
  const w = new Drift(12, { from: 6 });
  w.walls.push({ x: w.x + 60, y: 200, gap: 60, top: 0, bottom: D.H });
  w.y = 900; w.warpUntil = w.clock + 600;
  run(w, 0.8, 0);
  assert.strictEqual(w.stats.hits, 0, 'warp flies through walls too');
  const f = new Drift(13, { from: 6 });
  const a = { x: f.x + 60, y: f.y, type: 'gem', taken: false }, b = { x: f.x + 60, y: f.y + 210, type: 'gem', taken: false };
  a.twin = b; b.twin = a; f.gems.push(a, b);
  run(f, 0.6, 0);
  assert(a.taken && b.taken && f.stats.gems === 1, 'a fork is one gem');
  f.gems.push({ x: f.x + 40, y: f.y, type: 'spare', taken: false });
  run(f, 0.5, 0);
  assert(f.maxLights === 4 && f.lights === 4, 'a spare is a fourth light');
  const e = new Drift(14, { from: 8, free: true });
  run(e, 6, 0);
  const n = e.ghosts.filter((g) => !g.gone).length;
  e.spring({ type: 'echo', x: e.x, y: e.y });
  assert.strictEqual(e.ghosts.filter((g) => !g.gone).length, n + 2, 'an echo adds two');
  e.spring({ type: 'blackout', x: e.x, y: e.y });
  assert(e.dark);
  console.log('warp, fork, spare, echo and dark ok');
}

{
  const idle = new Drift(2);
  run(idle, 400, 0);
  assert(!idle.alive && idle.time < 240, 'an idle ship does not last');
  assert.strictEqual(idle.coins, 0, 'and earns nothing');
  assert.strictEqual(idle.liveSec, 0, 'not even time');
  const held = new Drift(2);
  run(held, 30, 1);
  const busy = new Drift(2);
  const hand = new Pilot('good', 2);
  run(busy, 30, (s) => hand.turn(s));
  assert(busy.liveSec > 29 && busy.coins > 0, 'steering pays');
  const list = Array.from({ length: 14 }, (_, i) => fly(i, 'casual', 30)), mins = list.map((r) => r.time / 60).sort((a, b) => a - b);
  assert(mins[7] > 3.5 && mins[7] < 9, 'casual median flight ' + mins[7].toFixed(1));
  const pay = list.reduce((a, r) => a + r.coins, 0) / list.reduce((a, r) => a + r.time / 60, 0);
  assert(pay < 130, 'pays less than normal play: ' + pay.toFixed(0));
  assert(list.every((r) => r.stats.hits <= 80));
  console.log(`balance ok (casual median ${mins[7].toFixed(1)} min, ${pay.toFixed(0)} coins a minute)`);
}

{
  for (const seed of [9, 2654435770]) {
    const r = passable(seed, seed % 2 ? 'good' : 'casual', 7);
    assert.strictEqual(r.deadEnds, 0, 'there is always a way through');
    assert(r.narrowest > 0.25 && r.trapped < 0.02, JSON.stringify(r));
  }
  const long = new Drift(5, { free: true }), pilot = new Pilot({ look: 1, lag: 0, every: 12, slip: 0, mind: 6, greed: 1 }, 5);
  let most = 0;
  while (long.time < 1500) {
    long.update(pilot.turn(long)); long.events.length = 0;
    if (long.step % 2400 === 0) most = Math.max(most, long.gems.length + long.shards.length + long.ghosts.length + long.clocks.length + long.walls.length + long.ambers.length + long.gates.length + long.traps.length + long.plan.length);
  }
  assert(most < 160 && long.lines.length <= 4, 'memory stays flat: ' + most);
  console.log(`always passable and flat ok (up to ${most} objects, stretch ${long.n})`);
}

{
  const s = new Drift(31, { free: true }), pilot = new Pilot('good', 9), xs = [];
  while (s.n < 9) { s.update(pilot.turn(s)); s.events.length = 0; for (const g of s.gems) if (g.type === 'gem' && !g.logged) { g.logged = true; xs.push(g); } }
  const plain = xs.filter((g) => !g.twin).sort((a, b) => a.x - b.x);
  let stacked = 0;
  for (let i = 1; i < plain.length; i++) if (plain[i].x - plain[i - 1].x < 20 && Math.abs(plain[i].y - plain[i - 1].y) > 150) stacked++;
  assert(plain.length > 80 && stacked / plain.length < 0.06, `gems form trails, not columns (${stacked} of ${plain.length} stacked)`);
  const first = plain[0];
  assert(first.x < 1300 && Math.abs(first.y - D.H / 2) < 300, 'the first trail starts in front of you');
  for (const w of s.walls) for (const g of s.gems) assert(!(Math.abs(g.x - w.x) < 20 && Math.abs(g.y - w.y) > w.gap && g.y > w.top && g.y < w.bottom), 'no gem sits inside a wall');
  console.log(`gem trails ok (${plain.length} gems)`);
}

{
  const seen = new Set();
  const s = new Drift(21, { free: true }), pilot = new Pilot('good', 3);
  while (s.n < 16) {
    s.update(pilot.turn(s)); s.events.length = 0;
    const note = (list, id) => { for (const q of list) { const k = id || q.type; seen.add(k); if (DRIFT_NEW[s.n + 1] !== k && Object.values(DRIFT_NEW).includes(k)) assert(+Object.keys(DRIFT_NEW).find((n) => DRIFT_NEW[n] === k) <= s.n + 1, `${k} came early, in stretch ${s.n}`); } };
    note(s.clocks, 'clock'); note(s.ambers, 'amber'); note(s.walls, 'wall'); note(s.mirrors, 'mirror'); note(s.traps); note(s.gems);
    if (s.shadow) seen.add('shadow');
  }
  for (const k of Object.values(DRIFT_NEW)) assert(seen.has(k), k + ' never appeared');
  assert(DRIFT_ITEMS.every((it) => it.name && it.color && it.text.length <= 36 && it.kind), 'every item can be shown in the guide');
  assert.strictEqual(DRIFT_ITEMS.length, 20);
  assert(Math.abs(DRIFT_SONG.len / DRIFT_SONG.beat - 96) < 1e-9, 'the song loops on a bar');
  console.log('new things arrive in order ok');
}

{
  const old = fresh({ v: 2, best: 500, coins: 100, games: 9, lifeSec: 200 });
  assert.deepStrictEqual(old.drift, { best: 0, flights: 0, era: 0, seen: {} }, 'old saves load');
  assert(old.radar === true && old.driftHold === false && old.best === 500);
  assert(old.missions.every((m) => !MISSIONS[m.t].stat.startsWith('fly')), 'no drift missions before the first flight');
  const bad = sanitize({ v: 2, drift: { best: 'x', flights: -4, era: 99, seen: { clock: 1, wall: true, evil: true } }, radar: 'no', skins: ['after'], skin: 'after' });
  assert.deepStrictEqual(bad.drift, { best: 0, flights: 0, era: 7, seen: { clock: 1 } });
  assert.deepStrictEqual(sanitize({ v: 2, drift: { seen: { line: 9, gem: 2, steer: -1, nope: 2 } } }).drift.seen, { line: 2, gem: 2 }, 'lessons learnt are counted to two');
  assert(bad.radar === true && !bad.skins.includes('after') && bad.skin === 'comet', 'a trail cannot be claimed');
  for (const junk of [null, 5, 'x', [], [1]]) assert.deepStrictEqual(sanitize({ drift: junk }).drift, { best: 0, flights: 0, era: 0, seen: {} });

  const before = JSON.parse(JSON.stringify(Save.data));
  let r = Save.applyDrift(flight());
  const d = Save.data;
  assert(r.best && r.was === 0 && d.drift.best === 1200 && d.drift.flights === 1 && d.drift.era === 1);
  assert.strictEqual(d.lifeSec, 260); assert.strictEqual(d.coins, 140 + r.completed.reduce((a, m) => a + m.reward, 0));
  for (const k of ['best', 'games', 'hall', 'form', 'daily', 'deaths', 'stages', 'dailyMedals', 'totalGems']) assert.deepStrictEqual(d[k], before[k], k + ' is untouched');
  assert.deepStrictEqual(d.missions.map((m) => [m.t, m.age]), before.missions.map((m) => [m.t, m.age]), 'normal missions do not go stale while drifting');
  r = Save.applyDrift(flight({ far: 800, sec: 99999 }));
  assert(!r.best && d.drift.best === 1200, 'a shorter flight is no best');
  assert.strictEqual(d.lifeSec, 260 + 1800, 'one flight gives at most half an hour');
  assert.strictEqual(r.eraUp.name, 'Bronze Age'); assert(r.ships.some((s) => s.name === 'Flint'), 'and its gifts');
  r = Save.applyDrift(flight({ allies: 6, steady: 3, era: 7 }));
  assert.deepStrictEqual(r.logged.map((e) => e.name), ['Old friends', 'Steady hand', 'The long way']);
  assert.deepStrictEqual(r.skins.map((s) => s.name), ['Afterline'], 'the trail only drift can give');
  assert(sanitize(JSON.parse(mem.get(KEY))).skins.includes('after'), 'and it stays');
  assert.strictEqual(Save.applyDrift(flight({ allies: 6, steady: 3, era: 7 })).logged.length, 0, 'once');
  assert.deepStrictEqual(LOG.length, 17); assert.strictEqual(SKINS.find((s) => s.id === 'after').price, undefined);
  console.log('drift save and rewards ok');
}

{
  fresh({ v: 2, drift: { best: 10, flights: 2, era: 1 } });
  const at = Object.fromEntries(MISSIONS.map((m, i) => [m.stat, i])), fresh3 = () => ['flyEra', 'flyRide', 'flyFar'].map((k) => ({ t: at[k], target: k === 'flyFar' ? 5000 : k === 'flyRide' ? 5 : 2, progress: 0, reward: 40, age: 0 }));
  Save.data.missions = fresh3();
  assert.strictEqual(Save.missionText(Save.data.missions[0]), 'Drift to the Bronze Age');
  assert.strictEqual(MISSIONS[at.flyEra].text(3), 'Drift to the Renaissance era');
  assert.strictEqual(MISSIONS[at.flyFar].text(5000), 'Drift 5,000 in total');
  const coins = Save.data.coins, r = Save.applyDrift(flight({ far: 3000, era: 2, ride: 4 }));
  assert.deepStrictEqual(r.completed.map((m) => m.text), ['Drift to the Bronze Age']);
  assert.strictEqual(Save.data.coins, coins + 40 + 40);
  assert(Save.data.missions.some((m) => m.t === at.flyFar && m.progress === 3000), 'distance adds up');
  const kept = JSON.stringify(Save.data.missions.filter((m) => MISSIONS[m.t].stat.startsWith('fly')));
  const normal = () => Save.applyRun({ score: 10, gems: 1, time: 5, killers: [], replay: '' }, false), flying = () => Save.data.missions.filter((m) => MISSIONS[m.t].stat.startsWith('fly'));
  normal();
  assert.deepStrictEqual(flying().map((m) => [m.t, m.progress]), JSON.parse(kept).map((m) => [m.t, m.progress]), 'normal runs keep drift progress');
  const total = flying().find((m) => m.t === at.flyFar);
  for (let i = 0; i < 20; i++) normal();
  assert(!Save.data.missions.includes(total), 'but a drift mission goes stale if you stop drifting');
  for (const m of MISSIONS.keys()) for (const target of [0, 8, 99, 1e9, -5, 'x']) {
    fresh({ v: 2, drift: { flights: 1 }, missions: [{ t: m, target, progress: 1e9, reward: 40, age: 0 }] });
    assert(Save.missionText(Save.data.missions[0]).length < 90 && Save.closest(), 'an edited mission cannot crash the menu');
  }
  for (const m of MISSIONS.filter((x) => x.stat.startsWith('fly'))) for (let lvl = 0; lvl < 40; lvl++) assert(m.text(Math.min(m.max, m.base + m.step * lvl)).length < 48);
  assert(ERAS.length === 8);
  console.log('drift missions ok');
}
console.log('DRIFT TESTS PASSED');
