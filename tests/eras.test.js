const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { mulberry32 } = require('../src/sim.js');
const { D, CROSSINGS } = require('../src/drift.js');
const { DriftSky: Sky } = require('../src/drift-sky.js');
const { DriftEras: Eras } = require('../src/drift-eras.js');
const { matrix, pole } = require('../tools/precession.js');
const { DRIFT_FINDS, DRIFT_PLACES, DRIFT_CROSSINGS } = require('../src/storage.js');
const from = (f) => require(path.join(__dirname, '../src', f));

globalThis.window = { PS: { mulberry32, DriftSky: Sky, DriftEras: Eras, D } };
from('drift-pen.js'); from('drift-lands.js'); from('drift-lands2.js'); from('drift-finds.js');
const { DriftLands: LANDS, DriftFinds: Finds } = window.PS;
const words = (s) => s.trim().split(/\s+/).length;

{
  assert.strictEqual(Eras.ERA.length, 8);
  assert(Eras.PLACES.length === 8 && Eras.PLACES.every((l) => l.length === 5), 'five places in every era');
  assert(Eras.FINDS.length === 8 && Eras.FINDS.every((l) => l.length === 6) && Eras.ALL.length === 48, 'six finds in every era');
  assert.deepStrictEqual(DRIFT_FINDS, Eras.FINDS.map((l) => l.map((f) => f.id)), 'the save knows exactly these finds');
  assert.deepStrictEqual(DRIFT_PLACES, Eras.PLACES.map((l) => l.map((p) => p.id)), 'and these places');
  assert.deepStrictEqual(DRIFT_CROSSINGS, Eras.CROSS.map((c) => c.id)); assert.deepStrictEqual(CROSSINGS, DRIFT_CROSSINGS, 'and these crossings');
  let last = -Infinity;
  const at = (p) => (p.on !== undefined ? 3000 + Math.log10(p.on) : p.y);
  for (const p of Eras.PLACES.flat()) { assert(at(p) > last, `${p.id} comes later than the place before it`); last = at(p); }
  for (const f of Eras.ALL) {
    const p = f.place, [a, b] = f.on || f.dates, y = p.on !== undefined ? p.on : p.y;
    assert(!!f.on === (p.on !== undefined) && a <= y && y <= b, `${f.id} existed in ${Eras.yearText(p)}`);
    assert(words(f.fact) <= 20, `${f.id}: ${words(f.fact)} words`); assert(/[.]$/.test(f.fact));
    assert(['FACT', 'THEORY', 'FORECAST'].includes(f.label), f.id + ' says how sure we are');
    assert(f.where && f.src && f.src.length > 6, f.id + ' has a place and a source');
    assert(f.name.length <= 24, f.id + ' fits its card');
    assert(Finds.known(f.id), f.id + ' has a drawing');
  }
  assert.strictEqual(new Set(Eras.ALL.map((f) => f.id)).size, 48);
  for (const c of Eras.CROSS) assert(words(c.fact) <= 20 && ['FACT', 'THEORY', 'FORECAST'].includes(c.label) && c.src && c.scale && c.tell.length < 70, c.id);
  assert(Eras.FINDS[6].slice(1).every((f) => f.label === 'FORECAST') && Eras.FINDS[7].every((f) => f.label !== 'FACT'), 'the future is never sold as a fact');
  assert.strictEqual(Eras.WORMHOLE.label, 'THEORY');
  console.log('48 finds: dates, words, labels and sources ok');
}

{
  const all = Eras.ALL.map((f) => f.fact + f.src).concat(Eras.CROSS.map((c) => c.fact + c.tell + c.scale), Eras.PLACES.flat().map((p) => p.name), Eras.WORMHOLE.text).join(' ');
  assert(!/\u2014/.test(all) && !/!/.test(all), 'no em dashes, no shouting');
  const hole = Eras.CROSS.find((c) => c.id === 'hole'), said = `${hole.tell} ${hole.fact} ${hole.scale}`;
  assert(!/suck|hover|vacuum/i.test(said) && /does not explain the years/.test(said), 'the black hole never sucks, hovers or causes the jump in years');
  const facts = fs.readFileSync(path.join(__dirname, '../src/drift-eras.js'), 'utf8');
  assert(!/first temple|helicopter|dragon|zodiac|Orion/i.test(facts), 'no known myth slipped in');
  const jon = Eras.FIND.jonathan.fact, kak = Eras.FIND.kakapo.fact;
  assert(/in 2026/.test(jon) && /2026/.test(kak), 'facts that age carry their year');
  console.log('wording ok');
}

