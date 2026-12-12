(function () {
  'use strict';
  const cfg = window.PS_CONFIG || {};
  const base = (cfg.supabaseUrl || '').replace(/\/+$/, '');
  const key = cfg.supabaseAnonKey || '';
  const idle = () => new Promise((r) => setTimeout(r, 0));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const arg = (name) => (location.search.match(new RegExp('[?&]' + name + '=(\\d+)')) || [])[1];

  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const mockN = isLocal ? +arg('mocklb') || 0 : 0;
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
    const { Sim, mulberry32, dailySeed, dailyNumber, Replay } = window.PS;
    const rnd = mulberry32(i * 7919 + 13), skill = Math.pow(rnd(), 2) * 0.3;
    const s = new Sim(dailySeed(day)), rec = new Replay.Recorder();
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
      else if (b.p_score > mine.score) Object.assign(mine, { name: b.p_name, score: b.p_score, gems: b.p_gems, time_s: b.p_time, replay: b.p_replay });
      rows.sort((x, y) => y.score - x.score);
    }
    const rankOf = (r) => rows.filter((o) => o.score > r.score).length + 1;
    const row = (r) => ({ rank: rankOf(r), name: r.name, score: r.score, gems: r.gems, time_s: r.time_s, replay: r.replay, rid: hash(r.replay), is_me: r.player === 'me' });
    const mine = rows.find((r) => r.player === 'me');
    if (fn === 'submit_daily') return rankOf(mine);
    if (fn === 'my_daily') return mine ? [row(mine)] : [];
    if (fn === 'daily_replays') return rows.filter((r) => b.p_rids.includes(hash(r.replay))).map((r) => ({ rid: hash(r.replay), replay: r.replay }));
    const lim = Math.min(b.p_limit || 50, 100);
    return rows.slice(0, lim).map((r) => { const o = row(r); delete o.replay; delete o.gems; delete o.time_s; return o; });
  }

  async function rpc(fn, body) {
    if (mockN) return mockRpc(fn, body);
    const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: Object.assign({ apikey: key, 'Content-Type': 'application/json' },
        key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      throw new Error(`${fn}: ${res.status} ${await res.text().catch(() => '')}`);
    }
    return res.json();
  }

  const checked = new Map();
  const hidden = new Map();
  const adjustRank = (day, rank, score) => Math.max(1, (Number(rank) || 0) - (hidden.get(day) || []).filter((s) => s > score).length);
  async function verifyOne(day, score, replay) {
    if (typeof replay !== 'string' || typeof score !== 'number') return false;
    let rep;
    try { rep = window.PS.Replay.decode(replay); } catch (e) { return false; }
    if (!rep.daily || rep.day !== day || rep.score !== score) return false;
    return (await window.PS.Replay.verifyAsync(rep, idle)).ok;
  }
  async function ensureVerified(day, rows) {
    const unknown = rows.filter((r) => typeof r.rid === 'string' && !checked.has(r.rid));
    for (let i = 0; i < unknown.length; i += 50) {
      const chunk = unknown.slice(i, i + 50);
      const got = await rpc('daily_replays', { p_day: day, p_rids: chunk.map((r) => r.rid) });
      const byRid = new Map((Array.isArray(got) ? got : []).map((g) => [g.rid, g.replay]));
      for (const r of chunk) {
        const replay = byRid.get(r.rid);
        checked.set(r.rid, { ok: await verifyOne(day, r.score, replay), replay });
        await idle();
      }
    }
  }

  const LB = {
    get enabled() { return !!mockN || !!(base && key); },
    get mock() { return !!mockN; },

    async submit({ player, name, day, score, gems, time, replay }) {
      const rank = await rpc('submit_daily', {
        p_player: player, p_name: name, p_day: day, p_score: score,
        p_gems: gems, p_time: Math.round(time * 10) / 10, p_replay: replay,
      });
      return adjustRank(day, rank, score);
    },

    taken(e) { return /name taken/.test((e && e.message) || ''); },

    async nameFree(name, player) {
      try { return (await rpc('name_free', { p_name: name, p_player: player })) !== false; }
      catch (e) { return true; }
    },

    async mine(day, player) {
      try {
        const r = await rpc('my_daily', { p_day: day, p_player: player });
        const row = Array.isArray(r) && r[0];
        if (!row) return null;
        const score = Number(row.score) || 0;
        return Object.assign({}, row, { score, rank: adjustRank(day, row.rank, score) });
      }
      catch (e) { return null; }
    },

    async board(day, player, limit) {
      limit = limit || 50;
      const got = await rpc('top_daily_lite', { p_day: day, p_limit: Math.min(limit + 10, 100), p_player: player });
      const rows = Array.isArray(got) ? got : [];
      await ensureVerified(day, rows);
      const good = rows.filter((r) => checked.has(r.rid) && checked.get(r.rid).ok);
      hidden.set(day, rows.filter((r) => !good.includes(r)).map((r) => Number(r.score) || 0));
      return good.slice(0, limit).map((r) => Object.assign({}, r, {
        rank: 1 + good.filter((o) => o.score > r.score).length,
        replay: checked.get(r.rid).replay,
      }));
    },
  };

  window.PS = Object.assign(window.PS || {}, { LB });
})();
