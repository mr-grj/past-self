(function () {
  'use strict';
  const { Drift, D, DriftWorld: World, DriftSpace: Space, DriftView: V, DriftEras: Eras, DriftFinds: Finds, DriftSound: Sound, Render, Sfx, Music, Save, SKINS, GHOSTS, SHIPS, DRIFT_ITEMS, DRIFT_SONG, PERK_INFO, icon } = window.PS;
  const $ = (id) => document.getElementById(id);
  const ITEM = Object.fromEntries(DRIFT_ITEMS.map((i) => [i.id, i]));
  const COARSE = matchMedia('(pointer: coarse)');
  const ENDS = {
    ghost: ['YOU FLEW INTO YOURSELF', 'A past you hit you, with no lights left'],
    wall: ['YOU FORGOT THE WAY', 'You hit a memory wall, with no lights left'],
    clock: ['OUT OF TIME', 'A clock hand hit you, with no lights left'],
    mirror: ['YOU MET HALFWAY', 'You hit your mirror, with no lights left'],
    shadow: ['YOUR PAST CAUGHT UP', 'The shadow caught you, with no lights left'],
  };
  const MARK = {
    steer: '<svg viewBox="0 0 16 16"><path d="M8 1 12.4 6H3.6zM8 15l4.4-5H3.6z" fill="#5cf2ff"/></svg>',
    light: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.4" fill="#fff" fill-opacity="0.25"/><circle cx="8" cy="8" r="3.4" fill="#fff"/></svg>',
    path: '<svg viewBox="0 0 16 16"><path d="M1 11C5 11 5 5 9 5s3 3 6 3" fill="none" stroke="var(--ghost)" stroke-width="2.2" stroke-dasharray="2.4 2"/></svg>',
    hit: '<svg viewBox="0 0 16 16"><path d="M3 3l10 10M13 3 3 13" stroke="#ff5a50" stroke-width="2.8" stroke-linecap="round"/></svg>',
    radar: '<svg viewBox="0 0 16 16"><rect x="1" y="3" width="14" height="10" rx="2" fill="none" stroke="#c9c2ea" stroke-width="1.5"/><path d="M3.4 6.2 6.4 8 3.4 9.8z" fill="#5cf2ff"/><circle cx="10.6" cy="8" r="1.4" fill="#ffe45c"/></svg>',
    arrow: '<svg viewBox="0 0 16 16"><path d="M12 2.5v11L3.5 8z" fill="#ff5a50"/></svg>',
  };
  MARK.frame = '<svg viewBox="0 0 16 16"><path d="M1.5 5V2h3M11.5 2h3v3M14.5 11v3h-3M4.5 14h-3v-3" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><circle cx="8" cy="8" r="2.7" fill="#d9d4f2"/></svg>';
  MARK.dust = '<svg viewBox="0 0 16 16"><path d="M1 12C4 6 8 5 15 4" fill="none" stroke="#9bd0e8" stroke-width="1.6" stroke-linecap="round"/><path d="M3 14c3-4 6-5 11-6" fill="none" stroke="#ecbe82" stroke-width="1.6" stroke-linecap="round"/><circle cx="5" cy="4.4" r="1.3" fill="#fff"/></svg>';
  MARK.hole = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="4.2" fill="#000" stroke="#e8efff" stroke-width="1.4"/><path d="M1 9.8c3.4 1.9 10.6 1.7 14-2.2" fill="none" stroke="#b8c8ff" stroke-width="1.5" stroke-linecap="round"/></svg>';
  MARK.pulsar = '<svg viewBox="0 0 16 16"><path d="M8 8 15 3.4v3.2zM8 8 1 12.6V9.4z" fill="#a9d4ff"/><circle cx="8" cy="8" r="2.5" fill="#fff"/></svg>';
  MARK.rings = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3.8" fill="#d8c19a"/><ellipse cx="8" cy="8" rx="7.2" ry="2.2" fill="none" stroke="#fff" stroke-width="1.3" transform="rotate(-16 8 8)"/></svg>';
  MARK.eclipse = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.6" fill="#fff" fill-opacity="0.3"/><circle cx="8" cy="8" r="4.2" fill="#07060f" stroke="#fff" stroke-width="1.3"/></svg>';
  MARK.sling = '<svg viewBox="0 0 16 16"><circle cx="6.6" cy="8.4" r="3.6" fill="#d9a878"/><path d="M1.4 13.6C3 1.6 12 1 14 6.4" fill="none" stroke="#5cffb0" stroke-width="1.6" stroke-linecap="round"/><path d="m11.4 6 2.8 1.4 1-3" fill="none" stroke="#5cffb0" stroke-width="1.4" stroke-linecap="round"/></svg>';
  MARK.dark = '<svg viewBox="0 0 16 16"><circle cx="4" cy="4.6" r="1.7" fill="#ffd9a8"/><circle cx="11.6" cy="5" r="1.7" fill="none" stroke="#9a92c8" stroke-width="1.1"/><circle cx="7" cy="11.4" r="1.7" fill="none" stroke="#9a92c8" stroke-width="1.1"/></svg>';
  MARK.worm = '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.4" fill="#22325e" stroke="#c9b8ff" stroke-width="1.5"/><path d="M4 10.4 7 6.6l2 2.2 1.4-1.4 2 3z" fill="#ffcf86"/></svg>';
  MARK.round = World.round;
  MARK.undo = icon('rewind');
  const past = () => `<span style="color:var(--ghost)">${icon('ghost')}</span>`;
  const PERK_TEXT = Object.assign(Object.fromEntries(PERK_INFO.map((p) => [p.id, p.text])), { net: 'One slow gem per stretch keeps your speed', dare: 'Close calls count triple', short: 'Past yous have shorter tails' });
  const HOW = [
    ['steer', 'STEER', 'Up and down, nothing else'],
    ['path', 'YOUR PATH', 'Returns one stretch later'],
    ['past', 'PAST YOUS', 'Fly back on it, one per gem'],
    ['light', 'LIGHTS', 'Each dot survives one hit'],
    ['undo', 'A HIT', 'Time rewinds, you try again'],
    ['shard', 'NEW LIGHT', 'From shards and close calls'],
    ['hit', 'THE END', 'A hit with no lights left'],
    ['gate', 'GATE', 'Pick help for what is NEXT'],
    ['frame', 'FRAME', 'Fly through it to take the picture'],
    ['radar', 'RADAR', 'Everything ahead of you'],
    ['arrow', 'ARROWS', 'Danger about to arrive'],
  ];
  const LESSON = {
    steer: ['steer', 'STEER UP AND DOWN', () => (!COARSE.matches ? 'Arrow keys, or W and S. The ship flies on by itself' : Save.data.driftHold ? 'Hold the top or bottom half of the screen' : 'Drag your finger up and down, anywhere')],
    back: ['past', '1 PAST YOU WILL COME BACK', () => 'Every gem sends one at you in the next stretch'],
    radar: ['radar', 'RADAR, BOTTOM RIGHT', () => 'Everything ahead of you, in the same colours'],
    record: ['gate', 'GATE', () => 'Pick a ring for help. Behind it you meet the path you just flew'],
    line: ['path', 'THIS IS THE PATH YOU JUST FLEW', () => 'Past yous fly back along it. Do not touch them'],
    hit: ['undo', 'HIT: 1 LIGHT LOST', () => 'The dots around you are lights. Time rewinds and you try again'],
    frame: ['frame', 'FLY THROUGH THE FRAME', () => 'It takes a picture of it for your museum'],
    guest: ['past', 'A PAST YOU IS COMING TOO', () => 'Fly through when it is close, and it stays in the picture'],
    close: ['light', 'CLOSE CALL', () => 'Near misses and shards fill the bar for a new light'],
  };
  const ROUND = Eras.ERA.length;
  const SILENT = new Proxy({}, { get: () => () => {} });
  const STALE = 6, BREATH = 1.4, READ = 1, SAID = { gem: 'back' };
  const DYING = 1.5, LOG_MAX = 2400, LAPS = 4;

  const metres = (x) => Math.floor(x / 10), say = (n) => n.toLocaleString();
  const TALK = { list: [], left: 0, gap: 0, now: '', msg: null, read: 0 };
  const S = { on: false, phase: '', sim: null, pilot: null, look: null, acc: 0, hold: 0, slow: 0, lit: 0, heat: 0, keys: {}, touch: null, log: [], logGap: 30, logAt: 0, gems: [], hits: [], beat: false, shown: '', met: new Set(), draw: 0, dist: 0, leftFull: -1e9, times: [], host: null, plan: null, at: {}, leg: '', been: [], got: [], facts: [], over: new Set(), legs: new Set(), quest: null, year: '', tickAt: 0, base: 0 };

  function begin(opts) {
    const d = Save.data, dr = d.drift, spot = opts.place && Eras.SPOT[opts.place], base = spot ? spot.era : opts.era || 0;
    if (!V.g) V.init($('sky'));
    S.on = true;
    S.look = { skin: Save.skin() || SKINS[0], ghost: (Save.ghost() || GHOSTS[0]).color, form: Save.ship() || SHIPS[0] };
    V.ghostCol = S.look.ghost; V.calm = !d.shake;
    V.resize(); V.reset();
    const skilled = Save.findCount() >= 2;
    const seed = opts.seed === undefined ? (Math.random() * 2 ** 32) >>> 0 : opts.seed;
    S.plan = Eras.plan(seed, dr.found, dr.been, !dr.flights, LAPS); for (const q of S.plan) q.quest.close = skilled; S.held = Save.findCount();
    if (spot && !S.plan[base].places.includes(spot)) aim(S.plan[base], spot);
    const s = S.sim = new Drift(seed, { from: opts.from || 1, free: !!opts.free, brisk: dr.flights >= 3 && dr.open >= 2, era: base, known: Object.keys(dr.seen).filter((id) => dr.seen[id] >= 2), quests: S.plan.map((q) => q.quest) });
    s.px = s.x; s.py = s.y; s.drain();
    Object.assign(S, { phase: 'fly', pilot: opts.pilot || null, acc: 0, hold: 0, heat: 0.1, keys: {}, touch: null, log: [], logGap: 30, logAt: 0, gems: [], hits: [], beat: false, shown: '', draw: 0, leg: '', been: [], got: [], facts: [], quest: null, year: '', base, round: false });
    S.met.clear(); S.over.clear(); S.legs.clear(); Sound.begin();
    World.begin(S.plan.map((q) => q.places), base); settle(); song();
    V.look(s, s.x, s.y, 0, true); V.paintAhead(FLOATS(), DRIFT_ITEMS.map((i) => [i.name, i.kind === 'avoid' ? V.DANGER : i.color, 20]).concat([['FASTER', '#5cffb0', 17], ['SLOWER', '#c9c2ea', 17]])); V.best = base ? 0 : dr.best * 10;
    $('d-perks').innerHTML = $('d-powers').innerHTML = ''; $('d-dist').textContent = '0';
    $('d-best').textContent = base ? `FROM ${Eras.ERA[base].from.toUpperCase()}` : dr.best ? `BEST ${say(dr.best)}` : '';
    S.panel = {}; TALK.list.length = 0; TALK.msg = null; TALK.left = TALK.gap = 0; hush(); status(s); arrive(s); look(s);
    V.door = base && !opts.quick ? 0.001 : 0;
    if (V.door) { Sound.door(); tell('worm', 'WORMHOLE · THEORY', Eras.WORMHOLE.text, '#c9b8ff', true); }
    document.body.classList.toggle('from', !!base);
    $('btn-d-full').classList.toggle('hidden', !canFull());
    if (!base) teach('steer');
  }
  function aim(q, spot) {
    q.spots = [...new Set([spot.i, q.find.at, ...q.spots])].slice(0, 3).sort((a, b) => a - b);
    while (q.spots.length < 3) { const more = [0, 1, 2, 3, 4].find((i) => !q.spots.includes(i)); q.spots.push(more); q.spots.sort((a, b) => a - b); }
    q.places = q.spots.map((i) => Eras.PLACES[q.era][i]); q.quest.slot = q.spots.indexOf(q.find.at);
  }
  function leave() {
    if (!S.on) return;
    S.on = false; S.phase = ''; S.sim = null; S.pilot = null;
    V.free(); Finds.free(); Sound.stop(); S.plan = null;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  function song() {
    const d = Save.data;
    Music.use(d.track === 'auto' ? DRIFT_SONG : Save.track(), !d.muted && d.music);
    Music.arm();
  }
  function settle() {
    const s = S.sim, at = s.where(s.x, S.at), id = World.leg(at.age, at.f > 0.5 ? at.next : at.spot);
    World.now(id); World.from = id; World.to = ''; World.mix = 0; World.follow(at, 0, s);
  }
  const planOf = (age) => S.plan[age % S.plan.length];
  function yearOf(at) {
    const list = planOf(at.age).places, side = (age, i) => planOf(age).places[i];
    if (at.spot === -1 || (at.next === 0 && at.spot === 3)) return Eras.between(side(at.age - 1, 2), list[0], at.roll);
    if (at.next === 3) return Eras.between(list[2], side(at.age + 1, 0), at.roll);
    return Eras.between(list[at.spot], list[at.next], at.f);
  }
  const heading = (p, first) => [p.name, `${first ? `${Eras.ERA[p.era].name.toUpperCase()} · ` : ''}${Eras.yearText(p).toUpperCase()}`, World.TINTS[p.era][0]];
  function arrive(s) {
    const at = s.where(s.x, S.at), spot = at.f > 0.6 ? at.next : at.spot, id = World.leg(at.age, spot);
    if (id === S.leg) return;
    const had = S.leg; S.leg = id;
    if (id[0] === 'x') { if (S.quest && S.quest.state !== 'got') ask(null); return; }
    const p = Eras.SPOT[id], first = spot === 0, key = `${at.age}/${id}`;
    if (s.rewinding || S.legs.has(key)) return;
    S.legs.add(key); if (!S.been.includes(id)) S.been.push(id);
    V.title(...heading(p, first));
    S.soon = first || spot === 1 ? heading(planOf(at.age).places[spot + 1]) : heading(planOf(at.age + 1).places[0], true); S.soonAt = 3;
    if (had) Sound.arrive();
    Sound.place(id);
  }
  function look(s) {
    if (S.quest || !S.leg || S.leg[0] === 'x' || s.rewinding) return;
    const p = Eras.SPOT[S.leg], age = Math.max(S.base, World.nearby(s.where(s.x, S.at), S.leg)); if (!S.over.has(age)) quest(age, planOf(age).places.indexOf(p));
  }
  function quest(age, spot) {
    const q = planOf(age);
    if (q.quest.slot < spot) { S.over.add(age); return; }
    ask({ id: q.find.id, age, state: q.fresh ? 'find' : 'again' });
  }
  function ask(q) {
    S.quest = q;
    const el = $('d-quest');
    el.classList.toggle('on', !!q);
    if (!q) return;
    el.classList.toggle('got', q.state === 'got');
    $('d-quest-tag').textContent = q.state === 'got' ? (q.bomb ? 'PAST YOU IS IN IT TOO' : 'IN YOUR MUSEUM') : q.state === 'again' ? (Save.data.drift.found[q.id] & 2 ? 'FIND AGAIN' : 'NOW WITH PAST YOU') : 'FIND';
    $('d-quest-name').textContent = Eras.FIND[q.id].name.toUpperCase();
    const c = $('d-quest-pic'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    V.corners(g, c.width / 2, c.height / 2, c.width / 2 - 4, c.height / 2 - 4, 16, 4, '#ffffff'); Finds.draw(g, q.id, c.width / 2, c.height / 2, c.width * 0.86, '#e2ddf6', '#12101f');
  }

  const known = (id) => Save.data.drift.seen[id] || 0;
  function learn(id) { if (!S.pilot) { Save.data.drift.seen[id] = Math.min(2, known(id) + 1); Save.save(); } }
  function tell(mark, name, text, color, urgent, wide, more) {
    const m = Object.assign({ wide, mark: MARK[mark] || (mark === 'past' ? past() : ITEM[mark] ? S.host.itemIcon(ITEM[mark], true) : icon(mark)), name, text, color: color || '#ffffff', wait: 0 }, more);
    if (!urgent) { TALK.list.push(m); return; }
    const cut = TALK.msg && TALK.msg.keep && TALK.left > 2 ? [TALK.msg] : [];
    hush(); TALK.list.unshift(m, ...cut); TALK.left = TALK.gap = 0;
  }
  function teach(id, urgent, quiet) {
    if (S.met.has(id) || known(id) >= 2) return;
    S.met.add(id);
    const [mark, name, text] = LESSON[id];
    tell(mark, name, text(), '', urgent, false, { id, quiet });
  }
  function sift(ok) { TALK.list = TALK.list.filter((m) => { if (ok(m)) return true; if (m.id) S.met.delete(m.id); return false; }); }
  const clear = () => sift((m) => m.keep);
  const calm = (s) => !s.shadow && ![s.ghosts, s.clocks, s.walls, s.traps, s.mirrors].some((list) => list.some((q) => !q.gone && !q.hit && q.x > s.x - 40 && q.x - s.x < 760 && Math.abs(q.y - s.y) < 260));
  function stale(dt) {
    for (const m of TALK.list) m.wait += dt;
    sift((m) => m.wait < (m.life || STALE));
  }
  function taught(id) { learn(id); if (id === 'record' && !known('gate')) learn('gate'); }
  function hush() {
    if (TALK.msg && TALK.msg.id && TALK.read < READ) S.met.delete(TALK.msg.id);
    TALK.msg = null; TALK.now = ''; $('coach').classList.remove('on'); $('radar').classList.remove('point');
  }
  function talk(dt) {
    stale(dt);
    if (TALK.left > 0) {
      const had = TALK.read; TALK.read += dt;
      if (had < READ && TALK.read >= READ && TALK.msg && TALK.msg.id) taught(TALK.msg.id);
      if ((TALK.left -= dt) <= 0) { hush(); TALK.gap = BREATH; }
      return;
    }
    if ((TALK.gap -= dt) > 0 || !TALK.list.length) return;
    const easy = calm(S.sim), at = TALK.list.findIndex((q) => !q.quiet || easy);
    if (at < 0) return;
    const m = TALK.list.splice(at, 1)[0];
    TALK.msg = m; TALK.read = 0;
    TALK.now = m.name; TALK.left = 2.4 + (m.name.length + m.text.length) * 0.042;
    $('coach-ic').innerHTML = m.mark; $('coach-name').textContent = m.name; $('coach-name').style.color = m.color; $('coach-text').textContent = m.text;
    $('coach').classList.toggle('wide', !!m.wide); $('coach').classList.add('on'); $('radar').classList.toggle('point', /^RADAR/.test(m.name));
  }
  function meet(id, at) {
    if (S.met.has(id)) return;
    S.met.add(id);
    const it = ITEM[id], bad = it.kind === 'avoid', name = bad ? `AVOID: ${it.name}` : it.name, old = known(id) >= 2;
    if (at && (!old || S.sim.leadOf(S.sim.n) === id)) V.say(at, it.name, bad ? V.DANGER : it.color);
    if (old) return;
    if (SAID[id] && known(SAID[id]) < 2) { learn(id); return; }
    tell(id, name, it.text, bad ? '#ff8a80' : it.color, false, false, { id, quiet: id === 'shard' });
  }
  function spot(s) {
    const edge = V.camX + V.vw * 0.84;
    if (V.tag && V.tag.life > 0.6) return;
    const see = (id, list, ok) => {
      if (S.met.has(id)) return;
      for (const q of list) if (q.x < edge && q.x > s.x + 60 && q.y > 0 && Math.abs(q.y - V.camY) < V.vh / 2 - 60 && (!ok || ok(q))) { meet(id, q); return; }
    };
    const line = s.n > 1 && !s.cross && s.lineOf(s.n - 1);
    for (const q of s.frames) if (!q.waiting && !q.taken && q.x < V.camX + V.vw * 1.3 && q.x > s.x + 200) { teach('frame'); if (q.close) teach('guest'); }
    if (s.cross) return;
    if (line) { teach('line', s.n === 2); if (s.n > 2 || s.progress > 0.3) see('shard', s.shards, (q) => !q.taken); if (s.n > 2 && Save.data.radar) teach('radar', false, true); }
    see('clock', s.clocks); see('amber', s.ambers); see('wall', s.walls); see('mirror', s.mirrors, (q) => q.axis > 0);
    for (const q of s.traps) if (!q.hit) see(q.type, [q]);
    for (const q of s.gems) if (!q.taken && !S.met.has(q.twin ? 'fork' : q.type)) see(q.twin ? 'fork' : q.type, [q]);
    const first = s.n === 1 && known('line') < 2;
    for (const q of s.gates) if (q.x < (first ? s.x + 1300 : edge) && q.x > s.x + 60) { if (first && !S.met.has('record')) { teach('record'); S.met.add('gate'); } else meet('gate', { x: q.x, y: q.y1, r: 44 }); }
  }

  function around(s, fx) {
    const first = !Save.data.drift.round;
    tell('round', 'ONCE AROUND TIME', first ? 'All eight eras in one flight. The mark is in your museum' : 'All eight eras in one flight, again', '#ffe07a', true, true);
    Eras.ERA.forEach((e, i) => V.ring(s.x, s.y, World.TINTS[(S.base + i) % ROUND][0], 14 + i * 16, 110 + i * 46, 1.1 + i * 0.12, 4));
    V.pop('#ffe07a', 0.2); fx.best(); Music.lift(); S.host.vibrate([30, 40, 30]); light();
    if (S.pilot && !S.keep) return;
    if (first) { S.round = true; Object.assign(Save.data.drift, { round: true, open: ROUND - 1, tries: Math.max(1, Save.data.drift.tries) }); Save.save(); }
  }
  const FLOATS = () => [['CLOSE CALL', '#ffffff', 17], ['A LIGHT BACK', '#ffffff', 18], ['ALL OF THEM: A LIGHT BACK', V.COL.shard, 20], ['ALL OF THEM: +3 COINS', V.COL.shard, 20], ['SHAKEN OFF', '#ffffff', 18], ['1 PAST YOU GONE', V.COL.rewind, 16], ['CAUGHT', V.COL.hunt, 18], ['PAST YOU GOT IN THE PICTURE', S.look.ghost, 17], ['JUPITER FLINGS YOU ON', '#5cffb0', 19], ['JUPITER HOLDS YOU BACK', '#c9c2ea', 19]]
    .concat(PERK_INFO.map((p) => [p.name, '#ffffff', 22]), DRIFT_ITEMS.map((i) => [i.name, V.COL[i.id] || i.color, 20]));
  const twice = (it) => it.text.replace(/, \ds$/, '');
  const light = () => { S.lit = 2.2; $('dhud').classList.add('lit'); };
  const LABEL = { FACT: '#8dffc8', THEORY: '#c9b8ff', FORECAST: '#a9d4ff' };
  const HEARD = {
    gem(e, s, fx) { V.burst(e.x, e.y, V.COL.gem, 14, 230, 0.6, 5, 160); V.ring(e.x, e.y, V.COL.gem, 12, 62, 0.45, 3); fx.gem(e.flow); S.gems.push(S.log.length); S.host.vibrate(12); teach('back'); light(); },
    shard(e, s, fx) { V.burst(e.x, e.y, V.COL.shard, 5, 130, 0.4, 3.4, 160); fx.shard(); },
    light(e, s, fx) { V.ring(s.x, s.y, '#ffffff', 60, 24, 0.6, 3); V.float(s.x, s.y - 52, 'A LIGHT BACK', '#ffffff', 18); fx.pass(); },
    graze(e, s, fx) { V.float(e.x + 20, e.y - 34, 'CLOSE CALL', '#ffffff', 17); V.burst(e.x, e.y, '#ffffff', 7, 200, 0.35, 3); fx.graze(); teach('close', false, true); },
    power(e, s, fx) {
      const c = V.COL[e.power];
      V.burst(e.x, e.y, c, 26, 320, 0.8, 5, 160); V.ring(e.x, e.y, c, 16, 210, 0.7, 5); V.pop(c, 0.14); V.float(s.x + 60, s.y - 56, ITEM[e.power].name, c, 20);
      fx[{ truce: 'revive', leap: 'warp' }[e.power] || e.power]();
    },
    gift(e, s, fx) { const c = V.COL[e.power]; for (const m of TALK.list.concat(TALK.msg || [])) if (m.later === e.power) { m.text = twice(ITEM[e.power]); if (m === TALK.msg) $('coach-text').textContent = m.text; } V.ring(s.x, s.y, c, 16, 210, 0.7, 5); V.pop(c, 0.14); V.float(s.x + 60, s.y - 56, ITEM[e.power].name, c, 20); fx[{ truce: 'revive', leap: 'warp' }[e.power] || e.power](); light(); },
    erase(e) { V.float(e.x, e.y - 30, '1 PAST YOU GONE', V.COL.rewind, 16); V.burst(e.x, e.y, S.look.ghost, 16, 190, 0.6, 4); V.ring(e.x, e.y, V.COL.rewind, 8, 70, 0.5, 3); },
    fade(e) { V.burst(e.x, e.y, S.look.ghost, 8, 120, 0.5, 3); },
    ally(e) { V.ring(e.x, e.y, V.COL.truce, 8, 60, 0.5, 3); },
    truceEnd(e, s, fx) { fx.phaseEnd(); },
    caught(e, s, fx) { V.burst(e.x, e.y, V.COL.hunt, 20, 260, 0.7, 5); V.ring(e.x, e.y, V.COL.hunt, 10, 90, 0.5, 4); V.float(e.x, e.y - 30, 'CAUGHT', V.COL.hunt, 18); fx.caught(e.n); },
    trap(e, s, fx) { V.burst(e.x, e.y, V.COL[e.kind], 18, 240, 0.6, 5); V.kick(8); fx[e.kind](); V.float(s.x + 60, s.y - 56, ITEM[e.kind].name, V.COL[e.kind], 20); },
    split(e) { V.ring(e.x, e.y, V.COL.echo, 6, 70, 0.6, 4); V.burst(e.x, e.y, V.COL.echo, 12, 160, 0.6, 4); },
    shadow(e, s, fx) { fx.nemesis(); if (S.phase === 'fly') meet('shadow', { x: s.x + 220, y: s.y - 30 }); },
    shaken(e, s, fx) { V.float(s.x, s.y - 50, 'SHAKEN OFF', '#ffffff', 18); fx.pass(); },
    wrap(e, s, fx) {
      V.burst(e.x, e.from, V.COL.warp, 16, 260, 0.6, 5); V.ring(e.x, e.y, V.COL.warp, 10, 120, 0.6, 4); V.pop(V.COL.warp, 0.1); fx.wrap();
      s.py = s.y; V.camY += Math.sign(s.y - e.from) * Math.min(Math.abs(s.y - e.from), V.slack);
      if (S.touch) { S.touch.from = s.y; S.touch.y0 = S.touch.y; }
    },
    gate(e, s, fx) {
      V.ring(e.x, e.y, '#ffffff', 40, 620, 1.1, 5); V.pop('#ffffff', 0.16); Music.lift();
      if (!e.perk) { fx.pass(); return; }
      const p = V.PERK[e.perk] || ITEM[e.perk], gift = !V.PERK[e.perk], now = s.n > 1 || known('line') >= 2;
      V.burst(e.x, e.y, V.tint(s), 34, 380, 0.9, 5, 120); V.float(s.x + 40, s.y - 64, p.name, gift ? p.color : '#ffffff', 22);
      fx.gate(); if (gift && !e.later) fx[{ truce: 'revive', leap: 'warp' }[e.perk] || e.perk](); else fx.perk(); S.host.vibrate(20);
      if (gift) { tell(e.perk, `${p.name}, TWICE AS LONG`, e.later ? 'It starts when you are back from space' : twice(p), p.color, true, false, { keep: true, life: 25, later: e.later ? e.perk : '' }); light(); return; }
      tell(p.icon, e.perk === 'light' ? 'HALF A LIGHT' : `${p.name}: YOURS FOR THIS FLIGHT`, e.perk === 'light' ? 'The bar for a new light fills up by half' : PERK_TEXT[e.perk], '', now, false, { quiet: !now, keep: true, life: 25 });
      $('d-perks').innerHTML = s.perks.map((id) => `<i role="img" aria-label="${V.PERK[id].name}: ${PERK_TEXT[id]}">${icon(V.PERK[id].icon)}<small>${V.PERK[id].name}</small></i>`).join('');
      light();
    },
    stretch(e, s, fx) {
      if (e.fresh && e.n > 1) fx.era();
      if (S.base && e.fresh && e.age === S.base + ROUND) around(s, fx);
      if (e.n % 4 === 3) World.shower(4);
    },
    cross(e, s, fx) {
      const c = Eras.CROSS[e.era], id = 'x' + c.id, fact = S.facts.shift();
      S.been.push(id); fx.pass();
      clear();
      if (known(id) < 2 && !S.met.has(id)) { S.met.add(id); learn(id); tell(c.icon, c.name.toUpperCase(), c.tell, '#ffe3b8', true, true); if (fact) S.facts.unshift(fact); }
      else if (fact) { const f = Eras.FIND[fact]; tell('frame', `${f.name.toUpperCase()} · ${f.label}`, f.fact, LABEL[f.label], true, true); }
      else V.title(c.name, 'BETWEEN THE ERAS', '#d9d3f5');
      light();
    },
    worm(e, s, fx) {
      const q = s.cross, home = s.age + 1 === S.base + ROUND;
      V.mouth = { x: V.X(q.x), y: V.Y(q.cy), r: q.r * V.s }; V.door = 0.001; V.pop('#d8ccff', 0.3); Music.lift(); S.host.vibrate(30);
      if (fx !== SILENT) Sound.door();
      clear();
      if (home) around(s, fx); else tell('worm', `LAP ${s.lap + 2}: TIME STARTS OVER`, 'Your old paths came with you', '#c9b8ff', true);
    },
    sweep(e, s, fx) { V.float(s.x + 60, s.y - 60, e.light ? 'ALL OF THEM: A LIGHT BACK' : 'ALL OF THEM: +3 COINS', V.COL.shard, 20); V.ring(s.x, s.y, V.COL.shard, 20, 220, 0.8, 4); V.pop(V.COL.shard, 0.14); fx.gate(); S.host.vibrate(20); light(); },
    sling(e, s, fx) { V.float(s.x + 60, s.y - 60, e.fast ? 'JUPITER FLINGS YOU ON' : 'JUPITER HOLDS YOU BACK', e.fast ? '#5cffb0' : '#c9c2ea', 19); if (e.fast) { fx.warp(); V.pop('#5cffb0', 0.12); } else fx.pass(); },
    shot(e, s, fx) {
      const f = Eras.FIND[e.id];
      S.got.push({ id: e.id, bomb: e.bomb, fresh: e.fresh }); if (!S.pilot || S.keep) Save.keepFind(e.id, e.bomb, S.got.length === 1);
      if (e.fresh) S.facts.push(e.id);
      if (fx !== SILENT) Sound.shutter();
      const box = $('d-quest-pic').getBoundingClientRect(); V.snap(e, { x: box.left + box.width / 2 || 40, y: box.top + box.height / 2 || 160, w: box.width || 44 });
      V.pop('#ffffff', 0.2); S.host.vibrate(18);
      ask({ id: e.id, age: e.age, state: 'got', bomb: e.bomb }); S.quest.until = 6; light();
      if (e.bomb) V.float(e.x, e.y - 74, 'PAST YOU GOT IN THE PICTURE', S.look.ghost, 17);
      S.met.add('frame'); S.over.add(e.age);
    },
    missed(e) { S.over.add(e.age); ask(null); },
    hit(e, s, fx) {
      S.hold = 0.11; V.kick(16); V.pop(S.look.ghost, 0.3); V.ring(e.x, e.y, '#ffffff', 6, 130, 0.5, 5); V.burst(e.x, e.y, Render.skinSolid(S.look.skin), 30, 380, 0.8, 5);
      S.hits.push([e.x, e.y]); fx.zap(); Music.rewind(); S.host.vibrate(30); light();
      if (!e.lights) tell('hit', 'NO LIGHTS LEFT', 'The next hit ends the flight. Shards and close calls bring one back', '#ff8a80', true); else teach('hit', true);
    },
    resume(e, s) { V.ring(s.x, s.y, '#ffffff', 90, 20, 0.5, 3); if (S.touch) { S.touch.from = s.y; S.touch.y0 = S.touch.y; } },
    end(e, s, fx) { V.kick(26); V.pop('#ffffff', 0.4); V.burst(e.x, e.y, Render.skinSolid(S.look.skin), 90, 520, 1.6, 6); V.ring(e.x, e.y, '#ffffff', 10, 420, 1.3, 6); S.hits.push([e.x, e.y]); fx.death(); S.host.vibrate([60, 40, 120]); },
  };

  function steer(s) {
    const up = S.keys.ArrowUp || S.keys.KeyW, down = S.keys.ArrowDown || S.keys.KeyS, t = S.touch;
    if (up || down) return (down ? 1 : 0) - (up ? 1 : 0);
    if (!t) return 0;
    if (Save.data.driftHold) return t.y < V.h / 2 ? -1 : 1;
    let want = t.from + ((t.y - t.y0) * 1.5) / V.s;
    if (!s.warping && (want < D.EDGE || want > D.H - D.EDGE)) { want = want < D.EDGE ? D.EDGE : D.H - D.EDGE; t.from = want; t.y0 = t.y; }
    return Math.round(Math.max(-1, Math.min(1, (want - s.y - s.vy * 0.1) / 38)) * 16) / 16;
  }
  function record(s) {
    if (s.rewinding) {
      while (S.log.length > 2 && S.log[S.log.length - 2] > s.x) S.log.length -= 2;
      S.logAt = Math.min(S.logAt, s.x + S.logGap);
      return;
    }
    if (s.x < S.logAt) return;
    S.log.push(s.x, s.y); S.logAt = s.x + S.logGap;
    if (S.log.length <= LOG_MAX) return;
    const half = [];
    for (let i = 0; i < S.log.length; i += 4) half.push(S.log[i], S.log[i + 1]);
    S.log = half; S.logGap *= 2; S.gems = S.gems.map((i) => (i >> 2) * 2);
  }
  function advance(dt, silent) {
    const s = S.sim;
    S.acc += dt;
    while (S.acc >= D.DT) {
      S.acc -= D.DT; s.px = s.x; s.py = s.y;
      s.update(S.pilot ? S.pilot.turn(s) : steer(s));
      if (s.events.length) for (const e of s.drain()) if (HEARD[e.type]) HEARD[e.type](e, s, silent ? SILENT : Sfx);
      record(s);
      if (S.hold > 0) { S.acc = 0; s.px = s.x; s.py = s.y; break; }
      if (!s.alive) { S.phase = 'dying'; S.slow = DYING; break; }
    }
  }

  function flight() {
    const s = S.sim, t = s.stats;
    return { round: S.round, held: S.held, from: S.base, been: S.been.slice(), finds: S.got.slice(), bombs: t.bombs, far: metres(s.x), era: s.reached, sec: s.liveSec, coins: s.coins, ride: t.bestRide, rings: t.rings, allies: t.allies, steady: t.steady };
  }
  function finish() {
    if (S.phase === 'end' || !S.sim) return;
    S.phase = 'end'; S.draw = 0; S.drawn = false; S.endAt = performance.now(); S.touch = null; S.keys = {};
    const s = S.sim, f = flight(), res = S.host.settle(f), next = s.lap ? null : Eras.ERA[s.era + 1], left = metres(s.startOf((s.age - S.base + 1) * D.ERA_EVERY + 1)) - f.far, at = s.where(s.x, S.at);
    S.dist = f.far; V.card = V.tag = null; V.floats.length = 0;
    $('fl-era').textContent = `${s.cross ? 'BETWEEN THE ERAS' : Eras.ERA[at.era].name.toUpperCase()} · ${yearOf(at).toUpperCase()}`;
    Sound.stop();
    const why = ENDS[s.killer] || ['STILL OUT THERE', 'You ended this flight yourself'];
    $('fl-title').textContent = why[0]; $('fl-why').textContent = why[1]; hush();
    $('fl-dist').textContent = '0';
    $('fl-best').textContent = S.base ? `You started from ${Eras.ERA[S.base].from}. Best distance counts from the beginning` : res.best && res.was ? `NEW BEST · ${say(f.far - res.was)} further than ever` : res.best ? 'Your first flight. Now beat it' : next && left > 0 && left < 420 ? `${next.name} was only ${say(left)} away` : `Best ${say(Save.data.drift.best)}`;
    $('fl-best').classList.toggle('up', res.best && res.was > 0);
    showGot();
    $('fl-next').textContent = Save.nextFlight(nextEra());
    const time = `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, '0')}`;
    $('fl-stats').innerHTML = [[s.stats.gems, 'gems'], [s.stats.grazes, 'close calls'], [time, 'in the air'], [`+${say(res.earned)}`, 'coins']].map(([a, b]) => `<div><b>${a}</b><small>${b}</small></div>`).join('');
    S.host.show('flight');
    if (res.best && res.was) setTimeout(() => Sfx.best(), 300); else if (res.news) setTimeout(() => Sfx.coin(), 700);
  }
  function nextEra() {
    const e = Save.data.drift.era + 1, first = Save.data.drift.flights >= 3 && Save.data.drift.open >= 2 ? D.BRISK : D.FIRST, names = Eras.ERA.map((x) => x.from);
    return { name: e < 8 ? names[e] : '', far: e < 8 ? metres(first + D.SOON + (2 * e - 2) * D.LEN + e * D.CROSS) : 0, names };
  }
  function showGot() {
    const list = S.got.filter((q, i) => S.got.findIndex((x) => x.id === q.id) === i), box = $('fl-finds');
    box.classList.toggle('hidden', !list.length);
    if (!list.length) return;
    $('fl-finds-head').textContent = list.some((q) => q.fresh) ? 'NEW IN THE MUSEUM' : 'PICTURES TAKEN AGAIN';
    $('fl-finds-row').innerHTML = '';
    const pick = (q) => { const f = Eras.FIND[q.id]; $('fl-find-name').innerHTML = `${f.name} <i class="tag ${f.label.toLowerCase()}">${f.label}</i>`; $('fl-find-fact').textContent = f.fact; [...$('fl-finds-row').children].forEach((b, i) => { b.classList.toggle('on', list[i] === q); b.setAttribute('aria-pressed', String(list[i] === q)); }); };
    for (const q of list) {
      const b = document.createElement('button'), c = document.createElement('canvas'), f = Eras.FIND[q.id];
      b.dataset.tip = f.name; b.setAttribute('aria-label', f.name); c.width = 132; c.height = 104; b.appendChild(c); $('fl-finds-row').appendChild(b);
      Finds.photo(c, q.id, q.bomb ? S.look.ghost : ''); b.addEventListener('click', () => pick(q));
    }
    pick(list[list.length - 1]);
  }
  function portrait(p) {
    const c = $('fl-line'), r = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = r.width, h = r.height, L = S.log;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'), sim = S.sim;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (L.length < 6) return;
    let lo = 1e9, hi = -1e9;
    for (let i = 1; i < L.length; i += 2) { lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]); }
    const x0 = L[0], x1 = L[L.length - 2], mid = (lo + hi) / 2, span = Math.max(260, hi - lo);
    const X = (x) => 12 + ((x - x0) / (x1 - x0)) * (w - 24), Y = (y) => h / 2 + ((y - mid) / span) * (h - 34), glow = (n) => World.TINTS[sim.eraOf(n)][0];
    const grad = g.createLinearGradient(12, 0, w - 12, 0);
    for (let n = 1; n <= Math.min(80, sim.n); n++) {
      const at = (sim.startOf(n) - x0) / (x1 - x0);
      if (at < 0 || at > 1) continue;
      grad.addColorStop(at, glow(n));
      if (n > 1 && glow(n) !== glow(n - 1)) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(X(sim.startOf(n)), 0, 1, h); }
    }
    grad.addColorStop(1, glow(sim.n));
    g.save(); g.beginPath(); g.rect(0, 0, 12 + (w - 24) * p, h); g.clip();
    g.strokeStyle = grad; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [width, a] of [[11, 0.12], [5, 0.25], [1.8, 1]]) {
      g.lineWidth = width; g.globalAlpha = a; g.beginPath();
      for (let i = 0; i < L.length; i += 2) if (i && Math.abs(L[i + 1] - L[i - 1]) < D.JUMP) g.lineTo(X(L[i]), Y(L[i + 1])); else g.moveTo(X(L[i]), Y(L[i + 1]));
      g.stroke();
    }
    g.globalAlpha = 1;
    const mark = (x, y, q, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x, y - q * 1.5); g.lineTo(x + q, y); g.lineTo(x, y + q * 1.5); g.lineTo(x - q, y); g.fill(); };
    for (const i of S.gems) if (i < L.length) mark(X(L[i]), Y(L[i + 1]), 2.6, V.COL.gem);
    for (const [x, y] of S.hits) mark(X(Math.max(x0, Math.min(x1, x))), Y(y), 4, S.look.ghost);
    g.restore();
    if (p >= 1) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(x1), Y(L[L.length - 1]), 3.6, 0, Math.PI * 2); g.fill(); }
  }

  function hud(s, x, real) {
    spot(s); arrive(s); look(s); status(s); talk(real);
    if (S.soon && (S.soonAt -= real) < 0 && !V.prime(S.soon)) S.soon = null;
    if (S.quest && S.quest.until && (S.quest.until -= real) <= 0) ask(null);
    const d = say(metres(x)), dr = Save.data.drift;
    if (d !== S.shown) { S.shown = d; $('d-dist').textContent = d; }
    if (S.lit > 0 && (S.lit -= real) <= 0) $('dhud').classList.remove('lit');
    if (dr.best && !S.base && !S.beat && metres(x) > dr.best) {
      S.beat = true; light(); $('d-best').textContent = 'NEW BEST';
      V.float(s.x + 60, s.y - 70, 'FURTHER THAN EVER', '#ffffff', 22); Sfx.best();
    }
  }
  const POWERS = [['phase', D.PHASE], ['stasis', D.STASIS], ['hunt', D.HUNT], ['truce', D.TRUCE], ['leap', D.LEAP], ['warp', D.WARP], ['haste', D.HASTE], ['dark', D.DARK]];
  function put(key, value, fn) { if (S.panel[key] === value) return false; S.panel[key] = value; fn(value); return true; }
  function status(s) {
    const at = s.where(s.x, S.at), year = yearOf(at), spaced = (at.spot === 3 && at.f < 0.5) || (at.spot === -1 && at.f < 0.5) || (at.next === 3 && at.f >= 0.5);
    if (year !== S.year) { if (S.year && performance.now() - S.tickAt > 62 && !S.quiet) { S.tickAt = performance.now(); Sound.year(s.rewinding); } S.year = year; }
    put('where', `${spaced ? 'SPACE' : (Eras.ERA[at.era].tag || Eras.ERA[at.era].name).toUpperCase()} · ${year.toUpperCase()}`, (v) => { $('d-where').textContent = v; });
    const pips = `${s.lights}/${s.maxLights}`;
    if (put('pips', pips, () => { $('d-pips').innerHTML = Array.from({ length: s.maxLights }, (_, i) => `<i${i < s.lights ? ' class="on"' : ''}></i>`).join(''); $('d-lights').setAttribute('aria-label', `${s.lights} of ${s.maxLights} lights left`); $('d-lights').classList.toggle('low', !s.lights); })) light();
    put('spark', s.lights < s.maxLights ? Math.round(Math.min(1, s.spark / s.lightCost) * 20) : -1, (v) => { $('d-spark').style.width = Math.max(0, v) * 5 + '%'; $('d-spark').parentNode.classList.toggle('hidden', v < 0); });
    put('back', s.cross ? 0 : s.line.gems.length, (v) => { $('d-back').classList.toggle('hidden', !v); $('d-back-n').textContent = v; });
    const q = s.cross, lost = !!q && q.lost > 0;
    put('sweep', q ? `${q.got}/${q.all}/${lost}/${s.lights < s.maxLights}` : '', (v) => {
      $('d-sweep').classList.toggle('hidden', !v);
      if (!v) return;
      const done = q.got === q.all;
      $('d-sweep').classList.toggle('lost', lost && !done); $('d-sweep-n').textContent = `${q.got}/${q.all}`;
      $('d-sweep-say').textContent = done ? 'ALL OF THEM' : lost ? 'SHARDS' : s.lights < s.maxLights ? 'TAKE ALL: 1 LIGHT' : 'TAKE ALL: 3 COINS';
    });
    const on = POWERS.filter(([id]) => s[id + 'Until'] > s.clock);
    put('on', on.map((q) => q[0]).join(), () => { $('d-powers').innerHTML = on.map(([id]) => { const it = ITEM[id === 'dark' ? 'blackout' : id]; return `<span class="d-power${it.kind === 'avoid' ? ' bad' : ''}" style="--c:${it.color}">${S.host.itemIcon(it, true)}${it.name}<i></i></span>`; }).join(''); });
    on.forEach(([id, len], i) => { const el = $('d-powers').children[i]; if (el) el.lastChild.style.transform = `scaleX(${Math.min(1, (s[id + 'Until'] - s.clock) / (s.spans[id] || len * D.HZ)).toFixed(3)})`; });
  }
  function how(list) {
    const row = (mark, name, text) => `<li class="gi">${mark}<span class="gi-t"><b>${name}</b><small>${text}</small></span></li>`;
    const perks = S.sim ? S.sim.perks.map((id) => row(icon(V.PERK[id].icon), V.PERK[id].name, PERK_TEXT[id])).join('') : '';
    $('pause-where').textContent = S.sim ? `STRETCH ${S.sim.n}` : '';
    list.innerHTML = HOW.map(([m, name, text]) => row(MARK[m] || (m === 'past' ? past() : S.host.itemIcon(ITEM[m], true)), name, text)).join('') + (perks ? `<li class="gi-mine"><div class="gi-head"><b>YOUR PERKS</b><small>Until this flight ends</small></div><ul>${perks}</ul></li>` : '');
  }
  function pace(real) {
    S.times.push(real);
    if (S.times.length < 90) return;
    const slow = S.times.sort((a, b) => a - b)[60];
    S.times.length = 0;
    if (slow > 0.0225 && V.quality > 0.5 && !document.hidden) { V.quality = Math.max(0.5, V.quality - 0.2); V.resize(); }
  }
  function frame(real, paused) {
    const s = S.sim;
    let dt = paused || S.phase === 'end' ? 0 : real;
    if (S.hold > 0 && !paused) { S.hold -= real; dt = 0; }
    if (S.phase === 'dying' && !paused) { S.slow -= real; dt = real * 0.35; if (S.slow <= 0) { finish(); dt = 0; } }
    if (S.phase === 'fly' && dt) advance(dt);
    const f = S.phase === 'fly' && S.hold <= 0 ? S.acc / D.DT : 1, x = s.px + (s.x - s.px) * f, y = s.py + (s.y - s.py) * f, flying = S.phase === 'fly' && !paused;
    if (S.phase === 'end') { S.draw = Math.min(1, S.draw + real / 1.5); const p = 1 - Math.pow(1 - S.draw, 3); if (S.draw < 1 || !S.drawn) { portrait(p); $('fl-dist').textContent = say(Math.floor(S.dist * p)); } S.drawn = S.draw >= 1; }
    const goal = s.cross ? 0 : s.leaping ? 1 : Math.min(1, Math.max(0.05, s.heat(Math.max(0, s.progress)) * 0.72 + (s.flow / D.FLOW_MAX) * 0.34));
    S.heat += (goal - S.heat) * Math.min(1, dt * 0.9);
    if (S.phase !== 'end') World.follow(s.where(x, S.at), paused ? 0 : real, s);
    World.tick(paused ? 0 : real); Space.tick(paused ? 0 : real, s); Sound.tick(real, s, S.phase === 'fly' && !paused);
    V.tick(paused ? 0 : dt || real * 0.2, s);
    V.look(s, x, y, paused ? 0 : real);
    if (flying) hud(s, x, real);
    V.draw(s, f, { skin: S.look.skin, ghost: S.look.ghost, form: S.look.form, hide: !s.alive, quiet: !flying, radar: Save.data.radar && S.phase === 'fly' });
    const heat = Math.round((1 + 9 * S.heat) * 2) / 2;
    Music.mood(S.phase === 'end' || paused ? 'hush' : 'play', heat, s.inAmber || s.frozen, s.hasted, s.dark, S.phase === 'dying');
    if (!paused) pace(real);
  }

  const canFull = () => !!(document.documentElement.requestFullscreen && document.fullscreenEnabled);
  function full() {
    if (!canFull()) return;
    (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
  }
  function key(e, down) {
    if (!down) { delete S.keys[e.code]; return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(Arrow|Space|Page)/.test(e.code)) e.preventDefault();
    if (e.code === 'KeyF') { if (!e.repeat) full(); return; }
    if (e.code === 'KeyM') { if (!e.repeat) { Save.data.radar = !Save.data.radar; Save.save(); } return; }
    S.keys[e.code] = true;
  }
  function bind(host) {
    S.host = host;
    const cv = $('sky');
    const end = (e) => { if (S.touch && S.touch.id === e.pointerId) S.touch = null; };
    cv.addEventListener('pointerdown', (e) => {
      if (S.phase !== 'fly') return;
      e.preventDefault(); Sfx.init();
      S.touch = { id: e.pointerId, y: e.clientY, y0: e.clientY, from: S.sim.y };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { S.touch.loose = true; }
    });
    cv.addEventListener('pointermove', (e) => { if (S.touch && S.touch.id === e.pointerId) S.touch.y = e.clientY; });
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) S.leftFull = performance.now(); });
  }

  const DriftPlay = {
    bind, begin, leave, frame, key, full, finish, song, how,
    get active() { return S.on; },
    get settled() { return S.phase === 'end' && performance.now() - S.endAt > 550; },
    escaping() { return !!document.fullscreenElement || performance.now() - S.leftFull < 500; },
    release() { S.keys = {}; S.touch = null; S.acc = 0; },
    resize() { if (S.on) { const w = V.w, h = V.h; V.resize(); if (V.w !== w || V.h !== h) World.resize(); V.look(S.sim, S.sim.x, S.sim.y, 0, true); S.drawn = false; } },
    settings() { if (S.on) V.calm = !Save.data.shake; },
    skip(seconds, stop) { for (let i = 0; i < seconds * 60 && S.phase === 'fly' && !(stop && stop(S.sim)); i++) { S.hold = 0; advance(1 / 60, true); V.tick(1 / 60, S.sim); V.look(S.sim, S.sim.x, S.sim.y, 1 / 60); } if (S.sim) { settle(); S.quiet = true; arrive(S.sim); look(S.sim); status(S.sim); S.quiet = false; } },
    sim: () => S.sim, plan: () => S.plan, keep(on) { S.keep = on; },
    fast(seconds) { const draw = V.draw; V.draw = () => {}; for (let t = 0; t < seconds && S.on; t += 1 / 60) frame(1 / 60, false); V.draw = draw; },
    bank() { if (S.phase !== 'fly' || !S.sim) return null; S.phase = 'end'; S.endAt = performance.now(); Sound.stop(); return S.host.settle(flight()); },
    eraNow() { return S.on && S.sim ? S.sim.era : Math.min(7, Save.data.drift.open); },
    fill(n) { const dr = Save.data.drift; dr.open = 7; dr.flights = Math.max(dr.flights, 60); dr.found = {}; Eras.ALL.slice().sort((a, b) => a.at - b.at).slice(0, n).forEach((f, i) => { dr.found[f.id] = i % 4 ? 1 : 3; }); dr.been = n < 48 ? Eras.PLACES.flat().filter((p, i) => i % 5 < 3).map((p) => p.id).concat(Eras.CROSS.slice(0, 4).map((c) => 'x' + c.id)) : Eras.PLACES.flat().map((p) => p.id).concat(Eras.CROSS.map((c) => 'x' + c.id)); },
    pretend(ids) { S.got = ids.map((id, i) => ({ id, bomb: i % 3 === 0, fresh: true })); },
    visit(place, cross) {
      const hit = (s) => { if (cross) return !!s.cross && s.cross.kind === cross && s.x > s.cross.x0 + 700; const at = s.where(s.x, S.at), q = planOf(at.age).places[at.spot]; return !!q && q.id === place && at.f === 0 && s.x > at.from + (at.spot + 0.16) * at.part; };
      const keep = S.pilot, free = S.sim.free; if (window.PS.Pilot) S.pilot = new window.PS.Pilot('good', 3); S.sim.free = true;
      this.skip(200, hit); S.pilot = keep; S.sim.free = free; V.parts.length = V.rings.length = V.floats.length = 0; V.shot = null;
    },
    peek() { const s = S.sim; return { on: S.on, phase: S.phase, quality: V.quality, scale: V.s, coach: TALK.now, year: S.year, leg: S.leg, quest: S.quest && { id: S.quest.id, state: S.quest.state }, got: S.got.length, sets: World.sets.size, jobs: World.jobs.length, from: World.from, to: World.to, mix: World.mix, worst: World.worst, sim: s && { x: s.x, y: s.y, vy: s.vy, n: s.n, era: s.era, lights: s.lights, alive: s.alive, coins: s.coins, hits: s.stats.hits, gems: s.stats.gems, wraps: s.stats.wraps, rewinding: s.rewinding, dark: s.dark, truce: s.truce, allies: s.allies.length, scar: !!s.scar } }; },
  };
  window.PS = Object.assign(window.PS || {}, { DriftPlay });
})();