{
  assert.strictEqual(Eras.yearText({ y: -2570 }), '2570 BC'); assert.strictEqual(Eras.yearText({ y: -48000 }), '48,000 BC'); assert.strictEqual(Eras.yearText({ y: 1577 }), '1577');
  assert.strictEqual(Eras.yearText({ y: -66e6 }), '66 million years ago'); assert.strictEqual(Eras.yearText({ on: 12000 }), 'In 12,000 years'); assert.strictEqual(Eras.yearText({ on: 7.6e9 }), 'In 7.6 billion years'); assert.strictEqual(Eras.yearText({ on: 1e100 }), 'In a googol years');
  const list = Eras.PLACES.flat(), value = (t) => { const n = parseFloat(t.replace(/^[^\d]*/, '').replace(/,/g, '')), k = /million/.test(t) ? 1e6 : /billion/.test(t) ? 1e9 : /trillion/.test(t) ? 1e12 : /quadrillion/.test(t) ? 1e15 : 1; if (/zeros/.test(t)) return 1e17 + parseFloat(t.split('with ')[1]) * 1e17; if (/googol/.test(t)) return 1e30; return / BC$/.test(t) ? -n : /ago$/.test(t) ? -n * k : /^In /.test(t) ? 1e4 + n * k : n; };
  for (let i = 0; i < list.length - 1; i++) { let was = -Infinity; for (let f = 0; f <= 1.0001; f += 0.01) { const t = Eras.between(list[i], list[i + 1], Math.min(1, f)), v = value(t); assert(!/NaN|undefined|Infinity/.test(t), t); assert(v >= was - Math.abs(was) * 0.03, `years never jump back between ${list[i].id} and ${list[i + 1].id}: ${t}`); was = v; } assert.strictEqual(Eras.between(list[i], list[i + 1], 0), Eras.yearText(list[i])); assert.strictEqual(Eras.between(list[i], list[i + 1], 1), Eras.yearText(list[i + 1])); }
  console.log('years roll in order ok');
}

{
  const stars = Sky.catalogue(), N = Sky.NAMES, deg = (a, b) => (Math.acos(Math.min(1, Sky.dot(a, b))) * 180) / Math.PI, off = (name, year) => deg(Sky.starAt(stars[N[name]], year), pole(year));
  assert.strictEqual(stars.length, Eras.STARS, 'the card tells the true number of stars');
  assert(off('Thuban', -2569) < 1.5, 'Thuban stood within 1.5 degrees of the pole over Giza: ' + off('Thuban', -2569).toFixed(2));
  assert(off('Thuban', -2799) < 0.2 && off('Polaris', 2102) < 0.6 && off('Polaris', -2569) > 20 && Math.abs(off('Vega', 13600) - 5.7) < 0.4, 'and the other pole stars match published values');
  let checked = 0;
  for (const p of Eras.PLACES.flat()) {
    const look = LANDS[p.id].look, dated = p.y !== undefined && p.y > -1e5, soon = p.on === 12000;
    assert.strictEqual(!!look.turn, dated || soon, `${p.id}: real stars only where they can be computed`);
    if (!look.turn) { assert(look.seed, p.id + ' has its own invented stars'); continue; }
    const want = soon ? 14026 : p.y < 0 ? p.y + 1 : p.y;
    assert.strictEqual(look.year, want, p.id + ' uses its own year'); checked++;
    const m = matrix(want); m[0].concat(m[2]).forEach((v, i) => assert(Math.abs(v - look.turn[i]) < 2e-5, `${p.id} has the right wobble`));
  }
  const m = Sky.frameOf(LANDS.giza.look.turn), crux = Sky.turn(m, Sky.starAt(stars[N.Gacrux], -2569)), eye = (o) => Sky.lens(Object.assign({ w: 1440, h: 900, horizon: 770, ppd: 770 / 62, lat: 30, az: 180 }, o)), high = Math.max(...Array.from({ length: 96 }, (_, i) => eye({ lst: i / 4 }).altitude(crux)));
  assert(high > 25 && high < 28, 'the Southern Cross stood over Giza: ' + high.toFixed(1));
  const seen = eye({ lst: LANDS.giza.look.lst, az: LANDS.giza.look.az }); assert(seen.altitude(crux) > 24 && Math.abs(seen.point(crux)[0] - 720) < 160, 'and the player sees it above the pyramid');
  assert(LANDS.tokyo.look.limit < 1 && !LANDS.tokyo.look.milky && LANDS.atacama.look.milky > 1 && LANDS.chicago.look.milky < 0.5 && LANDS.ginza.look.milky > 0.8, 'city light hides the Milky Way, the desert gives it back');
  console.log(`the sky ok (${stars.length} stars, ${checked} computed places)`);
}

