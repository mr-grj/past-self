const assert = require('assert');
const mem = new Map();
globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };

const { Drift, D, DRIFT_NEW, CROSSINGS, lineY } = require('../src/drift.js');
const { Pilot } = require('../tools/drift-pilot.js');
const { fly, passable, fingerprint, QUESTS } = require('../tools/drift.js');
const { Save, sanitize, MISSIONS, LOG, SKINS, DRIFT_ITEMS, DRIFT_SONG, ERAS } = require('../src/storage.js');
const KEY = 'pastself.v1', EXPECTED = '95a5b7fc-bb8ec30f-1a6287a8-d6fbba64';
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
  assert(calm.time > 24 && calm.time < 34, 'the first stretch is calm, and short: ' + calm.time);
  const soon = new Drift(1), hand = new Pilot('casual', 1);
  while (!soon.ghosts.length) soon.update(hand.turn(soon));
  assert(soon.time < 36, 'a first flight meets its own past within 36 seconds: ' + soon.time);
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
  run(busy, 22, (s) => hand.turn(s));
  assert(busy.liveSec > 21 && busy.coins > 0, 'steering pays');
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
  const wise = passable(77, 'good', 8, { known: Object.values(DRIFT_NEW), brisk: true, era: 6, quests: QUESTS.map((q) => Object.assign({}, q, { close: true })) });
  assert(!wise.deadEnds && wise.narrowest > 0.25 && wise.trapped < 0.02, 'also when everything comes in a new order: ' + JSON.stringify(wise));
  const long = new Drift(5, { free: true }), pilot = new Pilot({ look: 1, lag: 0, every: 12, slip: 0, mind: 6, greed: 1 }, 5);
  let most = 0;
  while (long.time < 1500) {
    long.update(pilot.turn(long)); long.events.length = 0;
    if (long.step % 2400 === 0) most = Math.max(most, long.gems.length + long.shards.length + long.ghosts.length + long.clocks.length + long.walls.length + long.ambers.length + long.gates.length + long.traps.length + long.plan.length + long.frames.length);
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
  for (let i = 0; i < 24; i++) {
    const t = new Drift(i * 517 + 9, { free: true }), fly2 = new Pilot('good', i);
    while (t.n < 15) {
      t.update(fly2.turn(t)); t.events.length = 0;
      for (const [list, id] of [[t.clocks, 'clock'], [t.ambers, 'amber'], [t.walls, 'wall'], [t.mirrors, 'mirror'], [t.traps, '']]) for (const q of list) if (!q.shown) { q.shown = true; const kind = id || q.type, n = t.from[kind], x = (kind === 'mirror' ? q.from : q.x) - t.startOf(n); assert(x >= D.SLOT_FROM + 4 * D.SLOT - 10, `${kind} never comes before its calm introduction (${Math.round(x)})`); }
    }
  }
  console.log('new things arrive in order ok');
}

