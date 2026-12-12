/* PAST SELF — save data, skins, missions, daily streak. */
(function () {
  'use strict';
  const KEY = 'pastself.v1';

  const SKINS = [
    { id: 'comet',   name: 'Comet',     color: '#5cf2ff', price: 0 },
    { id: 'lime',    name: 'Acid',      color: '#b6ff3b', price: 150 },
    { id: 'gold',    name: 'Gold Rush', color: '#ffd23f', price: 300 },
    { id: 'violet',  name: 'Ultra',     color: '#b48cff', price: 500 },
    { id: 'rose',    name: 'Rose',      color: '#ff7ad9', price: 800 },
    { id: 'ice',     name: 'Glacier',   color: '#e8f7ff', price: 1200 },
    { id: 'ember',   name: 'Ember',     color: '#ff9a3c', price: 1800 },
    { id: 'rainbow', name: 'Prism',     color: 'rainbow', price: 3000 },
    { id: 'void',    name: 'Void',      color: '#7a5cff', price: 5000, trail: 'spark' },
  ];

  // Mission templates. kind 'run' = must happen within a single run; 'total' = cumulative.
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

  function defaults() {
    return {
      best: 0, coins: 0, games: 0, totalGems: 0,
      skins: ['comet'], skin: 'comet',
      muted: false, tutorialDone: false,
      missions: [], missionLevel: {}, // template index -> level
      daily: { day: '', best: 0, tries: 0 },
      streak: { last: '', count: 0 },
      deathsSinceAd: 0, lastAdAt: 0,
    };
  }

  const Save = {
    data: defaults(),
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) this.data = Object.assign(defaults(), JSON.parse(raw));
      } catch (e) { /* private mode etc. */ }
      if (this.data.daily.day !== today()) this.data.daily = { day: today(), best: 0, tries: 0 };
      this.fillMissions();
      return this.data;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },

    skin() { return SKINS.find((s) => s.id === this.data.skin) || SKINS[0]; },

    /** Daily login streak. Returns coins granted today (0 if already claimed). */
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
      const target = tpl.base + tpl.step * lvl;
      return { t, target, progress: 0, reward: 40 + lvl * 25 };
    },
    fillMissions() {
      const d = this.data;
      d.missions = d.missions.filter((m) => MISSIONS[m.t]);
      while (d.missions.length < 3) d.missions.push(this.newMission());
    },
    missionText(m) { return MISSIONS[m.t].text(m.target); },

    /** Apply a finished run. Returns { completed: [{text,reward}], coins, newBest }. */
    applyRun(run, isDaily) {
      const d = this.data;
      d.games++; d.totalGems += run.gems;
      const newBest = run.score > d.best;
      if (newBest) d.best = run.score;
      let dailyBest = false;
      if (isDaily) {
        d.daily.tries++;
        if (run.score > d.daily.best) { d.daily.best = run.score; dailyBest = true; }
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

  window.PS = Object.assign(window.PS || {}, { Save, SKINS, MISSIONS, today });
})();
