(function (root) {
  'use strict';
  const RULES = 5;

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
  ];

  const stageMedal = (st, value) => st.at.filter((n) => value >= n).length;

  const api = { STAGES, GOALS, STAGE_RULES: RULES, stageMedal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