{
  const old = fresh({ v: 2, best: 500, coins: 100, games: 9, lifeSec: 200 });
  assert.deepStrictEqual(old.drift, { best: 0, flights: 0, era: 0, open: 0, tries: 0, seen: {}, found: {}, been: [], round: false }, 'old saves load');
  assert(old.radar === true && old.driftHold === false && old.best === 500);
  assert(old.missions.every((m) => !MISSIONS[m.t].stat.startsWith('fly')), 'no drift missions before the first flight');
  const bad = sanitize({ v: 2, drift: { best: 'x', flights: -4, era: 99, seen: { clock: 1, wall: true, evil: true } }, radar: 'no', skins: ['after'], skin: 'after' });
  assert.deepStrictEqual(bad.drift, { best: 0, flights: 0, era: 7, open: 7, tries: 0, seen: { clock: 1 }, found: {}, been: [], round: false });
  assert.deepStrictEqual(sanitize({ v: 2, drift: { seen: { line: 9, gem: 2, steer: -1, nope: 2 } } }).drift.seen, { line: 2, gem: 2 }, 'lessons learnt are counted to two');
  assert(bad.radar === true && !bad.skins.includes('after') && bad.skin === 'comet', 'a trail cannot be claimed');
  for (const junk of [null, 5, 'x', [], [1]]) assert.deepStrictEqual(sanitize({ drift: junk }).drift, { best: 0, flights: 0, era: 0, open: 0, tries: 0, seen: {}, found: {}, been: [], round: false });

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
  assert.deepStrictEqual(LOG.length, 18); assert.strictEqual(SKINS.find((s) => s.id === 'after').price, undefined);
  assert(sanitize({ v: 2, drift: { flights: 3, era: 7, round: true } }).drift.round === true, 'the mark is kept');
  for (const round of ['yes', 1, {}]) assert(sanitize({ v: 2, drift: { flights: 3, era: 7, round } }).drift.round === false, 'and cannot be faked by a broken save');
  assert(sanitize({ v: 2, drift: { flights: 0, open: 7, round: true } }).drift.round === false, 'nor without ever flying');
  assert(sanitize({ v: 2, drift: { flights: 3, era: 2, round: true } }).drift.round === false && sanitize({ v: 2 }).drift.round === false, 'nor without the last era');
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
  assert.strictEqual(MISSIONS[at.flyEra].text(6), 'Drift to the Far Future', 'drift has its own name for that era');
  console.log('drift missions ok');
}

