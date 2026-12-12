/* PAST SELF — global daily leaderboard (Supabase free tier, plain fetch, no SDK).
 * Server side is in supabase/schema.sql. Every entry carries its replay; the client re-simulates
 * each one and only shows entries whose replay really produces the claimed score.
 */
(function () {
  'use strict';
  const cfg = window.PS_CONFIG || {};
  const base = (cfg.supabaseUrl || '').replace(/\/+$/, '');
  const key = cfg.supabaseAnonKey || '';

  async function rpc(fn, body) {
    const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: Object.assign({ apikey: key, 'Content-Type': 'application/json' },
        key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), // legacy anon JWT vs new sb_publishable_ key
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`${fn}: ${res.status} ${await res.text().catch(() => '')}`);
    return res.json();
  }
  const idle = () => new Promise((r) => setTimeout(r, 0));

  const LB = {
    get enabled() { return !!(base && key); },

    /** Returns your rank for the day. */
    submit({ player, name, day, score, gems, time, replay }) {
      return rpc('submit_daily', {
        p_player: player, p_name: name, p_day: day, p_score: score,
        p_gems: gems, p_time: Math.round(time * 10) / 10, p_replay: replay,
      });
    },

    /** Top entries for a day, replay-verified. onProgress(rows) is called as rows verify. */
    async top(day, player, onProgress) {
      const rows = await rpc('top_daily', { p_day: day, p_limit: 60, p_player: player });
      const out = [];
      for (const r of rows) {
        let ok = false;
        try {
          const rep = window.PS.Replay.decode(r.replay);
          ok = rep.daily && rep.day === day && rep.score === r.score && window.PS.Replay.verify(rep).ok;
        } catch (e) { ok = false; }
        if (ok) { out.push(r); if (onProgress) onProgress(out); }
        if (out.length >= 50) break;
        await idle();
      }
      return out;
    },
  };

  window.PS = Object.assign(window.PS || {}, { LB });
})();
