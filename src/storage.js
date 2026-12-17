(function (root) {
  'use strict';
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
  ];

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
    { kind: 'run',   stat: 'bestChain', base: 3,   step: 2,   text: (n) => (n < 10 ? `Reach a ×${n + 1} multiplier` : `Chain ${n} quick gems in a row`) },
    { kind: 'run',   stat: 'ghosts',    base: 8,   step: 5,   text: (n) => `Be haunted by ${n} past selves at once` },
    { kind: 'total', stat: 'gems',      base: 40,  step: 40,  text: (n) => `Grab ${n} gems total` },
    { kind: 'total', stat: 'games',     base: 5,   step: 5,   text: (n) => `Play ${n} runs` },
    { kind: 'total', stat: 'rewinds',   base: 2,   step: 2,   text: (n) => `Collect ${n} ⟲ rewind gems total` },
    { kind: 'run',   stat: 'skims',     base: 1,   step: 1,   text: (n) => (n === 1 ? 'Skim past a trap without touching it' : `Skim past ${n} traps in one run`) },
    { kind: 'total', stat: 'freezes',   base: 2,   step: 2,   text: (n) => `Freeze your past ${n}× with stasis` },
  ];

  const ITEMS = [
    { id: 'gem',    kind: 'grab',  name: 'GEM',    color: '#ffe45c', text: 'Points, plus a past you' },
    { id: 'rewind', kind: 'grab',  name: 'REWIND', color: '#c77dff', text: 'Erases the nearest ghost' },
    { id: 'phase',  kind: 'grab',  name: 'PHASE',  color: '#5cffb0', text: 'Pass through ghosts, 3.5s' },
    { id: 'stasis', kind: 'grab',  name: 'STASIS', color: '#7aa2ff', text: 'Freezes your past for 3s', fresh: true },
    { id: 'haste',  kind: 'avoid', name: 'HASTE',  color: '#ff8a3d', text: 'Your past rushes you, 3s', fresh: true },
    { id: 'echo',   kind: 'avoid', name: 'ECHO',   color: '#ff5cd6', text: 'Two extra past yous', fresh: true },
  ];

  const ERAS = [
    { id: 'fossil',      name: 'Fossil',      at: 0,     key: 0,  bg: ['#120d26', 'rgba(140,120,255,0.07)', 'rgba(150,130,255,0.35)'] },
    { id: 'stone',       name: 'Stone Age',   at: 300,   key: 2,  bg: ['#10141f', 'rgba(170,185,215,0.08)', 'rgba(175,190,220,0.34)'] },
    { id: 'bronze',      name: 'Bronze Age',  at: 900,   key: 4,  bg: ['#1c1309', 'rgba(255,175,95,0.07)', 'rgba(230,160,90,0.38)'] },
    { id: 'renaissance', name: 'Renaissance', at: 2400,  key: 5,  bg: ['#0b1820', 'rgba(110,200,220,0.07)', 'rgba(215,185,110,0.4)'] },
    { id: 'industrial',  name: 'Industrial',  at: 5400,  key: 7,  bg: ['#181210', 'rgba(255,135,95,0.07)', 'rgba(200,120,90,0.4)'] },
    { id: 'atomic',      name: 'Atomic Age',  at: 10800, key: -3, bg: ['#0a1426', 'rgba(110,170,255,0.08)', 'rgba(120,190,255,0.42)'] },
    { id: 'timelord',    name: 'Time Lord',   at: 21600, key: -1, bg: ['#1c0a24', 'rgba(255,120,230,0.07)', 'rgba(255,205,110,0.45)'] },
  ];
  const eraAt = (sec) => { let i = 0; while (i + 1 < ERAS.length && sec >= ERAS[i + 1].at) i++; return i; };

  const FORM_KEEP = 60;
  const NEMESIS_MIN = 2;
  const NEMESIS_BONUS = 25;
  const NEMESIS_SEC = 10;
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
      skins: ['comet'], skin: 'comet',
      ghostSkins: ['crimson'], ghostSkin: 'crimson',
      muted: false, tutorialDone: false,
      stick: false, raceFx: true, haptics: true, shake: true,
      missions: [], missionLevel: {},
      daily: { day: '', best: 0, tries: 0, replay: '', sent: '' },
      streak: { last: '', count: 0 },
      deathsSinceAd: 0, lastAdAt: 0,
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
  function sanitize(raw) {
    const d = defaults();
    if (!isObj(raw)) return d;
    for (const k of ['best', 'coins', 'games', 'totalGems', 'deathsSinceAd', 'lastAdAt', 'freeCoinsUsed']) d[k] = int(raw[k]);
    for (const k of ['muted', 'tutorialDone', 'stick']) d[k] = raw[k] === true;
    for (const k of ['raceFx', 'haptics', 'shake']) d[k] = raw[k] !== false;
    d.skins = ids(raw.skins, SKINS, 'comet');
    d.ghostSkins = ids(raw.ghostSkins, GHOSTS, 'crimson');
    d.skin = d.skins.includes(raw.skin) ? raw.skin : 'comet';
    d.ghostSkin = d.ghostSkins.includes(raw.ghostSkin) ? raw.ghostSkin : 'crimson';
    d.name = NAME_RE.test(raw.name) ? raw.name : '';
    d.player = text(raw.player, 36);
    d.freeCoinsDay = text(raw.freeCoinsDay, 10);
    if (Array.isArray(raw.missions)) {
      d.missions = raw.missions.filter((m) => isObj(m) && Number.isInteger(m.t) && MISSIONS[m.t]).slice(0, 3)
        .map((m) => ({ t: m.t, target: int(m.target, 1e7) || 1, progress: int(m.progress, 1e7), reward: int(m.reward, 1e5) }));
    }
    if (isObj(raw.missionLevel)) for (const k of Object.keys(raw.missionLevel)) if (MISSIONS[+k]) d.missionLevel[+k] = int(raw.missionLevel[k], 1e4);
    if (isObj(raw.daily)) d.daily = { day: text(raw.daily.day, 10), best: int(raw.daily.best), tries: int(raw.daily.tries), replay: text(raw.daily.replay, 60000), sent: text(raw.daily.sent, 40) };
    if (isObj(raw.streak)) d.streak = { last: text(raw.streak.last, 10), count: int(raw.streak.count, 1e5) };
    d.deaths = cleanDeaths(raw.deaths);
    if (isObj(raw.form)) d.form = { normal: cleanForm(raw.form.normal), daily: cleanForm(raw.form.daily) };
    if (isObj(raw.seen)) for (const k of ['race', 'haunt', 'nemesis', 'lb', 'stasis', 'haste', 'echo']) if (raw.seen[k] === true) d.seen[k] = true;
    if (raw.v === 2) {
      d.lifeSec = int(raw.lifeSec, 1e9);
      d.era = Math.min(int(raw.era), ERAS.length - 1);
    } else {
      d.lifeSec = Math.round(d.totalGems * 3 + d.games * 2);
    }
    d.era = Math.max(d.era, eraAt(d.lifeSec));
    return d;
  }

  const localStore = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const freshDaily = (day) => ({ day, best: 0, tries: 0, replay: '', sent: '' });

  const Save = {
    data: defaults(),
    store: localStore,
    load() {
      let raw = null;
      try { raw = JSON.parse(this.store.get(KEY) || 'null'); } catch (e) {}
      this.data = sanitize(raw);
      if (this.data.daily.day !== today()) this.data.daily = freshDaily(today());
      if (!UUID_RE.test(this.data.player)) this.data.player = uuid();
      this.fillMissions();
      this.save();
      return this.data;
    },
    save() { try { this.store.set(KEY, JSON.stringify(this.data)); } catch (e) {} },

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
      const haunt = !!(opts && opts.haunt);
      if (haunt) isDaily = false;
      if (isDaily && day && d.daily.day !== day) d.daily = freshDaily(day);
      d.games++; d.totalGems += run.gems;
      const newBest = !haunt && run.score > d.best;
      if (newBest) d.best = run.score;
      let dailyBest = false;
      if (isDaily) {
        d.daily.tries++;
        if (run.score > d.daily.best) { d.daily.best = run.score; d.daily.replay = run.replay || ''; dailyBest = true; }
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
      d.lifeSec = Math.min(1e9, d.lifeSec + Math.max(0, Math.min(Math.floor(run.time || 0), 1800)));
      d.era = Math.max(d.era, eraAt(d.lifeSec));

      const coins = Math.floor(run.score / 8) + run.gems + nemesisBonus;
      d.coins += coins;
      const completed = [], doneT = [];
      const totals = { gems: run.gems, games: 1, rewinds: run.rewinds, freezes: run.freezes || 0 };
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
      return { completed, coins, newBest, dailyBest, nemesisBonus, eraUp: d.era > eraBefore ? ERAS[d.era] : null };
    },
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

  const api = { Save, KEY, NAME_RE, SKINS, GHOSTS, MISSIONS, ITEMS, ERAS, NEMESIS_BONUS, NEMESIS_SEC, today, inSeason, seasonDaysLeft, sanitize, formStats, eraAt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