{
  const x = (s) => s.space, reach = (era, u, stop) => { const s = new Drift(77, { era, free: true }), hand = new Pilot('good', 4); while (!s.cross) s.update(hand.turn(s)); while (s.cross && !stop(s)) s.update(u(s)); return s; };
  for (let seed = 1; seed <= 40; seed++) for (const u of [-1, 1]) {
    const s = new Drift(seed * 911, { era: 1 }), hand = new Pilot('good', seed);
    while (!s.cross && s.alive) s.update(hand.turn(s));
    if (!s.alive) continue;
    const q = x(s), hits = s.stats.hits;
    while (s.x < q.x - 520) s.update(0);
    const away = s.y < q.cy ? -1 : 1;
    while (s.cross && s.x < q.x + 200) s.update(u === 1 ? away : s.x < q.x - 250 ? 0 : away);
    assert.strictEqual(s.stats.hits, hits, `steering away always beats the pull (seed ${seed})`);
  }
  for (let era = 0; era < 8; era++) for (let seed = 1; seed <= 12; seed++) {
    const s = new Drift(seed * 131, { from: 2 * era + 2, free: true }), hand = new Pilot('good', seed); while (!s.cross) s.update(hand.turn(s));
    const q = s.cross, solid = (at, y) => (q.kind === 'hole' && Math.hypot(at - q.x, y - q.cy) < q.r + 34) || (q.kind === 'sling' && Math.hypot(at - q.x, y - s.planetY(q, at)) < q.r + 34) || (q.kind === 'worm' && at > q.x - 280) || (q.kind === 'rings' && Math.abs(y - s.gapAt(q, at)) > s.gapWide(q, at) - 30);
    for (let x = 0; x < q.len; x += 40) for (let y = D.EDGE; y < D.H - D.EDGE; y += 45) if (!solid(q.x0 + x, y)) assert(Math.abs(s.pullAt(q, q.x0 + x, y)) < D.VY * 0.4, `steering always wins in ${q.kind}`);
    for (let x = D.LINE_FROM; x < q.end; x += 20) assert(!(q.kind === 'hole' && Math.hypot(q.x0 + x - q.x, s.lane(q, x) - q.cy) < q.r), 'the line of shards goes around the hole');
    const line = s.shards.filter((h) => h.of === q); assert(line.length === q.all && line.every((h) => h.y >= 70 && h.y <= D.H - 70 && h.x < q.x0 + q.len), 'every shard hangs inside the crossing');
  }
  const near = reach(1, () => 0, (s) => s.x > x(s).x - 150), far = new Drift(77, { era: 1, free: true });
  assert(Math.abs(near.pull()) > 0 && far.pull() === 0, 'only space pushes');
  assert.strictEqual(near.pastSpeed(), (D.PAST + D.PAST_UP * Math.min(near.n, D.SPEED_STEPS)), 'and never speeds up your past');
  for (const side of [1, -1]) {
    const s = reach(5, (q) => { const p = q.planetY(x(q), x(q).x) - side * x(q).dir * 260; return Math.max(-1, Math.min(1, (p - q.y) / 40)); }, (q) => q.flung);
    assert.strictEqual(s.flung, side, side > 0 ? 'behind the planet is faster' : 'in front is slower');
    const from = s.clock; while (s.flung) s.update(0); assert(Math.abs((s.clock - from) / D.HZ - D.SLING) < 0.05, 'for eight seconds');
  }
  for (const u of [-1, 0, 1]) { const s = reach(3, () => u, (q) => q.x > x(q).x0 + D.CROSS - 300); assert(Math.abs(s.y - s.gapAt(x(s), s.x)) < s.gapWide(x(s), s.x) + 40 && s.stats.hits === 0, 'the rings carry you and never hurt'); }
  for (let era = 0; era < 7; era++) { const s = reach(era, () => 0, (q) => q.x > q.space.x0 + 200); assert(!s.gems.some((g) => g.x > s.space.x0 && g.x < s.space.x0 + D.CROSS) && !s.clocks.some((c) => c.x + c.r > s.space.x0 && c.x < s.space.x0 + D.CROSS), 'no gems or clocks in space'); assert(s.shards.some((q) => q.x > s.space.x0), 'only shards'); }
  const s = new Drift(5, { era: 1 }), hand = new Pilot('good', 5); while (!s.cross) s.update(hand.turn(s));
  s.y = x(s).cy; s.x = x(s).x - 320; s.lights = 0; s.safeUntil = 0; s.histN = 0; const hurt = s.stats.hits; while (s.cross) s.update(0);
  assert(s.alive && s.stats.hits === hurt, 'flying straight at the hole takes you around it, unhurt');
  for (let era = 0; era < 8; era++) for (const u of [-1, 0, 1]) { const f = new Drift(era * 97 + u + 5, { from: 2 * era + 2 }), pilot = new Pilot('ace', 3); f.free = true; while (!f.cross) f.update(pilot.turn(f)); f.free = false; f.ghosts.length = 0; f.shadow = null; const had = f.stats.hits, q = f.cross; while (f.cross && f.x < q.x0 + q.len - 60) f.update(u); assert.strictEqual(f.stats.hits, had, `nothing hurts in ${q.kind}, whatever you do`); }
  {
    const { table } = require('../tools/drift-cross.js');
    for (const [who, low, high] of [['casual', 0.25, 0.6], ['good', 0.55, 0.88]]) for (const r of table(40, who)) assert(r.still < 0.4 && r.swept > low && r.swept < high, `${r.kind} keeps ${who} hands busy and can be swept: still ${r.still.toFixed(2)}, swept ${r.swept.toFixed(2)}`);
    console.log('every crossing asks for steering ok');
  }
  console.log('crossings ok (the hole can always be escaped, the rings never hurt, the planet flings)');
}

