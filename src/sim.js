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
    STASIS_GEMS: 5,
    STASIS_TIME: 3,
    HASTE_TIME: 3,
    HASTE_GAP: 90,
    ECHO_GAP: 60,
    TRAP_GEMS: 6,
    TRAP_R: 13,
    TRAP_LIFE: 6,
    SKIM_D: 38,
    GATE_GEMS: 8,
    GATE_RETRY: 3,
    GATE_R: 24,
    GATE_LIFE: 7,
    GATE_BONUS: 25,
    GATE_GAP: 150,
    SHARD_R: 8,
    SHARD_LIFE: 3,
    SHARD_GAP: 1,
    SHARD_MAX: 2,
    SHARD_PTS: 5,
    FORK_CHAPTER: 3,
    FORK_D: 200,
    RUSH_GEMS: 20,
    FADE_TIME: 20,
    WARP_GEMS: 7,
    WARP_TIME: 5,
    VOLT_GEMS: 10,
    VOLT_ARM: 0.6,
    VOLT_TIME: 4,
    VOLT_EDGE: 130,
    VOLT_CLEAR: 100,
    WALL_GRACE: 24,
    SPARE_GEMS: 15,
    SPARE_P: 0.01,
    GATE_FIRST: 5,
    GATE_NEXT: 6,
    GATE_D: 190,
    PITY: 4,
    PITY_GEMS: 3,
    HUNT_GEMS: 4,
    HUNT_TIME: 4,
    HUNT_PTS: 15,
    BLACKOUT_TIME: 3,
    MAGNET_R: 16,
    PATIENCE: 1.35,
    SHORT_TAIL: 24,
    DARE: 3,
    LONG: 1.4,
  };
  const PERKS = ['magnet', 'patience', 'net', 'short', 'dare', 'long'];
  const TRAPS = ['haste', 'echo', 'volt', 'blackout'];
  const RULES = 5;
  const RULES2_DAY = '2026-12-18';
  const RULES3_DAY = '2026-12-19';
  const RULES4_DAY = '2026-12-27';
  const RULES5_DAY = '2027-01-03';
  const TWIST_DAYS = ['', 'rush', '', 'dark', '', 'short', ''];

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

  function rulesFor(day) {
    const d = typeof day === 'string' ? day : dayKey(day);
    return d >= RULES5_DAY ? 5 : d >= RULES4_DAY ? 4 : d >= RULES3_DAY ? 3 : d >= RULES2_DAY ? 2 : 1;
  }
  function twistFor(day) { return rulesFor(day) > 2 ? TWIST_DAYS[dailyNumber(day) % 7] : ''; }

  const d2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
  function segD2(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, len = vx * vx + vy * vy;
    const u = len ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
    return d2(px, py, ax + u * vx, ay + u * vy);
  }

  class Sim {
    constructor(seed, rules, twist, deal) {
      this.seed = seed >>> 0;
      this.rules = Number.isInteger(rules) && rules >= 1 && rules <= RULES ? rules : RULES;
      this.twist = this.rules > 2 && TWIST_DAYS.includes(twist) ? twist : '';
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
      this.phaseUntil = 0; this.phaseLen = 0;
      this.stasisUntil = 0; this.hasteUntil = 0;
      this.trap = null; this.skims = 0; this.freezes = 0; this.trapHits = 0;
      this.chapter = 1; this.gate = null; this.nextGate = C.GATE_GEMS; this.base = 0; this.gates = 0;
      this.shards = []; this.picks = []; this.shardsGot = 0; this.lastShard = -1e9; this.faded = 0;
      this.warpUntil = 0; this.voltAt = 0; this.voltUntil = 0; this.wraps = 0; this.warpsGot = 0; this.volts = 0;
      this.spares = 0; this.sparesGot = 0; this.sparesUsed = 0; this.spareSeen = false;
      this.perks = []; this.deck = this.rules > 4 ? this.shufflePerks() : [];
      this.stasisLen = 0; this.warpLen = 0; this.huntLen = 0; this.dealtTrap = '';
      this.huntUntil = 0; this.blackUntil = 0; this.netUsed = 0; this.plain = 0; this.dealt = 0;
      this.hunts = 0; this.caught = 0; this.combo = 0; this.blackouts = 0;
      this.deal = this.rules > 4 && Array.isArray(deal) && deal.length ? deal : null;
      if (this.rules > 4) this.nextGate = C.GATE_FIRST;
      this.alive = true; this.revived = false;
      this.spawned = 0; this.lastGhostAt = -1e9;
      this.haunt = null; this.hauntNear = false; this.pack = [];
      this.events = [];
      this.spawnGem();
    }

    get time() { return this.step / C.HZ; }
    get mult() { return Math.min(1 + this.chain, C.MAX_MULT); }
    get speed() { return C.SPEED * (1 + Math.min(this.gems + (this.twist === 'rush' ? C.RUSH_GEMS : 0), C.SPEED_CAP_GEMS) * C.SPEED_GAIN); }
    get phasing() { return this.step < this.phaseUntil; }
    get frozen() { return this.step < this.stasisUntil; }
    get hasted() { return this.step < this.hasteUntil && !this.frozen; }
    get warping() { return this.step < this.warpUntil; }
    get hunting() { return this.step < this.huntUntil; }
    get blacked() { return this.step < this.blackUntil; }
    get tail() { return this.has('short') ? C.SHORT_TAIL : C.TAIL; }
    has(perk) { return this.perks.includes(perk); }
    lasts(sec) { return Math.round(sec * C.HZ * (this.has('long') ? C.LONG : 1)); }
    get voltOn() { return this.step < this.voltUntil; }
    get wallsLive() { return this.step >= this.voltAt && this.step < this.voltUntil && this.step >= this.warpUntil + C.WALL_GRACE; }
    get canRevive() { return !this.alive && this.gems >= C.REVIVE_GEMS && (!this.revived || this.spares > 0); }
    edgeD(x, y) { return Math.min(x, C.W - x, y, C.H - y); }
    get angle() { return (2 * Math.PI * this.h) / N_DIR; }
    fuseSteps() { return Math.round(Math.max(C.FUSE_MIN, C.FUSE_START - this.gems * 0.08) * C.HZ * (this.has('patience') ? C.PATIENCE : 1)); }

    emit(type, data) { this.events.push(Object.assign({ type, step: this.step }, data)); }
    drainEvents() { const e = this.events; this.events = []; return e; }

    grow() {
      const n = this.cap * 2;
      const nx = new Float32Array(n); nx.set(this.hx);
      const ny = new Float32Array(n); ny.set(this.hy);
      this.hx = nx; this.hy = ny; this.cap = n;
    }

    gIdx(g) { return g.base + this.step - g.spawn - g.off; }
    gAge(g) { return this.step - g.spawn - g.off; }

    shufflePerks() {
      const rnd = mulberry32(this.seed ^ 0x5e1f9a57), deck = PERKS.slice();
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1)), t = deck[i];
        deck[i] = deck[j]; deck[j] = t;
      }
      return deck;
    }

    rollPower(r) {
      const n = this.gems;
      if (r < 0.25) return 'rewind';
      if (r < 0.45) return 'phase';
      if (r < 0.65) return n >= C.STASIS_GEMS ? 'stasis' : 'phase';
      if (r < 0.88) return n >= C.HUNT_GEMS ? 'hunt' : 'rewind';
      return n >= C.WARP_GEMS ? 'warp' : 'rewind';
    }

    rollGem(r) {
      const lucky = this.rng();
      if (this.deal) {
        const it = this.deal[this.dealt++ % this.deal.length];
        this.dealtTrap = TRAPS.includes(it) ? it : '';
        return this.dealtTrap ? 'gem' : it;
      }
      let type = 'gem';
      if (this.gems >= C.SPARE_GEMS && !this.spareSeen && r >= 1 - C.SPARE_P) type = 'spare';
      else if (this.gems >= C.HUNT_GEMS && this.ghosts.length >= 3 && r < 0.36) type = this.rollPower(lucky);
      else if (this.gems >= C.PITY_GEMS && this.ghosts.length >= 2 && this.plain >= C.PITY) type = this.rollPower(lucky);
      this.plain = type === 'gem' ? this.plain + 1 : 0;
      return type;
    }

    spawnGem() {
      let type = 'gem';
      const r = this.rng();
      if (this.rules > 4) type = this.rollGem(r);
      else if (this.gems >= 4 && this.ghosts.length >= 3) {
        if (this.rules === 1) {
          if (r < 0.13) type = 'rewind';
          else if (r < 0.21) type = 'phase';
        } else if (r < 0.11) type = 'rewind';
        else if (r < 0.18) type = 'phase';
        else if (r < 0.26 && this.gems >= C.STASIS_GEMS) type = 'stasis';
        else if (this.rules > 3 && r < 0.31 && this.gems >= C.WARP_GEMS) type = 'warp';
        else if (this.rules > 3 && r >= 1 - C.SPARE_P && this.gems >= C.SPARE_GEMS && !this.spareSeen) type = 'spare';
      }
      if (type === 'spare') this.spareSeen = true;
      const edgy = this.rules > 3 && this.voltOn;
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
        for (const p of this.pack) if (this.step <= p.track.end && d2(gx, gy, p.track.hx[this.step], p.track.hy[this.step]) < 70 * 70) s -= 150;
        if (this.trap && d2(gx, gy, this.trap.x, this.trap.y) < 90 * 90) s -= 300;
        if (edgy && this.edgeD(gx, gy) < C.VOLT_CLEAR) s -= 300;
        if (s > bestScore) { bestScore = s; best = [gx, gy]; }
      }
      this.gem = { x: best[0], y: best[1], born: this.step, fuse: this.fuseSteps(), type };
      if (this.rules > 2 && type === 'gem' && this.chapter >= C.FORK_CHAPTER) this.forkGem();
      this.emit('gemSpawn', { x: best[0], y: best[1], gemType: type, alt: this.gem.alt || null });
      if (this.rules > 1) this.rollTrap();
    }

    forkGem() {
      const gem = this.gem;
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < 16; i++) {
        const gx = 45 + this.rng() * (C.W - 90);
        const gy = 70 + this.rng() * (C.H - 120);
        if (d2(gx, gy, gem.x, gem.y) < C.FORK_D * C.FORK_D) continue;
        let s = Math.min(Math.sqrt(d2(gx, gy, this.x, this.y)), 320);
        if (s < 170) s -= 400;
        if (d2(gx, gy, this.ox, this.oy) < 80 * 80) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          if (d2(gx, gy, this.hx[k], this.hy[k]) < 70 * 70) s -= 150;
        }
        if (this.rules > 3 && this.voltOn && this.edgeD(gx, gy) < C.VOLT_CLEAR) s -= 300;
        if (s > bestScore) { bestScore = s; best = [gx, gy]; }
      }
      if (best) gem.alt = { x: best[0], y: best[1] };
    }

    farGate() {
      const gate = this.gate, gem = this.gem;
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < 24; i++) {
        const tx = 60 + this.rng() * (C.W - 120);
        const ty = 80 + this.rng() * (C.H - 160);
        let s = -Math.abs(Math.sqrt(d2(tx, ty, this.x, this.y)) - 220);
        if (d2(tx, ty, gate.x, gate.y) < C.GATE_D * C.GATE_D) s -= 900;
        if (d2(tx, ty, this.x, this.y) < 130 * 130) s -= 400;
        if (gem && d2(tx, ty, gem.x, gem.y) < 110 * 110) s -= 300;
        if (gem && gem.alt && d2(tx, ty, gem.alt.x, gem.alt.y) < 110 * 110) s -= 300;
        if (this.trap && d2(tx, ty, this.trap.x, this.trap.y) < 90 * 90) s -= 300;
        if (d2(tx, ty, this.ox, this.oy) < 90 * 90) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          if (d2(tx, ty, this.hx[k], this.hy[k]) < 70 * 70) s -= 150;
        }
        if (this.voltOn && this.edgeD(tx, ty) < C.VOLT_CLEAR) s -= 300;
        if (s > bestScore) { bestScore = s; best = { x: tx, y: ty }; }
      }
      return best;
    }

    spawnGate() {
      let best = null, bestScore = -Infinity;
      const gem = this.gem;
      for (let i = 0; i < 16; i++) {
        const tx = 60 + this.rng() * (C.W - 120);
        const ty = 80 + this.rng() * (C.H - 160);
        let s = -Math.abs(Math.sqrt(d2(tx, ty, this.x, this.y)) - 220);
        if (d2(tx, ty, this.x, this.y) < 130 * 130) s -= 400;
        if (gem && d2(tx, ty, gem.x, gem.y) < 110 * 110) s -= 300;
        if (gem && gem.alt && d2(tx, ty, gem.alt.x, gem.alt.y) < 110 * 110) s -= 300;
        if (this.trap && d2(tx, ty, this.trap.x, this.trap.y) < 90 * 90) s -= 300;
        if (d2(tx, ty, this.ox, this.oy) < 90 * 90) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          if (d2(tx, ty, this.hx[k], this.hy[k]) < 70 * 70) s -= 150;
        }
        if (this.rules > 3 && this.voltOn && this.edgeD(tx, ty) < C.VOLT_CLEAR) s -= 300;
        if (s > bestScore) { bestScore = s; best = [tx, ty]; }
      }
      this.gate = { x: best[0], y: best[1], born: this.step, life: Math.round(C.GATE_LIFE * C.HZ) };
      if (this.rules > 4) {
        this.gate.perk = this.deck[0] || '';
        if (this.deck[1]) this.gate.alt = Object.assign(this.farGate(), { perk: this.deck[1] });
      }
      this.emit('gateSpawn', { x: best[0], y: best[1], chapter: this.chapter + 1, alt: this.gate.alt || null });
    }

    rollTrap() {
      const r = this.rng();
      if (this.deal) { if (this.dealtTrap && !this.trap && !this.voltOn) this.spawnTrap(this.dealtTrap); return; }
      if (this.trap || this.gems < C.TRAP_GEMS) return;
      if (!(r < Math.min(0.35, 0.22 + (this.gems - C.TRAP_GEMS) * 0.005))) return;
      const t = this.rng();
      if (this.rules > 4) this.spawnTrap(this.rollTrapType(t));
      else if (this.rules > 3 && this.gems >= C.VOLT_GEMS && !this.voltOn) this.spawnTrap(t < 0.3 ? 'volt' : t < 0.65 ? 'haste' : 'echo');
      else this.spawnTrap(t < 0.5 ? 'haste' : 'echo');
    }

    rollTrapType(t) {
      if (t < 0.25) return this.gems >= C.VOLT_GEMS && !this.voltOn ? 'volt' : 'haste';
      if (t < 0.5) return this.twist === 'dark' ? 'echo' : 'blackout';
      return t < 0.75 ? 'haste' : 'echo';
    }

    spawnTrap(type) {
      const gem = this.gem;
      let best = null, bestScore = -Infinity;
      for (let i = 0; i < 16; i++) {
        const tx = 45 + this.rng() * (C.W - 90);
        const ty = 70 + this.rng() * (C.H - 120);
        if (d2(tx, ty, this.x, this.y) < 140 * 140 || d2(tx, ty, gem.x, gem.y) < 70 * 70) continue;
        if (type === 'volt' && this.edgeD(tx, ty) < C.VOLT_EDGE) continue;
        let s = -Math.abs(Math.sqrt(segD2(tx, ty, this.x, this.y, gem.x, gem.y)) - 34);
        if (d2(tx, ty, this.ox, this.oy) < 90 * 90) s -= 200;
        for (const g of this.ghosts) {
          const k = this.gIdx(g);
          if (d2(tx, ty, this.hx[k], this.hy[k]) < 60 * 60) s -= 100;
        }
        if (s > bestScore) { bestScore = s; best = [tx, ty]; }
      }
      if (!best) return;
      this.trap = { x: best[0], y: best[1], born: this.step, life: Math.round(C.TRAP_LIFE * C.HZ), type, near: false };
      this.emit('trapSpawn', { x: best[0], y: best[1], trapType: type });
    }

    spawnGhost(cause, back) {
      this.spawned++;
      back = back || 0;
      let base = 0, pi = 0;
      if (this.rules > 2) {
        base = Math.max(0, Math.min(this.base, this.step - back - C.GATE_GAP));
        back = Math.min(back, this.step - base);
        while (pi < this.picks.length && this.picks[pi] <= base + back) pi++;
      }
      this.ghosts.push({ spawn: this.step - back, off: 0, near: false, n: this.spawned, base, pi });
      this.lastGhostAt = this.step;
      if (this.ghosts.length > this.maxGhosts) this.maxGhosts = this.ghosts.length;
      this.emit('ghost', { x: this.rules > 2 ? this.hx[base] : this.ox, y: this.rules > 2 ? this.hy[base] : this.oy, cause, count: this.ghosts.length, n: this.spawned, back });
    }

    shiftTime() {
      if (this.step < this.stasisUntil) { for (const g of this.ghosts) g.off++; }
      else if (this.step < this.hasteUntil && (this.step & 1)) {
        for (const g of this.ghosts) if (g.spawn + g.off - g.base > C.HASTE_GAP) g.off--;
      }
    }

    update(turn) {
      if (!this.alive) return;
      this.h = (this.h + turn + N_DIR) % N_DIR;
      const v = this.speed * C.DT;
      this.x += COS[this.h] * v;
      this.y += SIN[this.h] * v;
      let bounced = false, wall = false;
      const half = N_DIR / 2;
      if (this.rules > 3 && this.warping) this.wrap();
      else if (this.rules > 3 && this.wallsLive && this.edgeD(this.x, this.y) < C.PR) {
        wall = true;
        this.x = Math.max(C.PR, Math.min(C.W - C.PR, this.x));
        this.y = Math.max(C.PR, Math.min(C.H - C.PR, this.y));
      } else {
        if (this.x < C.PR) { this.x = 2 * C.PR - this.x; this.h = (half - this.h + N_DIR) % N_DIR; bounced = true; }
        else if (this.x > C.W - C.PR) { this.x = 2 * (C.W - C.PR) - this.x; this.h = (half - this.h + N_DIR) % N_DIR; bounced = true; }
        if (this.y < C.PR) { this.y = 2 * C.PR - this.y; this.h = (N_DIR - this.h) % N_DIR; bounced = true; }
        else if (this.y > C.H - C.PR) { this.y = 2 * (C.H - C.PR) - this.y; this.h = (N_DIR - this.h) % N_DIR; bounced = true; }
      }
      if (bounced) this.emit('bounce', { x: this.x, y: this.y });

      this.step++;
      if (this.step >= this.cap) this.grow();
      this.hx[this.step] = this.x; this.hy[this.step] = this.y;
      if (wall) {
        this.alive = false;
        this.emit('death', { x: this.x, y: this.y, ghost: 0, wall: true });
        return;
      }
      if (this.rules > 3) this.wallTimers();

      const hit2 = (C.PR + C.GR) * (C.PR + C.GR);
      const graze2 = C.GRAZE_D * C.GRAZE_D;
      const phasing = this.phasing;
      if (this.rules > 1) this.shiftTime();
      if (this.twist === 'short') this.fadeGhosts();
      const tail = this.tail, hunting = this.hunting;
      let caught = false;
      for (const g of this.ghosts) {
        const k = this.gIdx(g);
        if (k - g.base < C.GRACE) continue;
        let minD2 = Infinity;
        for (let t = 0; t <= tail; t += C.TAIL_STRIDE) {
          const j = k - t; if (j < g.base) break;
          const dd = d2(this.hx[j], this.hy[j], this.x, this.y);
          if (dd < minD2) minD2 = dd;
        }
        if (minD2 < hit2 && hunting) { g.caught = true; caught = true; continue; }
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
      if (caught) this.catchGhosts();
      if (this.haunt && this.step <= this.haunt.end && this.hauntStep(hit2, graze2, phasing || hunting)) return;
      if (this.pack.length && this.packStep(hit2, graze2, phasing || hunting)) return;
      if (this.trap) this.trapStep(phasing);
      if (this.rules > 2) { this.gateStep(); this.shardStep(); }

      const gem = this.gem;
      if (gem) {
        const age = this.step - gem.born;
        const rr = C.PR + C.GEM_R + (this.has('magnet') ? C.MAGNET_R : 0);
        const alt = gem.alt && d2(gem.alt.x, gem.alt.y, this.x, this.y) < rr * rr;
        if (alt || d2(gem.x, gem.y, this.x, this.y) < rr * rr) {
          if (alt) { gem.x = gem.alt.x; gem.y = gem.alt.y; }
          const fast = age < gem.fuse * 0.5;
          const saved = !fast && this.chain > 0 && this.has('net') && this.netUsed !== this.chapter;
          if (saved) this.netUsed = this.chapter;
          else this.chain = fast ? this.chain + 1 : 0;
          if (this.chain > this.bestChain) this.bestChain = this.chain;
          const pts = 10 * this.mult;
          this.score += pts;
          this.gems++;
          if (this.rules > 2) this.picks.push(this.step);
          this.emit('gem', { x: gem.x, y: gem.y, pts, chain: this.chain, mult: this.mult, gemType: gem.type, fast, saved, fork: !!gem.alt });
          if (gem.type === 'rewind') {
            this.rewinds++;
            this.removeNearestGhost();
          } else if (gem.type === 'phase') {
            this.phaseLen = this.lasts(C.PHASE_TIME);
            this.phaseUntil = this.step + this.phaseLen;
            this.emit('phase', { x: this.x, y: this.y });
          } else if (gem.type === 'warp') {
            this.warpsGot++;
            this.warpLen = this.lasts(C.WARP_TIME);
            this.warpUntil = this.step + this.warpLen;
            this.emit('warp', { x: this.x, y: this.y });
          } else if (gem.type === 'hunt') {
            this.hunts++; this.combo = 0;
            this.huntLen = this.lasts(C.HUNT_TIME);
            this.huntUntil = this.step + this.huntLen;
            this.emit('hunt', { x: this.x, y: this.y, count: this.ghosts.length });
          } else if (gem.type === 'spare') {
            this.spares++; this.sparesGot++;
            this.emit('spare', { x: this.x, y: this.y, count: this.spares });
          } else if (gem.type === 'stasis') {
            this.freezes++;
            this.stasisLen = this.lasts(C.STASIS_TIME);
            this.stasisUntil = this.step + this.stasisLen;
            this.hasteUntil = 0;
            this.emit('stasis', { x: this.x, y: this.y, count: this.ghosts.length });
          } else {
            this.spawnGhost('gem');
          }
          this.spawnGem();
          if (this.rules > 2 && !this.gate && this.gems >= this.nextGate) this.spawnGate();
        } else if (age >= gem.fuse) {
          this.chain = 0;
          this.expired++;
          this.emit('expire', { x: gem.x, y: gem.y });
          this.spawnGhost('expire');
          this.spawnGem();
        }
      }
    }

    catchGhosts() {
      this.ghosts = this.ghosts.filter((g) => {
        if (!g.caught) return true;
        const k = this.gIdx(g), pts = C.HUNT_PTS * this.mult;
        this.caught++; this.combo++; this.score += pts;
        this.emit('caught', { x: this.hx[k], y: this.hy[k], pts, n: g.n, count: this.combo });
        return false;
      });
    }

    wrap() {
      const fx = this.x, fy = this.y;
      if (this.x < 0) this.x += C.W; else if (this.x >= C.W) this.x -= C.W;
      if (this.y < 0) this.y += C.H; else if (this.y >= C.H) this.y -= C.H;
      if (this.x === fx && this.y === fy) return;
      this.wraps++;
      this.emit('wrap', { x: this.x, y: this.y, fromX: fx, fromY: fy });
    }

    wallTimers() {
      const k = this.step;
      if (this.voltUntil && k === this.voltAt) this.emit('voltLive', { x: this.x, y: this.y });
      if (this.voltUntil && k === this.voltUntil) this.emit('voltOff', { x: this.x, y: this.y });
      if (this.warpUntil && k === this.warpUntil) this.emit('warpOff', { x: this.x, y: this.y, live: this.step < this.voltUntil });
    }

    gateStep() {
      const gt = this.gate;
      if (!gt) return;
      if (this.step - gt.born >= gt.life) {
        this.gate = null;
        this.nextGate = this.gems + C.GATE_RETRY;
        this.emit('gateGone', { x: gt.x, y: gt.y });
        return;
      }
      const rr = C.PR + C.GATE_R;
      const other = gt.alt && d2(gt.alt.x, gt.alt.y, this.x, this.y) < rr * rr;
      if (!other && d2(gt.x, gt.y, this.x, this.y) >= rr * rr) return;
      const perk = (other ? gt.alt.perk : gt.perk) || '';
      if (perk) this.takePerk(perk, gt);
      this.gate = null;
      this.chapter++; this.gates++;
      this.nextGate = this.gems + (this.rules > 4 ? C.GATE_NEXT : C.GATE_GEMS);
      const fromX = this.ox, fromY = this.oy;
      this.base = this.step; this.ox = this.x; this.oy = this.y;
      const pts = C.GATE_BONUS * this.mult;
      this.score += pts;
      this.emit('gate', { x: this.x, y: this.y, pts, chapter: this.chapter, fromX, fromY, perk });
    }

    takePerk(perk, gate) {
      this.perks.push(perk);
      const left = gate.alt ? (perk === gate.perk ? gate.alt.perk : gate.perk) : '';
      this.deck = this.deck.filter((p) => p !== perk && p !== left);
      if (left) this.deck.push(left);
    }

    shardStep() {
      if (this.shards.length) {
        const rr = C.PR + C.SHARD_R;
        this.shards = this.shards.filter((sh) => {
          if (d2(sh.x, sh.y, this.x, this.y) < rr * rr) {
            const pts = C.SHARD_PTS * this.mult;
            this.score += pts; this.shardsGot++;
            this.emit('shard', { x: sh.x, y: sh.y, pts, count: this.shardsGot });
            return false;
          }
          if (this.step - sh.born < sh.life) return true;
          this.emit('shardGone', { x: sh.x, y: sh.y });
          return false;
        });
      }
      const picks = this.picks, gap = Math.round(C.SHARD_GAP * C.HZ);
      for (const g of this.ghosts) {
        const k = this.gIdx(g);
        while (g.pi < picks.length && picks[g.pi] <= k) {
          const p = picks[g.pi++];
          if (this.shards.length >= C.SHARD_MAX || this.step - this.lastShard < gap || k - g.base < C.GRACE) continue;
          this.lastShard = this.step;
          const sh = { x: this.hx[p], y: this.hy[p], born: this.step, life: Math.round(C.SHARD_LIFE * C.HZ), n: g.n };
          this.shards.push(sh);
          this.emit('shardSpawn', { x: sh.x, y: sh.y, n: g.n });
        }
      }
    }

    fadeGhosts() {
      const max = C.FADE_TIME * C.HZ;
      if (!this.ghosts.some((g) => this.step - g.spawn >= max)) return;
      this.ghosts = this.ghosts.filter((g) => {
        if (this.step - g.spawn < max) return true;
        const k = this.gIdx(g);
        this.faded++;
        this.emit('fade', { x: this.hx[k], y: this.hy[k], n: g.n });
        return false;
      });
    }

    trapStep(phasing) {
      const tp = this.trap;
      if (this.step - tp.born >= tp.life) {
        this.trap = null;
        this.emit('trapGone', { x: tp.x, y: tp.y, trapType: tp.type });
        return;
      }
      const dd = d2(tp.x, tp.y, this.x, this.y), rr = C.PR + C.TRAP_R;
      if (dd < rr * rr && !phasing) {
        this.trap = null;
        this.trapHits++;
        this.emit('trap', { x: tp.x, y: tp.y, trapType: tp.type });
        if (tp.type === 'haste') {
          this.hasteUntil = this.step + Math.round(C.HASTE_TIME * C.HZ);
          this.emit('haste', { x: this.x, y: this.y });
        } else if (tp.type === 'volt') {
          this.volts++;
          this.voltAt = this.step + Math.round(C.VOLT_ARM * C.HZ);
          this.voltUntil = this.voltAt + Math.round(C.VOLT_TIME * C.HZ);
          this.emit('volt', { x: this.x, y: this.y });
        } else if (tp.type === 'blackout') {
          this.blackouts++;
          this.blackUntil = this.step + Math.round(C.BLACKOUT_TIME * C.HZ);
          this.emit('blackout', { x: this.x, y: this.y });
        } else {
          this.spawnGhost('echo');
          this.spawnGhost('echo', C.ECHO_GAP);
        }
      } else if (dd < C.SKIM_D * C.SKIM_D) tp.near = true;
      else if (tp.near) {
        tp.near = false;
        if (!tp.skimmed) {
          tp.skimmed = true;
          this.skims++;
          const pts = 5 * this.mult;
          this.score += pts;
          this.emit('skim', { x: tp.x, y: tp.y, pts, trapType: tp.type });
        }
      }
    }

    graze() {
      this.grazes++;
      const pts = 3 * this.mult * (this.has('dare') ? C.DARE : 1);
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

    packStep(hit2, graze2, phasing) {
      const k = this.step;
      for (let i = 0; i < this.pack.length; i++) {
        const p = this.pack[i], tr = p.track;
        if (k < C.GRACE || k > tr.end) continue;
        let minD2 = Infinity;
        for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) {
          const dd = d2(tr.hx[k - t], tr.hy[k - t], this.x, this.y);
          if (dd < minD2) minD2 = dd;
        }
        if (minD2 < hit2 && !phasing) {
          this.alive = false;
          this.emit('death', { x: this.x, y: this.y, ghost: 0, haunt: true, rival: i + 1 });
          return true;
        }
        if (minD2 < graze2) p.near = true;
        else if (p.near) { p.near = false; this.graze(); }
        if (k === tr.end) { p.near = false; this.emit('hauntEnd', { x: tr.hx[k], y: tr.hy[k], rival: i + 1 }); }
      }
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
      if (!this.canRevive) return false;
      const spare = this.revived;
      if (spare) { this.spares--; this.sparesUsed++; }
      this.voltAt = 0; this.voltUntil = 0; this.blackUntil = 0;
      const removed = [], r2 = C.REVIVE_CLEAR * C.REVIVE_CLEAR;
      this.ghosts = this.ghosts.filter((g) => {
        const k = this.gIdx(g);
        const near = d2(this.hx[k], this.hy[k], this.x, this.y) < r2;
        if (near) removed.push({ x: this.hx[k], y: this.hy[k] });
        return !near;
      });
      this.alive = true; this.revived = true;
      this.phaseLen = Math.round(2.5 * C.HZ);
      this.phaseUntil = this.step + this.phaseLen;
      this.hasteUntil = 0;
      this.emit('revive', { x: this.x, y: this.y, removed, spare, left: this.spares });
      return true;
    }

    ahead(s) {
      const frozen = Math.max(0, this.stasisUntil - this.step);
      if (s <= frozen) return 0;
      const run = s - frozen, rush = Math.max(0, this.hasteUntil - this.step - frozen);
      return run + (Math.min(run, rush) >> 1);
    }

    preyD(x, y, look) {
      const adv = this.ahead(look);
      let best = Infinity;
      for (const g of this.ghosts) {
        const k = Math.min(this.gIdx(g) + adv, this.step);
        if (k - g.base < C.GRACE) continue;
        best = Math.min(best, d2(this.hx[k], this.hy[k], x, y));
      }
      return best < 260 * 260 ? Math.sqrt(best) : 0;
    }

    botTurn() {
      const look = 66, stride = 6, v = this.speed * C.DT;
      const tp = this.trap, trapEnd = tp ? tp.born + tp.life : 0, trapR = C.PR + C.TRAP_R + 14;
      let bestTurn = 0, best = -Infinity;
      for (const turn of [-1, 0, 1]) {
        let x = this.x, y = this.y, h = this.h, danger = 0;
        for (let s = 1; s <= look; s++) {
          h = (h + turn + N_DIR) % N_DIR;
          x += COS[h] * v; y += SIN[h] * v;
          if (this.rules > 3) {
            const at = this.step + s;
            if (at < this.warpUntil) {
              if (x < 0) x += C.W; else if (x >= C.W) x -= C.W;
              if (y < 0) y += C.H; else if (y >= C.H) y -= C.H;
            } else if (at >= this.voltAt && at < this.voltUntil + 6) {
              const m = this.edgeD(x, y);
              if (m < C.PR + 3) { danger += 120 * (1.6 - s / look); break; }
              if (m < 70) danger += (70 - m) * 0.35;
            } else if (x < 20 || x > C.W - 20 || y < 20 || y > C.H - 20) danger += 3;
          } else if (x < 20 || x > C.W - 20 || y < 20 || y > C.H - 20) danger += 3;
          if (s % stride) continue;
          const adv = this.ahead(s);
          if (this.step + s + 12 >= this.huntUntil) for (const g of this.ghosts) {
            const idx = this.gIdx(g) + adv;
            if (idx - g.base < C.GRACE - 10) continue;
            const k = Math.min(idx, this.step);
            const d = Math.sqrt(d2(this.hx[k], this.hy[k], x, y));
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
          const hz = this.haunt, hk = this.step + s;
          if (hz && hk <= hz.end && hk >= C.GRACE - 10) {
            const d = Math.sqrt(d2(hz.hx[hk], hz.hy[hk], x, y));
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
          for (const p of this.pack) {
            if (hk > p.track.end || hk < C.GRACE - 10) continue;
            const d = Math.sqrt(d2(p.track.hx[hk], p.track.hy[hk], x, y));
            if (d < 48) danger += (48 - d) * (1.6 - s / look);
          }
          if (tp && this.step + s < trapEnd && this.step + s >= this.phaseUntil) {
            const d = Math.sqrt(d2(tp.x, tp.y, x, y));
            if (d < trapR) danger += (trapR - d) * 2 * (1.6 - s / look);
          }
        }
        let score = -danger * 8;
        const gem = this.gem;
        const prey = this.rules > 4 && this.huntUntil - this.step > look ? this.preyD(x, y, look) : 0;
        if (prey) score -= prey;
        else if (this.gate && this.gate.alt) score -= Math.sqrt(Math.min(d2(this.gate.x, this.gate.y, x, y), d2(this.gate.alt.x, this.gate.alt.y, x, y)));
        else if (this.gate) score -= Math.sqrt(d2(this.gate.x, this.gate.y, x, y));
        else if (gem && gem.alt) score -= Math.sqrt(Math.min(d2(gem.x, gem.y, x, y), d2(gem.alt.x, gem.alt.y, x, y)));
        else if (gem) score -= Math.sqrt(d2(gem.x, gem.y, x, y));
        if (turn === 0) score += 4;
        if (score > best) { best = score; bestTurn = turn; }
      }
      return bestTurn;
    }
  }

  const api = { Sim, C, RULES, RULES2_DAY, RULES3_DAY, RULES4_DAY, RULES5_DAY, PERKS, TRAPS, TWIST_DAYS, rulesFor, twistFor, mulberry32, dayKey, dailySeed, dailyNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
