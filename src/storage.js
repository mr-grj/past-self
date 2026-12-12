/* PAST SELF — save data, skins (trails + ghosts + seasonal), missions, daily streak. */
(function () {
  'use strict';
  const KEY = 'pastself.v1';

  // Trails. `months` (0 = Jan) makes a skin seasonal: buyable only then, yours forever once bought.
  // Order is append-only (ids are stored in saves and replays).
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
    // seasonal
    { id: 'frost',   name: 'Frostbite', color: '#bfefff', price: 400, trail: 'snow',  months: [11, 0] },
    { id: 'candy',   name: 'Candy Cane', color: 'candy',  price: 600, months: [11] },
    { id: 'heart',   name: 'Heartbeat', color: '#ff4f8b', price: 500, trail: 'spark', months: [1] },
    { id: 'bloom',   name: 'Bloom',     color: '#ff9de2', price: 500, trail: 'spark', months: [3, 4] },
    { id: 'solstice', name: 'Solstice', color: '#ffb627', price: 500, trail: 'spark', months: [5, 6] },
    { id: 'pumpkin', name: 'Pumpkin',   color: '#ff8c1a', price: 500, trail: 'spark', months: [9] },
  ];

  // What your past selves look like. Kept warm/pale so they never read as gems (yellow/purple/green).
  const GHOSTS = [
    { id: 'crimson', name: 'Crimson',  color: '#ff3d6e', price: 0 },
    { id: 'inferno', name: 'Inferno',  color: '#ff6a1a', price: 400 },
    { id: 'phantom', name: 'Phantom',  color: '#d8d4ff', price: 900 },
    { id: 'hex',     name: 'Hex',      color: '#ff2bd6', price: 1500 },
    { id: 'blood',   name: 'Blood Moon', color: '#e01b1b', price: 2500 },
    { id: 'krampus', name: 'Krampus',  color: '#ff5050', price: 700, months: [11] },
    { id: 'wraith',  name: 'Jack-o\'',  color: '#ffa31a', price: 700, months: [9] },
  ];

  const MISSIONS = [
    { kind: 'run',   stat: 'gems',      base: 8,   step: 6,   text: (n) => `Grab ${n} gems in one run` },
    { kind: 'run',   stat: 'grazes',    base: 3,   step: 3,   text: (n) => `Near-miss your past self ${n}× in one run` },
    { kind: 'run',   stat: 'time',      base: 30,  step: 20,  text: (n) => `Survive ${n}s in one run` },
    { kind: 'run',   stat: 'score',     base: 250, step: 250, text: (n) => `Score ${n} in one run` },
    { kind: 'run',   stat: 'bestChain', base: 3,   step: 2,   text: (n) => `Reach a ×${n + 1} multiplier` },
    { kind: 'run',   stat: 'ghosts',    base: 8,   step: 5,   text: (n) => `Be haunted by ${n} past selves at once` },
    { kind: 'total', stat: 'gems',      base: 40,  step: 40,  text: (n) => `Grab ${n} gems total` },
    { kind: 'total', stat: 'games',     base: 5,   step: 5,   text: (n) => `Play ${n} runs` },
    { kind: 'total', stat: 'rewinds',   base: 2,   step: 2,   text: (n) => `Collect ${n} ⟲ rewind gems total` },
  ];

  const today = () => new Date().toISOString().slice(0, 10);
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

  /** Seasonal helpers. */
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
      best: 0, coins: 0, games: 0, totalGems: 0,
      skins: ['comet'], skin: 'comet',
      ghostSkins: ['crimson'], ghostSkin: 'crimson',
      muted: false, tutorialDone: false,
      missions: [], missionLevel: {},
      daily: { day: '', best: 0, tries: 0, replay: '' },
      streak: { last: '', count: 0 },
      deathsSinceAd: 0, lastAdAt: 0,
      name: '', player: '',
    };
  }

  const Save = {
    data: defaults(),
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) this.data = Object.assign(defaults(), JSON.parse(raw));
      } catch (e) { /* private mode etc. */ }
      if (this.data.daily.day !== today()) this.data.daily = { day: today(), best: 0, tries: 0, replay: '' };
      if (!this.data.player) this.data.player = uuid();
      this.fillMissions();
      this.save();
      return this.data;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },

    skin() { return SKINS.find((s) => s.id === this.data.skin) || SKINS[0]; },
    ghost() { return GHOSTS.find((s) => s.id === this.data.ghostSkin) || GHOSTS[0]; },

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
      const used = new Set(d.missions.map((m) => m.t).concat(exclude || []));
      const pool = MISSIONS.map((_, i) => i).filter((i) => !used.has(i));
      const t = pool[Math.floor(Math.random() * pool.length)];
      const lvl = d.missionLevel[t] || 0;
      const tpl = MISSIONS[t];
      return { t, target: tpl.base + tpl.step * lvl, progress: 0, reward: 40 + lvl * 25 };
    },
    fillMissions() {
      const d = this.data;
      d.missions = d.missions.filter((m) => MISSIONS[m.t]);
      while (d.missions.length < 3) d.missions.push(this.newMission());
    },
    missionText(m) { return MISSIONS[m.t].text(m.target); },

    /** Apply a finished run. Returns { completed: [{text,reward}], coins, newBest, dailyBest }. */
    applyRun(run, isDaily) {
      const d = this.data;
      d.games++; d.totalGems += run.gems;
      const newBest = run.score > d.best;
      if (newBest) d.best = run.score;
      let dailyBest = false;
      if (isDaily) {
        d.daily.tries++;
        if (run.score > d.daily.best) { d.daily.best = run.score; d.daily.replay = run.replay || ''; dailyBest = true; }
      }
      const coins = Math.floor(run.score / 8) + run.gems;
      d.coins += coins;
      const completed = [], doneT = [];
      const totals = { gems: run.gems, games: 1, rewinds: run.rewinds };
      d.missions = d.missions.map((m) => {
        const tpl = MISSIONS[m.t];
        if (tpl.kind === 'run') m.progress = Math.max(m.progress, run[tpl.stat] || 0);
        else m.progress += totals[tpl.stat] || 0;
        if (m.progress >= m.target) {
          completed.push({ text: MISSIONS[m.t].text(m.target), reward: m.reward });
          doneT.push(m.t);
          d.coins += m.reward;
          d.missionLevel[m.t] = (d.missionLevel[m.t] || 0) + 1;
          return null;
        }
        return m;
      }).filter(Boolean);
      while (d.missions.length < 3) d.missions.push(this.newMission(doneT));
      this.save();
      return { completed, coins, newBest, dailyBest };
    },
  };

  window.PS = Object.assign(window.PS || {}, { Save, SKINS, GHOSTS, MISSIONS, today, inSeason, seasonDaysLeft });
})();
