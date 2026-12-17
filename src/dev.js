(function () {
  'use strict';
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const arg = (name) => (location.search.match(new RegExp('[?&]' + name + '=([\\w-]+)')) || [])[1];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const mockN = +arg('mocklb') || 0;
  const mockMe = +arg('me') || 0;
  const mockLat = arg('lat') !== undefined ? +arg('lat') : 300;
  const NAMES = ['NeonFox', 'pixelqueen', 'Zed', 'driftking', 'Mira', 'ghostbuster', 'kaio', 'Luna_7', 'tempo', 'Orbit',
    'vexx', 'Sable', 'noodle', 'Quinn', 'HexMage', 'bitwise', 'Rook', 'yuki', 'Nova', 'paradox', 'Juno', 'flux',
    'Arlo', 'm1nt', 'Echo', 'Kestrel', 'byte.me', 'Iris', 'sol', 'Vanta'];
  const mockDays = new Map();
  let mockSeq = 0;
  const nameKey = (n) => String(n).toLowerCase().replace(/[ .-]/g, '_');
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i); return (h >>> 0).toString(16); };
  function mockRun(day, i) {
    const { Sim, mulberry32, dailySeed, dailyNumber, rulesFor, Replay } = window.PS;
    const rnd = mulberry32(i * 7919 + 13), skill = Math.pow(rnd(), 2) * 0.3;
    const s = new Sim(dailySeed(day), rulesFor(day)), rec = new Replay.Recorder();
    let wild = 0, wt = 0;
    while (s.alive && s.time < 240) {
      if (s.step % 12 === 0 && rnd() < skill) { wild = 12 + Math.floor(rnd() * 30); wt = Math.floor(rnd() * 3) - 1; }
      const t = wild-- > 0 ? wt : s.botTurn();
      rec.push(t); s.update(t); s.events.length = 0;
    }
    const name = NAMES[i % NAMES.length] + (i >= NAMES.length ? Math.floor(i / NAMES.length) + 1 : '');
    const replay = Replay.encode({ daily: true, seed: s.seed, dailyNumber: dailyNumber(day), skin: 'comet', ghost: 'crimson', name, score: s.score }, rec);
    return { player: 'p' + i, name, score: s.score, gems: s.gems, time_s: Math.round(s.time * 10) / 10, replay };
  }
  function mockRows(day) {
    if (!mockDays.has(day)) {
      const rows = [];
      for (let i = 0; i < mockN; i++) { const r = mockRun(day, i); if (r.score > 0) rows.push(r); }
      rows.sort((a, b) => b.score - a.score);
      if (mockMe >= 1 && mockMe <= rows.length) {
        const me = rows[mockMe - 1];
        me.player = 'me'; me.name = (window.PS.Save && window.PS.Save.data.name) || 'You';
      }
      mockSeq = mockN;
      mockDays.set(day, rows);
    }
    return mockDays.get(day);
  }
  async function mockRpc(fn, b) {
    await sleep(mockLat);
    Dev.calls.push(fn);
    if (fn === 'name_free') {
      mockRows(window.PS.dayKey());
      return ![...mockDays.values()].some((rs) => rs.some((r) => r.player !== 'me' && nameKey(r.name) === nameKey(b.p_name)));
    }
    const rows = mockRows(b.p_day);
    if (fn === 'top_daily_lite' && rows.length < mockN * 1.5) {
      const r = mockRun(b.p_day, mockSeq++);
      if (r.score > 0) { rows.push(r); rows.sort((x, y) => y.score - x.score); }
    }
    if (fn === 'submit_daily' && !(await mockRpc('name_free', b))) throw new Error('submit_daily: 400 {"message":"name taken"}');
    if (fn === 'submit_daily') {
      const mine = rows.find((r) => r.player === 'me');
      if (!mine) rows.push({ player: 'me', name: b.p_name, score: b.p_score, gems: b.p_gems, time_s: b.p_time, replay: b.p_replay });
      else {
        mine.name = b.p_name;
        if (b.p_score > mine.score) Object.assign(mine, { score: b.p_score, gems: b.p_gems, time_s: b.p_time, replay: b.p_replay });
      }
      rows.sort((x, y) => y.score - x.score);
    }
    const rankOf = (r) => rows.filter((o) => o.score > r.score).length + 1;
    const row = (r) => ({ rank: rankOf(r), name: r.name, score: r.score, gems: r.gems, time_s: r.time_s, replay: r.replay, rid: hash(r.replay), is_me: r.player === 'me' });
    const mine = rows.find((r) => r.player === 'me');
    if (fn === 'submit_daily') return rankOf(mine);
    if (fn === 'my_daily') return mine ? [row(mine)] : [];
    if (fn === 'my_rank') { if (!mine) return []; const o = row(mine); delete o.replay; delete o.gems; delete o.time_s; return [o]; }
    if (fn === 'daily_replays') return rows.filter((r) => b.p_rids.includes(hash(r.replay))).map((r) => ({ rid: hash(r.replay), replay: r.replay }));
    const lim = Math.min(b.p_limit || 50, 100);
    return rows.slice(0, lim).map((r) => { const o = row(r); delete o.replay; delete o.gems; delete o.time_s; return o; });
  }

  function mockAd(kind, h) {
    const mode = arg('adres') || 'ok';
    const secs = kind === 'rewarded' ? 3 : 2;
    Dev.ads.push(kind + ':' + mode);
    if (mode === 'hang') return;
    if (mode === 'error') { setTimeout(() => h.done(false, 'other'), 200); return; }
    if (mode === 'unfilled') { setTimeout(() => h.done(false, 'unfilled'), 200); return; }
    if (mode === 'adblock') { setTimeout(() => h.done(false, 'adblock'), 200); return; }
    if (mode === 'nostart') { setTimeout(() => h.done(true), 200); return; }
    if (mode === 'dup') { setTimeout(() => { h.started(); h.started(); h.done(true); h.done(true); h.done(false, 'other'); }, 300); return; }
    const begin = () => {
      h.started();
      const el = document.createElement('div');
      el.className = 'mock-ad';
      el.style.cssText = 'position:fixed;inset:0;z-index:100;display:grid;place-items:center;background:#000;color:#fff;font:700 18px system-ui;text-align:center';
      let n = secs;
      el.innerHTML = `<div><b>MOCK ${kind.toUpperCase()} AD</b><span>${n}</span><button>skip (no reward)</button></div>`;
      document.body.appendChild(el);
      const span = el.querySelector('span');
      const finish = (ok) => { clearInterval(iv); el.remove(); h.done(ok, ok ? '' : 'cancelled'); };
      const iv = setInterval(() => { n--; span.textContent = n; if (n <= 0) finish(true); }, 1000);
      el.querySelector('button').onclick = () => finish(false);
    };
    if (mode === 'late') setTimeout(begin, +arg('adlate') || 12000);
    else setTimeout(begin, 150);
  }

  const Dev = { mockN, rpc: mockRpc, ad: mockAd, calls: [], ads: [] };
  window.PS = Object.assign(window.PS || {}, { Dev });
})();
