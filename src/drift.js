(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { mulberry32 } = node ? require('./sim.js') : root.PS;

  const D = {
    HZ: 120, DT: 1 / 120,
    H: 1500, EDGE: 34, TRAIL_STEP: 270,
    PR: 9, GR: 6,
    VY: 335, GLIDE: 0.055,
    SPEED: 205, SPEED_UP: 6, SPEED_STEPS: 12, FLOW_SPEED: 0.25, FLOW_MAX: 9, FLOW_HOLD: 3.4,
    PAST: 95, PAST_UP: 3,
    AHEAD: 2400, BEHIND: 820,
    FIRST: 9000, BRISK: 5400, LEN: 8400, SLOT: 300, SLOT_FROM: 600, SLOT_TO: 700,
    GRID: 10,
    GEM_R: 32, SHARD_R: 27, MAGNET: 16,
    GRAZE: 38,
    LIGHTS: 3, LIGHT_COST: 12, LIGHT_UP: 3,
    UNDO: 200, UNDO_RATE: 3, SAFE: 60, HIST: 256,
    GATE_R: 46, GATE_GAP: 120,
    PHASE: 3.5, STASIS: 3, HUNT: 4, TRUCE: 6, LEAP: 2.4, WARP: 5, HASTE: 3, DARK: 3, LONG: 1.4,
    HASTE_X: 1.6, LEAP_X: 2.7, AMBER_X: 0.6,
    CLOCK_TICK: 60, CLOCK_SNAP: 12, HAND_R: 7,
    WALL_W: 17, WALL_REACH: 430, WALL_GAP: 90,
    TRAP_R: 20,
    TAIL: 26, TAIL_SHORT: 12,
    SHADOW_FROM: 330, SHADOW_CLOSE: 55, SHADOW_SHAKE: 95, SHADOW_TIME: 8,
    ERA_EVERY: 2, SECOND: 6, THIRD: 9, CROWD: 11, CROWD_GAP: 120,
    FORK: 4, FORK_P: 0.3, FORK_GAP: 105, SPARE: 8, SPARE_P: 0.03,
    JUMP: 400, EFFORT: 300, STEADY: 7,
  };
  const PERKS = ['magnet', 'net', 'short', 'dare', 'long'];
  const NEW = { 3: 'clock', 4: 'amber', 5: 'wall', 6: 'truce', 7: 'warp', 8: 'mirror', 9: 'leap', 10: 'shadow', 11: 'hunt', 12: 'haste', 13: 'echo', 14: 'blackout' };
  const TRAPS = { haste: 12, echo: 13, blackout: 14 };
  const POWERS = [['rewind', 3], ['phase', 4], ['stasis', 5], ['truce', 7], ['warp', 8], ['leap', 10], ['hunt', 12]];
  const PLOTS = [['clock', 4, 5], ['amber', 5, 1.5], ['wall', 6, 3], ['mirror', 9, 2.5], ['shadow', 11, 1.2]];
  const R3 = 0.8660254037844386;
  const DIAL = [[0, -1], [0.5, -R3], [R3, -0.5], [1, 0], [R3, 0.5], [0.5, R3], [0, 1], [-0.5, R3], [-R3, 0.5], [-1, 0], [-R3, -0.5], [-0.5, -R3]];

  const wave = (t) => { const u = (t - Math.floor(t)) * 2 - 1; return 4 * u * (1 - Math.abs(u)); };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  function segD2(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, len = vx * vx + vy * vy;
    const u = len ? clamp(((px - ax) * vx + (py - ay) * vy) / len, 0, 1) : 0;
    const dx = px - ax - u * vx, dy = py - ay - u * vy;
    return dx * dx + dy * dy;
  }
  function handAt(clock, at, out) {
    const t = Math.floor(at / D.CLOCK_TICK), part = at - t * D.CLOCK_TICK, from = D.CLOCK_TICK - D.CLOCK_SNAP;
    const a = DIAL[(((clock.a + t * clock.dir) % 12) + 12) % 12], b = DIAL[(((clock.a + (t + 1) * clock.dir) % 12) + 12) % 12];
    const f = part > from ? (part - from) / D.CLOCK_SNAP : 0;
    out[0] = clock.x + (a[0] + (b[0] - a[0]) * f) * clock.r;
    out[1] = clock.y + (a[1] + (b[1] - a[1]) * f) * clock.r;
    return out;
  }
  function lineY(line, s) {
    const f = clamp(s / D.GRID, 0, line.known), i = Math.floor(f), j = Math.min(i + 1, line.known), a = line.y[i], b = line.y[j];
    return a - b > D.JUMP || b - a > D.JUMP ? (f - i < 0.5 ? a : b) : a + (b - a) * (f - i);
  }
  const eraOf = (n) => Math.min(7, Math.floor((n - 1) / D.ERA_EVERY));

  class Drift {
    constructor(seed, opts) {
      this.seed = seed >>> 0;
      this.rng = mulberry32(this.seed);
      this.step = 0; this.clock = 0;
      this.first = opts && opts.brisk ? D.BRISK : D.FIRST;
      this.x = 0; this.y = D.H / 2; this.vy = 0; this.spd = D.SPEED * 0.6;
      this.alive = true; this.killer = '';
      this.n = 0; this.lines = []; this.line = null;
      this.flow = 0; this.flowAt = 0; this.netUsed = 0;
      this.lights = D.LIGHTS; this.maxLights = D.LIGHTS; this.spark = 0;
      this.safeUntil = 0; this.undo = 0; this.scar = null;
      this.gems = []; this.shards = []; this.traps = []; this.clocks = []; this.walls = []; this.ambers = []; this.mirrors = []; this.gates = [];
      this.ghosts = []; this.allies = []; this.shadow = null;
      this.phaseUntil = 0; this.stasisUntil = 0; this.huntUntil = 0; this.truceUntil = 0; this.leapUntil = 0; this.warpUntil = 0; this.hasteUntil = 0; this.darkUntil = 0; this.spared = false;
      this.inAmber = false; this.pastV = 0;
      this.perks = [];
      this.stats = { gems: 0, shards: 0, grazes: 0, hits: 0, caught: 0, gates: 0, rings: 0, powers: 0, met: 0, wraps: 0, allies: 0, ride: 0, bestRide: 0, steady: 0, coins: 0, live: 0 };
      this.purse = 0; this.effort = 0; this.since = 0; this.hurt = 0;
      this.hx = new Float64Array(D.HIST); this.hy = new Float64Array(D.HIST); this.hv = new Float64Array(D.HIST);
      this.hg = new Float64Array(D.HIST); this.hs = new Float64Array(D.HIST); this.hp = new Float64Array(D.HIST);
      this.histN = 0; this.histAt = 0;
      this.events = []; this.tip = [0, 0];
      this.slotN = 1; this.slotJ = 0; this.quietTo = -1;
      this.plan = [];
      this.trails = [{ near: true, left: 0, next: 950, last: -1e9 }, { near: false, left: 0, next: 1500, last: -1e9 }];
      this.free = !!(opts && opts.free);
      this.begin(1, 0);
      if (opts && opts.from > 1) this.skipTo(opts.from);
    }

    has(p) { return this.perks.includes(p); }
    get time() { return this.step * D.DT; }
    get era() { return eraOf(this.n); }
    get phasing() { return this.clock < this.phaseUntil; }
    get frozen() { return this.clock < this.stasisUntil; }
    get hunting() { return this.clock < this.huntUntil; }
    get truce() { return this.clock < this.truceUntil; }
    get leaping() { return this.clock < this.leapUntil; }
    get hasted() { return this.clock < this.hasteUntil; }
    get warping() { return this.clock < this.warpUntil; }
    get dark() { return this.clock < this.darkUntil; }
    get coins() { return this.stats.coins + (this.effort >= D.EFFORT ? this.purse : 0); }
    get liveSec() { return (this.stats.live + (this.effort >= D.EFFORT ? this.step - this.since : 0)) * D.DT; }
    get rewinding() { return this.undo > 0; }
    get progress() { return (this.x - this.line.x0) / this.line.len; }
    get lightCost() { return D.LIGHT_COST + D.LIGHT_UP * (this.n - 1); }
    lenOf(n) { return n === 1 ? this.first : D.LEN; }
    startOf(n) { return n === 1 ? 0 : this.first + (n - 2) * D.LEN; }
    lineOf(n) { for (const l of this.lines) if (l.n === n) return l; return null; }
    emit(type, extra) { this.events.push(Object.assign({ type, x: this.x, y: this.y }, extra)); }
    drain() { const e = this.events; this.events = []; return e; }

    pay() {
      if (this.effort >= D.EFFORT) { this.stats.coins += this.purse; this.stats.live += this.step - this.since; }
      this.purse = 0; this.effort = 0; this.since = this.step;
    }

    begin(n, y) {
      this.pay();
      if (n > D.STEADY && this.stats.hits === this.hurt) this.stats.steady++;
      this.hurt = this.stats.hits;
      const len = this.lenOf(n), size = Math.floor(len / D.GRID) + 2;
      const reuse = this.lines.length > 3 ? this.lines.shift() : null;
      const line = { n, x0: this.startOf(n), len, y: reuse && reuse.y.length === size ? reuse.y : new Float32Array(size), known: 0, gems: [] };
      line.y[0] = y || this.y;
      this.lines.push(line); this.line = line; this.n = n; this.netUsed = 0;
      this.emit('stretch', { n, era: eraOf(n), fresh: eraOf(n) !== eraOf(n - 1) || n === 1 });
    }

    skipTo(n) {
      this.lines = []; this.gems = []; this.slotN = n; this.slotJ = 0;
      for (let k = Math.max(1, n - 3); k < n; k++) {
        const l = (this.begin(k, D.H / 2), this.line);
        let y = k > 1 && this.lineOf(k - 1) ? this.lineOf(k - 1).y[this.lineOf(k - 1).known] : D.H / 2, v = 0;
        for (let i = 0; i < l.y.length; i++) { if (i % 60 === 0) v = (this.rng() - 0.5) * 9; y = clamp(y + v, 120, D.H - 120); if (y <= 120 || y >= D.H - 120) v = -v; l.y[i] = y; }
        l.known = l.y.length - 1;
        for (let s = 700; s < l.len; s += 800) l.gems.push(s);
      }
      this.x = this.startOf(n); this.spd = this.cruise(n); this.stats.steady = 0;
      this.trails[0].next = this.x + 950; this.trails[1].next = this.x + 1500;
      this.y = this.line.y[this.line.known];
      this.begin(n, this.y);
      this.events = this.events.slice(-1);
    }

    cruise(n) { return D.SPEED + D.SPEED_UP * Math.min(n - 1, D.SPEED_STEPS); }
    pastSpeed() { return this.frozen ? 0 : (D.PAST + D.PAST_UP * Math.min(this.n, D.SPEED_STEPS)) * (this.hasted ? D.HASTE_X : 1); }
    heat(p) {
      const n = this.n, top = Math.min(1, 0.45 + 0.07 * n);
      const wave = p < 0.14 ? 0.2 : p < 0.78 ? 0.2 + 0.8 * ((p - 0.14) / 0.64) : p < 0.88 ? 1 - ((p - 0.78) / 0.1) * 0.85 : 0.15;
      return n === 1 ? 0.12 + 0.1 * p : top * wave;
    }

    stream() {
      const cursor = this.x + D.AHEAD;
      for (;;) {
        const n = this.slotN, x0 = this.startOf(n), len = this.lenOf(n), x = x0 + D.SLOT_FROM + this.slotJ * D.SLOT;
        if (x > x0 + len - D.SLOT_TO) {
          const gx = x0 + len;
          if (gx > cursor) break;
          this.addGate(gx);
          this.slotN++; this.slotJ = 0; this.quietTo = -1;
          continue;
        }
        if (x > cursor) break;
        if (this.slotJ === 0) this.layout(n, Math.floor((len - D.SLOT_FROM - D.SLOT_TO) / D.SLOT) + 1);
        this.slot(n, this.slotJ, x, x - x0, len);
        this.slotJ++;
      }
      for (let age = 1; age <= 3; age++) this.wake(age, cursor);
    }

    layout(n, slots) {
      const rng = this.rng;
      this.powerAt = [6 + Math.floor(rng() * 4) * 2, 16 + Math.floor(rng() * 4) * 2];
      this.slots = slots;
    }

    wake(age, cursor) {
      for (const n of [this.n, this.n + 1]) {
        if (age === 2 && n < D.SECOND) continue;
        if (age === 3 && n < D.THIRD) continue;
        const line = this.lineOf(n - age);
        if (!line) continue;
        const x0 = this.startOf(n), key = 'w' + age;
        if (line[key] === undefined) line[key] = 0;
        while (line[key] < line.gems.length) {
          const s = line.gems[line[key]];
          if (x0 + s > cursor) break;
          line[key]++;
          if (s < 900 || s > this.lenOf(n) - 400) continue;
          this.ghosts.push({ line, x0, x: x0 + s, from: x0 + s, y: lineY(line, s), age, near: false, grazed: false, id: ++this.stats.met });
          if (n > D.CROWD && (s * 7) % 10 < n - D.CROWD) this.follow(line, x0, x0 + s + D.CROWD_GAP, age);
        }
      }
    }

    follow(line, x0, x, age) {
      if (x - x0 > D.LEN - 100) return;
      this.ghosts.push({ line, x0, x, from: x, y: lineY(line, x - x0), age, near: false, grazed: false, id: ++this.stats.met });
    }

    slot(n, j, x, s, len) {
      const rng = this.rng, line = n > 1 ? this.lineOf(n - 1) : null, p = s / len, h = n === this.n ? this.heat(p) : 0.12;
      if (line) this.scatter(n, line, s, x);
      this.strew(n, x, x + D.SLOT, x - s, line, h, j <= this.quietTo);
      const fresh = NEW[n];
      if (fresh && j === 4) { this.introduce(fresh, x + 60, line, s + 60); this.quietTo = j + (fresh === 'shadow' || fresh === 'blackout' ? 6 : 3); return; }
      if (fresh && j === 3) return;
      const quiet = j <= this.quietTo;
      if (this.powerAt.includes(j) && !quiet) this.addPower(n, x);
      else if (j % 2 && !quiet && n > 2 && rng() < 0.12 + h) this.plot(n, j, x, s, line);
    }

    scatter(n, line, s, x) {
      for (let k = 0; k < 4; k++) {
        const at = s + k * 75, m = at % 1200;
        if (at < 900 || at > D.LEN - 900 || m >= 375) continue;
        this.shards.push({ x: x + k * 75, y: lineY(line, at), taken: false });
      }
    }

    addPower(n, x) {
      const rng = this.rng, open = POWERS.filter((q) => n >= q[1]), pick = rng(), y = clamp(this.y + (rng() - 0.5) * 260, 90, D.H - 90), lucky = rng();
      if (n > D.SPARE && !this.spared && lucky < D.SPARE_P) { this.spared = true; this.gems.push({ x, y, type: 'spare', taken: false }); }
      else if (open.length) this.gems.push({ x, y, type: open[Math.floor(pick * open.length)][0], taken: false });
    }

    solid(x, y) {
      for (const w of this.walls) if (Math.abs(w.x - x) < 60 && y > w.top - 30 && y < w.bottom + 30 && Math.abs(y - w.y) > w.gap - 34) return true;
      return false;
    }
    addGem(x, y) { if (!this.solid(x, y)) this.gems.push({ x, y, type: 'gem', taken: false }); }

    newTrail(t, n, line) {
      const rng = this.rng, near = t.near;
      t.left = 3 + Math.floor(rng() * 3) + (n === 1 && near ? 1 : 0);
      t.braid = near && line && rng() < 0.5; t.turn = rng(); t.wide = 80 + rng() * 70;
      t.y = clamp(near ? this.y + (rng() - 0.5) * 560 : (this.y + 420 + rng() * 660) % D.H, 130, D.H - 130);
      t.slope = (rng() - 0.5) * 1.1; t.bend = (rng() - 0.5) * 0.55;
      if (Math.abs(t.slope) < 0.2) t.slope += t.slope < 0 ? -0.2 : 0.2;
    }
    strew(n, x0, x1, start, line, h, quiet) {
      const rng = this.rng;
      for (const t of this.trails) {
        while (t.next < x1) {
          let x = Math.max(t.next, x0);
          for (const o of this.trails) if (o !== t && Math.abs(o.last - x) < 80) x = o.last + 80;
          if (t.left <= 0) this.newTrail(t, n, line);
          t.last = x;
          const y = t.braid ? clamp(lineY(line, x - start) + wave(t.turn) * t.wide, 80, D.H - 80) : t.y, a = rng(), b = rng();
          t.left--;
          if (t.left === 0 && n > D.FORK && a < D.FORK_P && y > 170 && y < D.H - 170) {
            const up = { x, y: y - D.FORK_GAP, type: 'gem', taken: false }, low = { x, y: y + D.FORK_GAP, type: 'gem', taken: false };
            up.twin = low; low.twin = up; up.first = true;
            if (!this.solid(x, up.y) && !this.solid(x, low.y)) this.gems.push(up, low);
          } else {
            this.addGem(x, y);
            if (n > TRAPS.haste && !quiet && b < h * 0.13) this.addTrap(x - 95, y + (a < 0.5 ? -46 : 46), this.trapKind(n, a));
          }
          t.turn += 0.21;
          t.y += t.slope * D.TRAIL_STEP; t.slope = clamp(t.slope + t.bend, -0.75, 0.75);
          if (t.y < 130 || t.y > D.H - 130) { t.y = clamp(t.y, 130, D.H - 130); t.slope = -t.slope * 0.7; t.bend = 0; }
          t.next = x + D.TRAIL_STEP + (t.near ? 0 : 40) + (t.left ? 0 : (t.near ? 260 : 620) + rng() * 420);
        }
      }
    }

    introduce(kind, x, line, s) {
      const y = this.y;
      if (kind === 'clock') this.addClock(x, clamp(y, 260, D.H - 260), 165);
      else if (kind === 'amber') this.addAmber(x, y);
      else if (kind === 'wall') this.addWall(x, line, s);
      else if (kind === 'mirror') this.addMirror(x);
      else if (kind === 'shadow') this.plan.push({ at: x - 900, kind: 'shadow' });
      else if (TRAPS[kind]) this.addTrap(x, y, kind);
      else this.gems.push({ x, y, type: kind, taken: false });
    }

    plot(n, j, x, s, line) {
      const rng = this.rng;
      const open = PLOTS.filter((q) => n >= q[1] && !(q[0] === 'shadow' && (s < 2400 || s > D.LEN - 3400)));
      if (NEW[n - 1] === 'clock' || n === 3) open.push(['clock', 3, 5]);
      let sum = 0; for (const q of open) sum += q[2];
      let at = rng() * sum, kind = 'clock';
      for (const q of open) { at -= q[2]; if (at < 0) { kind = q[0]; break; } }
      if (kind === 'wall') { this.addWall(x, line, s); this.quietTo = j + 2; return; }
      if (kind === 'amber') { this.addAmber(x, this.y + (rng() - 0.5) * 300); return; }
      if (kind === 'mirror') { this.addMirror(x); this.quietTo = j + 1; return; }
      if (kind === 'shadow') { this.plan.push({ at: x - 900, kind: 'shadow' }); this.quietTo = j + 1; return; }
      const many = 1 + (rng() < 0.45 + 0.03 * Math.min(n, 12) ? 1 : 0) + (rng() < 0.03 * Math.min(n, 12) ? 1 : 0);
      let y = 180 + rng() * (D.H - 360), side = rng() < 0.5 ? -1 : 1;
      for (let k = 0; k < many; k++) {
        this.addClock(x + side * (20 + rng() * 90), y, 125 + rng() * 45);
        y += 460 + rng() * 120; side = -side;
        if (y > D.H - 180) y -= D.H - 260;
        if (y < 180) y += 60;
      }
    }

    trapKind(n, d) { const open = Object.keys(TRAPS).filter((k) => n > TRAPS[k]); return open[Math.floor(((d * 7) % 1) * open.length)] || 'haste'; }
    addTrap(x, y, type) { this.traps.push({ x, y: clamp(y, 80, D.H - 80), type, hit: false }); }
    addClock(x, y, r) {
      const rng = this.rng, a = Math.floor(rng() * 12), dir = rng() < 0.5 ? -1 : 1;
      this.clocks.push({ x, y, r, a, dir });
      this.gems.push({ x: x + 10, y: y + (rng() < 0.5 ? -1 : 1) * r * 0.52, type: 'gem', taken: false });
    }
    addAmber(x, y) { this.ambers.push({ x: x + 200, y: clamp(y, 180, D.H - 180), rx: 330, ry: 170 }); }
    addWall(x, line, s) {
      const y = clamp(lineY(line, s), 110, D.H - 110), gap = D.WALL_GAP - Math.min(this.n, 14);
      this.walls.push({ x, y, gap, top: Math.max(0, y - D.WALL_REACH), bottom: Math.min(D.H, y + D.WALL_REACH) });
      this.gems = this.gems.filter((g) => g.taken || !this.solid(g.x, g.y));
    }
    addMirror(x) { this.mirrors.push({ x, from: x, axis: -1, y: D.H / 2, near: false, grazed: false }); }
    addGate(x) {
      const rng = this.rng, left = PERKS.filter((p) => !this.perks.includes(p)), y = clamp(this.y, 240, D.H - 240);
      const take = () => (left.length ? left.splice(Math.floor(rng() * left.length), 1)[0] : 'light');
      this.gates.push({ x, y1: y - D.GATE_GAP, y2: y + D.GATE_GAP, p1: take(), p2: take(), done: false });
    }

    yAt(x) {
      for (let i = this.lines.length - 1; i >= 0; i--) if (x >= this.lines[i].x0) return lineY(this.lines[i], x - this.lines[i].x0);
      return this.y;
    }

    light(n) {
      this.spark += n;
      if (this.spark < this.lightCost) return;
      this.spark = 0;
      if (this.lights < this.maxLights) { this.lights++; this.emit('light'); } else this.purse += 3;
    }

    hit(kind, past, at) {
      if (this.step < this.safeUntil || this.leaping || (past && (this.phasing || this.truce))) return false;
      if (this.free) return false;
      this.stats.hits++; this.stats.ride = 0; this.flow = Math.max(0, this.flow - 3); this.flowAt = this.clock;
      this.lights--;
      if (this.lights < 0) {
        this.lights = 0; this.alive = false; this.killer = kind;
        this.emit('end', { kind, at });
        return true;
      }
      const back = Math.min(this.histN, D.UNDO), scar = [];
      for (let k = 0; k < back; k += 6) { const i = (this.histAt - 1 - k + D.HIST * 4) % D.HIST; scar.push(this.hx[i], this.hy[i]); }
      this.scar = { x: this.x, y: this.y, pts: scar, kind };
      for (const g of this.ghosts) g.near = false;
      for (const m of this.mirrors) m.near = false;
      this.undo = back; this.undoLen = back; this.shadow = null;
      this.emit('hit', { kind, at, lights: this.lights });
      if (!back) this.resume();
      return true;
    }
    resume() { this.undo = 0; this.safeUntil = this.step + D.SAFE; this.vy = 0; this.emit('resume'); }

    stepBack() {
      for (let k = 0; k < D.UNDO_RATE && this.undo > 0 && this.histN > 0; k++) {
        this.histAt = (this.histAt - 1 + D.HIST) % D.HIST; this.histN--; this.undo--;
        const i = this.histAt, back = this.hg[i];
        this.x = this.hx[i]; this.y = this.hy[i]; this.vy = this.hv[i]; this.spd = this.hs[i];
        this.clock--;
        for (const g of this.ghosts) if (g.x < g.from) { g.x = Math.min(g.from, g.x + back); g.y = lineY(g.line, g.x - g.x0); }
        for (const m of this.mirrors) if (m.x < m.from) m.x = Math.min(m.from, m.x + this.hp[i]);
      }
      const l = this.line;
      if (this.x < l.x0 && this.lines.length > 1) { this.lines.pop(); this.line = this.lines[this.lines.length - 1]; this.n = this.line.n; }
      if (this.undo <= 0 || this.histN <= 0) this.resume();
    }

    update(u) {
      if (!this.alive) return;
      this.step++;
      if (this.undo > 0) { this.stepBack(); return; }
      this.clock++;
      const i = this.histAt, gv = this.pastSpeed() * D.DT, mv = this.frozen ? 0 : 70 * D.DT;
      this.hx[i] = this.x; this.hy[i] = this.y; this.hv[i] = this.vy; this.hg[i] = gv; this.hs[i] = this.spd; this.hp[i] = mv;
      this.histAt = (i + 1) % D.HIST; if (this.histN < D.HIST) this.histN++;

      if (this.flow > 0 && this.clock - this.flowAt > D.FLOW_HOLD * D.HZ) {
        if (this.has('net') && !this.netUsed) this.netUsed = 1; else this.flow--;
        this.flowAt = this.clock;
      }
      this.inAmber = false;
      for (const a of this.ambers) { const dx = (this.x - a.x) / a.rx, dy = (this.y - a.y) / a.ry; if (dx * dx + dy * dy < 1) this.inAmber = true; }
      let want = this.cruise(this.n) * (1 + (D.FLOW_SPEED * this.flow) / D.FLOW_MAX);
      if (this.leaping) want *= D.LEAP_X; else if (this.inAmber) want *= D.AMBER_X;
      this.spd += (want - this.spd) * (this.leaping ? 0.06 : 0.02);
      this.vy += (clamp(u, -1, 1) * D.VY - this.vy) * D.GLIDE;
      this.y += this.vy * D.DT;
      this.effort += Math.abs(this.vy) * D.DT;
      if (this.y < D.EDGE || this.y > D.H - D.EDGE) this.atEdge();
      const px = this.x;
      this.x += this.spd * D.DT;

      const l = this.line, a = Math.floor((px - l.x0) / D.GRID) + 1, b = Math.min(Math.floor((this.x - l.x0) / D.GRID), l.y.length - 1);
      for (let k = Math.max(0, a); k <= b; k++) { l.y[k] = this.y; l.known = k; }
      this.gatePass(px);
      if (this.x >= l.x0 + l.len) this.begin(l.n + 1, this.y);
      this.stream();
      this.movePast(gv, mv);
      this.pickups();
      if (this.alive && !this.undo) this.crash();
      if ((this.step & 31) === 0) this.cull();
    }

    atEdge() {
      const top = this.y < D.EDGE;
      if (!this.warping) { this.y = top ? D.EDGE : D.H - D.EDGE; this.vy = 0; return; }
      const from = this.y;
      this.y = top ? D.H - D.EDGE : D.EDGE; this.stats.wraps++;
      this.emit('wrap', { from });
    }

    gatePass(px) {
      for (const g of this.gates) {
        if (g.done || this.x < g.x || px >= g.x) continue;
        g.done = true;
        const d1 = Math.abs(this.y - g.y1), d2 = Math.abs(this.y - g.y2), p = d1 < D.GATE_R ? g.p1 : d2 < D.GATE_R ? g.p2 : '';
        this.stats.gates++;
        if (!p) { this.emit('gate', { perk: '' }); continue; }
        this.purse += 5; this.stats.rings++;
        g.won = p === g.p1 ? 1 : 2;
        if (p !== 'light') this.perks.push(p); else this.light(5);
        this.emit('gate', { perk: p });
      }
    }

    movePast(gv, mv) {
      this.pastV = gv * D.HZ;
      if (this.truceUntil && this.clock >= this.truceUntil) { this.truceUntil = 0; for (const f of this.allies) this.emit('fade', { x: f.x, y: f.y }); this.allies.length = 0; this.emit('truceEnd'); }
      if (this.truce) {
        for (const g of this.ghosts) {
          if (g.gone || g.x > this.x + 1000 || g.x < this.x - 60 || this.allies.length >= 6) continue;
          g.gone = true; this.allies.push({ x: g.x, y: g.y, slot: this.allies.length }); this.stats.allies = Math.max(this.stats.allies, this.allies.length);
          this.emit('ally', { x: g.x, y: g.y });
        }
        for (const f of this.allies) {
          const side = f.slot % 2 ? 1 : -1, row = Math.floor(f.slot / 2) + 1;
          f.x += this.spd * D.DT + (this.x + 34 - row * 26 - f.x) * 0.035; f.y += (this.y + side * row * 44 - f.y) * 0.045;
        }
      }
      for (const g of this.ghosts) {
        g.x -= gv; g.y = lineY(g.line, g.x - g.x0);
        if (g.x < g.x0) { g.gone = true; continue; }
        for (const w of this.walls) if (g.x < w.x && g.x > w.x - 30 && g.from > w.x) { g.gone = true; this.emit('fade', { x: g.x, y: g.y }); }
      }
      for (const m of this.mirrors) {
        if (m.x - this.x > 1150) continue;
        if (m.axis < 0) m.axis = this.y;
        m.x -= mv; m.y = 2 * m.axis - this.yAt(this.x - 60);
      }
      for (const p of this.plan) if (!p.done && this.x >= p.at) { p.done = true; if (!this.shadow) { this.shadow = { gap: D.SHADOW_FROM, until: this.clock + D.SHADOW_TIME * D.HZ, y: this.y }; this.emit('shadow'); } }
      const s = this.shadow;
      if (s) {
        const still = Math.abs(this.vy) < 90;
        s.gap += (still ? -D.SHADOW_CLOSE - (s.gap > 170 ? 70 : 0) : D.SHADOW_SHAKE * 0.7) * D.DT;
        s.still = still; s.x = this.x - s.gap; s.y = this.yAt(s.x);
        if (s.gap > D.SHADOW_FROM + 40 || this.clock > s.until || this.leaping) { this.shadow = null; this.purse += 3; this.emit('shaken', { x: s.x, y: s.y }); }
      }
    }

    reach(o, r) {
      const dx = o.x - this.x, dy = o.y - this.y;
      if (dx * dx + dy * dy < r * r) return true;
      for (const f of this.allies) { const ax = o.x - f.x, ay = o.y - f.y; if (ax * ax + ay * ay < 1400) return true; }
      return false;
    }

    pickups() {
      const mag = (this.has('magnet') ? D.MAGNET : 0) + (this.leaping ? 60 : 0);
      for (const g of this.gems) if (!g.taken && Math.abs(g.x - this.x) < 130 && this.reach(g, D.GEM_R + mag)) this.take(g);
      for (const s of this.shards) {
        if (!s.taken && !s.lost && s.x < this.x - 60) { s.lost = true; this.stats.ride = 0; }
        if (s.taken || Math.abs(s.x - this.x) >= 130 || !this.reach(s, D.SHARD_R + mag)) continue;
        s.taken = true; this.stats.shards++; this.stats.ride++;
        if (this.stats.ride > this.stats.bestRide) this.stats.bestRide = this.stats.ride;
        if (this.stats.shards % 2 === 0) this.purse++;
        this.light(1); this.emit('shard', { x: s.x, y: s.y });
      }
      for (const t of this.traps) {
        if (t.hit || this.leaping || this.phasing) continue;
        const dx = t.x - this.x, dy = t.y - this.y;
        if (dx * dx + dy * dy < (D.TRAP_R + D.PR) * (D.TRAP_R + D.PR)) this.spring(t);
      }
    }

    spring(t) {
      t.hit = true;
      if (t.type === 'haste') this.hasteUntil = this.clock + D.HASTE * D.HZ;
      else if (t.type === 'blackout') this.darkUntil = this.clock + D.DARK * D.HZ;
      else {
        const near = this.ghosts.filter((g) => !g.gone && g.x > this.x + 80).sort((a, b) => a.x - b.x).slice(0, 2), line = this.lineOf(this.n - 1);
        for (const g of near) { this.follow(g.line, g.x0, g.x + D.CROWD_GAP, g.age); this.emit('split', { x: g.x + D.CROWD_GAP, y: lineY(g.line, g.x + D.CROWD_GAP - g.x0) }); }
        for (let k = near.length; k < 2 && line; k++) this.follow(line, this.line.x0, this.x + D.AHEAD + k * D.CROWD_GAP, 1);
      }
      this.emit('trap', { kind: t.type, x: t.x, y: t.y });
    }

    take(g) {
      const long = this.has('long') ? D.LONG : 1, st = this.stats;
      g.taken = true;
      if (g.twin) g.twin.taken = true;
      if (g.type === 'gem') {
        const s = Math.round(this.x - this.line.x0), list = this.line.gems;
        let k = list.length; list.push(s);
        while (k > 0 && list[k - 1] > s) { list[k] = list[k - 1]; k--; }
        list[k] = s;
        st.gems++; this.purse += 2;
        if (this.flow < D.FLOW_MAX) this.flow++;
        this.flowAt = this.clock;
        this.emit('gem', { x: g.x, y: g.y, flow: this.flow });
        return;
      }
      st.powers++;
      const len = { phase: D.PHASE, stasis: D.STASIS, hunt: D.HUNT, truce: D.TRUCE, leap: D.LEAP, warp: D.WARP }[g.type];
      if (len) this[g.type + 'Until'] = this.clock + Math.round(len * D.HZ * (g.type === 'leap' ? 1 : long));
      if (g.type === 'spare') { this.maxLights++; this.lights++; }
      if (g.type === 'rewind') {
        let best = null;
        for (const q of this.ghosts) if (q.x > this.x - 40 && !q.gone && (!best || q.x < best.x)) best = q;
        if (best) { best.gone = true; this.emit('erase', { x: best.x, y: best.y }); }
      }
      this.emit('power', { x: g.x, y: g.y, power: g.type });
    }

    graze(o) {
      o.grazed = true; this.stats.grazes++;
      const n = this.has('dare') ? 3 : 1;
      this.purse += n; this.light(n);
      this.emit('graze', { x: o.x, y: o.y });
    }

    crash() {
      const x = this.x, y = this.y, touch = (D.PR + D.GR) * (D.PR + D.GR), near = D.GRAZE * D.GRAZE, tail = this.has('short') ? D.TAIL_SHORT : D.TAIL;
      for (const g of this.ghosts) {
        if (g.gone || g.x - x > 60 || g.x - x < -90) continue;
        const d = segD2(x, y, g.x, g.y, g.x + tail, lineY(g.line, g.x + tail - g.x0));
        if (this.truce) continue;
        if (d < touch) {
          if (this.hunting) { g.gone = true; this.stats.caught++; this.purse += 4; this.light(2); this.emit('caught', { x: g.x, y: g.y, n: this.stats.caught }); continue; }
          if (this.hit('ghost', true, g)) return;
        } else if (d < near) g.near = true;
        else if (g.near && !g.grazed && !this.phasing && this.step > this.safeUntil) this.graze(g);
      }
      for (const m of this.mirrors) {
        const dx = m.x - x, dy = m.y - y, d = dx * dx + dy * dy;
        if (m.axis < 0 || m.gone) continue;
        if (d < touch) { if (this.hunting) { m.gone = true; this.stats.caught++; this.emit('caught', { x: m.x, y: m.y, n: this.stats.caught }); } else if (this.hit('mirror', true, m)) return; }
        else if (d < near) m.near = true; else if (m.near && !m.grazed && !this.phasing && this.step > this.safeUntil) this.graze(m);
      }
      if (this.shadow && this.shadow.gap < D.PR + D.GR && this.hit('shadow', true, this.shadow)) return;
      const hand = (D.PR + D.HAND_R) * (D.PR + D.HAND_R);
      for (const c of this.clocks) {
        if (Math.abs(c.x - x) > c.r + 20) continue;
        const t = handAt(c, this.clock, this.tip);
        if (segD2(x, y, c.x, c.y, t[0], t[1]) < hand && this.hit('clock', false, c)) return;
      }
      if (!this.warping) for (const w of this.walls) {
        if (Math.abs(w.x - x) > D.WALL_W + D.PR || y < w.top - D.PR || y > w.bottom + D.PR) continue;
        if (Math.abs(y - w.y) > w.gap - D.PR && this.hit('wall', false, w)) return;
      }
    }

    cull() {
      const lim = this.x - D.BEHIND, keep = (arr, reach) => { let n = 0; for (let i = 0; i < arr.length; i++) if (!arr[i].gone && arr[i].x + (reach || 0) > lim) arr[n++] = arr[i]; arr.length = n; };
      keep(this.gems); keep(this.shards); keep(this.traps); keep(this.clocks, 180); keep(this.walls); keep(this.ambers, 340); keep(this.ghosts); keep(this.mirrors); keep(this.gates);
      let n = 0; for (const p of this.plan) if (!p.done) this.plan[n++] = p; this.plan.length = n;
      if (this.scar && this.x > this.scar.x + 400) this.scar = null;
    }
  }

  const api = { Drift, D, DRIFT_NEW: NEW, DRIFT_POWERS: POWERS, handAt, lineY, segD2 };
  if (node) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
