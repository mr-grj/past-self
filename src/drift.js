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
    FIRST: 5700, BRISK: 4500, SOON: 6600, LEN: 8400, SLOT: 300, SLOT_FROM: 600, SLOT_TO: 700,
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
    ERA_EVERY: 2, SECOND: 6, THIRD: 9, CROWD: 11, CROWD_GAP: 120, CROWD_LEAD: 4, LEAD: 4, SHOWN: 7,
    FORK: 4, FORK_P: 0.3, FORK_GAP: 105, SPARE: 8, SPARE_P: 0.03,
    JUMP: 400, EFFORT: 300, STEADY: 7,
    CROSS: 2350, CROSS_WAKE: 560, TUG_RATE: 0.05, TURN: 420, RISE: 620,
    FRAME_W: 62, FRAME_H: 50, FRAME_AT: [[0.46, 0.86], [0.3, 0.68], [0.25, 0.72]], POCKET: 480, CLEAR: 330, GUEST_AT: 1500, BESIDE: 72, BOMB_X: 150, BOMB_Y: 110,
    HOLE_R: 92, PULL_AT: 800, HOLE_AT: 1240,
    GAP: 215, GAP_PUSH: 440, GAP_WAVE: 1500, GAP_RISE: 230,
    PLANET_R: 150, PLANET_AT: 1250, PLANET_V: 0.3, SLING: 8, SLING_X: 1.35, SLING_SLOW: 0.85,
    LINE_FROM: 180, LOST: 110, BEAT: 330, SLIDE_FROM: 640, SLIDE_LEN: 420,
    WORM_AT: 2270, WORM_R: 120, WORM_PULL: 900,
  };
  const SORT = {
    dust: { n: 12, amp: 24, push: 125, tug: 104, easy: 34 },
    hole: { n: 13, amp: 18, push: 110, tug: 126, easy: 38 },
    pulsar: { n: 13, amp: 40, push: 123, tug: 111, easy: 22 },
    rings: { n: 13, amp: 18, push: 84, tug: 87, easy: 27 },
    eclipse: { n: 14, amp: 48, push: 95, tug: 110, easy: 42 },
    sling: { n: 13, amp: 97, push: 75, tug: 120, easy: 31 },
    dark: { n: 13, amp: 24, push: 108, tug: 110, easy: 30 },
    worm: { n: 13, amp: 62, push: 117, tug: 85, easy: 34 },
  };
  const PERKS = ['magnet', 'net', 'short', 'dare', 'long'];
  const NEW = { 3: 'clock', 4: 'amber', 5: 'wall', 6: 'truce', 7: 'warp', 8: 'mirror', 9: 'leap', 10: 'shadow', 11: 'hunt', 12: 'haste', 13: 'echo', 14: 'blackout' };
  const TRAPS = ['haste', 'echo', 'blackout'];
  const POWERS = [['rewind', 3], ['phase', 4], ['stasis', 5], ['truce'], ['warp'], ['leap'], ['hunt']];
  const PLOTS = [['clock', 5], ['amber', 1.5], ['wall', 3], ['mirror', 2.5], ['shadow', 1.2]];
  const GIFTS = ['truce', 'warp', 'leap', 'hunt'], GIFT = 2;
  const CROWDED = ['past', 'hunt', 'truce'];
  const R3 = 0.8660254037844386;
  const DIAL = [[0, -1], [0.5, -R3], [R3, -0.5], [1, 0], [R3, 0.5], [0.5, R3], [0, 1], [-0.5, R3], [-R3, 0.5], [-1, 0], [-R3, -0.5], [-0.5, -R3]];

  const wave = (t) => { const u = (t - Math.floor(t)) * 2 - 1; return 4 * u * (1 - Math.abs(u)); };
  const beat = (t) => { const u = t - Math.floor(t); return u < 0.5 ? 4 * u - 1 : 3 - 4 * u; };
  const along = (pts, x) => { let i = 1; while (i < pts.length - 1 && x > pts[i][0]) i++; const a = pts[i - 1], b = pts[i], t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * (t + (t * t * (3 - 2 * t) - t) * 0.35); };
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
  const CROSSINGS = ['dust', 'hole', 'pulsar', 'rings', 'eclipse', 'sling', 'dark', 'worm'], ERAS = CROSSINGS.length;
  const smooth = (v) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };

  class Drift {
    constructor(seed, opts) {
      this.seed = seed >>> 0;
      this.rng = mulberry32(this.seed);
      this.step = 0; this.clock = 0;
      this.base = clamp((opts && opts.era) | 0, 0, 7);
      this.quests = (opts && opts.quests) || [];
      this.luck = mulberry32((this.seed ^ 0x5bd1e995) >>> 0);
      this.deal((opts && opts.known) || []);
      this.space = null; this.cross = null; this.frames = []; this.asked = {}; this.slingUntil = 0; this.slung = 0;
      this.first = opts && opts.brisk ? D.BRISK : D.FIRST;
      this.x = 0; this.y = D.H / 2; this.vy = 0; this.spd = D.SPEED * 0.6;
      this.alive = true; this.killer = '';
      this.n = 0; this.lines = []; this.line = null;
      this.flow = 0; this.flowAt = 0; this.netUsed = 0;
      this.lights = D.LIGHTS; this.maxLights = D.LIGHTS; this.spark = 0;
      this.safeUntil = 0; this.undo = 0; this.scar = null;
      this.gems = []; this.shards = []; this.traps = []; this.clocks = []; this.walls = []; this.ambers = []; this.mirrors = []; this.gates = [];
      this.ghosts = []; this.allies = []; this.shadow = null;
      this.held = ''; this.spans = {}; this.phaseUntil = 0; this.stasisUntil = 0; this.huntUntil = 0; this.truceUntil = 0; this.leapUntil = 0; this.warpUntil = 0; this.hasteUntil = 0; this.darkUntil = 0; this.spared = false;
      this.inAmber = false; this.pastV = 0;
      this.perks = [];
      this.stats = { gems: 0, shards: 0, grazes: 0, hits: 0, caught: 0, gates: 0, rings: 0, powers: 0, met: 0, wraps: 0, allies: 0, ride: 0, bestRide: 0, steady: 0, coins: 0, live: 0, shots: 0, bombs: 0, sweeps: 0 };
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
    deal(known) {
      const cards = this.cards = mulberry32((this.seed ^ 0x2c1b3c6d) >>> 0), slots = Object.keys(NEW).map(Number), old = slots.filter((n) => known.includes(NEW[n])), ids = old.map((n) => NEW[n]);
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(cards() * (i + 1)), id = ids[i]; ids[i] = ids[j]; ids[j] = id; }
      const put = (n, id) => { this.menu[n] = id; this.from[id] = n; };
      this.menu = {}; this.from = {};
      for (const n of slots) if (!old.includes(n)) put(n, NEW[n]);
      old.forEach((n, i) => put(this.menu[n - 1] ? n : n - 1, ids[i]));
      this.leads = ['', '']; this.bag = []; this.keen = ids.length / slots.length;
    }
    leadOf(n) {
      while (this.leads.length <= n) {
        const k = this.leads.length;
        if (this.menu[k]) { this.leads.push(this.menu[k]); continue; }
        if (k === 2) { this.leads.push('past'); continue; }
        if (!this.bag.length) this.bag = Object.values(NEW).filter((id) => this.from[id] < k).concat('past').filter((id) => id !== this.leads[k - 1]);
        this.leads.push(this.bag.splice(Math.floor(this.cards() * this.bag.length), 1)[0]);
      }
      return this.leads[n];
    }
    open(id, n) { return n > this.from[id]; }
    met(id, n, j) { return this.open(id, n) || (this.menu[n] === id && j > D.SHOWN); }
    get time() { return this.step * D.DT; }
    ageOf(n) { return this.base + Math.floor((n - 1) / D.ERA_EVERY); }
    eraOf(n) { return this.ageOf(n) % ERAS; }
    get age() { return this.ageOf(this.n); }
    get lap() { return Math.floor(this.age / ERAS); }
    get reached() { return Math.min(ERAS - 1, this.age); }
    get era() { return this.eraOf(this.n); }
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
    lenOf(n) { return n === 1 ? this.first : n === 2 ? D.SOON : D.LEN; }
    startOf(n) { return n === 1 ? 0 : this.first + (n > 2 ? D.SOON + (n - 3) * D.LEN : 0) + D.CROSS * Math.floor((n - 1) / D.ERA_EVERY); }
    endOf(n) { return this.startOf(n) + this.lenOf(n); }
    crossAfter(n) { return n % D.ERA_EVERY === 0; }
    fresh(n) { return n > 1 && this.crossAfter(n - 1); }
    spotX(age, spot) { const k = age - this.base, from = this.startOf(2 * k + 1); return [from + (spot * (this.endOf(2 * k + 2) - from)) / 3, (this.endOf(2 * k + 2) - from) / 3]; }
    riseOf(age) { return age % ERAS === ERAS - 1 ? D.CROSS - D.WORM_AT : D.RISE; }
    where(x, out) {
      const o = out || {};
      let k = 0;
      while (x >= this.startOf(2 * k + 3) - this.riseOf(this.base + k)) k++;
      const rise = k ? this.riseOf(this.base + k - 1) : D.RISE, from = this.startOf(2 * k + 1), to = this.endOf(2 * k + 2), part = (to - from) / 3;
      o.age = this.base + k; o.era = o.age % ERAS; o.roll = 0; o.f = 0; o.from = from; o.part = part;
      if (x >= to - 160) {
        o.spot = 3; o.next = 3; o.roll = clamp((x - to) / D.CROSS, 0, 1);
        if (x < to + D.RISE) { o.spot = 2; o.f = smooth((x - to + 160) / (D.RISE + 160)); }
        return o;
      }
      if (x < from) { o.spot = -1; o.next = 0; o.f = smooth((x - from + rise) / (rise + 160)); o.roll = clamp((x - from + D.CROSS) / D.CROSS, 0, 1); return o; }
      if (k > 0 && x < from + 160) { o.spot = -1; o.next = 0; o.f = smooth((x - from + rise) / (rise + 160)); o.roll = 1; return o; }
      const at = clamp((x - from) / part, 0, 2.999), i = Math.floor(at), near = Math.max(1, Math.round(at)), gap = x - from - near * part;
      o.spot = i; o.next = i;
      if (near < 3 && gap > -D.TURN && gap < D.TURN) { o.spot = near - 1; o.next = near; o.f = smooth((gap + D.TURN) / (2 * D.TURN)); o.roll = o.f; }
      return o;
    }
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
      if (this.held && !this.crossAfter(n)) { this.power(this.held, GIFT); this.emit('gift', { power: this.held }); this.held = ''; }
      this.emit('stretch', { n, era: this.eraOf(n), age: this.ageOf(n), fresh: n === 1 || this.eraOf(n) !== this.eraOf(n - 1) });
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
      for (let e = 0; e < this.ageOf(n); e++) this.asked[e] = 2;
      this.events = this.events.slice(-1);
    }

    cruise(n) { return D.SPEED + D.SPEED_UP * Math.min(n - 1, D.SPEED_STEPS); }
    pastSpeed() { return this.frozen ? 0 : (D.PAST + D.PAST_UP * Math.min(this.n, D.SPEED_STEPS)) * (this.hasted ? D.HASTE_X : 1); }
    heat(p) {
      const n = this.n, top = Math.min(1, 0.45 + 0.15 * this.keen + (0.07 - 0.02 * this.keen) * n);
      const wave = p < 0.14 ? 0.2 : p < 0.78 ? 0.2 + 0.8 * ((p - 0.14) / 0.64) : p < 0.88 ? 1 - ((p - 0.78) / 0.1) * 0.85 : 0.15;
      return n === 1 ? 0.12 + 0.1 * p : top * wave;
    }

    stream() {
      const cursor = this.x + D.AHEAD;
      for (;;) {
        const n = this.slotN, x0 = this.startOf(n), len = this.lenOf(n), x = x0 + D.SLOT_FROM + this.slotJ * D.SLOT;
        this.ask(cursor);
        if (x > x0 + len - D.SLOT_TO) {
          const gx = x0 + len;
          if (gx > cursor) break;
          this.addGate(gx);
          if (this.crossAfter(n)) this.openSpace(n);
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
          if (s < (this.fresh(n) || n === 2 ? D.CROSS_WAKE : 900) || s > this.lenOf(n) - 400) continue;
          this.ghosts.push({ line, x0, x: x0 + s, from: x0 + s, y: lineY(line, s), age, near: false, grazed: false, id: ++this.stats.met });
          if ((s * 7) % 10 < (n > 2 && CROWDED.includes(this.leadOf(n)) ? D.CROWD_LEAD : 0) + Math.max(0, n - D.CROWD)) this.follow(line, x0, x0 + s + D.CROWD_GAP, age);
        }
      }
    }

    follow(line, x0, x, age) {
      if (x - x0 > Math.min(line.len, D.LEN) - 100) return;
      this.ghosts.push({ line, x0, x, from: x, y: lineY(line, x - x0), age, near: false, grazed: false, id: ++this.stats.met });
    }

    slot(n, j, x, s, len) {
      const rng = this.rng, line = n > 1 ? this.lineOf(n - 1) : null, p = s / len, h = n === this.n ? this.heat(p) : 0.12;
      if (line) this.scatter(n, line, s, x);
      this.strew(n, x, x + D.SLOT, x - s, line, h, j <= this.quietTo, j);
      this.fill(n, j, x, s, line, h);
      if (this.frames.length) this.hush();
    }

    fill(n, j, x, s, line, h) {
      const rng = this.rng;
      const fresh = this.menu[n];
      if (fresh && j === 4) { this.introduce(fresh, x + 60, line, s + 60); this.quietTo = j + (fresh === 'shadow' || fresh === 'blackout' ? 6 : 3); return; }
      if (fresh && j === 3) return;
      const quiet = j <= this.quietTo;
      if (this.powerAt.includes(j) && !quiet) this.addPower(n, x);
      else if (j % 2 && !quiet && n > 1 && rng() < 0.12 + h) this.plot(n, j, x, s, line);
    }

    scatter(n, line, s, x) {
      for (let k = 0; k < 4; k++) {
        const at = s + k * 75, m = at % 1200;
        if (at < (n === 2 ? 500 : 900) || at > Math.min(line.len, D.LEN) - (n === 2 ? 300 : 900) || m >= 375) continue;
        this.shards.push({ x: x + k * 75, y: lineY(line, at), taken: false });
      }
    }

    addPower(n, x) {
      const rng = this.rng, lead = this.leadOf(n), open = POWERS.filter((q) => (q[1] ? n >= q[1] : this.open(q[0], n)) || q[0] === lead), pick = rng(), y = clamp(this.y + (rng() - 0.5) * 260, 90, D.H - 90), lucky = rng();
      if (n > D.SPARE && !this.spared && lucky < D.SPARE_P) { this.spared = true; this.gems.push({ x, y, type: 'spare', taken: false }); }
      else if (open.length) this.gems.push({ x, y, type: x - this.startOf(n) > D.LEN * 0.5 && open.some((q) => q[0] === lead) ? lead : open[Math.floor(pick * open.length)][0], taken: false });
    }

    solid(x, y) {
      for (const w of this.walls) if (Math.abs(w.x - x) < 60 && y > w.top - 30 && y < w.bottom + 30 && Math.abs(y - w.y) > w.gap - 34) return true;
      return false;
    }
    addGem(x, y) {
      for (const f of this.frames) if (Math.abs(x - f.x) < 105 && Math.abs(y - f.y) < 100) return;
      if (!this.solid(x, y)) this.gems.push({ x, y, type: 'gem', taken: false });
    }

    ask(cursor) {
      const k = Math.floor((this.slotN - 1) / D.ERA_EVERY), age = this.base + k, era = age % ERAS, q = this.quests[age % (this.quests.length || 1)], tries = this.asked[age] || 0;
      if (!q || tries > 1) return;
      const from = this.startOf(2 * k + 1), part = (this.endOf(2 * k + 2) - from) / 3, x = from + (q.slot + D.FRAME_AT[q.slot][tries]) * part;
      if (x - D.POCKET - D.SLOT > cursor) return;
      const side = this.luck() < 0.5 ? -1 : 1, roam = this.y + side * (110 + this.luck() * 300), path = q.close ? this.beside(x, side) : -1, y = path < 0 ? roam : path;
      this.asked[age] = tries + 1;
      if (x < cursor - 900) return;
      if (path >= 0) this.plan.push({ at: x - D.GUEST_AT, x, kind: 'guest' });
      this.frames.push({ x, close: path >= 0, y: path < 0 && (y < 250 || y > D.H - 250) ? clamp(this.y - side * 260, 250, D.H - 250) : y, era, age, id: q.id, fresh: !!q.fresh, last: tries === 1, waiting: this.frames.some((f) => f.age === age && !f.passed), taken: false });
      this.hush();
    }
    beside(x, side) {
      const n = this.slotN, line = this.lineOf(n - 1), s = x - this.startOf(n);
      if (!line || s < 1100 || s > Math.min(line.len, line.known * D.GRID) - 700) return -1;
      const y = lineY(line, s), up = y - D.BESIDE, low = y + D.BESIDE;
      return up < 200 ? low : low > D.H - 200 ? up : side < 0 ? up : low;
    }
    guest(p) {
      const n = this.n, line = this.lineOf(n - 1), x0 = this.line.x0, v = D.PAST + D.PAST_UP * Math.min(n, D.SPEED_STEPS), x = p.x + 20 + (v * (p.x - this.x)) / this.spd;
      if (line && x - x0 < line.len - 100) this.ghosts.push({ line, x0, x, from: x, y: lineY(line, x - x0), age: 1, near: false, grazed: false, guest: true, id: ++this.stats.met });
    }
    hush() {
      for (const f of this.frames) {
        const near = (o, r) => o.x > f.x - D.POCKET - r && o.x < f.x + 240 + r && Math.abs(o.y - f.y) < D.CLEAR + r;
        this.clocks = this.clocks.filter((c) => !near(c, c.r));
        this.traps = this.traps.filter((t) => !near(t, 40));
        this.walls = this.walls.filter((w) => w.x < f.x - D.POCKET || w.x > f.x + 300);
        this.mirrors = this.mirrors.filter((m) => m.from < f.x - 500 || m.from > f.x + 900);
        this.plan = this.plan.filter((p) => p.done || p.kind === 'guest' || p.at < f.x - 2300 || p.at > f.x + 200);
      }
    }
    look() {
      const list = this.frames;
      for (let i = 0; i < list.length; i++) {
        const f = list[i];
        if (f.waiting || f.taken) continue;
        if (Math.abs(f.x - this.x) < D.FRAME_W && Math.abs(f.y - this.y) < D.FRAME_H + D.PR) { this.snap(f); break; }
        if (f.passed || f.x > this.x - 90) continue;
        f.passed = true;
        if (f.last) this.emit('missed', { id: f.id, age: f.age }); else if (list[i + 1]) list[i + 1].waiting = false;
      }
      if (list.length && list[0].x < this.x - 900) list.shift();
    }
    snap(f) {
      const close = (o) => !o.gone && Math.abs(o.x - f.x) < D.BOMB_X && Math.abs(o.y - f.y) < D.BOMB_Y, bomb = this.ghosts.some(close) || this.allies.some(close);
      f.taken = true; f.at = this.clock; f.bomb = bomb; this.asked[f.age] = 2; this.frames = [f]; this.plan = this.plan.filter((p) => p.kind !== 'guest');
      this.stats.shots++; if (bomb) this.stats.bombs++;
      if (f.fresh) this.purse += 5;
      this.light(Math.ceil(this.lightCost / 3));
      this.emit('shot', { id: f.id, age: f.age, x: f.x, y: f.y, bomb, fresh: f.fresh, last: f.last });
    }

    openSpace(n) {
      const era = this.eraOf(n), kind = CROSSINGS[era], x0 = this.endOf(n), luck = this.luck, side = luck() < 0.5 ? -1 : 1, y = clamp(this.y, 480, D.H - 480);
      const q = this.space = { n, era, kind, x0, len: D.CROSS, y: new Float32Array(Math.floor(D.CROSS / D.GRID) + 2), known: 0, side, sort: SORT[kind], phase: luck(), all: 0, got: 0, lost: 0 };
      q.cy = y; q.mid = y; q.end = 2315;
      if (kind === 'hole') { q.x = x0 + D.HOLE_AT; q.r = D.HOLE_R; q.cy = clamp(y + side * 60, 540, D.H - 540); }
      else if (kind === 'pulsar') { q.x = x0 + 1300; q.cy = y < D.H / 2 ? y + 330 : y - 330; }
      else if (kind === 'rings') q.cy = D.H / 2;
      else if (kind === 'sling') { q.x = x0 + D.PLANET_AT; q.r = D.PLANET_R; q.side = q.dir = y < D.H / 2 ? -1 : 1; }
      else if (kind === 'worm') { q.x = x0 + D.WORM_AT; q.r = D.WORM_R; q.end = D.WORM_AT - 110; }
      else if (kind === 'dark') { q.turns = []; for (let x = D.LINE_FROM; x < D.CROSS;) q.turns.push(x += 380 + luck() * 340); }
      const { n: many } = q.sort;
      for (let k = 0; k < many; k++) {
        const x = D.LINE_FROM + (k * (q.end - D.LINE_FROM)) / (many - 1), at = clamp(this.lane(q, x), 70, D.H - 70);
        q.all++;
        this.shards.push({ x: x0 + x, y: kind === 'eclipse' ? y : at, taken: false, veiled: kind === 'pulsar', of: q, slide: kind === 'eclipse' ? at - y : 0, slid: 0 });
      }
    }
    lane(q, x) {
      const u = x - D.LINE_FROM, a = q.sort.amp * q.side;
      if (q.kind === 'dust') { const v = u / 640, t = v - Math.floor(v); return q.mid - a * (t < 0.66 ? 2 * (t / 0.66) - 1 : 1 - 2 * ((t - 0.66) / 0.34)); }
      if (q.kind === 'hole') return q.cy + q.side * this.around(x - D.HOLE_AT, D.HOLE_R + q.sort.amp);
      if (q.kind === 'pulsar') return q.mid - a * beat(u / (2 * D.BEAT) + 0.25);
      if (q.kind === 'rings') return q.mid + (q.cy + (this.gapAt(q, q.x0 + x) - q.cy) * 0.5 - q.mid) * smooth(u / 700) + a * beat(u / 440 + 0.25);
      if (q.kind === 'eclipse') return q.mid + a * wave(u / 1067);
      if (q.kind === 'sling') return this.planetY(q, q.x) - q.side * along([[D.LINE_FROM, 0], [700, -Math.abs(a)], [D.PLANET_AT, D.PLANET_R + 78], [q.end, D.PLANET_R + 320]], x);
      if (q.kind === 'dark') { const i = this.turned(q, x); return q.mid + a * (i % 2 ? -1 : 1) * (1 - 2 * smooth((x - q.turns[i] + 120) / 120)); }
      const v = clamp(u / (D.WORM_AT - D.LINE_FROM), 0, 1);
      return q.mid + a * beat(1.6 * v + 1.9 * v * v + 0.25) * (1.15 - v);
    }
    turned(q, x) { let i = 0; while (i < q.turns.length - 1 && x >= q.turns[i]) i++; return i; }
    around(x, far) {
      const k = D.HOLE_AT, pts = [[D.LINE_FROM - k, 0.8], [-560, 1.55], [0, -1], [540, 1.4], [2315 - k, 2]];
      return far * along(pts, x);
    }
    push(q, x, y) {
      const most = q.sort.push * smooth((x - 20) / 90) * smooth((q.len - x) / 60);
      if (q.kind === 'eclipse') return this.ease(q, x, y, -most);
      if (q.kind === 'dark') return this.ease(q, x, y, most * q.side * (this.turned(q, x) % 2 ? -1 : 1));
      return this.ease(q, x, y, -most * clamp((this.lane(q, x + 24) - this.lane(q, x - 24)) / 5, -1, 1));
    }
    ease(q, x, y, force) {
      const off = y - this.lane(q, x), lost = smooth((Math.abs(off) - D.LOST) / 90);
      return force * (1 - lost) - (off > 0 ? 1 : -1) * q.sort.push * lost;
    }
    gapAt(q, x) { const u = x - q.x0; return q.cy + wave(q.phase + u / D.GAP_WAVE) * D.GAP_RISE * smooth((u - 200) / 500) * smooth((q.len - 150 - u) / 500); }
    gapWide(q, x) { const u = x - q.x0; return D.GAP + 700 * (1 - smooth((u - 150) / 450) * smooth((q.len - 100 - u) / 450)); }
    planetY(q, x) { return q.cy + q.dir * D.PLANET_V * (x - q.x); }
    beam() { const u = (this.x - this.space.x0 - D.LINE_FROM) / D.BEAT; return u - Math.floor(u); }
    pull() { return this.cross ? this.pullAt(this.cross, this.x, this.y) : 0; }
    pullAt(q, at, y) {
      const x = at - q.x0;
      if (q.kind === 'hole' || q.kind === 'sling') {
        const dx = q.x - at, dy = (q.kind === 'hole' ? q.cy : this.planetY(q, at)) - y, d = Math.sqrt(dx * dx + dy * dy) || 1, rim = q.r + 34 - d;
        return rim > 0 ? (dy > 0 ? -1 : 1) * Math.min(D.GAP_PUSH, 200 + rim * 12) : this.ease(q, x, y, q.sort.push * Math.min(1, D.PULL_AT / d) * clamp(dy / 140, -1, 1));
      }
      if (q.kind === 'rings') {
        const off = y - this.gapAt(q, at), over = Math.abs(off) - this.gapWide(q, at) + 30;
        return over > 0 ? (off > 0 ? -1 : 1) * Math.min(D.GAP_PUSH, over * 9) : this.push(q, x, y);
      }
      if (q.kind === 'worm') {
        const near = smooth((at - q.x + 330) / 240) * (at < q.x + 40 ? 1 : 0);
        return near * clamp((q.cy - y) * 4, -D.WORM_PULL, D.WORM_PULL) + (x < D.WORM_AT ? (1 - near) * this.push(q, x, y) : 0);
      }
      return this.push(q, x, y);
    }
    swing(px) {
      const q = this.cross;
      if (q && q.kind === 'worm' && !q.done && this.x >= q.x && px < q.x) { q.done = true; this.emit('worm'); return; }
      if (!q || q.kind !== 'sling' || q.done || this.x < q.x || px >= q.x) return;
      const behind = (this.y - this.planetY(q, q.x)) * q.dir < 0;
      q.done = true; this.slung = behind ? 1 : -1; this.slingUntil = this.clock + D.SLING * D.HZ;
      this.emit('sling', { fast: behind });
    }
    get flung() { return this.clock < this.slingUntil ? this.slung : 0; }

    newTrail(t, n, line) {
      const rng = this.rng, near = t.near;
      t.left = 3 + Math.floor(rng() * 3) + (n === 1 && near ? 1 : 0);
      t.braid = near && line && rng() < 0.5; t.turn = rng(); t.wide = 80 + rng() * 70;
      t.y = clamp(near ? this.y + (rng() - 0.5) * 560 : (this.y + 420 + rng() * 660) % D.H, 130, D.H - 130);
      t.slope = (rng() - 0.5) * 1.1; t.bend = (rng() - 0.5) * 0.55;
      if (Math.abs(t.slope) < 0.2) t.slope += t.slope < 0 ? -0.2 : 0.2;
    }
    strew(n, x0, x1, start, line, h, quiet, j) {
      const rng = this.rng;
      for (const t of this.trails) {
        while (t.next < x1) {
          let x = Math.max(t.next, x0);
          for (const o of this.trails) if (o !== t && Math.abs(o.last - x) < 80) x = o.last + 80;
          if (t.left <= 0) this.newTrail(t, n, line);
          t.last = x;
          const own = t.braid ? clamp(lineY(line, x - start) + wave(t.turn) * t.wide, 80, D.H - 80) : t.y, y = t.near ? this.lead(x, own) : own, a = rng(), b = rng();
          t.left--;
          if (t.left === 0 && n > D.FORK && a < D.FORK_P && y > 170 && y < D.H - 170) {
            const up = { x, y: y - D.FORK_GAP, type: 'gem', taken: false }, low = { x, y: y + D.FORK_GAP, type: 'gem', taken: false };
            up.twin = low; low.twin = up; up.first = true;
            if (!this.solid(x, up.y) && !this.solid(x, low.y)) this.gems.push(up, low);
          } else {
            this.addGem(x, y);
            const kind = quiet ? '' : this.trapKind(n, a, j);
            if (kind && b < h * (kind === this.leadOf(n) ? 0.32 : 0.13)) this.addTrap(x - 95, y + (a < 0.5 ? -46 : 46), kind);
          }
          t.turn += 0.21;
          t.y += t.slope * D.TRAIL_STEP; t.slope = clamp(t.slope + t.bend, -0.75, 0.75);
          if (t.y < 130 || t.y > D.H - 130) { t.y = clamp(t.y, 130, D.H - 130); t.slope = -t.slope * 0.7; t.bend = 0; }
          t.next = x + D.TRAIL_STEP + (t.near ? 0 : 40) + (t.left ? 0 : ((t.near ? 260 : 620) + rng() * 420) * (n === 1 ? 0.4 : 1));
        }
      }
    }

    lead(x, y) {
      for (const f of this.frames) if (!f.taken && x > f.x - 760 && x < f.x) return y + (f.y - y) * smooth((x - f.x + 760) / 520);
      return y;
    }

    introduce(kind, x, line, s) {
      const y = this.y;
      if (kind === 'clock') this.addClock(x, clamp(y, 260, D.H - 260), 165);
      else if (kind === 'amber') this.addAmber(x, y);
      else if (kind === 'wall') this.addWall(x, line, s);
      else if (kind === 'mirror') this.addMirror(x);
      else if (kind === 'shadow') this.plan.push({ at: x - 900, kind: 'shadow' });
      else if (TRAPS.includes(kind)) this.addTrap(x, y, kind);
      else this.gems.push({ x, y, type: kind, taken: false });
    }

    plot(n, j, x, s, line) {
      const rng = this.rng;
      const lead = this.leadOf(n), open = PLOTS.filter((q) => this.met(q[0], n, j) && !(q[0] === 'shadow' && (s < 2400 || s > D.LEN - 3400))), worth = (q) => q[1] * (q[0] === lead ? D.LEAD : 1);
      let sum = 0; for (const q of open) sum += worth(q);
      let at = rng() * sum, kind = '';
      for (const q of open) { at -= worth(q); if (at < 0) { kind = q[0]; break; } }
      if (!kind) return;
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

    trapKind(n, d, j) { const lead = this.leadOf(n), open = TRAPS.filter((k) => this.met(k, n, j)); return open.includes(lead) ? lead : open[Math.floor(((d * 7) % 1) * open.length)] || ''; }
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
      const take = (none) => { const at = Math.floor(rng() * left.length); return left.length ? left.splice(at, 1)[0] : none; }, n = this.slotN, gifts = GIFTS.filter((id) => this.open(id, n));
      this.gates.push({ x, y1: y - D.GATE_GAP, y2: y + D.GATE_GAP, p1: take('light'), p2: take(gifts[Math.floor(this.cards() * gifts.length)] || 'light'), next: this.leadOf(n + 1), done: false });
    }

    yAt(x) {
      const q = this.space;
      if (q && x >= q.x0 && x < q.x0 + q.len && q.known) return lineY(q, x - q.x0);
      for (let i = this.lines.length - 1; i >= 0; i--) if (x >= this.lines[i].x0) return lineY(this.lines[i], x - this.lines[i].x0);
      return this.y;
    }

    light(n) {
      this.spark += n;
      if (this.spark < this.lightCost) return;
      this.spark = 0;
      if (this.lights < this.maxLights) { this.lights++; this.emit('light'); } else this.purse++;
    }

    sweep() {
      const need = this.lights < this.maxLights;
      this.stats.sweeps++;
      if (need) this.lights++; else this.purse += 3;
      this.emit('sweep', { light: need });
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
    resume() {
      for (const s of this.shards) if (s.lost && !s.taken && s.x > this.x) { s.lost = false; if (s.of) s.of.lost--; }
      this.undo = 0; this.safeUntil = this.step + D.SAFE; this.vy = 0; this.emit('resume');
    }

    stepBack() {
      for (let k = 0; k < D.UNDO_RATE && this.undo > 0 && this.histN > 0; k++) {
        this.histAt = (this.histAt - 1 + D.HIST) % D.HIST; this.histN--; this.undo--;
        const i = this.histAt, back = this.hg[i];
        this.x = this.hx[i]; this.y = this.hy[i]; this.vy = this.hv[i]; this.spd = this.hs[i];
        this.clock--;
        for (const g of this.ghosts) if (g.x < g.from) { g.x = Math.min(g.from, g.x + back); g.y = lineY(g.line, g.x - g.x0); }
        for (const m of this.mirrors) if (m.x < m.from) m.x = Math.min(m.from, m.x + this.hp[i]);
      }
      const l = this.line, q = this.space;
      if (this.cross) { if (this.x < this.cross.x0) this.cross = null; }
      else if (this.x < l.x0 && this.lines.length > 1) { this.lines.pop(); this.line = this.lines[this.lines.length - 1]; this.n = this.line.n; if (q && q.n === this.n && this.x >= q.x0) this.cross = q; }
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
      if (this.leaping) want *= D.LEAP_X; else if (this.inAmber) want *= D.AMBER_X; else if (this.flung) want *= this.flung > 0 ? D.SLING_X : D.SLING_SLOW;
      this.spd += (want - this.spd) * (this.leaping ? 0.06 : 0.02);
      this.vy += (clamp(u, -1, 1) * D.VY - this.vy) * D.GLIDE;
      const drag = this.pull();
      this.y += (this.vy + drag) * D.DT; this.drag = drag;
      this.effort += Math.abs(this.vy) * D.DT;
      if (this.y < D.EDGE || this.y > D.H - D.EDGE) this.atEdge();
      const px = this.x;
      this.x += this.spd * D.DT;

      const l = this.cross || this.line, a = Math.floor((px - l.x0) / D.GRID) + 1, b = Math.min(Math.floor((this.x - l.x0) / D.GRID), l.y.length - 1);
      for (let k = Math.max(0, a); k <= b; k++) { l.y[k] = this.y; l.known = k; }
      this.gatePass(px);
      this.swing(px);
      if (this.x >= l.x0 + l.len) this.pass(l);
      this.stream();
      this.movePast(gv, mv);
      this.pickups(); this.look();
      if (this.alive && !this.undo) this.crash();
      if ((this.step & 31) === 0) this.cull();
    }

    pass(l) {
      if (this.cross || !this.crossAfter(l.n)) { this.cross = null; this.begin(l.n + 1, this.y); return; }
      const q = this.space;
      this.pay();
      q.known = 0; q.y[0] = this.y; this.cross = q;
      this.emit('cross', { kind: q.kind, era: q.era, age: this.ageOf(q.n) });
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
        if (GIFTS.includes(p)) { if (this.crossAfter(this.n)) this.held = p; else this.power(p, GIFT); } else if (p === 'light') this.light(Math.ceil(this.lightCost / 2)); else this.perks.push(p);
        this.emit('gate', { perk: p, later: this.held === p });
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
        if (!g.guest) for (const w of this.walls) if (g.x < w.x && g.x > w.x - 30 && g.from > w.x) { g.gone = true; this.emit('fade', { x: g.x, y: g.y }); }
      }
      for (const m of this.mirrors) {
        if (m.x - this.x > 1150) continue;
        if (m.axis < 0) m.axis = this.y;
        m.x -= mv; m.y = 2 * m.axis - this.yAt(this.x - 60);
      }
      for (const p of this.plan) if (!p.done && this.x >= p.at) { p.done = true; if (p.kind === 'guest') this.guest(p); else if (!this.shadow) { this.shadow = { gap: D.SHADOW_FROM, until: this.clock + D.SHADOW_TIME * D.HZ, y: this.y }; this.emit('shadow'); } }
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

    sway(s) {
      const f = s.slide ? smooth((D.SLIDE_FROM - (s.x - this.x)) / D.SLIDE_LEN) : 0, off = this.y - s.y, near = s.of.sort.tug;
      if (f > s.slid) { s.y += s.slide * (f - s.slid); s.slid = f; }
      if (Math.abs(s.x - this.x) < near && Math.abs(off) < near) s.y += off * D.TUG_RATE;
    }
    pickups() {
      const mag = (this.has('magnet') ? D.MAGNET : 0) + (this.leaping ? 60 : 0);
      for (const g of this.gems) if (!g.taken && Math.abs(g.x - this.x) < 130 && this.reach(g, D.GEM_R + mag)) this.take(g);
      for (const s of this.shards) {
        if (s.of && !s.taken) this.sway(s);
        if (!s.taken && !s.lost && s.x < this.x - 60) { s.lost = true; this.stats.ride = 0; if (s.of) s.of.lost++; }
        if (s.taken || Math.abs(s.x - this.x) >= 130 || !this.reach(s, D.SHARD_R + mag + (s.of ? s.of.sort.easy : 0))) continue;
        s.taken = true; this.stats.shards++; this.stats.ride++;
        if (this.stats.ride > this.stats.bestRide) this.stats.bestRide = this.stats.ride;
        if (this.stats.shards % 3 === 0) this.purse++;
        this.light(1); this.emit('shard', { x: s.x, y: s.y });
        if (s.of && s.lost) s.of.lost--;
        if (s.of && ++s.of.got === s.of.all) this.sweep();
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

    power(type, times) {
      const len = { phase: D.PHASE, stasis: D.STASIS, hunt: D.HUNT, truce: D.TRUCE, leap: D.LEAP, warp: D.WARP }[type];
      if (!len) return;
      this.spans[type] = Math.round(len * D.HZ * times * (this.has('long') && type !== 'leap' ? D.LONG : 1));
      this[type + 'Until'] = this.clock + this.spans[type];
    }
    take(g) {
      const st = this.stats;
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
      this.power(g.type, 1);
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

  const api = { Drift, D, CROSSINGS, SORT, DRIFT_NEW: NEW, DRIFT_POWERS: POWERS, handAt, lineY, segD2 };
  if (node) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