{
  let seen = 0, taken = 0, clear = 0;
  for (let i = 0; i < 24; i++) {
    const s = new Drift(i * 7717 + 3, { free: true, quests: QUESTS }), hand = new Pilot('casual', i);
    while (s.era < 4) {
      s.update(hand.turn(s));
      for (const e of s.events) if (e.type === 'shot') taken++;
      s.events.length = 0;
      for (const f of s.frames) if (!f.checked && !f.waiting && f.x - s.x < 700) {
        f.checked = true; seen++;
        assert(f.y >= 200 && f.y <= D.H - 200, 'a frame hangs inside the sky');
        const bad = s.clocks.some((c) => Math.hypot(c.x - f.x, c.y - f.y) < c.r + 120) || s.walls.some((w) => Math.abs(w.x - f.x) < 250) || s.traps.some((t) => Math.hypot(t.x - f.x, t.y - f.y) < 180);
        assert(!bad, 'and nothing hard is near it'); clear++;
      }
    }
  }
  assert(taken >= 24 * 4 * 0.85, `casual players reach the frames (${taken} of ${24 * 4})`);
  for (let i = 0; i < 30; i++) for (const from of [D.EDGE, D.H - D.EDGE]) {
    const s = new Drift(i * 31 + 5, { free: true, quests: QUESTS }); let f = null;
    while (!f) { s.update(0); f = s.frames.find((q) => !q.waiting && q.x - s.x < 2300); }
    s.y = from; assert(f.x - s.x > 1500, 'it shows on the radar early');
    while (s.x < f.x - 5 && !f.taken) s.update(Math.max(-1, Math.min(1, (f.y - s.y - s.vy * 0.1) / 30)));
    assert(f.taken, 'and can be reached from any height');
  }
  const s = new Drift(8, { free: true, quests: QUESTS }); let missed = 0, frames = new Set();
  while (s.era === 0) { const f = s.frames.find((q) => !q.waiting && !q.taken); s.update(f ? (f.y > D.H / 2 ? -1 : 1) : 0); for (const q of s.frames) if (!q.waiting) frames.add(q); for (const e of s.events) if (e.type === 'missed') missed++; s.events.length = 0; }
  assert(frames.size === 2 && missed === 1, 'a missed frame comes once more, then the quest ends');
  const calm = new Drift(8, { quests: QUESTS }), plain = new Drift(8, {}); run(calm, 14, 0); run(plain, 14, 0);
  assert.strictEqual(calm.rng(), plain.rng(), 'frames never use the random numbers of the gem trails');
  const t = new Drift(3, { free: true, quests: QUESTS }); t.frames = [{ x: t.x + 40, y: t.y, era: 0, id: 'x', fresh: true, last: false, taken: false }]; const sparks = t.spark; t.ghosts.push({ x: t.x + 90, y: t.y + 20, line: t.line, x0: 0, from: 1e9 }); t.update(0);
  const shot = t.events.find((e) => e.type === 'shot');
  assert(shot && shot.bomb && t.spark - sparks === Math.ceil(t.lightCost / 3), 'a picture fills a third of a light, and past you can be in it');
  console.log(`frames ok (${seen} seen, ${taken} of ${24 * 4} taken by casual hands, all clear of danger)`);
}

{
  const coins = {};
  for (const [skill, top] of [['casual', 69], ['good', 107]]) for (const era of [0, 3, 5, 6, 7]) {
    const list = Array.from({ length: 26 }, (_, i) => fly(i, skill, 25, { era })), pay = list.reduce((a, r) => a + r.coins, 0) / list.reduce((a, r) => a + r.time / 60, 0);
    coins[skill + era] = Math.round(pay); assert(pay < top, `${skill} from era ${era} earns ${pay.toFixed(0)}, never more than ${top}`);
  }
  const s = new Drift(4, { era: 5 }); assert(s.n === 1 && s.era === 5 && s.cruise(s.n) === D.SPEED, 'a later start is as gentle as the first');
  console.log('later starts are gentle and never pay more ok ' + JSON.stringify(coins));
}

