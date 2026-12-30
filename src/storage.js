(function (root) {
  'use strict';
  const { STAGES, GOALS } = typeof module !== 'undefined' && module.exports ? require('./stages.js') : root.PS;
  const KEY = 'pastself.v1';
  const NAME_RE = /^[A-Za-z0-9 _.-]{2,20}$/;

  const SKINS = [
    { id: 'comet',   name: 'Comet',     color: '#5cf2ff', price: 0 },
    { id: 'lime',    name: 'Acid',      color: '#b6ff3b', price: 150 },
    { id: 'gold',    name: 'Gold Rush', color: '#ffd23f', price: 300 },
    { id: 'violet',  name: 'Ultra',     color: '#b48cff', price: 500 },
    { id: 'rose',    name: 'Rose',      color: '#ff7ad9', price: 800 },
    { id: 'ice',     name: 'Glacier',   color: '#e8f7ff', price: 1200 },
    { id: 'ember',   name: 'Ember',     color: '#ff9a3c', price: 1800, trail: 'spark' },
    { id: 'rainbow', name: 'Prism',     color: 'rainbow', price: 3000 },
    { id: 'void',    name: 'Void',      color: '#7a5cff', price: 5000, trail: 'spark' },
    { id: 'frost',   name: 'Frostbite', color: '#bfefff', price: 400, trail: 'snow',  months: [11, 0] },
    { id: 'candy',   name: 'Candy Cane', color: 'candy',  price: 600, months: [11] },
    { id: 'heart',   name: 'Heartbeat', color: '#ff4f8b', price: 500, trail: 'spark', months: [1] },
    { id: 'bloom',   name: 'Bloom',     color: '#ff9de2', price: 500, trail: 'spark', months: [3, 4] },
    { id: 'solstice', name: 'Solstice', color: '#ffb627', price: 500, trail: 'spark', months: [5, 6] },
    { id: 'pumpkin', name: 'Pumpkin',   color: '#ff8c1a', price: 500, trail: 'spark', months: [9] },
    { id: 'lord',    name: 'Time Lord', color: 'lord',    era: 6 },
    { id: 'loop',    name: 'Ouroboros', color: 'loop',    won: ['loop', 3] },
    { id: 'after',   name: 'Afterline', color: '#a8f2e4', trail: 'long', log: 'endless' },
    { id: 'starlight', name: 'Starlight', color: '#dfe6ff', trail: 'star', finds: 12 },
  ];

  const GHOSTS = [
    { id: 'crimson', name: 'Crimson',  color: '#ff3d6e', price: 0 },
    { id: 'inferno', name: 'Inferno',  color: '#ff6a1a', price: 400 },
    { id: 'phantom', name: 'Phantom',  color: '#d8d4ff', price: 900 },
    { id: 'hex',     name: 'Hex',      color: '#ff2bd6', price: 1500 },
    { id: 'blood',   name: 'Blood Moon', color: '#e01b1b', price: 2500 },
    { id: 'krampus', name: 'Krampus',  color: '#ff5050', price: 700, months: [11] },
    { id: 'wraith',  name: 'Jack-o\'',  color: '#ffa31a', price: 700, months: [9] },
    { id: 'ash',     name: 'Ash',      color: '#b4bacb', won: ['stone5', 1] },
    { id: 'molten',  name: 'Molten',   color: '#ff9468', won: ['industrial5', 1] },
  ];

  const flown = (sv) => sv.data.drift.flights > 0;
  const MISSIONS = [
    { kind: 'run',   stat: 'gems',      base: 8,   step: 6,   text: (n) => `Grab ${n} gems in one run` },
    { kind: 'run',   stat: 'grazes',    base: 3,   step: 3,   text: (n) => `Near-miss your past self ${n}× in one run` },
    { kind: 'run',   stat: 'time',      base: 30,  step: 20,  text: (n) => `Survive ${n}s in one run` },
    { kind: 'run',   stat: 'score',     base: 250, step: 250, text: (n) => `Score ${n} in one run` },
    { kind: 'run',   stat: 'bestChain', base: 3,   step: 2,   text: (n) => (n < 10 ? `Reach a ×${n + 1} multiplier` : `Chain ${n} quick gems in a row`) },
    { kind: 'run',   stat: 'ghosts',    base: 8,   step: 5,   text: (n) => `Be haunted by ${n} past selves at once` },
    { kind: 'total', stat: 'gems',      base: 40,  step: 40,  text: (n) => `Grab ${n} gems total` },
    { kind: 'total', stat: 'games',     base: 5,   step: 5,   text: (n) => `Play ${n} runs` },
    { kind: 'total', stat: 'rewinds',   base: 2,   step: 2,   text: (n) => `Collect ${n} rewind gems total` },
    { kind: 'run',   stat: 'skims',     base: 1,   step: 1,   text: (n) => (n === 1 ? 'Skim past a trap without touching it' : `Skim past ${n} traps in one run`) },
    { kind: 'total', stat: 'freezes',   base: 2,   step: 2,   text: (n) => `Freeze your past ${n}× with stasis` },
    { kind: 'run',   stat: 'shards',    base: 2,   step: 2,   text: (n) => `Collect ${n} shards in one run` },
    { kind: 'run',   stat: 'chapter',   base: 2,   step: 1,   text: (n) => `Reach chapter ${n} in one run` },
    { kind: 'total', stat: 'caught',    base: 3,   step: 3,   text: (n) => `Catch ${n} past selves with hunt` },
    { kind: 'run',   stat: 'perks',     base: 2,   step: 1, max: 6, text: (n) => `Collect ${n} perks in one run` },
    { kind: 'run',   stat: 'clean',     base: 200, step: 150, text: (n) => `Score ${n} without touching a trap` },
    { kind: 'run',   stat: 'early',     base: 7,   step: 1, max: 14, text: (n) => `Grab ${n} gems in the first 30s` },
    { kind: 'run',   stat: 'combo',     base: 2,   step: 1, max: 6, text: (n) => `Catch ${n} past selves in one hunt` },
    { kind: 'run',   stat: 'wraps',     base: 2,   step: 2,   text: (n) => `Fly through ${n} walls in one run` },
    { kind: 'run',   stat: 'crowd',     base: 5,   step: 5,   text: (n) => `Survive ${n}s with 8 past selves around` },
    { kind: 'run',   stat: 'burst',     base: 3,   step: 1, max: 6, text: (n) => `Get ${n} near misses within 5s` },
    { kind: 'run',   stat: 'powers',    base: 3,   step: 1,   text: (n) => `Grab ${n} powers in one run` },
    { kind: 'total', stat: 'medals',    base: 2,   step: 1, max: 4, text: (n) => `Win ${n} new Journey medals`, when: (sv) => sv.medalsLeft() >= 6 },
    { kind: 'total', stat: 'dailies',   base: 2,   step: 1, max: 5, text: (n) => `Finish ${n} daily runs` },
    { kind: 'run',   stat: 'flyEra',    base: 1,   step: 1, max: 7, text: (n) => `Drift to the ${n === 6 ? 'Far Future' : ERAS[n].name + (/(Age|Time)$/.test(ERAS[n].name) ? '' : ' era')}`, when: flown },
    { kind: 'run',   stat: 'flyRide',   base: 5,   step: 5, max: 25, text: (n) => `Grab ${n} shards in a row in Drift`, when: flown },
    { kind: 'run',   stat: 'flyRings',  base: 2,   step: 1, max: 8, text: (n) => `Fly through ${n} rings in one Drift`, when: flown },
    { kind: 'total', stat: 'flyFar',    base: 5000, step: 2500, max: 20000, text: (n) => `Drift ${n.toLocaleString()} in total`, when: flown },
  ];

  const RIFTS = [
    { id: 'echo',   name: 'Echo',   color: 'ghost',   price: 0 },
    { id: 'aurora', name: 'Aurora', color: '#5cffb0', price: 400 },
    { id: 'solar',  name: 'Solar',  color: '#ffd23f', price: 800 },
    { id: 'tide',   name: 'Tide',   color: '#5cf2ff', price: 1200 },
    { id: 'abyss',  name: 'Abyss',  color: '#7a5cff', price: 2000 },
    { id: 'prism',  name: 'Prism',  color: 'rainbow', price: 3500 },
  ];

  const SHAPES = [
    { id: 'ring',  name: 'Ring' },
    { id: 'swirl', name: 'Swirl', log: 'gate',     file: 'assets/fx/swirl.png' },
    { id: 'sigil', name: 'Sigil', log: 'chapter5', file: 'assets/fx/sigil.png' },
    { id: 'compass', name: 'Compass', era: 3,    file: 'assets/fx/compass.png' },
    { id: 'eclipse', name: 'Eclipse', won: ['bronze5', 1], file: 'assets/fx/eclipse.png' },
    { id: 'reactor', name: 'Reactor', won: ['atomic5', 1], file: 'assets/fx/reactor.png' },
    { id: 'lens',    name: 'Lens',    finds: 48,           file: 'assets/fx/lens.svg' },
  ];

  const SHIPS = [
    { id: 'orb',    name: 'Orb' },
    { id: 'dart',   name: 'Dart',   log: 'x10',     file: 'assets/ships/dart.png' },
    { id: 'needle', name: 'Needle', log: 'skims',   file: 'assets/ships/needle.png' },
    { id: 'manta',  name: 'Manta',  log: 'minutes', file: 'assets/ships/manta.png' },
    { id: 'flint',  name: 'Flint',  era: 1,         file: 'assets/ships/flint.png' },
    { id: 'rocket', name: 'Rocket', era: 5,         file: 'assets/ships/rocket.png' },
    { id: 'lancer', name: 'Lancer', won: ['fossil5', 1],      file: 'assets/ships/lancer.png' },
    { id: 'talon',  name: 'Talon',  won: ['renaissance5', 1], file: 'assets/ships/talon.png' },
    { id: 'warden', name: 'Warden', won: ['timelord5', 1],    file: 'assets/ships/warden.png' },
    { id: 'voyager', name: 'Voyager', finds: 30,              file: 'assets/ships/voyager.svg' },
  ];

  const TRACKS = [
    { id: 'orbital',   name: 'Orbital Graveyard',  by: 'vitalezzz',   color: '#7a8cff', key: 0,  len: 1881614 / 44100, file: 'assets/music/orbital.mp3',   era: 0 },
    { id: 'synthwave', name: 'Synth Wave',         by: 'Pro Sensory', color: '#ff7ad9', key: 0,  len: 2645760 / 44100, file: 'assets/music/synthwave.mp3', era: 2 },
    { id: 'portal',    name: 'Through the Portal', by: 'section31',   color: '#5cf2ff', key: 0,  len: 48,              file: 'assets/music/portal.mp3',    era: 4 },
    { id: 'midnight',  name: 'Midnight Drive',     by: 'congusbongus', color: '#b48cff', key: 0, len: 2640000 / 44100, file: 'assets/music/midnight.mp3', era: 6 },
    { id: 'echoes',    name: 'Echoes of Yesterday', by: 'Tsorthan Grove', color: '#9fe8dc', key: 3, len: 57.6,         file: 'assets/music/echoes.mp3',   era: 7 },
    { id: 'boss',      name: 'Boss Battle Loop',   by: 'Pro Sensory', color: '#ff3d6e', key: 0,  len: 51.2,            file: 'assets/music/boss.mp3',     won: ['fossil5', 1] },
    { id: 'spacelife', name: 'Spacelife #14',      by: 'yd',          color: '#5cffb0', key: 0,  len: 2419200 / 44100, file: 'assets/music/spacelife.mp3', price: 600 },
    { id: 'prowler',   name: 'Night Prowler',      by: 'section31',   color: '#ff9a3c', key: -5, len: 2309179 / 44100, file: 'assets/music/prowler.mp3',   price: 1500 },
  ];

  const DRIFT_SONG = { id: 'singularity', name: 'Singularity', by: 'vitalezzz', color: '#a8f2e4', key: -6, len: 203.870975 / 316 * 96, beat: 203.870975 / 316, file: 'assets/music/drift.mp3', over: ['assets/music/drift-over.mp3'] };

  const LOG = [
    { id: 'gate',     name: 'Gatecrasher',   text: 'Fly through a time gate',       reward: 50,  test: (r) => r.chapter >= 2 },
    { id: 'chapter5', name: 'Page turner',   text: 'Reach chapter 5',               reward: 200, test: (r) => r.chapter >= 5 },
    { id: 'shards',   name: 'Scavenger',     text: 'Collect 8 shards in one run',   reward: 150, test: (r) => r.shards >= 8 },
    { id: 'x10',      name: 'Unbroken',      text: 'Reach a ×10 multiplier',        reward: 100, test: (r) => r.bestChain >= 9 },
    { id: 'crowd',    name: 'Crowded',       text: 'Outrun 20 past selves at once', reward: 150, test: (r) => r.ghosts >= 20 },
    { id: 'minutes',  name: 'Two minutes',   text: 'Survive 120s in one run',       reward: 150, test: (r) => r.time >= 120 },
    { id: 'thousand', name: 'Four digits',   text: 'Score 1,000 in one run',        reward: 100, test: (r) => r.score >= 1000 },
    { id: 'skims',    name: 'Close shave',   text: 'Skim 5 traps in one run',       reward: 100, test: (r) => r.skims >= 5 },
    { id: 'grudge',   name: 'Old grudge',    text: 'Outlast your nemesis',          reward: 75,  test: (r, x) => x.nemesisBonus > 0 },
    { id: 'gold',     name: 'Gold standard', text: 'Win a daily gold medal',        reward: 200, test: (r) => r.medal >= 3 },
    { id: 'regular',  name: 'Regular',       text: 'Play 7 days in a row',          reward: 150, test: (r, x, d) => d.streak.count >= 7 },
    { id: 'timelord', name: 'Time Lord',     text: 'Reach the Time Lord era',       reward: 300, test: (r, x, d) => d.era >= 6 },
    { id: 'wormhole', name: 'Wormhole',      text: 'Fly through a wall',            reward: 50,  test: (r) => r.wraps >= 1 },
    { id: 'spare',    name: 'Spare self',    text: 'Find a spare revive',           reward: 100, test: (r) => r.spares >= 1 },
    { id: 'friends',  name: 'Old friends',   text: 'Drift with 6 past selves',      reward: 150, test: (r) => r.flyAllies >= 6 },
    { id: 'steady',   name: 'Steady hand',   text: 'Drift 3 late stretches unhurt', reward: 150, test: (r) => r.flySteady >= 3 },
    { id: 'bomb',     name: 'Photobomb',     text: 'Get past you in 10 pictures', reward: 150, test: (r, x, d) => Object.values(d.drift.found).filter((n) => n & 2).length >= 10 },
    { id: 'endless',  name: 'The long way',  text: 'Drift to the End of Time',      reward: 300, test: (r) => r.flyEra >= 7 },
  ];

  const MEDALS = ['', 'Bronze', 'Silver', 'Gold'];
  const TWISTS = {
    rush:  { name: 'Rush hour',    text: 'You start fast and stay fast' },
    dark:  { name: 'Lights out',   text: 'You only see what is close' },
    short: { name: 'Short memory', text: 'Past selves fade after 20s' },
  };
  const HALL_MAX = 5;
  const HALL_CODE = 20000;
  const CODE_RE = /^[A-Za-z0-9_-]+$/;

  const ITEMS = [
    { id: 'gem',    kind: 'grab',  name: 'GEM',    color: '#ffe45c', text: 'Points, plus a past you' },
    { id: 'rewind', kind: 'grab',  name: 'REWIND', color: '#c77dff', text: 'Erases the nearest ghost' },
    { id: 'phase',  kind: 'grab',  name: 'PHASE',  color: '#5cffb0', text: 'Pass through ghosts, 3.5s' },
    { id: 'stasis', kind: 'grab',  name: 'STASIS', color: '#7aa2ff', text: 'Freezes your past for 3s', fresh: true, from: 'after 5 gems' },
    { id: 'hunt',   kind: 'grab',  name: 'HUNT',   color: '#ff9be8', text: 'Catch your past selves, 4s', fresh: true, from: 'after 4 gems' },
    { id: 'warp',   kind: 'grab',  name: 'WARP',   color: '#c6ff4a', text: 'Fly through walls, 5s', fresh: true, from: 'after 7 gems' },
    { id: 'spare',  kind: 'grab',  name: 'SPARE',  color: '#ffffff', text: 'One more revive. Very rare', fresh: true, from: 'after 15 gems' },
    { id: 'shard',  kind: 'grab',  name: 'SHARD',  color: '#ffb547', text: 'Your past drops these', fresh: true, from: 'after 2 gems' },
    { id: 'fork',   kind: 'grab',  name: 'FORK',   color: '#ffe45c', text: 'Two gems: take either', fresh: true, from: 'in chapter 3' },
    { id: 'gate',   kind: 'gate',  name: 'GATE',   color: '#ffffff', text: 'Pick a perk. Ghosts reset', fresh: true, from: 'after 5 gems' },
    { id: 'haste',  kind: 'avoid', name: 'HASTE',  color: '#ff8a3d', text: 'Your past rushes you, 3s', fresh: true, from: 'after 6 gems' },
    { id: 'echo',   kind: 'avoid', name: 'ECHO',   color: '#ff5cd6', text: 'Two extra past yous', fresh: true, from: 'after 6 gems' },
    { id: 'volt',   kind: 'avoid', name: 'VOLT',   color: '#ff3b30', text: 'Walls kill you for 4s', fresh: true, from: 'after 10 gems' },
    { id: 'blackout', kind: 'avoid', name: 'DARK', color: '#8d9bc4', text: 'You only see up close, 3s', fresh: true, from: 'after 6 gems' },
  ];

  const DRIFT_ITEMS = [
    { id: 'gem',      kind: 'grab',  text: 'Faster, and 1 past you comes back' },
    { id: 'shard',    kind: 'grab',  text: 'On your old path. Fills a new light' },
    { id: 'fork',     kind: 'grab',  text: 'Two gems: take either', stretch: 5 },
    { id: 'gate',     kind: 'gate',  text: 'A ring helps you. NEXT is what comes', stretch: 2 },
    { id: 'rewind',   kind: 'grab',  text: 'Erases the nearest ghost', stretch: 3 },
    { id: 'phase',    kind: 'grab',  text: 'Pass through ghosts, 3.5s', stretch: 4 },
    { id: 'stasis',   kind: 'grab',  text: 'Freezes your past for 3s', stretch: 5 },
    { id: 'truce',    kind: 'grab',  name: 'TRUCE', color: '#5cf2ff', text: 'Your past flies with you, 6s', stretch: 6 },
    { id: 'warp',     kind: 'grab',  text: 'Fly through walls and edges, 5s', stretch: 7 },
    { id: 'leap',     kind: 'grab',  name: 'LEAP', color: '#9d8cff', text: 'Skip ahead. Nothing touches you', stretch: 9 },
    { id: 'hunt',     kind: 'grab',  text: 'Catch your past selves, 4s', stretch: 11 },
    { id: 'spare',    kind: 'grab',  text: 'A fourth light. Very rare', stretch: 9 },
    { id: 'amber',    kind: 'place', name: 'AMBER', color: '#ffcf8a', text: 'Time runs slow here, only for you', stretch: 4 },
    { id: 'clock',    kind: 'avoid', name: 'CLOCK', color: '#ff8f80', text: 'The hand ticks. Pass right behind it', stretch: 3 },
    { id: 'wall',     kind: 'avoid', name: 'WALL', color: '#ffffff', text: 'The gap is where you flew last time', stretch: 5 },
    { id: 'mirror',   kind: 'avoid', name: 'MIRROR', color: '#e8f7ff', text: 'Copies you upside down. Stay apart', stretch: 8 },
    { id: 'shadow',   kind: 'avoid', name: 'SHADOW', color: '#b06a92', text: 'Chases you. Move up and down', stretch: 10 },
    { id: 'haste',    kind: 'avoid', text: 'Your past rushes you, 3s', stretch: 12 },
    { id: 'echo',     kind: 'avoid', text: 'Two extra past yous', stretch: 13 },
    { id: 'blackout', kind: 'avoid', text: 'You only see up close, 3s', stretch: 14 },
  ].map((it) => Object.assign({}, ITEMS.find((x) => x.id === it.id), { fresh: !!it.stretch, from: `in stretch ${it.stretch}` }, it));

  const DRIFT_CROSSINGS = ['dust', 'hole', 'pulsar', 'rings', 'eclipse', 'sling', 'dark', 'worm'];
  const DRIFT_LESSONS = ['steer', 'back', 'radar', 'record', 'line', 'hit', 'close', 'frame', 'guest'].concat(DRIFT_CROSSINGS.map((k) => 'x' + k));
  const DRIFT_FINDS = ['trex titanoboa penguin basilosaurus teleoceras camel', 'diprotodon flute sloth pillar hippo roofdoor', 'beads boat mammoth drain ball bone', 'giraffe screw chinampa bridge tulip telescope', 'railway quagga iguanodon jonathan ferris flyer', 'coelacanth sputnik mirror tubeworm kakapo record', 'falls footprint lageos gliese sliding lasteclipse', 'swelling wanderer proxima crystal second evaporate'].map((s) => s.split(' '));
  const DRIFT_PLACES = ['hell cerrejon whales nebraska ellesmere', 'australia jura sands gobekli sahara', 'uruk giza mohenjo knossos anyang', 'ming florence tenochtitlan istanbul padua', 'manchester london ginza chicago kitty', 'calder baikonur florida tokyo atacama', 'niagara island california oneland coast', 'giantsun frozen laststars dark nothing'].map((s) => s.split(' '));
  const PERK_INFO = [
    { id: 'magnet',   name: 'MAGNET',      text: 'Grab gems from further away', icon: 'magnet' },
    { id: 'patience', name: 'PATIENCE',    text: 'Gems last longer',            icon: 'hourglass' },
    { id: 'net',      name: 'SAFETY NET',  text: 'One slow gem keeps the chain', icon: 'shield' },
    { id: 'short',    name: 'SHORT TAIL',  text: 'Ghosts have shorter tails',   icon: 'shears' },
    { id: 'dare',     name: 'DAREDEVIL',   text: 'Near misses pay triple',      icon: 'flame' },
    { id: 'long',     name: 'LONG POWERS', text: 'Powers last longer',          icon: 'battery' },
  ];

  const ERAS = [
    { id: 'fossil',      name: 'Fossil',      at: 0,     key: 0,  bg: ['#120d26', 'rgba(140,120,255,0.07)', 'rgba(150,130,255,0.35)'] },
    { id: 'stone',       name: 'Stone Age',   at: 300,   key: 2,  bg: ['#10141f', 'rgba(170,185,215,0.08)', 'rgba(175,190,220,0.34)'] },
    { id: 'bronze',      name: 'Bronze Age',  at: 900,   key: 4,  bg: ['#1c1309', 'rgba(255,175,95,0.07)', 'rgba(230,160,90,0.38)'] },
    { id: 'renaissance', name: 'Renaissance', at: 2400,  key: 5,  bg: ['#0b1820', 'rgba(110,200,220,0.07)', 'rgba(215,185,110,0.4)'] },
    { id: 'industrial',  name: 'Industrial',  at: 5400,  key: 7,  bg: ['#181210', 'rgba(255,135,95,0.07)', 'rgba(200,120,90,0.4)'] },
    { id: 'atomic',      name: 'Atomic Age',  at: 10800, key: -3, bg: ['#0a1426', 'rgba(110,170,255,0.08)', 'rgba(120,190,255,0.42)'] },
    { id: 'timelord',    name: 'Time Lord',   at: 21600, key: -1, bg: ['#1c0a24', 'rgba(255,120,230,0.07)', 'rgba(255,205,110,0.45)'] },
    { id: 'end',         name: 'End of Time', at: 36000, key: 3,  bg: ['#04191a', 'rgba(130,255,225,0.05)', 'rgba(159,232,220,0.42)'] },
  ];
  const ERA_GIFT = ['', 'the Flint ship', 'a new song', 'the Compass rift', 'a new song', 'the Rocket ship', 'a trail coins can\'t buy', 'a new song'];
  const eraAt = (sec) => { let i = 0; while (i + 1 < ERAS.length && sec >= ERAS[i + 1].at) i++; return i; };

  const FORM_KEEP = 60;
  const NEMESIS_MIN = 2;
  const NEMESIS_BONUS = 25;
  const NEMESIS_SEC = 10;
  const PATIENCE = { run: 8, total: 16 };
  const STAGE_SEC = 60;
  const MEDAL_COINS = [0, 25, 50, 75];
  const MISSION_GAP = 6;
  const dayNum = (ms) => Math.floor((ms === undefined ? Date.now() : ms) / 86400000);

  const today = () => new Date().toISOString().slice(0, 10);
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  const uuid = () => {
    if (crypto.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };

  function inSeason(item, date) { return !item.months || item.months.includes((date || new Date()).getMonth()); }
  function seasonDaysLeft(item, date) {
    const now = date || new Date();
    if (!item.months) return Infinity;
    let m = now.getMonth(), y = now.getFullYear(), guard = 0;
    while (item.months.includes((m + 1) % 12) && guard++ < 12) { m++; if (m > 11) { m = 0; y++; } }
    const end = new Date(y, m + 1, 1);
    return Math.max(1, Math.ceil((end - now) / 86400000));
  }

  function defaults() {
    return {
      v: 2, lifeSec: 0, era: 0, deaths: {}, form: { normal: [], daily: [] }, seen: {},
      best: 0, coins: 0, games: 0, totalGems: 0,
      skins: ['comet'], skin: 'comet', stages: {}, stageBest: {},
      ghostSkins: ['crimson'], ghostSkin: 'crimson',
      rifts: ['echo'], rift: 'echo', riftShape: 'ring', ship: 'orb',
      tracks: [], track: 'auto', music: true,
      hall: [], log: {},
      muted: false, tutorialDone: false,
      stick: false, raceFx: true, haptics: true, shake: true, radar: true, driftHold: false,
      drift: { best: 0, flights: 0, era: 0, open: 0, tries: 0, seen: {}, found: {}, been: [], round: false },
      missions: [], missionLevel: {}, recent: [],
      daily: { day: '', best: 0, tries: 0, replay: '', sent: '', medal: 0, par: [] },
      dailyMedals: [0, 0, 0],
      streak: { last: '', count: 0 },
      name: '', player: '',
    };
  }

  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const int = (v, max) => (Number.isFinite(v) ? Math.max(0, Math.min(Math.floor(v), max || Number.MAX_SAFE_INTEGER)) : 0);
  const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const ids = (v, list, base) => {
    const out = Array.isArray(v) ? v.filter((x, i) => typeof x === 'string' && list.some((s) => s.id === x) && v.indexOf(x) === i) : [];
    return out.includes(base) ? out : [base].concat(out);
  };
  function cleanForm(list) {
    if (!Array.isArray(list)) return [];
    return list.filter((e) => Array.isArray(e) && e.length === 2 && Number.isFinite(e[0]) && Number.isFinite(e[1]))
      .slice(-FORM_KEEP).map((e) => [int(e[0], 1e9), int(e[1], 1e6)]);
  }
  function cleanDeaths(v) {
    const out = {};
    if (!isObj(v)) return out;
    for (const k of Object.keys(v).slice(0, 500)) {
      const n = +k, e = v[k];
      if (!Number.isInteger(n) || n < 1 || n > 9999 || !Array.isArray(e) || e.length !== 2) continue;
      const kills = int(e[0], 1e6), last = int(e[1], 1e9);
      if (kills) out[n] = [kills, last];
    }
    return out;
  }
  function cleanHall(v) {
    if (!Array.isArray(v)) return [];
    return v.filter((e) => isObj(e) && typeof e.code === 'string' && e.code.length <= HALL_CODE && CODE_RE.test(e.code) && int(e.score) > 0)
      .map((e) => ({ score: int(e.score, 1e9), gems: int(e.gems, 1e6), time: Math.min(Number.isFinite(e.time) ? Math.max(0, e.time) : 0, 1e5), at: int(e.at), daily: int(e.daily, 1e6), chapter: int(e.chapter, 1e4) || 1, code: e.code }))
      .sort((a, b) => b.score - a.score).slice(0, HALL_MAX);
  }
  function cleanPar(v) {
    if (!Array.isArray(v) || v.length !== 3) return [];
    const p = v.map((x) => int(x, 1e7));
    return p[0] > 0 && p[0] < p[1] && p[1] < p[2] ? p : [];
  }
  function cleanMedals(raw, d) {
    if (Array.isArray(raw.dailyMedals) && raw.dailyMedals.length === 3) return raw.dailyMedals.map((n) => int(n, 1e5));
    const today = d.daily.medal;
    return [today === 1 ? 1 : 0, today === 2 ? 1 : 0, today === 3 || d.log.gold ? 1 : 0];
  }
  const won = (d, x) => (d.stages[x.won[0]] || 0) >= x.won[1];
  const hasTrack = (d, t) => (t.price ? d.tracks.includes(t.id) : t.won ? won(d, t) : d.era >= t.era);
  const hasShape = (d, s) => (s.finds ? finds(d) >= s.finds : s.won ? won(d, s) : s.era ? d.era >= s.era : !s.log || d.log[s.log] === true);
  const finds = (d) => Object.keys(d.drift.found).length;
  const buyable = (s) => !s.era && !s.won && !s.log && !s.finds;
  const earned = (d, s) => (s.finds ? finds(d) >= s.finds : s.era ? d.era >= s.era : s.log ? d.log[s.log] === true : !!s.won && won(d, s));
  const grant = (d) => { for (const [list, own] of [[SKINS, d.skins], [GHOSTS, d.ghostSkins]]) for (const s of list) if (earned(d, s) && !own.includes(s.id)) own.push(s.id); };
  function cleanDrift(raw) {
    const out = { best: int(raw.best, 1e8), flights: int(raw.flights, 1e6), era: int(raw.era, ERAS.length - 1), open: 0, tries: 0, seen: {}, found: {}, been: [], round: false };
    out.tries = Math.max(out.flights, int(raw.tries, 1e6));
    out.open = Math.max(out.era, int(raw.open, ERAS.length - 1));
    out.round = raw.round === true && out.open === ERAS.length - 1 && out.tries > 0;
    if (isObj(raw.seen)) for (const k of DRIFT_ITEMS.map((x) => x.id).concat(DRIFT_LESSONS)) { const n = int(raw.seen[k], 2); if (n) out.seen[k] = n; }
    if (isObj(raw.found)) DRIFT_FINDS.slice(0, out.open + 1).forEach((list) => { let left = out.tries; for (const id of list) if (Object.keys(raw.found).includes(id) && (raw.found[id] === 1 || raw.found[id] === 3) && left-- > 0) out.found[id] = raw.found[id]; });
    if (Array.isArray(raw.been)) for (const id of DRIFT_PLACES.slice(0, out.open + 1).flat().concat(DRIFT_CROSSINGS.slice(0, out.open + 1).map((k) => 'x' + k))) if (raw.been.includes(id)) out.been.push(id);
    return out;
  }
  function sanitize(raw) {
    const d = defaults();
    if (!isObj(raw)) return d;
    for (const k of ['best', 'coins', 'games', 'totalGems']) d[k] = int(raw[k]);
    for (const k of ['muted', 'tutorialDone', 'stick', 'driftHold']) d[k] = raw[k] === true;
    for (const k of ['raceFx', 'haptics', 'shake', 'music', 'radar']) d[k] = raw[k] !== false;
    d.skins = ids(raw.skins, SKINS.filter(buyable), 'comet');
    d.ghostSkins = ids(raw.ghostSkins, GHOSTS.filter(buyable), 'crimson');
    d.rifts = ids(raw.rifts, RIFTS, 'echo');
    d.rift = d.rifts.includes(raw.rift) ? raw.rift : 'echo';
    d.hall = cleanHall(raw.hall);
    if (isObj(raw.drift)) d.drift = cleanDrift(raw.drift);
    if (isObj(raw.stages)) for (const s of STAGES) { const m = int(raw.stages[s.id], 3); if (m) d.stages[s.id] = m; }
    if (isObj(raw.stageBest)) for (const s of STAGES) { const b = int(raw.stageBest[s.id], 1e7); if (b) d.stageBest[s.id] = b; }
    if (isObj(raw.log)) for (const e of LOG) if (raw.log[e.id] === true) d.log[e.id] = true;
    d.name = NAME_RE.test(raw.name) ? raw.name : '';
    d.player = text(raw.player, 36);
    if (Array.isArray(raw.missions)) {
      d.missions = raw.missions.filter((m) => isObj(m) && m.done !== true && Number.isInteger(m.t) && MISSIONS[m.t]).slice(0, 3)
        .map((m) => ({ t: m.t, target: Math.min(int(m.target, 1e7) || 1, MISSIONS[m.t].max || Infinity), progress: int(m.progress, 1e7), reward: int(m.reward, 1e5), age: int(m.age, 100) }));
    }
    if (Array.isArray(raw.recent)) d.recent = raw.recent.filter((t) => Number.isInteger(t) && MISSIONS[t]).slice(-MISSION_GAP);
    if (isObj(raw.missionLevel)) for (const k of Object.keys(raw.missionLevel)) if (MISSIONS[+k]) d.missionLevel[+k] = int(raw.missionLevel[k], 1e4);
    if (isObj(raw.daily)) d.daily = { day: text(raw.daily.day, 10), best: int(raw.daily.best), tries: int(raw.daily.tries), replay: text(raw.daily.replay, 60000), sent: text(raw.daily.sent, 40), medal: int(raw.daily.medal, 3), par: cleanPar(raw.daily.par) };
    d.dailyMedals = cleanMedals(raw, d);
    if (isObj(raw.streak)) d.streak = { last: text(raw.streak.last, 10), count: int(raw.streak.count, 1e5) };
    d.deaths = cleanDeaths(raw.deaths);
    if (isObj(raw.form)) d.form = { normal: cleanForm(raw.form.normal), daily: cleanForm(raw.form.daily) };
    if (isObj(raw.seen)) for (const k of ['race', 'haunt', 'nemesis', 'lb', 'stasis', 'haste', 'echo', 'shard', 'fork', 'gate', 'killcam', 'warp', 'spare', 'volt', 'hunt', 'blackout', 'perks', 'journey', 'guide']) if (raw.seen[k] === true) d.seen[k] = true;
    if (raw.v === 2) {
      d.lifeSec = int(raw.lifeSec, 1e9);
      d.era = Math.min(int(raw.era), ERAS.length - 1);
    } else {
      d.lifeSec = Math.round(d.totalGems * 3 + d.games * 2);
    }
    d.era = Math.max(d.era, eraAt(d.lifeSec));
    grant(d);
    d.ghostSkin = d.ghostSkins.includes(raw.ghostSkin) ? raw.ghostSkin : 'crimson';
    d.skin = d.skins.includes(raw.skin) ? raw.skin : 'comet';
    d.tracks = TRACKS.filter((t) => t.price && Array.isArray(raw.tracks) && raw.tracks.includes(t.id)).map((t) => t.id);
    if (TRACKS.some((t) => t.id === raw.track && hasTrack(d, t))) d.track = raw.track;
    if (SHAPES.some((s) => s.id === raw.riftShape && hasShape(d, s))) d.riftShape = raw.riftShape;
    if (SHIPS.some((s) => s.id === raw.ship && hasShape(d, s))) d.ship = raw.ship;
    return d;
  }

  const freshDaily = (day) => ({ day, best: 0, tries: 0, replay: '', sent: '', medal: 0, par: [] });
  const medalFor = (score, par) => (par && par.length === 3 ? par.filter((p) => score >= p).length : 0);

  function winDaily(d, medal) {
    const had = d.daily.medal;
    if (medal <= had) return false;
    if (had) d.dailyMedals[had - 1] = Math.max(0, d.dailyMedals[had - 1] - 1);
    d.dailyMedals[medal - 1]++;
    d.daily.medal = medal;
    return true;
  }
  function logFeat(d, e) {
    d.log[e.id] = true; d.coins += e.reward;
    return { name: e.name, text: e.text, reward: e.reward };
  }

  const Save = {
    data: defaults(),
    rollDaily(day) {
      if (this.data.daily.day !== day) this.data.daily = freshDaily(day);
      return this.data.daily;
    },
    judgeDaily(day, par) {
      const d = this.data, daily = this.rollDaily(day), gold = LOG.find((e) => e.id === 'gold');
      daily.par = par;
      const medal = medalFor(daily.best, par), medalUp = winDaily(d, medal);
      const logged = medal === 3 && !d.log.gold ? [logFeat(d, gold)] : [];
      this.save();
      return { medalUp, logged };
    },
    load() {
      let raw = null;
      try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
      this.data = sanitize(raw);
      this.rollDaily(today());
      if (!UUID_RE.test(this.data.player)) this.data.player = uuid();
      this.fillMissions();
      this.save();
      return this.data;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },

    skin() { return SKINS.find((s) => s.id === this.data.skin) || SKINS[0]; },
    ghost() { return GHOSTS.find((s) => s.id === this.data.ghostSkin) || GHOSTS[0]; },
    rift() { return RIFTS.find((s) => s.id === this.data.rift) || RIFTS[0]; },
    riftShape() { return SHAPES.find((s) => s.id === this.data.riftShape) || SHAPES[0]; },
    ship() { return SHIPS.find((s) => s.id === this.data.ship) || SHIPS[0]; },
    hasShape(s) { return hasShape(this.data, s); },
    hasTrack(t) { return hasTrack(this.data, t); },
    eraTrack(era) { const at = era === undefined ? this.data.era : era; return TRACKS.filter((t) => t.era <= at).pop(); },
    track(stage) {
      const own = TRACKS.find((t) => t.id === this.data.track);
      if (own || !stage) return own || this.eraTrack();
      return stage.boss && !stage.loop ? TRACKS.find((t) => t.id === 'boss') : this.eraTrack(stage.era);
    },

    claimStreak() {
      const d = this.data, t = today();
      if (d.streak.last === t) return 0;
      const y = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      d.streak.count = d.streak.last === y ? d.streak.count + 1 : 1;
      d.streak.last = t;
      const coins = 25 * Math.min(d.streak.count, 7);
      d.coins += coins;
      this.save();
      return coins;
    },

    newMission(exclude) {
      const d = this.data;
      const used = new Set(d.missions.map((m) => m.t).concat(exclude || [], d.recent));
      const pool = MISSIONS.map((_, i) => i).filter((i) => !used.has(i) && (!MISSIONS[i].when || MISSIONS[i].when(this)));
      const t = pool[Math.floor(Math.random() * pool.length)];
      d.recent = d.recent.concat(t).slice(-MISSION_GAP);
      const lvl = d.missionLevel[t] || 0;
      const tpl = MISSIONS[t];
      return { t, target: Math.min(tpl.max || Infinity, tpl.base + tpl.step * lvl), progress: 0, reward: 40 + lvl * 25, age: 0 };
    },
    fillMissions() {
      const d = this.data;
      d.missions = d.missions.filter((m) => MISSIONS[m.t]);
      while (d.missions.length < 3) d.missions.push(this.newMission());
    },
    checkMissions(run) {
      const d = this.data, out = [];
      for (const m of d.missions) {
        const tpl = MISSIONS[m.t], now = run[tpl.stat] || 0;
        if (m.done || (tpl.kind === 'run' ? now : m.progress + now) < m.target) continue;
        m.done = true; m.progress = m.target;
        d.coins += m.reward;
        d.missionLevel[m.t] = (d.missionLevel[m.t] || 0) + 1;
        out.push({ text: tpl.text(m.target), reward: m.reward });
      }
      if (out.length) this.save();
      return out;
    },
    ageMissions(run, drifted = false) {
      const d = this.data, gone = [];
      d.missions = d.missions.filter((m) => {
        const tpl = MISSIONS[m.t], now = run[tpl.stat] || 0;
        if (!m.done && drifted && !tpl.stat.startsWith('fly')) return true;
        if (m.done) { gone.push(m.t); return false; }
        const better = tpl.kind === 'run' && now > m.progress;
        m.progress = tpl.kind === 'run' ? Math.max(m.progress, now) : m.progress + now;
        m.age = better ? 0 : (m.age || 0) + 1;
        if (m.age < PATIENCE[tpl.kind]) return true;
        d.missionLevel[m.t] = Math.max(0, (d.missionLevel[m.t] || 0) - 2);
        gone.push(m.t);
        return false;
      });
      while (d.missions.length < 3) d.missions.push(this.newMission(gone));
    },
    closest(skip) {
      const d = this.data, era = this.eraProgress();
      const list = d.missions.map((m) => ({ kind: 'mission', text: this.missionText(m), frac: m.progress / m.target, note: `${Math.min(m.progress, m.target).toLocaleString()} / ${m.target.toLocaleString()}`.replace(/\.\d+/g, ''), reward: m.reward }));
      if (era.next) list.push({ kind: 'era', text: `${era.next.name}, with ${ERA_GIFT[d.era + 1]}`, frac: era.frac, note: `${Math.ceil(era.left / 60)}m to go` });
      for (const s of STAGES) {
        const m = this.stageMedal(s.id), best = this.stageBest(s.id), to = s.at[m];
        if (s.id !== skip && best && to && this.stageOpen(s)) list.push({ kind: 'stage', id: s.id, text: `${s.name}: ${GOALS[s.goal].text(to).toLowerCase()}`, frac: best / to, note: `best ${best.toLocaleString()} / ${to.toLocaleString()}` });
      }
      const top = list.sort((a, b) => b.frac - a.frac)[0], next = !d.seen.journey && d.games >= 3 && top.frac < 0.9 && this.nextStage();
      return next ? { kind: 'stage', id: next.id, text: `The Journey: ${next.name}`, frac: 0, note: 'stages you can win' } : top;
    },

    stageMedal(id) { return this.data.stages[id] || 0; },
    stageCount() { return STAGES.reduce((n, s) => n + this.stageMedal(s.id), 0); },
    stageBest(id) { const m = this.stageMedal(id); return Math.max(this.data.stageBest[id] || 0, m ? STAGES.find((s) => s.id === id).at[m - 1] : 0); },
    noteStage(id, value) {
      if (!STAGES.some((s) => s.id === id) || !(value > this.stageBest(id))) return false;
      this.data.stageBest[id] = int(value, 1e7);
      return true;
    },
    medalsLeft() { return STAGES.reduce((n, s) => n + (this.stageOpen(s) ? 3 - this.stageMedal(s.id) : 0), 0); },
    eraOpen(i) { return this.data.era >= i || STAGES.some((s) => s.era === i - 1 && s.boss && this.stageMedal(s.id) > 0); },
    stageOpen(s) {
      if (!this.eraOpen(s.era)) return false;
      return !s.boss || STAGES.every((x) => x.era !== s.era || x.boss || this.stageMedal(x.id) > 0);
    },
    nextStage(after) {
      const open = STAGES.filter((s) => this.stageOpen(s)), at = open.indexOf(after);
      const fresh = (s) => !this.stageMedal(s.id);
      return open.slice(at + 1).find(fresh) || open.find((s) => fresh(s) && s !== after) || (after ? open[at + 1] : open.find((s) => this.stageMedal(s.id) < 3)) || null;
    },
    winStage(id, medal) {
      const d = this.data, had = this.stageMedal(id), s = STAGES.find((x) => x.id === id), out = { fresh: 0, coins: 0, opened: 0, gifts: [] };
      if (!s || medal <= had) return out;
      const shut = s.boss && !this.eraOpen(s.era + 1) && STAGES.some((x) => x.era === s.era + 1);
      d.stages[id] = Math.min(3, medal);
      for (let m = had + 1; m <= d.stages[id]; m++) out.coins += MEDAL_COINS[m];
      out.fresh = d.stages[id] - had;
      out.opened = shut ? s.era + 1 : 0;
      for (const [kind, list] of [['ship', SHIPS], ['rift shape', SHAPES], ['ghost colour', GHOSTS], ['trail', SKINS], ['song', TRACKS]]) {
        for (const x of list) if (x.won && x.won[0] === id && x.won[1] > had && x.won[1] <= d.stages[id]) out.gifts.push({ kind, name: x.name });
      }
      grant(d);
      d.coins += out.coins;
      d.lifeSec = Math.min(1e9, d.lifeSec + STAGE_SEC * out.fresh);
      this.save();
      return out;
    },

    missionText(m) { return MISSIONS[m.t].text(m.target); },

    nemesis() {
      let best = null;
      for (const k of Object.keys(this.data.deaths)) {
        const [kills, last] = this.data.deaths[k];
        if (kills < NEMESIS_MIN) continue;
        if (!best || kills > best.kills || (kills === best.kills && last > best.last)) best = { n: +k, kills, last };
      }
      return best;
    },
    kills(n) { const e = this.data.deaths[n]; return e ? e[0] : 0; },

    era() { return ERAS[this.data.era]; },
    eraProgress() {
      const d = this.data, i = d.era, next = ERAS[i + 1];
      if (!next) return { era: ERAS[i], next: null, frac: 1, left: 0 };
      const from = ERAS[i].at, sec = Math.max(d.lifeSec, from);
      return { era: ERAS[i], next, frac: Math.min(1, (sec - from) / (next.at - from)), left: Math.max(0, next.at - sec) };
    },

    formList(mode) { return this.data.form[mode === 'daily' ? 'daily' : 'normal']; },

    applyRun(run, isDaily, day, opts) {
      const d = this.data;
      const haunt = !!(opts && (opts.haunt || opts.stage));
      if (haunt) isDaily = false;
      if (isDaily && day && d.daily.day !== day) d.daily = freshDaily(day);
      d.games++; d.totalGems += run.gems;
      const newBest = !haunt && run.score > d.best;
      if (newBest) d.best = run.score;
      let dailyBest = false, medal = 0, medalUp = false;
      if (isDaily) {
        d.daily.tries++;
        if (run.score > d.daily.best) { d.daily.best = run.score; d.daily.replay = run.replay || ''; dailyBest = true; }
        medal = medalFor(run.score, d.daily.par);
        medalUp = winDaily(d, medal);
      }
      let hallRank = 0;
      if (!haunt && run.score > 0 && run.replay && run.replay.length <= HALL_CODE) {
        const entry = { score: int(run.score, 1e9), gems: int(run.gems, 1e6), time: run.time || 0, at: Date.now(), daily: isDaily ? int(run.dailyNumber, 1e6) : 0, chapter: int(run.chapter, 1e4) || 1, code: run.replay };
        const hall = d.hall.concat(entry).sort((a, b) => b.score - a.score || a.at - b.at).slice(0, HALL_MAX);
        hallRank = hall.indexOf(entry) + 1;
        d.hall = hall;
      }
      if (!haunt) {
        const list = d.form[isDaily ? 'daily' : 'normal'];
        list.push([int(run.score, 1e9), dayNum()]);
        if (list.length > FORM_KEEP) list.splice(0, list.length - FORM_KEEP);
      }

      const nem = this.nemesis();
      let nemesisBonus = 0;
      const killers = Array.isArray(run.killers) ? run.killers.filter((n) => Number.isInteger(n) && n >= 1 && n <= 9999) : [];
      if (nem && run.nemesisSpawnSec >= 0 && run.time - run.nemesisSpawnSec >= NEMESIS_SEC && run.nemesisN === nem.n && !killers.includes(nem.n)) nemesisBonus = NEMESIS_BONUS;
      for (const n of killers) {
        const e = d.deaths[n] || [0, 0];
        d.deaths[n] = [Math.min(e[0] + 1, 1e6), d.games];
      }

      const eraBefore = d.era;
      run = Object.assign({ chapter: 1, shards: 0, skims: 0, wraps: 0, spares: 0, freezes: 0, rewinds: 0, caught: 0, perks: 0, clean: 0, early: 0, combo: 0, crowd: 0, burst: 0, powers: 0, medals: 0, dailies: isDaily ? 1 : 0, earlierSec: 0, earlierScore: 0, earlierGems: 0, games: 1 }, run);
      d.lifeSec = Math.min(1e9, d.lifeSec + Math.max(0, Math.min(Math.floor((run.time || 0) + run.earlierSec), 1800)));
      d.era = Math.max(d.era, eraAt(d.lifeSec));
      grant(d);

      const coins = Math.floor((run.score + run.earlierScore) / 8) + run.gems + run.earlierGems + nemesisBonus;
      d.coins += coins;
      const reached = (s) => s.era > eraBefore && s.era <= d.era;
      const logged = [], shapes = SHAPES.filter(reached), ships = SHIPS.filter(reached), skins = SKINS.filter(reached);
      const runStats = Object.assign({}, run, { medal });
      for (const e of LOG) {
        if (d.log[e.id] || !e.test(runStats, { nemesisBonus }, d)) continue;
        logged.push(logFeat(d, e));
        shapes.push(...SHAPES.filter((s) => s.log === e.id));
        ships.push(...SHIPS.filter((s) => s.log === e.id));
      }
      this.checkMissions(run);
      const completed = d.missions.filter((m) => m.done).map((m) => ({ text: this.missionText(m), reward: m.reward }));
      this.ageMissions(run);
      this.save();
      return { completed, coins, newBest, dailyBest, nemesisBonus, eraUp: d.era > eraBefore ? ERAS[d.era] : null, medal, medalUp, hallRank, logged, shapes, ships, skins, songs: TRACKS.filter(reached) };
    },
  };

  Save.keepFind = function (id, bomb, first) {
    const dr = this.data.drift, era = DRIFT_FINDS.findIndex((list) => list.includes(id));
    if (era < 0) return false;
    const had = dr.found[id] || 0;
    if (first) dr.tries++;
    dr.open = Math.max(dr.open, era); dr.found[id] = had | 1 | (bomb ? 2 : 0);
    dr.tries = Math.max(dr.tries, DRIFT_FINDS[era].filter((x) => dr.found[x]).length);
    this.save();
    return !had;
  };
  Save.findCount = function () { return finds(this.data); };
  Save.bombCount = function () { return Object.values(this.data.drift.found).filter((n) => n & 2).length; };
  Save.nextFlight = function (toEra) {
    const d = this.data, dr = d.drift, held = finds(d), bombs = this.bombCount(), list = [], add = (frac, text) => { if (frac < 1) list.push([frac, text]); };
    for (const [set, kind] of [[SKINS, 'trail'], [SHIPS, 'ship'], [SHAPES, 'rift']]) for (const x of set) if (x.finds && held < x.finds) add((held / x.finds) * (x.finds - held > 6 ? 0.8 : 1), `${x.finds - held} more ${x.finds - held === 1 ? 'find' : 'finds'} for the ${x.name} ${kind}`);
    if (held && !d.log.bomb) add(bombs / 10, `Past you in ${10 - bombs} more ${bombs === 9 ? 'picture' : 'pictures'}: +150 coins`);
    if (toEra && toEra.far > dr.best) add(dr.best / toEra.far, `Reach ${toEra.name}, ${(toEra.far - dr.best).toLocaleString()} past your best`);
    DRIFT_FINDS.slice(0, dr.open + 1).forEach((ids, e) => { const left = ids.filter((id) => !dr.found[id]).length; if (left && left < ids.length) add(0.9 * (1 - left / ids.length), `${left} ${left === 1 ? 'find' : 'finds'} left in ${toEra.names[e]}`); });
    for (const m of d.missions) if (MISSIONS[m.t].stat.startsWith('fly')) add(Math.min(0.99, (m.progress || 0) / m.target + 0.05), `${this.missionText(m)}: +${m.reward} coins`);
    if (dr.era >= ERAS.length - 1 && !dr.round) add(0.7, 'Go once around time: all eight eras');
    if (held >= 10 && bombs < held) add(0.3 + (0.6 * bombs) / held, `Past you is in ${bombs} of ${held} pictures`);
    return list.length ? list.sort((a, b) => b[0] - a[0])[0][1] : 'You have it all. Beat your best';
  };
  Save.applyDrift = function (flight) {
    const d = this.data, dr = d.drift, before = d.era, was = dr.best, from = int(flight.from, ERAS.length - 1), whole = int(flight.far, 1e8), far = from ? 0 : whole, held = finds(d);
    const reachedEra = int(flight.era, ERAS.length - 1), run = { flyEra: from ? 0 : reachedEra, flyRide: int(flight.ride, 1e5), flyRings: int(flight.rings, 1e5), flyFar: whole, flyAllies: int(flight.allies, 100), flySteady: int(flight.steady, 1e5) };
    dr.flights++; dr.tries = Math.max(dr.tries, dr.flights); dr.best = Math.max(was, far); dr.era = Math.max(dr.era, run.flyEra); dr.open = Math.max(dr.open, reachedEra);
    const all = DRIFT_PLACES.flat().concat(DRIFT_CROSSINGS.map((k) => 'x' + k));
    if (Array.isArray(flight.been)) for (const id of flight.been) if (all.includes(id) && !dr.been.includes(id)) dr.been.push(id);
    d.lifeSec = Math.min(1e9, d.lifeSec + int(flight.sec, 1800));
    d.era = Math.max(d.era, eraAt(d.lifeSec));
    const coins = int(flight.coins, 1e6), logged = [];
    d.coins += coins;
    for (const e of LOG) if (['friends', 'steady', 'bomb', 'endless'].includes(e.id) && !d.log[e.id] && e.test(run, {}, d)) logged.push(logFeat(d, e));
    const owned = d.skins.slice(), start = Math.min(held, Number.isInteger(flight.held) ? flight.held : held), reached = (s) => (s.finds ? start < s.finds && finds(d) >= s.finds : s.era > before && s.era <= d.era);
    grant(d);
    this.checkMissions(run);
    const completed = d.missions.filter((m) => m.done).map((m) => ({ text: this.missionText(m), reward: m.reward }));
    this.ageMissions(run, true);
    this.save();
    return { coins, completed, logged, best: far > was, was, eraUp: d.era > before ? ERAS[d.era] : null, nemesisBonus: 0, ships: SHIPS.filter(reached), shapes: SHAPES.filter(reached), skins: SKINS.filter((s) => d.skins.includes(s.id) && !owned.includes(s.id)), songs: TRACKS.filter(reached) };
  };

  function formStats(list, now) {
    const scores = list.slice(-20).map((e) => e[0]);
    const n = scores.length;
    const out = { scores, line: '' };
    if (n < 5) return out;
    const cur = scores[n - 1];
    const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const t = dayNum(now);
    const week = list.filter((e) => e[1] > t - 7 && e[1] <= t).map((e) => e[0]);
    const prev = list.filter((e) => e[1] > t - 14 && e[1] <= t - 7).map((e) => e[0]);
    if (cur > 0 && cur >= Math.max(...scores) && scores.indexOf(cur) === n - 1) { out.line = `Your highest of these ${n}`; out.tone = 'up'; return out; }
    if (week.length >= 5 && prev.length >= 5 && avg(prev) > 0) {
      const ch = Math.round((avg(week) / avg(prev) - 1) * 100);
      if (Math.abs(ch) >= 5) { out.line = `Your average is ${ch > 0 ? 'up' : 'down'} ${Math.abs(ch)}% this week`; out.tone = ch > 0 ? 'up' : 'down'; return out; }
    }
    const before = scores.slice(0, -1), a = Math.round(avg(before));
    if (a > 0) {
      const ch = Math.round((cur / a - 1) * 100);
      if (Math.abs(ch) < 5) out.line = `Right on your average of ${a.toLocaleString()}`;
      else { out.line = `${Math.abs(ch)}% ${ch > 0 ? 'above' : 'below'} your average of ${a.toLocaleString()}`; out.tone = ch > 0 ? 'up' : 'down'; }
    }
    return out;
  }

  const api = { Save, KEY, NAME_RE, SKINS, GHOSTS, RIFTS, SHAPES, SHIPS, TRACKS, DRIFT_SONG, MISSIONS, ITEMS, DRIFT_ITEMS, DRIFT_LESSONS, DRIFT_FINDS, DRIFT_PLACES, DRIFT_CROSSINGS, PERK_INFO, ERAS, ERA_GIFT, LOG, MEDALS, TWISTS, MEDAL_COINS, NEMESIS_BONUS, NEMESIS_SEC, today, inSeason, seasonDaysLeft, sanitize, formStats, eraAt, medalFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
