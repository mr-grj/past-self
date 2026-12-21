(function () {
  'use strict';
  const cfg = window.PS_CONFIG || {};
  const base = (cfg.supabaseUrl || '').replace(/\/+$/, '');
  const key = cfg.supabaseAnonKey || '';
  const idle = () => new Promise((r) => setTimeout(r, 0));
  const VKEY = 'pastself.lbv';
  const dev = () => window.PS.Dev && window.PS.Dev.mockN ? window.PS.Dev : null;

  async function rpc(fn, body) {
    const d = dev();
    if (d) return d.rpc(fn, body);
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctl && setTimeout(() => ctl.abort(), 12000);
    try {
      const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: Object.assign({ apikey: key, 'Content-Type': 'application/json' },
          key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
        body: JSON.stringify(body),
        signal: ctl ? ctl.signal : undefined,
      });
      if (!res.ok) {
        const err = new Error(`${fn}: ${res.status} ${await res.text().catch(() => '')}`);
        err.status = res.status;
        throw err;
      }
      return res.json();
    } finally { if (t) clearTimeout(t); }
  }
  const missing = (e) => e && (e.status === 404 || /PGRST202|Could not find the function/.test(e.message || ''));

  const checked = new Map();
  const hidden = new Map();
  const verdicts = (() => {
    let v = {};
    try { v = JSON.parse(localStorage.getItem(VKEY) || '{}') || {}; } catch (e) {}
    const keep = new Set([window.PS.dayKey(), window.PS.dayKey(new Date(Date.now() - 86400000))]);
    const out = {};
    for (const d of Object.keys(v)) if (keep.has(d) && v[d] && typeof v[d] === 'object') out[d] = v[d];
    return out;
  })();
  function remember(day, rid, ok) {
    const m = verdicts[day] || (verdicts[day] = {});
    m[rid] = ok ? 1 : 0;
    const ids = Object.keys(m);
    if (ids.length > 400) for (const k of ids.slice(0, ids.length - 400)) delete m[k];
  }
  function persist() { try { localStorage.setItem(VKEY, JSON.stringify(verdicts)); } catch (e) {} }
  const adjustRank = (day, rank, score) => Math.max(1, (Number(rank) || 0) - (hidden.get(day) || []).filter((s) => s > score).length);

  async function verifyOne(day, score, replay) {
    if (typeof replay !== 'string' || typeof score !== 'number') return false;
    let rep;
    try { rep = window.PS.Replay.decode(replay); } catch (e) { return false; }
    if (!rep.daily || rep.day !== day || rep.score !== score) return false;
    return (await window.PS.Replay.verifyAsync(rep, idle)).ok;
  }
  async function ensureVerified(day, rows) {
    const known = verdicts[day] || {};
    for (const r of rows) {
      if (typeof r.rid === 'string' && !checked.has(r.rid) && known[r.rid] !== undefined) checked.set(r.rid, { ok: known[r.rid] === 1 });
    }
    const unknown = rows.filter((r) => typeof r.rid === 'string' && !checked.has(r.rid));
    if (!unknown.length) return;
    for (let i = 0; i < unknown.length; i += 50) {
      const chunk = unknown.slice(i, i + 50);
      const got = await rpc('daily_replays', { p_day: day, p_rids: chunk.map((r) => r.rid) });
      const byRid = new Map((Array.isArray(got) ? got : []).map((g) => [g.rid, g.replay]));
      for (const r of chunk) {
        const replay = byRid.get(r.rid);
        if (replay === undefined) continue;
        const ok = await verifyOne(day, r.score, replay);
        checked.set(r.rid, { ok, replay: ok ? replay : undefined });
        remember(day, r.rid, ok);
        await idle();
      }
    }
    persist();
  }

  const LB = {
    get enabled() { return !!dev() || !!(base && key); },
    get mock() { return !!dev(); },

    async submit({ player, name, day, score, gems, time, replay }) {
      const rank = await rpc('submit_daily', {
        p_player: player, p_name: name, p_day: day, p_score: score,
        p_gems: gems, p_time: Math.round(time * 10) / 10, p_replay: replay,
      });
      return adjustRank(day, rank, score);
    },

    taken(e) { return /name taken|bad name/.test((e && e.message) || ''); },

    why(e) {
      const m = (e && e.message) || '';
      if (/too many players/.test(m)) return 'Too many new players on your network today';
      if (/rate limited/.test(m)) return 'Leaderboard busy. Try again soon';
      if (/day closed/.test(m)) return 'That daily has closed';
      return 'Leaderboard offline';
    },

    async nameFree(name, player) {
      try { return (await rpc('name_free', { p_name: name, p_player: player })) !== false; }
      catch (e) { return true; }
    },

    async mine(day, player) {
      try {
        let r;
        try { r = await rpc('my_rank', { p_day: day, p_player: player }); }
        catch (e) { if (!missing(e)) throw e; r = await rpc('my_daily', { p_day: day, p_player: player }); }
        const row = Array.isArray(r) && r[0];
        if (!row) return null;
        const score = Number(row.score) || 0;
        const known = row.rid && checked.get(row.rid);
        if (known && typeof row.replay === 'string') known.replay = row.replay;
        return Object.assign({}, row, { score, rank: adjustRank(day, row.rank, score) });
      }
      catch (e) { return null; }
    },

    async replay(day, row) {
      if (typeof row.replay === 'string') return row.replay;
      const hit = row.rid && checked.get(row.rid);
      if (hit && hit.replay) return hit.replay;
      if (!row.rid) throw new Error('no replay');
      const got = await rpc('daily_replays', { p_day: day, p_rids: [row.rid] });
      const r = Array.isArray(got) && got.find((g) => g.rid === row.rid);
      if (!r || typeof r.replay !== 'string') throw new Error('no replay');
      checked.set(row.rid, Object.assign({ ok: true }, checked.get(row.rid), { replay: r.replay }));
      return r.replay;
    },

    async board(day, player, limit, verifyTop) {
      limit = limit || 50;
      const got = await rpc('top_daily_lite', { p_day: day, p_limit: Math.min(limit + 10, 100), p_player: player });
      const rows = Array.isArray(got) ? got : [];
      const n = verifyTop === undefined ? rows.length : verifyTop;
      const strict = (r, i) => i < n || r.is_me;
      await ensureVerified(day, rows.filter(strict));
      const good = rows.filter((r, i) => { const c = checked.get(r.rid); return strict(r, i) ? !!(c && c.ok) : !(c && !c.ok); });
      hidden.set(day, rows.filter((r) => !good.includes(r)).map((r) => Number(r.score) || 0));
      return good.slice(0, limit).map((r) => Object.assign({}, r, {
        rank: 1 + good.filter((o) => o.score > r.score).length,
        day,
      }));
    },
  };

  window.PS = Object.assign(window.PS || {}, { LB });
})();