{
  const ALL = Object.values(DRIFT_NEW), some = ['clock', 'amber', 'wall', 'mirror'], orders = new Set();
  const novice = new Drift(3, {});
  for (const n of Object.keys(DRIFT_NEW)) assert.strictEqual(novice.leadOf(+n), DRIFT_NEW[n], 'a first flight keeps the lesson order');
  assert.strictEqual(novice.leadOf(2), 'past', 'and starts with your own path');
  for (let seed = 1; seed <= 60; seed++) {
    const wise = new Drift(seed * 131, { known: ALL }), part = new Drift(seed * 131, { known: some }), seq = Array.from({ length: 12 }, (_, i) => wise.leadOf(i + 2));
    assert.deepStrictEqual(seq.slice().sort(), ALL.slice().sort(), 'everything you know comes once before anything repeats');
    orders.add(seq.join());
    for (const n of Object.keys(DRIFT_NEW)) if (!some.includes(DRIFT_NEW[n])) assert.strictEqual(part.from[DRIFT_NEW[n]], +n, 'what you do not know keeps its place');
    for (let n = 2; n < 40; n++) { const id = part.leadOf(n); assert(id === 'past' || part.from[id] <= n, `${id} cannot lead before it was shown`); assert(id === 'past' || id !== part.leadOf(n - 1), 'no lead twice in a row'); }
    assert.strictEqual(new Drift(seed * 131, { known: ALL }).leadOf(30), wise.leadOf(30));
  }
  assert(orders.size > 55, 'and the order is new in every flight: ' + orders.size);
  const s = new Drift(5, { free: true, known: ALL }), hand = new Pilot('good', 5), gates = new Set(); let gifts = 0;
  while (s.n < 14) { s.update(hand.turn(s)); for (const g of s.gates) if (!g.done) { gates.add(g.next); assert.strictEqual(g.next, s.leadOf(s.slotN > s.n ? s.n + 1 : s.slotN), 'the gate tells the truth'); if (['truce', 'warp', 'leap', 'hunt'].includes(g.p2)) gifts++; assert(s.n < 8 || g.p1 !== g.p2, 'a gate is always a choice'); } s.events.length = 0; }
  assert(gates.size > 8 && gifts > 0, 'gates offer a power once you own the perks');
  const g = new Drift(6, { from: 9, free: true }); g.gates = [{ x: g.x + 30, y1: g.y, y2: g.y + 240, p1: 'warp', p2: 'light', next: 'wall', done: false }]; g.known = []; run(g, 0.4, 0);
  assert(g.warping && g.warpUntil - g.clock > D.WARP * 1.7 * D.HZ, 'a power from a gate lasts twice as long');
  const w = new Drift(6, { from: 8, free: true }), end = w.endOf(8); w.x = end - 40; w.gates = [{ x: end, y1: w.y, y2: w.y + 240, p1: 'truce', p2: 'light', next: 'wall', done: false }]; while (!w.cross) w.update(0);
  assert(!w.truce && w.held === 'truce', 'a power chosen before space is not wasted there'); while (w.cross) w.update(0);
  assert(w.truce && !w.held && w.truceUntil - w.clock > D.TRUCE * 1.9 * D.HZ, 'it starts after the crossing');
  console.log(`a new order for what you know ok (${orders.size} of 60 different)`);
}

{
  const s = new Drift(41, { era: 7, free: true }), hand = new Pilot('good', 2), out = {}; let was = null, years = 0;
  while (s.age < 9) {
    s.update(hand.turn(s)); s.events.length = 0;
    const at = s.where(s.x, out), key = `${at.age}/${at.spot}/${at.next}`;
    assert(at.age >= 7 && at.era === at.age % 8 && at.f >= 0 && at.f <= 1 && at.roll >= 0 && at.roll <= 1);
    if (key !== was) { was = key; years++; }
  }
  assert(s.lap === 1 && s.era === 1 && s.reached === 7 && years > 8, 'after the end of time comes the beginning, and what you reached stays reached');
  for (let seed = 1; seed <= 30; seed++) for (const u of [-1, 0, 1]) {
    const t = new Drift(seed * 77, { era: 7, free: true }); while (!t.cross) t.update(u); const q = t.cross; let through = false;
    while (t.cross) { t.update(u); for (const e of t.events) if (e.type === 'worm') { through = true; assert(Math.abs(t.y - q.cy) < q.r, `the wormhole takes you in from any height (${Math.round(t.y - q.cy)})`); } t.events.length = 0; }
    assert(through, 'nobody flies past it');
  }
  const f = new Drift(9, { era: 7, free: true, quests: Array.from({ length: 32 }, (_, i) => ({ slot: 1, id: 'q' + i, fresh: true })) }), pilot = new Pilot('good', 1), ids = [];
  while (f.age < 10) { f.update(pilot.turn(f)); for (const e of f.events) if (e.type === 'shot') ids.push(e.id); f.events.length = 0; }
  assert.deepStrictEqual(ids, ['q7', 'q8', 'q9'], 'the second lap has its own pictures');
  for (let era = 0; era < 8; era += 3) { const t = new Drift(3, { era, free: true }), hand2 = new Pilot('ace', 1), seen = new Set(); while (t.age < era + 8) { t.update(hand2.turn(t)); seen.add(t.era); } assert(seen.size === 8 && t.era === era, 'eight eras on, you are back where you started'); }
  console.log('the wormhole and the second lap ok');
}