{
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  for (const [id, land] of Object.entries(LANDS)) {
    assert(Eras.SPOT[id], id + ' is a place');
    for (const [, hex] of land.look.sky) { const [r, g, b] = rgb(hex), hi = Math.max(r, g, b), lo = Math.min(r, g, b), lum = 0.2126 * r + 0.7152 * g + 0.0722 * b; assert(lum < 150, `${id} stays dark`); if (hi > 60 && hi - lo > 40 && r === hi) { const hue = (60 * (g - b)) / (hi - lo); assert(hue > 14, `${id} has no red or pink sky (${hex})`); } }
    assert(id === 'nothing' || land.near, id + ' has land');
  }
  assert.strictEqual(Object.keys(LANDS).length, 40);
  assert(LANDS.jura.look.aurora && Object.entries(LANDS).filter(([, l]) => l.look.aurora).length === 1, 'auroras only where a study puts them');
  assert(LANDS.istanbul.look.comet && LANDS.ginza.look.comet && Object.values(LANDS).filter((l) => l.look.comet).length === 2, 'comets only in their own years');
  console.log('40 lands ok');
}

{
  for (let seed = 1; seed < 3000; seed++) {
    const found = {}, rng = mulberry32(seed); for (const f of Eras.ALL) if (rng() < (seed % 10) / 9) found[f.id] = rng() < 0.4 ? 3 : 1;
    const been = seed % 3 ? [] : ['giza', 'uruk', 'hell'], plan = Eras.plan(seed * 977, found, been, seed % 7 === 0);
    for (const q of plan) {
      assert(q.spots.length === 3 && q.spots[0] < q.spots[1] && q.spots[1] < q.spots[2], 'three places, in order of time');
      assert(q.places[q.quest.slot].id === q.find.place.id, 'and the quest is in one of them');
      assert(!q.fresh || !found[q.find.id]); assert(q.fresh || Eras.FINDS[q.era].every((f) => found[f.id]), 'never something you have, while something is missing');
      if (q.era === 7) assert.strictEqual(q.spots[2], 4, 'the last place is always nothing but you');
    }
    assert.deepStrictEqual(plan, Eras.plan(seed * 977, found, been, seed % 7 === 0));
  }
  const first = Eras.plan(5, {}, [], true); assert.deepStrictEqual(first.map((q) => q.find.id), Eras.ERA.map((e) => e.first)); assert.strictEqual(first[2].find.id, 'mammoth', 'a first flight looks for the mammoth');
  const have = {}; let flights = 0; while (Object.keys(have).length < 48 && flights < 99) { flights++; for (const q of Eras.plan(flights * 7919, have, [], false)) have[q.find.id] = 1; }
  assert.strictEqual(flights, 6, 'six perfect flights find everything');
  console.log('plans ok');
}

