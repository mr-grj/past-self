(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { mulberry32 } = node ? require('../src/sim.js') : root.PS;
  const { D, handAt, lineY, segD2 } = node ? require('../src/drift.js') : root.PS;

  const STEPS = [-300, -220, -150, -100, -60, -30, 0, 30, 60, 100, 150, 220, 300];
  const tip = [0, 0];
  const need = (d, r) => (d < r ? (r - d) / r + 1 : 0);

  function notice(sim, limit) {
    const seen = [], add = (o, dx) => { if (dx > -30 && dx < 620) seen.push([dx, o]); };
    for (const g of sim.ghosts) if (!g.gone && Math.abs(g.y - sim.y) < 260) add(g, (g.x - sim.x) * 0.72);
    for (const m of sim.mirrors) add(m, m.x - sim.x);
    for (const c of sim.clocks) if (Math.abs(c.y - sim.y) < c.r + 120) add(c, Math.max(0, c.x - c.r - sim.x));
    for (const w of sim.walls) add(w, w.x - sim.x);
    for (const q of sim.traps) if (Math.abs(q.y - sim.y) < 160) add(q, q.x - sim.x);
    seen.sort((a, b) => a[0] - b[0]);
    return new Set(seen.slice(0, limit).map((e) => e[1]));
  }
  function risk(sim, seen, x, y, t, from, scale) {
    const past = sim.pastV, at = sim.clock + t * D.HZ;
    let sum = 0;
    if (!sim.truce && at > sim.phaseUntil && !sim.hunting) {
      for (const g of sim.ghosts) {
        const gx = g.x - past * t;
        if (g.gone || !seen.has(g) || Math.abs(gx - x) > 46) continue;
        const gy = lineY(g.line, gx - g.x0), dx = Math.max(0, Math.abs(gx - x) - 12);
        sum += need(Math.sqrt(dx * dx + (gy - y) * (gy - y)), 26) * 2;
      }
      for (const m of sim.mirrors) {
        const mx = m.x - (past ? 70 : 0) * t;
        if (!seen.has(m) || Math.abs(mx - x) > 50) continue;
        const my = m.axis < 0 ? sim.y : 2 * m.axis - (from + (y - from) * 0.8);
        sum += need(Math.abs(my - y), 34) * 2;
      }
    }
    for (const c of sim.clocks) {
      if (!seen.has(c) || Math.abs(c.x - x) > c.r + 24 || Math.abs(c.y - y) > c.r + 24) continue;
      const h = handAt(c, at, tip);
      sum += need(Math.sqrt(segD2(x, y, c.x, c.y, h[0], h[1])), 34) * 2;
    }
    for (const w of sim.walls) {
      if (!seen.has(w) || Math.abs(w.x - x) > 44 || y < w.top - 16 || y > w.bottom + 16) continue;
      sum += need(Math.max(0, w.gap - Math.abs(y - w.y)), 26) * 3;
    }
    const hole = sim.space && sim.space.kind === 'hole' ? sim.space : null;
    if (hole && Math.abs(hole.x - x) < hole.r + 40) { const dx = hole.x - x, dy = hole.cy - y; sum += need(Math.sqrt(dx * dx + dy * dy) - hole.r, 44) * 3; }
    for (const q of sim.traps) if (!q.hit && seen.has(q) && Math.abs(q.x - x) < 40) sum += need(Math.abs(q.y - y), 40) * 0.5;
    return sum * scale;
  }

  function wish(sim, look, greed) {
    let to = null, best = 0;
    for (const w of sim.walls) {
      const dx = w.x - sim.x;
      if (dx > 0 && dx < sim.spd * look && sim.y > w.top - 20 && sim.y < w.bottom + 20) return w.y;
    }
    const see = (o, worth) => {
      const dx = o.x - sim.x;
      if (dx < 4 || dx > sim.spd * look) return;
      const slope = Math.abs(o.y - sim.y) / dx;
      if (slope > 1.1) return;
      const v = worth / (0.25 + dx / 600) / (1 + slope);
      if (v > best) { best = v; to = o.y; }
    };
    for (const g of sim.gems) if (!g.taken) see(g, g.type === 'gem' ? 1 : 2);
    if (sim.keen !== false) for (const f of sim.frames) if (!f.taken && !f.waiting) {
      const dx = f.x - sim.x;
      if (dx > 4 && dx < 1500 && Math.abs(f.y - sim.y) / (dx / sim.spd) < 300) { const v = 3.2 / (0.25 + dx / 900); if (v > best) { best = v; to = f.y; } }
    }
    const q = sim.cross;
    if (q && q.kind === 'rings') { best = Math.max(best, 1.2); to = to === null || Math.abs(to - sim.gapAt(q, sim.x + 60)) > sim.gapWide(q, sim.x + 60) - 60 ? sim.gapAt(q, sim.x + 60) : to; }
    if (q && q.kind === 'sling' && q.x > sim.x && q.x - sim.x < 1000) { best = 2; to = sim.planetY(q, q.x) - q.dir * (q.r + 90); }
    for (const s of sim.shards) if (!s.taken && !s.veiled) see(s, (sim.lights < sim.maxLights ? 1.1 : 0.55) * greed);
    for (const g of sim.gates) if (!g.done) { const near = Math.abs(g.y1 - sim.y) < Math.abs(g.y2 - sim.y) ? g.y1 : g.y2; see({ x: g.x, y: near }, 3); }
    return to;
  }

  function think(sim, opt, queue) {
    const look = opt.look, goal = wish(sim, look, opt.greed), drag = sim.drag || 0, wait = opt.lag * D.DT, seen = notice(sim, opt.mind);
    let best = -1e9, pick = 0, y0 = sim.y, v0 = sim.vy;
    for (const q of queue) { v0 += (q * D.VY - v0) * D.GLIDE; y0 += v0 * D.DT; }
    y0 = Math.max(D.EDGE, Math.min(D.H - D.EDGE, y0));
    for (const off of STEPS) {
      const target = Math.max(D.EDGE, Math.min(D.H - D.EDGE, y0 + off));
      let cost = 0;
      for (let t = 0.08; t <= look; t += 0.08) {
        const left = t - wait;
        let y;
        if (left <= 0) y = sim.y + (y0 - sim.y) * (t / wait);
        else {
          const slide = v0 * 0.15 * Math.min(1, left / 0.15), move = D.VY * 0.95 * Math.max(0, left - 0.13), dy = target - y0 - slide;
          y = y0 + slide + drag * 0.5 * Math.min(left, 0.6) + (Math.abs(dy) < move ? dy : dy < 0 ? -move : move);
        }
        cost += risk(sim, seen, sim.x + sim.spd * t, y, t, sim.y, 1.7 - t / look);
      }
      if (sim.shadow && sim.shadow.gap < 200) cost += off === 0 ? 1.5 : Math.abs(off) < 90 ? 0.8 : 0;
      let score = -cost * 10 - Math.abs(off) * 0.004;
      if (goal !== null) score -= Math.abs(goal - target) * 0.02;
      if (score > best) { best = score; pick = target; }
    }
    return Math.max(-1, Math.min(1, (pick - y0 - v0 * 0.12) / 26));
  }

  const SKILL = {
    casual: { look: 0.95, lag: 26, every: 12, slip: 0.16, mind: 2, greed: 0.8 },
    good: { look: 1.25, lag: 18, every: 8, slip: 0.08, mind: 4, greed: 1 },
    ace: { look: 1.6, lag: 0, every: 4, slip: 0, mind: 99, greed: 1 },
  };

  class Pilot {
    constructor(skill, seed) {
      this.o = typeof skill === 'string' ? SKILL[skill] : skill;
      this.rng = mulberry32((seed || 0) * 7919 + 13);
      this.queue = []; this.u = 0; this.wild = 0; this.wu = 0;
    }
    turn(sim) {
      const o = this.o;
      if (sim.step % o.every === 0) {
        this.u = think(sim, o, this.queue);
        if (this.wild <= 0 && this.rng() < o.slip * (o.every / 12)) { this.wild = 10 + Math.floor(this.rng() * 26); this.wu = this.rng() * 2 - 1; }
      }
      this.queue.push(this.wild-- > 0 ? this.wu : this.u);
      return this.queue.length > o.lag ? this.queue.shift() : 0;
    }
  }

  const api = { Pilot, SKILL };
  if (node) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
