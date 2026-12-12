(function (root) {
  'use strict';

  const N_DIR = 172;

  const C = {
    W: 600, H: 900,
    HZ: 120, DT: 1 / 120,
    SPEED: 235,
    SPEED_GAIN: 0.008,
    SPEED_CAP_GEMS: 50,
    N_DIR,
    PR: 9,
    GR: 6,
    TAIL: 32,
    TAIL_STRIDE: 4,
    GRACE: 90,
    GEM_R: 15,
    FUSE_START: 7.5,
    FUSE_MIN: 4.2,
    GRAZE_D: 38,
    PHASE_TIME: 3.5,
    REVIVE_CLEAR: 230,
    REVIVE_GEMS: 3,
    MAX_MULT: 10,
  };

  const PI = 3.141592653589793;
  function taylorSin(x) {
    let term = x, sum = x;
    for (let n = 1; n < 30; n++) { term = (-term * x * x) / ((2 * n) * (2 * n + 1)); sum += term; }
    return sum;
  }
  const COS = new Float64Array(N_DIR), SIN = new Float64Array(N_DIR);
  for (let k = 0; k < N_DIR; k++) {
    let a = (2 * PI * k) / N_DIR; if (a > PI) a -= 2 * PI;
    let b = a + PI / 2; if (b > PI) b -= 2 * PI;
    SIN[k] = taylorSin(a); COS[k] = taylorSin(b);
  }
  const H_UP = (3 * N_DIR) / 4;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dayKey(date) { return (date || new Date()).toISOString().slice(0, 10); }
  function dailySeed(day) {
    const [y, m, d] = (typeof day === 'string' ? day : dayKey(day)).split('-').map(Number);
    let h = 2166136261 ^ (y * 10000 + m * 100 + d);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function dailyNumber(day) {
    const [y, m, d] = (typeof day === 'string' ? day : dayKey(day)).split('-').map(Number);
    return Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 1)) / 86400000) + 1;
  }

  const d2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };

  class Sim {
    constructor(seed) {
      this.seed = seed >>> 0;
      this.rng = mulberry32(this.seed);
      this.step = 0;
      this.x = C.W / 2; this.y = C.H / 2 + 120; this.h = H_UP;
      this.ox = this.x; this.oy = this.y;
      this.cap = 1 << 14;
      this.hx = new Float32Array(this.cap);
      this.hy = new Float32Array(this.cap);
      this.hx[0] = this.x; this.hy[0] = this.y;
      this.ghosts = [];
      this.gem = null;
      this.score = 0; this.gems = 0; this.chain = 0; this.bestChain = 0;
      this.grazes = 0; this.rewinds = 0; this.expired = 0; this.maxGhosts = 0;
      this.phaseUntil = 0;
      this.alive = true; this.revived = false;
      this.spawned = 0;
      this.haunt = null; this.hauntNear = false;
      this.events = [];
      this.spawnGem();
    }

    get time() { return this.step / C.HZ; }
    get mult() { return Math.min(1 + this.chain, C.MAX_MULT); }
    get speed() { return C.SPEED * (1 + Math.min(this.gems, C.SPEED_CAP_GEMS) * C.SPEED_GAIN); }
    get phasing() { return this.step < this.phaseUntil; }
    get angle() { return (2 * Math.PI * this.h) / N_DIR; }
    fuseSteps() { return Math.round(Math.max(C.FUSE_MIN, C.FUSE_START - this.gems * 0.08) * C.HZ); }

    emit(type, data) { this.events.push(Object.assign({ type, step: this.step }, data)); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    grow() {
      const n = this.cap * 2;
      const nx = new Float32Array(n); nx.set(this.hx);
      const ny = new Float32Array(n); ny.set(this.hy);
      this.hx = nx; this.hy = ny; this.cap = n;
    }

    gIdx(g) { return this.step - g.spawn; }

    spawnGem() {
      let type = 'gem';
      if (this.gems >= 4 && this.ghosts.length >= 3) {
        const r = this.rng();
        if (r < 0.13) type = 'rewind';
        else if (r < 0.21) type = 'phase';
      } else this.rng();
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < 24; i++) {
        const gx = 45 + this.rng() * (C.W - 90);
        const gy = 70 + this.rng() * (C.H - 120);
        let s = Math.min(Math.sqrt(d2(gx, gy, this.x, this.y)), 320);
        if (s < 170) s -= 400;
        if (d2(gx, gy, this.ox, this.oy) < 80 * 80) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          if (d2(gx, gy, this.hx[k], this.hy[k]) < 70 * 70) s -= 150;
        }
        const hz = this.haunt;
        if (hz && this.step <= hz.end && d2(gx, gy, hz.hx[this.step], hz.hy[this.step]) < 70 * 70) s -= 150;
        if (s > bestScore) { bestScore = s; best = [gx, gy]; }
      }
      this.gem = { x: best[0], y: best[1], born: this.step, fuse: this.fuseSteps(), type };
      this.emit('gemSpawn', { x: best[0], y: best[1], gemType: type });
    }

    spawnGhost(cause) {
      this.spawned++;
      this.ghosts.push({ spawn: this.step, near: false, n: this.spawned });
      if (this.ghosts.length > this.maxGhosts) this.maxGhosts = this.ghosts.length;
      this.emit('ghost', { x: this.ox, y: this.oy, cause, count: this.ghosts.length, n: this.spawned });
    }

    update(turn) {
      if (!this.alive) return;
      this.h = (this.h + turn + N_DIR) % N_DIR;
      const v = this.speed * C.DT;
      this.x += COS[this.h] * v;
      this.y += SIN[this.h] * v;
      let bounced = false;
      const half = N_DIR / 2;
      if (this.x < C.PR) { this.x = 2 * C.PR - this.x; this.h = (half - this.h + N_DIR) % N_DIR; bounced = true; }
      else if (this.x > C.W - C.PR) { this.x = 2 * (C.W - C.PR) - this.x; this.h = (half - this.h + N_DIR) % N_DIR; bounced = true; }
      if (this.y < C.PR) { this.y = 2 * C.PR - this.y; this.h = (N_DIR - this.h) % N_DIR; bounced = true; }
      else if (this.y > C.H - C.PR) { this.y = 2 * (C.H - C.PR) - this.y; this.h = (N_DIR - this.h) % N_DIR; bounced = true; }
      if (bounced) this.emit('bounce', { x: this.x, y: this.y });

      this.step++;
      if (this.step >= this.cap) this.grow();
      this.hx[this.step] = this.x; this.hy[this.step] = this.y;

      const hit2 = (C.PR + C.GR) * (C.PR + C.GR);
      const graze2 = C.GRAZE_D * C.GRAZE_D;
      const phasing = this.phasing;
      for (const g of this.ghosts) {
        if (this.step - g.spawn < C.GRACE) continue;
        const k = this.gIdx(g);
        let minD2 = Infinity;
        for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) {
          const j = k - t; if (j < 0) break;
          const dd = d2(this.hx[j], this.hy[j], this.x, this.y);
          if (dd < minD2) minD2 = dd;
        }
        if (minD2 < hit2 && !phasing) {
          this.alive = false;
          this.emit('death', { x: this.x, y: this.y, ghost: g.n });
          return;
        }
        if (minD2 < graze2) g.near = true;
        else if (g.near) {
          g.near = false;
          this.graze();
        }
      }
      if (this.haunt && this.step <= this.haunt.end && this.hauntStep(hit2, graze2, phasing)) return;

      const gem = this.gem;
      if (gem) {
        const age = this.step - gem.born;
        const rr = C.PR + C.GEM_R;
        if (d2(gem.x, gem.y, this.x, this.y) < rr * rr) {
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

    graze() {
      this.grazes++;
      const pts = 3 * this.mult;
      this.score += pts;
      this.emit('graze', { x: this.x, y: this.y, pts, count: this.grazes });
    }

    hauntStep(hit2, graze2, phasing) {
      const hz = this.haunt, k = this.step;
      if (k >= C.GRACE) {
        let minD2 = Infinity;
        for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) {
          const dd = d2(hz.hx[k - t], hz.hy[k - t], this.x, this.y);
          if (dd < minD2) minD2 = dd;
        }
        if (minD2 < hit2 && !phasing) {
          this.alive = false;
          this.emit('death', { x: this.x, y: this.y, ghost: 0, haunt: true });
          return true;
        }
        if (minD2 < graze2) this.hauntNear = true;
        else if (this.hauntNear) { this.hauntNear = false; this.graze(); }
      }
      if (k === hz.end) { this.hauntNear = false; this.emit('hauntEnd', { x: hz.hx[k], y: hz.hy[k] }); }
      return false;
    }

    removeNearestGhost() {
      if (!this.ghosts.length) return;
      let bi = 0, bd = Infinity;
      this.ghosts.forEach((g, i) => {
        const k = this.gIdx(g);
        const dd = d2(this.hx[k], this.hy[k], this.x, this.y);
        if (dd < bd) { bd = dd; bi = i; }
      });
      const k = this.gIdx(this.ghosts[bi]);
      this.ghosts.splice(bi, 1);
      this.emit('rewind', { x: this.hx[k], y: this.hy[k] });
    }

    revive() {
      if (this.alive || this.revived || this.gems < C.REVIVE_GEMS) return false;
      const removed = [], r2 = C.REVIVE_CLEAR * C.REVIVE_CLEAR;
      this.ghosts = this.ghosts.filter((g) => {
        const k = this.gIdx(g);
        const near = d2(this.hx[k], this.hy[k], this.x, this.y) < r2;
        if (near) removed.push({ x: this.hx[k], y: this.hy[k] });
        return !near;
      });
      this.alive = true; this.revived = true;
      this.phaseUntil = this.step + Math.round(2.5 * C.HZ);
      this.emit('revive', { x: this.x, y: this.y, removed });
      return true;
    }

    botTurn() {
      const look = 66, stride = 6, v = this.speed * C.DT;
      let bestTurn = 0, best = -Infinity;
      for (const turn of [-1, 0, 1]) {
        let x = this.x, y = this.y, h = this.h, danger = 0;
        for (let s = 1; s <= look; s++) {
          h = (h + turn + N_DIR) % N_DIR;
          x += COS[h] * v; y += SIN[h] * v;
          if (x < 20 || x > C.W - 20 || y < 20 || y > C.H - 20) danger += 3;
          if (s % stride) continue;
          for (const g of this.ghosts) {
            const age = this.step + s - g.spawn;
            if (age < C.GRACE - 10) continue;
            const k = Math.min(age, this.step);
            const d = Math.sqrt(d2(this.hx[k], this.hy[k], x, y));
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
          const hz = this.haunt, hk = this.step + s;
          if (hz && hk <= hz.end && hk >= C.GRACE - 10) {
            const d = Math.sqrt(d2(hz.hx[hk], hz.hy[hk], x, y));
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
        }
        let score = -danger * 8;
        if (this.gem) score -= Math.sqrt(d2(this.gem.x, this.gem.y, x, y));
        if (turn === 0) score += 4;
        if (score > best) { best = score; bestTurn = turn; }
      }
      return bestTurn;
    }
  }

  const api = { Sim, C, mulberry32, dayKey, dailySeed, dailyNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
