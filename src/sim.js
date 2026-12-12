/* PAST SELF — deterministic core simulation (no DOM). Runs in browser and Node. */
(function (root) {
  'use strict';

  const C = {
    W: 600, H: 900,          // arena (logical px)
    HZ: 120, DT: 1 / 120,    // fixed timestep
    SPEED: 235,              // px/s at start
    SPEED_GAIN: 0.008,       // +0.8% speed per gem (capped)
    SPEED_CAP_GEMS: 50,
    TURN: 4.4,               // rad/s
    PR: 9,                   // player radius
    GR: 6,                   // ghost radius
    TAIL: 32,                // lethal ghost tail length (steps)
    TAIL_STRIDE: 4,
    GRACE: 90,               // steps a fresh ghost is harmless
    GEM_R: 15,
    FUSE_START: 7.5,         // seconds before a gem collapses into a ghost
    FUSE_MIN: 4.2,
    GRAZE_D: 38,             // near-miss distance
    PHASE_TIME: 3.5,         // seconds of phasing
    REVIVE_CLEAR: 230,       // revive clears ghosts within this radius
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dailySeed(date) {
    const d = date || new Date();
    const key = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    let h = 2166136261 ^ key;
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }

  function dailyNumber(date) {
    const d = date || new Date();
    const start = Date.UTC(2026, 11, 1); // Daily #1 = 2026-12-01
    const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return Math.floor((today - start) / 86400000) + 1;
  }

  class Sim {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.rng = mulberry32(this.seed);
      this.step = 0;
      this.x = C.W / 2; this.y = C.H / 2 + 120; this.a = -Math.PI / 2;
      this.ox = C.W / 2; this.oy = C.H / 2 + 120; // origin: where ghosts are born
      this.cap = 1 << 14;
      this.hx = new Float32Array(this.cap);
      this.hy = new Float32Array(this.cap);
      this.hx[0] = this.x; this.hy[0] = this.y;
      this.ghosts = [];
      this.gem = null;
      this.score = 0; this.gems = 0; this.chain = 0; this.bestChain = 0;
      this.grazes = 0; this.rewinds = 0; this.expired = 0;
      this.phaseUntil = 0;
      this.alive = true; this.revived = false;
      this.events = [];
      this.spawnGem();
    }

    get time() { return this.step / C.HZ; }
    get mult() { return 1 + Math.min(this.chain, 9); }
    get speed() { return C.SPEED * (1 + Math.min(this.gems, C.SPEED_CAP_GEMS) * C.SPEED_GAIN); }
    get phasing() { return this.step < this.phaseUntil; }
    fuseSteps() {
      const s = Math.max(C.FUSE_MIN, C.FUSE_START - this.gems * 0.08);
      return Math.round(s * C.HZ);
    }

    emit(type, data) { this.events.push(Object.assign({ type, step: this.step }, data)); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    grow() {
      const n = this.cap * 2;
      const nx = new Float32Array(n); nx.set(this.hx);
      const ny = new Float32Array(n); ny.set(this.hy);
      this.hx = nx; this.hy = ny; this.cap = n;
    }

    /** Ghost head index into history. */
    gIdx(g) { return this.step - g.spawn; }

    spawnGem() {
      let type = 'gem';
      const n = this.gems;
      if (n >= 4 && this.ghosts.length >= 3) {
        const r = this.rng();
        if (r < 0.13) type = 'rewind';
        else if (r < 0.21) type = 'phase';
      } else this.rng(); // keep RNG stream aligned
      let best = null, bestScore = -1;
      for (let i = 0; i < 24; i++) {
        const gx = 45 + this.rng() * (C.W - 90);
        const gy = 70 + this.rng() * (C.H - 120);
        let s = Math.min(Math.hypot(gx - this.x, gy - this.y), 320);
        if (s < 170) s -= 400;
        if (Math.hypot(gx - this.ox, gy - this.oy) < 80) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          const d = Math.hypot(gx - this.hx[k], gy - this.hy[k]);
          if (d < 70) s -= 150;
        }
        if (s > bestScore) { bestScore = s; best = [gx, gy]; }
      }
      this.gem = { x: best[0], y: best[1], born: this.step, fuse: this.fuseSteps(), type };
      this.emit('gemSpawn', { x: best[0], y: best[1], gemType: type });
    }

    spawnGhost(cause) {
      this.ghosts.push({ spawn: this.step, near: false, id: this.step });
      this.emit('ghost', { x: this.ox, y: this.oy, cause, count: this.ghosts.length });
    }

    /** turn: -1 left, 0 straight, +1 right */
    update(turn) {
      if (!this.alive) return;
      const dt = C.DT;
      this.a += turn * C.TURN * dt;
      const v = this.speed;
      this.x += Math.cos(this.a) * v * dt;
      this.y += Math.sin(this.a) * v * dt;
      let bounced = false;
      if (this.x < C.PR) { this.x = 2 * C.PR - this.x; this.a = Math.PI - this.a; bounced = true; }
      else if (this.x > C.W - C.PR) { this.x = 2 * (C.W - C.PR) - this.x; this.a = Math.PI - this.a; bounced = true; }
      if (this.y < C.PR) { this.y = 2 * C.PR - this.y; this.a = -this.a; bounced = true; }
      else if (this.y > C.H - C.PR) { this.y = 2 * (C.H - C.PR) - this.y; this.a = -this.a; bounced = true; }
      if (bounced) { this.a = Math.atan2(Math.sin(this.a), Math.cos(this.a)); this.emit('bounce', { x: this.x, y: this.y }); }

      this.step++;
      if (this.step >= this.cap) this.grow();
      this.hx[this.step] = this.x; this.hy[this.step] = this.y;

      // ghosts
      const hit2 = (C.PR + C.GR) * (C.PR + C.GR);
      const graze2 = C.GRAZE_D * C.GRAZE_D;
      const phasing = this.phasing;
      for (const g of this.ghosts) {
        if (this.step - g.spawn < C.GRACE) continue;
        const k = this.gIdx(g);
        let minD2 = Infinity;
        for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) {
          const j = k - t; if (j < 0) break;
          const dx = this.hx[j] - this.x, dy = this.hy[j] - this.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < minD2) minD2 = d2;
        }
        if (minD2 < hit2 && !phasing) {
          this.alive = false;
          this.emit('death', { x: this.x, y: this.y, gx: this.hx[k], gy: this.hy[k] });
          return;
        }
        if (minD2 < graze2) g.near = true;
        else if (g.near) {
          g.near = false;
          this.grazes++;
          const pts = 3 * this.mult;
          this.score += pts;
          this.emit('graze', { x: this.x, y: this.y, pts, count: this.grazes });
        }
      }

      // gem
      const gem = this.gem;
      if (gem) {
        const age = this.step - gem.born;
        if (Math.hypot(gem.x - this.x, gem.y - this.y) < C.PR + C.GEM_R) {
          const fast = age < gem.fuse * 0.5;
          this.chain = fast ? this.chain + 1 : 0;
          if (this.chain > this.bestChain) this.bestChain = this.chain;
          const pts = 10 * this.mult;
          this.score += pts;
          this.gems++;
          this.emit('gem', { x: gem.x, y: gem.y, pts, chain: this.chain, mult: this.mult, gemType: gem.type, fast });
          if (gem.type === 'rewind') {
            this.rewinds++;
            this.removeNearestGhost();
          } else if (gem.type === 'phase') {
            this.phaseUntil = this.step + Math.round(C.PHASE_TIME * C.HZ);
            this.emit('phase', { x: this.x, y: this.y });
          } else {
            this.spawnGhost('gem');
          }
          this.spawnGem();
        } else if (age >= gem.fuse) {
          this.chain = 0;
          this.expired++;
          this.emit('expire', { x: gem.x, y: gem.y });
          this.spawnGhost('expire');
          this.spawnGem();
        }
      }
    }

    removeNearestGhost() {
      if (!this.ghosts.length) return;
      let bi = 0, bd = Infinity;
      this.ghosts.forEach((g, i) => {
        const k = this.gIdx(g);
        const d = Math.hypot(this.hx[k] - this.x, this.hy[k] - this.y);
        if (d < bd) { bd = d; bi = i; }
      });
      const g = this.ghosts[bi], k = this.gIdx(g);
      this.ghosts.splice(bi, 1);
      this.emit('rewind', { x: this.hx[k], y: this.hy[k] });
    }

    revive() {
      if (this.alive || this.revived) return false;
      const removed = [];
      this.ghosts = this.ghosts.filter((g) => {
        const k = this.gIdx(g);
        const near = Math.hypot(this.hx[k] - this.x, this.hy[k] - this.y) < C.REVIVE_CLEAR;
        if (near) removed.push({ x: this.hx[k], y: this.hy[k] });
        return !near;
      });
      this.alive = true; this.revived = true;
      this.phaseUntil = this.step + Math.round(2.5 * C.HZ);
      this.emit('revive', { x: this.x, y: this.y, removed });
      return true;
    }

    /** Simple look-ahead autopilot (attract mode + tests). */
    botTurn() {
      const look = 66, stride = 6, v = this.speed * C.DT;
      let bestTurn = 0, best = -Infinity;
      for (const turn of [-1, 0, 1]) {
        let x = this.x, y = this.y, a = this.a, danger = 0;
        for (let s = 1; s <= look; s++) {
          a += turn * C.TURN * C.DT;
          x += Math.cos(a) * v; y += Math.sin(a) * v;
          if (x < 20 || x > C.W - 20 || y < 20 || y > C.H - 20) danger += 3;
          if (s % stride) continue;
          for (const g of this.ghosts) {
            const age = this.step + s - g.spawn;
            if (age < C.GRACE - 10) continue;
            const k = Math.min(age, this.step);
            const d = Math.hypot(this.hx[k] - x, this.hy[k] - y);
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
        }
        let score = -danger * 8;
        if (this.gem) score -= Math.hypot(this.gem.x - x, this.gem.y - y);
        if (turn === 0) score += 4;
        if (score > best) { best = score; bestTurn = turn; }
      }
      return bestTurn;
    }
  }

  const api = { Sim, C, mulberry32, dailySeed, dailyNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