{
  const swept = {};
  for (let era = 0; era < 8; era++) {
    let n = 0;
    for (let i = 0; i < 12; i++) { const s = new Drift(i * 7919 + era, { era, free: true }), hand = new Pilot('ace', i); let q = null; while (s.n < 3) { s.update(hand.turn(s)); s.events.length = 0; q = s.cross || q; } if (q.got === q.all) n++; assert.strictEqual(s.stats.sweeps, q.got === q.all ? 1 : 0); }
    swept[CROSSINGS[era]] = n; assert(n >= 4, `${CROSSINGS[era]} can be swept clean (${n} of 12)`);
  }
  const s = new Drift(1, { free: true }); while (!s.cross) s.update(0);
  s.lights = 1; const mine = s.shards.filter((q) => q.of === s.cross); for (const q of mine.slice(1)) { q.taken = true; s.cross.got++; }
  mine[0].x = s.x + 10; mine[0].y = s.y; s.update(0);
  assert(s.lights === 2 && s.events.some((e) => e.type === 'sweep' && e.light), 'every shard gives a light back');
  const r = new Drift(1, {}); while (!r.cross) r.update(0); const one = r.shards.find((q) => q.of === r.cross); one.y = 80; r.safeUntil = 0;
  while (!one.lost) r.update(0);
  assert(r.cross.lost > 0); r.hit('clock', false, r); while (r.undo) r.update(0);
  assert(!one.lost && one.x > r.x, 'a rewind gives a missed shard back');
  console.log('clean sweeps ok ' + JSON.stringify(swept));
}

{
  const close = QUESTS.map((q) => Object.assign({}, q, { close: true })); let frames = 0, guests = 0, shots = 0, bombs = 0;
  for (let i = 0; i < 20; i++) {
    const s = new Drift(i * 911 + 3, { free: true, quests: close }), hand = new Pilot('casual', i);
    while (s.n < 9) {
      s.update(hand.turn(s));
      for (const e of s.events) if (e.type === 'shot') { shots++; if (e.bomb) bombs++; } s.events.length = 0;
      for (const g of s.ghosts) if (g.guest && !g.seen) { g.seen = true; guests++; assert(g.x - s.x > 1500, 'the guest starts out of sight'); }
      for (const f of s.frames) if (f.close && !f.waiting && !f.checked && f.x - s.x < 400) { f.checked = true; frames++; const line = s.lineOf(s.n - 1), off = Math.abs(lineY(line, f.x - s.startOf(s.n)) - f.y); assert(off > D.GRAZE + 20 && off < D.BOMB_Y, 'the frame hangs beside your path: close enough to share, far enough to be fair: ' + off); }
    }
  }
  assert(frames >= 40 && guests >= frames * 0.8 && guests <= frames * 1.2 && bombs / shots > 0.45 && bombs / shots < 0.95, `past you comes along: ${bombs} of ${shots}, ${guests} guests for ${frames} frames`);
  console.log(`pictures with past you ok (${bombs} of ${shots})`);
}