{
  const mem = new Map(); globalThis.localStorage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  const { Save, sanitize, SKINS, SHIPS, SHAPES } = require('../src/storage.js');
  const drift = (o) => sanitize({ v: 2, drift: o }).drift;
  assert.deepStrictEqual(drift({ best: 900, flights: 4, era: 2, seen: {} }), { best: 900, flights: 4, era: 2, open: 2, tries: 4, seen: {}, found: {}, been: [], round: false }, 'a save from before the museum opens the eras it had reached');
  for (const junk of [5, 'x', null, [1], { mammoth: 'yes', evil: 1, __proto__: { hippo: 1 }, bone: 2, drain: -1, ball: 7, boat: true, beads: 1 }]) { const d = drift({ flights: 9, era: 7, found: junk, been: junk }); assert(Object.keys(d.found).every((k) => k === 'beads'), JSON.stringify(d.found)); assert(Array.isArray(d.been) && d.been.length === 0); }
  const everything = Object.fromEntries(Eras.ALL.map((f) => [f.id, 3]));
  assert.strictEqual(Object.keys(drift({ flights: 0, era: 7, found: everything }).found).length, 0, 'finds without a flight are dropped');
  assert.strictEqual(Object.keys(drift({ flights: 2, era: 7, found: everything }).found).length, 16, 'and so are more finds than flights allow');
  assert.deepStrictEqual(drift({ flights: 0, tries: 3, era: 0, found: { trex: 1, camel: 3, penguin: 1 }, been: ['hell', 'xdust'] }), { best: 0, flights: 0, era: 0, open: 0, tries: 3, seen: {}, found: { trex: 1, penguin: 1, camel: 3 }, been: ['hell', 'xdust'], round: false }, 'closing the game mid flight loses no picture');
  assert.strictEqual(Object.keys(drift({ flights: 40, era: 1, open: 'x', found: everything }).found).length, 12, 'and so are finds from eras you never reached');
  const cheat = sanitize({ v: 2, skins: ['starlight'], skin: 'starlight', ship: 'voyager', riftShape: 'lens', drift: { flights: 0, era: 7, found: everything } });
  assert(cheat.skin === 'comet' && !cheat.skins.includes('starlight') && cheat.ship === 'orb' && cheat.riftShape === 'ring', 'a tampered museum gives nothing');
  for (let k = 0; k < 3; k++) { mem.clear(); Save.load(); for (const id of ['trex', 'camel', 'penguin'].slice(0, k + 1)) { Save.keepFind(id, false, true); Save.load(); } assert.strictEqual(Save.findCount(), k + 1, 'every abandoned flight keeps its picture'); }
  mem.clear(); Save.load(); const d = Save.data;
  assert(Save.keepFind('mammoth', false) && !Save.keepFind('mammoth', true) && !Save.keepFind('unicorn', true)); assert.deepStrictEqual(d.drift.found, { mammoth: 3 }, 'a retake can add past you, and never loses it'); Save.keepFind('mammoth', false); assert.strictEqual(d.drift.found.mammoth, 3);
  const flight = (o) => Object.assign({ far: 1200, era: 2, sec: 60, coins: 40, ride: 3, rings: 1, allies: 0, steady: 0, been: ['giza', 'xhole', 'nope'] }, o);
  let r = Save.applyDrift(flight({ from: 0 })); assert.deepStrictEqual(d.drift.been, ['giza', 'xhole']); assert(d.drift.best === 1200 && d.drift.era === 2 && d.drift.open === 2);
  r = Save.applyDrift(flight({ from: 5, far: 99999, era: 7 })); assert(!r.best && d.drift.best === 1200 && d.drift.era === 2 && d.drift.open === 7, 'a later start never sets a best, but opens what it reaches'); assert(!d.log.endless && !d.skins.includes('after'), 'and does not win the long way');
  const era = d.missions.length; assert(era === 3);
  let held = Save.findCount(); for (const f of Eras.ALL.slice(0, 11)) Save.keepFind(f.id, true);
  r = Save.applyDrift(flight({ held })); assert(r.skins.some((s) => s.id === 'starlight') && r.logged.some((e) => e.name === 'Photobomb'), 'twelve finds give Starlight, ten past yous the feat');
  held = Save.findCount(); for (const f of Eras.ALL.slice(0, 30)) Save.keepFind(f.id); r = Save.applyDrift(flight({ held })); assert(r.ships.some((s) => s.id === 'voyager') && Save.hasShape(SHIPS.find((s) => s.id === 'voyager')));
  held = Save.findCount(); for (const f of Eras.ALL) Save.keepFind(f.id); r = Save.applyDrift(flight({ held })); assert(r.shapes.some((s) => s.id === 'lens') && Save.hasShape(SHAPES.find((s) => s.id === 'lens')) && SKINS.find((s) => s.id === 'starlight').price === undefined);
  assert.strictEqual(Save.applyDrift(flight({ held: 48 })).shapes.length, 0, 'news comes once');
  console.log('the museum in the save ok');
}
console.log('ERAS TESTS PASSED');
