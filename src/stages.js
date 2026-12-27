(function (root) {
  'use strict';
  const RULES = 5;
  const FOREVER = 1e9;
  const HZ = 120;
  const LATE = 120;
  const APART = 180;
  const PACK_MAX = 3;

  const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;

  const GOALS = {
    gems:   { name: 'gems',        get: (s) => s.gems,                    text: (n) => `Grab ${n} gems` },
    time:   { name: 'seconds',     get: (s) => Math.floor(s.step / 120),  text: (n) => `Survive ${n} seconds` },
    score:  { name: 'points',      get: (s) => s.score,                   text: (n) => `Score ${n.toLocaleString('en-US')}` },
    mult:   { name: 'multiplier',  get: (s) => Math.min(10, s.bestChain + 1), text: (n) => `Reach a ×${n} multiplier` },
    grazes: { name: 'near misses', get: (s) => s.grazes,                  text: (n) => `Get ${n} near misses` },
    caught: { name: 'caught',      get: (s) => s.caught,                  text: (n) => `Catch ${n} past selves` },
    skims:  { name: 'skims',       get: (s) => s.skims,                   text: (n) => `Skim past ${many(n, 'trap', 'traps')}` },
    shards: { name: 'shards',      get: (s) => s.shardsGot,               text: (n) => `Collect ${n} shards` },
    wraps:  { name: 'walls',       get: (s) => s.wraps,                   text: (n) => `Fly through ${n} walls` },
    perks:  { name: 'perks',       get: (s) => s.perks.length,            text: (n) => `Collect ${many(n, 'perk', 'perks')}` },
    crowd:  { name: 'at once',     get: (s) => s.maxGhosts,               text: (n) => `Be haunted by ${n} at once` },
    combo:  { name: 'in one hunt', get: (s) => s.combo,                   text: (n) => `Catch ${n} in one hunt` },
    chapter: { name: 'chapters',   get: (s) => s.chapter,                 text: (n) => `Reach chapter ${n}` },
    rounds: { name: 'rounds',      get: () => 0,                          text: (n) => `Clear ${many(n, 'round', 'rounds')}` },
  };

  const MODS = {
    open:  { tag: 'OPEN WALLS', set: (s) => { s.warpUntil = FOREVER; } },
    live:  { tag: 'LIVE WALLS', set: (s) => { s.voltUntil = FOREVER; } },
    hunt:  { tag: 'ENDLESS HUNT', set: (s) => { s.huntUntil = FOREVER; } },
    haste: { tag: 'HASTE', set: (s) => { s.hasteUntil = FOREVER; } },
    rush:  { tag: 'FAST', twist: 'rush' },
    short: { tag: 'GHOSTS FADE', twist: 'short' },
    dark:  { tag: 'DARK' },
    miss:  { tag: 'ONE MISS' },
  };

  const STAGES = [
    { id: 'fossil1', era: 0, name: 'First steps',   goal: 'gems',   seed: 3337572567, at: [5, 9, 14], deal: ['gem'], tip: 'Grab a gem in the first half of its timer to build your multiplier.' },
    { id: 'fossil2', era: 0, name: 'Quick hands',   goal: 'mult',   seed: 3724857403, at: [4, 7, 10], deal: ['gem', 'gem', 'gem', 'rewind'], tip: 'One slow gem and the chain is gone.' },
    { id: 'fossil3', era: 0, name: 'Undo',          goal: 'time',   seed: 3724865322, at: [20, 40, 60], deal: ['gem', 'gem', 'rewind'], tip: 'Rewind erases the past self nearest to you.' },
    { id: 'fossil4', era: 0, name: 'Too close',     goal: 'grazes', seed: 56533254, at: [3, 6, 12], deal: ['gem', 'gem', 'phase'], tip: 'While phasing, flying through a ghost counts as a near miss.' },
    { id: 'fossil5', era: 0, name: 'Old bones',     goal: 'gems',   seed: 1697072708, at: [5, 9, 14], deal: ['gem', 'gem', 'gem', 'phase'], boss: 7, tip: '' },

    { id: 'stone1',  era: 1, name: 'Cold snap',     goal: 'score',  seed: 1309802733, at: [500, 850, 1250], deal: ['gem', 'gem', 'stasis'], tip: 'Stasis freezes your past. Frozen ghosts still hurt.' },
    { id: 'stone2',  era: 1, name: 'Tables turned', goal: 'caught', seed: 1401234519, at: [2, 4, 7], deal: ['gem', 'gem', 'gem', 'hunt'], tip: 'Hunt lets you catch your past selves. For once, chase them.' },
    { id: 'stone3',  era: 1, name: 'Close shaves',  goal: 'skims',  seed: 2563073189, at: [1, 2, 3], deal: ['haste', 'gem', 'echo', 'rewind'], tip: 'Fly through the red ring of a trap without touching the spikes.' },
    { id: 'stone4',  era: 1, name: 'Leftovers',     goal: 'shards', seed: 56571872, at: [3, 6, 9], deal: ['gem', 'gem', 'gem', 'rewind'], tip: 'Your past drops a shard where you once grabbed a gem.' },
    { id: 'stone5',  era: 1, name: 'Set in stone',  goal: 'time',   seed: 2802439419, at: [15, 28, 45], deal: ['gem', 'gem', 'stasis', 'gem', 'rewind'], boss: 25, tip: '' },

    { id: 'bronze1', era: 2, name: 'No walls',      goal: 'wraps',  seed: 1401267172, at: [2, 4, 6], deal: ['gem', 'gem', 'warp'], tip: 'Warp opens the walls. Leave on one side, come back on the other.' },
    { id: 'bronze2', era: 2, name: 'Hands off',     goal: 'gems',   seed: 2027902400, at: [7, 11, 16], deal: ['gem', 'volt', 'gem', 'phase'], tip: 'Touch a volt and the walls kill for 4 seconds.' },
    { id: 'bronze3', era: 2, name: 'Night flight',  goal: 'score',  seed: 1401283010, at: [350, 600, 900], deal: ['gem', 'blackout', 'gem', 'stasis'], tip: 'A dark trap hides everything far away, except the ghosts.' },
    { id: 'bronze4', era: 2, name: 'Crossroads',    goal: 'perks',  seed: 774663620, at: [1, 2, 3], deal: ['gem', 'gem', 'rewind', 'gem', 'phase'], tip: 'Every gate offers a perk. Fly into the one you want.' },
    { id: 'bronze5', era: 2, name: 'The mirror',    goal: 'gems',   seed: 1549225373, at: [5, 10, 16], deal: ['gem', 'gem', 'hunt', 'gem', 'phase'], boss: 10, tip: '' },

    { id: 'renaissance1', era: 3, name: 'Golden touch',   goal: 'score',   seed: 3041843187, at: [500, 900, 1500], perks: ['magnet', 'patience'], deal: ['gem', 'gem', 'gem', 'stasis'], tip: 'You start with Magnet and Patience. Keep the chain alive.' },
    { id: 'renaissance2', era: 3, name: 'Daredevil',      goal: 'grazes',  seed: 922618787, at: [3, 6, 11], perks: ['dare'], deal: ['gem', 'gem', 'phase', 'gem', 'rewind'], tip: 'Near misses pay triple. Fly past yourself, not away.' },
    { id: 'renaissance3', era: 3, name: 'Flying machine', goal: 'gems',    seed: 1161977098, at: [7, 12, 18], mods: ['open'], deal: ['gem', 'gem', 'gem', 'rewind', 'gem', 'phase'], tip: 'The walls never close. The shortest way may be through one.' },
    { id: 'renaissance4', era: 3, name: 'Perspective',    goal: 'chapter', seed: 1161985017, at: [2, 3, 4], mods: ['short'], deal: ['gem', 'gem', 'gem', 'phase'], tip: 'Ghosts fade after 20 seconds. Gates turn the page.' },
    { id: 'renaissance5', era: 3, name: 'Self portrait',  goal: 'score',   seed: 1014066411, at: [350, 1000, 2000], perks: ['magnet', 'net'], deal: ['gem', 'gem', 'gem', 'phase', 'gem', 'rewind'], boss: 400, tip: '' },

    { id: 'industrial1', era: 4, name: 'Full steam',    goal: 'gems',  seed: 2415254496, at: [7, 11, 15], mods: ['rush'], deal: ['gem', 'gem', 'rewind'], tip: 'Fast from the first second. Look further ahead.' },
    { id: 'industrial2', era: 4, name: 'Live wire',     goal: 'time',  seed: 1401358189, at: [15, 32, 50], mods: ['live'], deal: ['gem', 'gem', 'rewind', 'gem', 'phase'], tip: 'The walls are always live. Turn early and stay in the middle.' },
    { id: 'industrial3', era: 4, name: 'Assembly line', goal: 'gems',  seed: 3189824168, at: [6, 11, 18], mods: ['miss'], deal: ['gem', 'gem', 'gem', 'rewind', 'gem', 'phase'], tip: 'Let one gem burn out and the shift is over.' },
    { id: 'industrial4', era: 4, name: 'Clocking out',  goal: 'score', seed: 1697227077, at: [300, 600, 1100], limit: 45, deal: ['gem', 'gem', 'gem', 'phase'], tip: 'You have 45 seconds. Chain first, points follow.' },
    { id: 'industrial5', era: 4, name: 'The machine',   goal: 'gems',  seed: 2563212697, at: [5, 9, 14], mods: ['rush'], deal: ['gem', 'gem', 'rewind', 'gem', 'stasis'], boss: 6, tip: '' },

    { id: 'atomic1', era: 5, name: 'Chain reaction', goal: 'crowd',  seed: 3816471326, at: [7, 10, 14], deal: ['gem', 'echo', 'gem', 'phase'], tip: 'Here you want more ghosts. An echo trap adds two.' },
    { id: 'atomic2', era: 5, name: 'Open season',    goal: 'caught', seed: 56715391, at: [9, 12, 15], mods: ['hunt'], limit: 45, deal: ['gem', 'echo'], tip: 'Every past self is prey for 45 seconds. Echo traps bring two more.' },
    { id: 'atomic3', era: 5, name: 'Critical mass',  goal: 'time',   seed: 3337786380, at: [25, 45, 80], mods: ['haste'], deal: ['gem', 'gem', 'gem', 'rewind'], tip: 'Your past piles up right behind you. Never cross your own trail.' },
    { id: 'atomic4', era: 5, name: 'Fallout',        goal: 'gems',   seed: 3189867774, at: [7, 12, 18], mods: ['dark'], deal: ['gem', 'gem', 'phase', 'gem', 'rewind'], tip: 'You only see what is close. Ghosts still glow.' },
    { id: 'atomic5', era: 5, name: 'Meltdown',       goal: 'time',   seed: 444016065, at: [12, 28, 45], last: ['live'], deal: ['gem', 'gem', 'phase', 'gem', 'rewind'], boss: 20, tip: '' },

    { id: 'timelord1', era: 6, name: 'Déjà vu',      goal: 'gems',  seed: 3337572567, at: [5, 7, 10], mods: ['rush', 'dark'], deal: ['gem'], tip: 'Your very first stage. It got faster, and someone cut the lights.' },
    { id: 'timelord2', era: 6, name: 'No exit',      goal: 'gems',  seed: 535457724, at: [6, 11, 16], mods: ['live', 'miss'], deal: ['gem', 'gem', 'phase', 'gem', 'rewind'], tip: 'Live walls, and every gem counts.' },
    { id: 'timelord3', era: 6, name: 'Full power',   goal: 'score', seed: 2563274095, at: [1200, 3000, 5500], perks: ['magnet', 'patience', 'net', 'short', 'dare', 'long'], free: ['score'], deal: ['gem', 'gem', 'gem', 'hunt', 'gem', 'phase'], tip: 'All six perks from the start. No excuses.' },
    { id: 'timelord4', era: 6, name: 'Frenemies',    goal: 'combo', seed: 2711208539, at: [2, 3, 5], perks: ['long'], deal: ['gem', 'gem', 'echo', 'gem', 'hunt'], tip: 'Your hunts last longer. Let them gather, then take them all.' },
    { id: 'timelord5', era: 6, name: 'Three of you', goal: 'gems',  seed: 148204564, at: [4, 8, 13], deal: ['gem', 'gem', 'gem', 'phase', 'gem', 'rewind'], boss: 5, rounds: 3, tip: '' },

    { id: 'loop', era: 7, name: 'Time Loop', goal: 'rounds', seed: 0, at: [2, 4, 7], deal: ['gem'], boss: 4, loop: true, tip: '' },
  ];
  const LOOP_POWER = ['rewind', 'phase', 'stasis', 'hunt', 'warp'];

  const stageMedal = (st, value) => st.at.filter((n) => value >= n).length;
  const stageMods = (st, round) => (st.mods || []).concat(st.last && round === stageRounds(st) ? st.last : []);
  const stageRounds = (st) => (st.loop ? Infinity : st.boss ? st.rounds || 2 : 1);
  const roundTarget = (st, round) => (st.loop ? st.boss + Math.floor((round - 1) / 3) : st.boss);
  const roundGoal = (st) => GOALS[st.loop ? 'gems' : st.goal];
  const stageDeal = (st, round) => (st.loop ? ['gem', 'gem', LOOP_POWER[(round - 1) % LOOP_POWER.length], 'gem'] : st.deal);
  function stageTags(st) {
    const out = (st.mods || []).map((m) => MODS[m].tag);
    if (st.limit) out.push(st.limit + ' SECONDS');
    if (st.perks) out.push(many(st.perks.length, 'PERK', 'PERKS'));
    if (st.last) out.push(st.last.map((m) => MODS[m].tag).join(', ') + ' LAST');
    if (st.loop) out.push('ENDLESS');
    else if (st.boss) out.push(stageRounds(st) + ' ROUNDS');
    return out;
  }
  function stageOver(st, sim, round) {
    if (stageMods(st, round).includes('miss') && sim.expired) return 'miss';
    return st.limit && sim.step >= st.limit * HZ ? 'time' : '';
  }

  function delayed(track, by) {
    const n = track.end + 1 + by, hx = new Float32Array(n).fill(-1000), hy = new Float32Array(n).fill(-1000);
    hx.set(track.hx.subarray(0, track.end + 1), by); hy.set(track.hy.subarray(0, track.end + 1), by);
    return { hx, hy, end: track.end + by, from: by, round: track.round };
  }
  const roundTrack = (sim, round) => ({ hx: sim.hx.slice(0, sim.step + 1), hy: sim.hy.slice(0, sim.step + 1), end: sim.step, round });
  const hunters = (tracks) => tracks.slice(-PACK_MAX).reverse().map((t, i) => delayed(t, LATE + i * APART));

  function stageSim(Sim, st, round, tracks, seed) {
    const mods = stageMods(st, round), twist = mods.map((m) => MODS[m].twist).find(Boolean) || '';
    const sim = new Sim(seed === undefined ? st.seed : seed, RULES, twist, stageDeal(st, round));
    for (const m of mods) if (MODS[m].set) MODS[m].set(sim);
    if (st.perks) { sim.perks = st.perks.slice(); sim.deck = sim.deck.filter((p) => !st.perks.includes(p)); }
    const pack = hunters(tracks || []);
    sim.haunt = pack[0] || null;
    sim.pack = pack.slice(1).map((track) => ({ track, near: false }));
    return sim;
  }

  const api = { STAGES, GOALS, MODS, STAGE_RULES: RULES, FOREVER, stageMedal, stageMods, stageRounds, roundTarget, roundGoal, stageTags, stageOver, stageSim, roundTrack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