{
  const fun = require('../tools/drift-fun.js'), mid = (list) => list.sort((a, b) => a - b)[list.length >> 1];
  const good = Array.from({ length: 12 }, (_, i) => fun.fly(i, 'good')), casual = Array.from({ length: 12 }, (_, i) => fun.fly(i, 'casual')), first = Array.from({ length: 12 }, (_, i) => fun.fly(i, 'first'));
  let far = 0, same = 0; for (let i = 1; i < 12; i++) { far += fun.apart(good[i - 1], good[i]) / 11; same += fun.sameOrder(good[i - 1], good[i]) / 11; }
  const calm = mid(first.map((r) => r.safe[0])), still = mid(good.map((r) => r.same[0])), dull = Math.max(mid(good.map((r) => r.dull[0])), mid(casual.map((r) => r.dull[0])));
  assert(far > 0.55 && same < 0.35, `two flights in a row differ (${far.toFixed(2)}, ${same.toFixed(2)})`);
  assert(calm < 45 && still < 75 && dull < 11, `no long empty stretches: ${calm}s without danger, ${still}s without anything new, ${dull}s of nothing`);
  console.log(`never the same flight ok (${Math.round(far * 100)}% different, ${still}s at most between new things)`);
}

{
  fresh({ v: 2, best: 1, games: 1 });
  Save.keepFind('trex', false, true); Save.keepFind('camel', false, false); Save.load();
  assert.strictEqual(Save.findCount(), 2, 'two pictures of one era in one flight both stay');
  const eras = { name: 'the Stone Age', far: 1465, names: ERAS.map((e) => e.name) };
  assert(Save.nextFlight(eras).length > 8);
  fresh({ v: 2, drift: { best: 900, flights: 40, tries: 40, era: 7, found: Object.fromEntries(['trex', 'titanoboa', 'penguin', 'basilosaurus', 'teleoceras', 'camel', 'diprotodon', 'flute', 'sloth', 'pillar', 'hippo'].map((k) => [k, 1])) } });
  assert.strictEqual(Save.nextFlight(Object.assign({}, eras, { far: 0 })), '1 more find for the Starlight trail');
  const full = Object.fromEntries(require('../src/storage.js').DRIFT_FINDS.flat().map((k) => [k, 3]));
  fresh({ v: 2, log: { bomb: true }, drift: { best: 900, flights: 60, tries: 60, era: 7, found: full }, missions: [{ t: 0, target: 8, progress: 0, reward: 40, age: 0 }, { t: 1, target: 8, progress: 0, reward: 40, age: 0 }, { t: 2, target: 80, progress: 0, reward: 40, age: 0 }] });
  const goal = () => Save.nextFlight(Object.assign({}, eras, { far: 0 }));
  assert.strictEqual(goal(), 'Go once around time: all eight eras', 'a full museum still has one trip to offer'); Save.data.drift.round = true;
  assert(Save.bombCount() === 48); assert.strictEqual(goal(), 'You have it all. Beat your best', 'even a full museum has an honest answer');
  for (let n = 1; n <= 48; n++) { fresh({ v: 2, drift: { best: 900, flights: 60, tries: 60, era: 7, found: Object.fromEntries(Object.keys(full).slice(0, n).map((k) => [k, n % 2 ? 1 : 3])) } }); assert(!/^0 |undefined|NaN/.test(goal()) && goal().length < 52, `${n} finds: ${goal()}`); }
  fresh({ v: 2, drift: { best: 900, flights: 60, tries: 60, era: 0, found: {} }, missions: [{ t: MISSIONS.findIndex((m) => m.stat === 'flyFar'), target: 20000, progress: 19900, reward: 40, age: 0 }] });
  assert(/^Drift 20,000 in total/.test(goal()), 'an almost finished mission comes first: ' + goal());
  console.log('a reason to fly again ok');
}
console.log('DRIFT TESTS PASSED');
