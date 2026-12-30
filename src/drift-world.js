(function () {
  'use strict';
  const { DriftSky: Sky, DriftEras: Eras, DriftLands: LANDS, DriftPen: Pen, DriftSpace: Space } = window.PS;
  const TAU = Math.PI * 2, T = Pen.T, SLICE = 2.2, KEEP = 1500;
  const LAYERS = [{ id: 'far', top: 590, end: 880, depth: 0.45, lift: 0.4 }, { id: 'mid', top: 610, end: 960, depth: 1, lift: 0.8 }, { id: 'near', top: 630, end: 985, depth: 2.1, lift: 1.3 }];
  const TINTS = [['#b9a2ff', '#4a2a78'], ['#b9d2ff', '#37557f'], ['#ffcf86', '#7a5426'], ['#f3d88f', '#23716f'], ['#ffc58f', '#56504a'], ['#8fd4ff', '#1b63ad'], ['#a9c4ff', '#3b4bb0'], ['#a8f2e4', '#127369']];
  const canvas = Sky.canvas, smooth = (v) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MOON = 7.5;

  function moon(g, x, y, r, lit, tilt) {
    const glow = g.createRadialGradient(x, y, r * 0.6, x, y, r * 9), power = 0.12 + 0.26 * lit;
    glow.addColorStop(0, `rgba(220,230,250,${power})`); glow.addColorStop(0.3, `rgba(200,215,245,${power * 0.3})`); glow.addColorStop(1, 'rgba(190,205,240,0)');
    g.fillStyle = glow; g.fillRect(x - r * 9, y - r * 9, r * 18, r * 18);
    g.save(); g.translate(x, y); g.rotate(tilt || 0);
    g.fillStyle = 'rgba(150,165,200,0.16)'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.fillStyle = '#eef1f8'; g.beginPath(); g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); g.ellipse(0, 0, r * Math.abs(1 - 2 * lit), r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); g.fill();
    if (lit > 0.9) { g.fillStyle = 'rgba(150,160,190,0.38)'; for (const [a, b, q] of [[-0.3, -0.25, 0.3], [0.18, -0.38, 0.22], [0.3, 0.02, 0.2], [-0.42, 0.18, 0.24]]) { g.beginPath(); g.arc(a * r, b * r, q * r, 0, TAU); g.fill(); } g.fillStyle = '#ffffff'; g.beginPath(); g.arc(-0.08 * r, 0.62 * r, 0.09 * r, 0, TAU); g.fill(); }
    g.restore();
  }
  function comet(g, x, y, long, angle, u, wide) {
    g.save(); g.translate(x, y); g.rotate(angle);
    for (const [w, a, l, bend] of [[0.16, 0.1, 1, 0.12], [0.1, 0.16, 0.86, 0.07], [0.045, 0.3, 0.6, 0.02]]) {
      const L = long * l, W = long * w * (wide || 1), grad = g.createLinearGradient(0, 0, L, 0);
      grad.addColorStop(0, `rgba(235,242,255,${a * 2.1})`); grad.addColorStop(0.35, `rgba(215,228,255,${a})`); grad.addColorStop(1, 'rgba(200,215,255,0)');
      g.fillStyle = grad; g.beginPath(); g.moveTo(0, -1.4 * u); g.quadraticCurveTo(L * 0.5, -W * 0.5 - L * bend, L, -W - L * bend * 2); g.lineTo(L * 1.02, W * 0.7 - L * bend * 2); g.quadraticCurveTo(L * 0.5, W * 0.5 - L * bend, 0, 1.4 * u); g.closePath(); g.fill();
    }
    g.restore();
    const glow = g.createRadialGradient(x, y, 0, x, y, 15 * u); glow.addColorStop(0, 'rgba(255,255,255,0.95)'); glow.addColorStop(0.16, 'rgba(235,242,255,0.7)'); glow.addColorStop(1, 'rgba(210,225,255,0)');
    g.fillStyle = glow; g.fillRect(x - 15 * u, y - 15 * u, 30 * u, 30 * u);
  }

  const World = {
    TINTS, sets: new Map(), jobs: [], t: 0, w: 0, h: 0, meteors: [], from: '', to: '', mix: 0, places: null, worst: 0,

    size(w, h, dpr) {
      this.w = w; this.h = h; this.tall = w / h < 0.9;
      this.k = Math.min(1.25, dpr, Math.sqrt(3.1e6 / (w * h)));
      this.u = clamp(h / 900, 0.6, 1.2) * (w < 600 ? 0.98 : 1);
      this.lk = Math.min(1.25, dpr) * this.u;
      this.rise = 132 * this.u;
    },
    begin(places, base) { this.places = places; this.base = base; this.from = this.to = ''; this.mix = 0; this.meteors.length = 0; Sky.catalogue(); },
    free() { for (const s of this.sets.values()) this.drop(s); this.sets.clear(); this.cancel(); this.veil = this.haze = null; Space.free(); },
    cancel() { for (const j of this.jobs) this.drop(j.next); this.jobs.length = 0; },
    drop(s) { for (const c of [s.sky].concat(s.layers || [], (s.marks || []).map((m) => m.c))) if (c) c.width = c.height = 0; },
    resize() {
      const keep = [this.from, this.to];
      for (const [id, s] of this.sets) { if (keep.includes(id)) s.stale = true; else { this.drop(s); this.sets.delete(id); } }
      this.cancel();
      for (const id of keep) if (id) this.want(id);
    },
    leg(age, spot) {
      if (spot === 3) return 'x' + (age % 8);
      if (spot === -1) return 'x' + ((age + 7) % 8);
      return this.places[age % this.places.length][spot].id;
    },
    nearby(at, id) { return at.age + ((Eras.SPOT[id].era - at.era + 12) % 8) - 4; },
    want(id) {
      const s = this.sets.get(id);
      if ((s && !s.stale) || this.jobs.some((j) => j.id === id)) return;
      const next = { id, layers: [], marks: [] };
      this.jobs.push({ id, next, run: id[0] === 'x' ? Space.bake(next, +id.slice(1), this.w, this.h, this.k) : this.bake(next, LANDS[id]) });
    },
    ready(id) { return this.sets.has(id); },
    now(id) { this.want(id); while (this.jobs.some((j) => j.id === id)) this.work(1e6, id); },
    work(ms, id) {
      const end = performance.now() + ms;
      while (this.jobs.length) {
        const job = (id && this.jobs.find((j) => j.id === id)) || this.jobs[0], t = performance.now(), done = job.run.next().done;
        this.worst = Math.max(this.worst, performance.now() - t);
        if (done) { const old = this.sets.get(job.id); if (old) this.drop(old); this.sets.set(job.id, job.next); this.jobs.splice(this.jobs.indexOf(job), 1); if (id === job.id) return; }
        if (performance.now() >= end) return;
      }
    },

    *bake(s, land) {
      const w = Math.round(this.w * 1.05), h = Math.round(this.h * 1.04), k = this.k, look = land.look, c = canvas(w * k, h * k), g = c.getContext('2d', { alpha: false }), horizon = (this.h * 1.02 - this.rise) * k, u = this.u;
      s.sky = c; s.sw = w; s.sh = h;
      const run = Sky.paint(g, c.width, c.height, k, look, horizon);
      let step = run.next();
      while (!step.done) { yield; step = run.next(); }
      s.spots = step.value;
      if (look.moon) moon(g, c.width * look.moon.x, horizon * look.moon.y, MOON * u * k * (look.moon.size || 1), look.moon.lit, look.moon.tilt);
      if (look.comet) { const q = look.comet; comet(g, c.width * q.x, horizon * q.y, Math.min(horizon * 0.62, c.width * 0.62) * q.long, q.angle, u * k, q.wide); }
      if (look.more) look.more(g, c.width, horizon, u * k, Sky);
      yield;
      for (const q of LAYERS) {
        if (!land[q.id]) continue;
        const lc = canvas(T * this.lk, (q.end - q.top) * this.lk), lg = lc.getContext('2d');
        lg.scale(this.lk, this.lk); lg.translate(0, -q.top);
        if (land[q.id]) land[q.id](new Pen(lg, land.c, (look.seed || Math.abs(look.year | 0) || 7) + q.top));
        s.layers.push(lc);
        yield;
      }
      for (const m of land.marks || []) {
        const mk = this.lk, mc = canvas(m.w * mk, (m.h + 12) * mk), mg = mc.getContext('2d');
        mg.scale(mk, mk); mg.translate(m.w / 2, m.h);
        m.draw(new Pen(mg, land.c, m.w + m.h));
        s.marks.push({ m, c: mc });
        yield;
      }
      s.over = land.over;
    },

    follow(at, dt, sim) {
      const a = this.leg(at.age, at.spot), b = at.f > 0 ? this.leg(at.age, at.next) : '', move = dt / 1.9;
      this.want(a); if (b) this.want(b);
      if (this.from === a && (!this.to || this.to === b || !b)) {
        if (b) this.to = b;
        const goal = b && this.ready(b) ? at.f : 0;
        this.mix = Math.abs(goal - this.mix) <= move ? goal : this.mix + Math.sign(goal - this.mix) * move;
        if (!b && this.mix <= 0) this.to = '';
      } else if (this.to === a) {
        if (this.ready(a)) this.mix = Math.min(1, this.mix + move);
        if (this.mix >= 1) { this.from = a; this.to = b; this.mix = 0; }
      } else if (this.from === b && !this.to) { this.to = this.from; this.from = a; this.mix = this.ready(a) ? 1 : 0; if (!this.ready(a)) { this.from = b; this.to = ''; } }
      else if (this.ready(a)) { this.from = a; this.to = ''; this.mix = 0; }
      this.at = at;
      const reach = Math.max(at.spot, at.f > 0 ? at.next : at.spot) + 1, soon = reach < 4 ? this.leg(at.age, reach) : this.leg(at.age + 1, 0);
      if (soon) this.want(soon);
      for (const id of this.sets.keys()) if (id !== a && id !== b && id !== soon && id !== this.from && id !== this.to && this.far(id, at, sim)) { this.drop(this.sets.get(id)); this.sets.delete(id); }
    },
    far(id, at, sim) {
      const back = at.spot > 0 ? this.leg(at.age, at.spot - 1) : at.spot === 0 && at.age > this.base ? this.leg(at.age, -1) : at.spot === -1 ? this.leg(at.age - 1, 2) : '';
      if (id !== back) return true;
      return sim.x > (at.spot === 3 ? at.from + 3 * at.part : at.spot === -1 ? at.from - 620 : at.from + at.spot * at.part) + KEEP;
    },
    tick(dt) {
      this.t += dt;
      let n = 0;
      for (const m of this.meteors) if ((m.life -= dt) > 0) this.meteors[n++] = m;
      this.meteors.length = n;
      if (this.jobs.length) this.work(SLICE);
    },
    shower(n) { for (let i = 0; i < n; i++) this.meteors.push({ x: 0.2 + Math.random() * 0.9, y: Math.random() * 0.4, life: 1.2 + i * 0.35 }); },

    along(id, view) {
      if (id[0] === 'x') return 0;
      const age = Math.max(this.base, this.nearby(this.at, id)), list = this.places[age % this.places.length], [x0, part] = view.sim.spotX(age, list.indexOf(Eras.SPOT[id]));
      return (view.x - x0) / part;
    },
    sky(g, id, a, tilt, along, view) {
      const s = this.sets.get(id);
      if (!s) return;
      g.globalAlpha = a;
      if (s.space !== undefined) { Space.back(g, s, this.w, this.h, a, view); g.globalAlpha = 1; return; }
      const dx = s.stale ? 0 : -(s.sw - this.w) * clamp(along, 0, 1), dy = s.stale ? 0 : -(s.sh - this.h) * (1 - tilt);
      g.drawImage(s.sky, dx, dy, s.stale ? this.w * 1.05 : s.sw, s.stale ? this.h * 1.04 : s.sh);
      if (a > 0.9 && s.spots) for (let i = 0; i < s.spots.length; i++) { const q = s.spots[i], tw = 0.5 + 0.5 * Math.sin(this.t * (1.3 + i * 0.37) + i * 2); g.globalAlpha = 0.1 + tw * 0.2; g.fillStyle = '#ffffff'; const r = q[2] * (1.5 + tw * 0.8); g.beginPath(); g.arc(q[0] + dx, q[1] + dy, r, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    },
    land(g, id, down, tilt, along) {
      const s = this.sets.get(id);
      if (!s || s.space !== undefined || down >= 1) return;
      const u = this.u, w = this.w, h = this.h, tw = T * u, base = h - 900 * u + down * down * 420 * u, lean = (tilt - 0.5) * h * 0.05;
      const start = this.tall ? 0.6 : 0.7, end = this.tall ? 0.06 : 0.04, run = (start - end) * w, spin = run * along;
      const mark = (q, f) => {
        const m = q.m, depth = m.near ? 1.35 : m.behind ? 0.8 : 1, goes = m.live && m.live.speed ? ((this.t * m.live.speed * 46 * u + w * 0.2) % (w * 1.5 + m.w * u)) - w * 0.2 - m.w * u * 0.5 : 0, x = goes || (m.under ? w * 1.05 * m.under - (s.sw - w) * clamp(along, 0, 1) : 0) || w * (start + (m.at || 0) * (this.tall ? 1.4 : 1)) - spin * depth, mw = m.w * u, mh = (m.h + 12) * u, y = base + (900 - m.up - m.h) * u - lean * (m.near ? 1 : m.behind ? 0.6 : 0.8);
        if (x + mw / 2 > 0 && x - mw / 2 < w) { g.drawImage(q.c, x - mw / 2, y, mw, mh); if (f) f(g, x, y + m.h * u, u, this.t); }
      };
      for (let d = 0; d < 3; d++) {
        const q = LAYERS[d], c = s.layers[d];
        if (!c) continue;
        if (d === 1) for (const m of s.marks) if (m.m.behind) mark(m, m.m.live);
        const x0 = -((((spin * q.depth + d * 260 * u) % tw) + tw) % tw), y = base + q.top * u - lean * q.lift;
        for (let x = x0; x < w; x += tw) g.drawImage(c, x, y, tw + 0.6, (q.end - q.top) * u);
        if (d === 1) for (const m of s.marks) if (!m.m.behind) mark(m, m.m.live);
      }
    },
    draw(g, w, h, tilt, view) {
      const m = this.mix, along = (id) => this.along(id, view);
      this.sky(g, this.from, 1, tilt, along(this.from), view);
      if (this.to && m > 0) this.sky(g, this.to, smooth(m), tilt, along(this.to), view);
      if (this.from === 'jura' || this.to === 'jura') this.aurora(g, w, h, this.from === 'jura' ? 1 - m : m);
      this.streaks(g, w, h);
      for (const [id, a] of [[this.from, 1 - m], [this.to, m]]) { const s = id && a > 0.35 && this.sets.get(id); if (s && s.over) s.over(g, w, h, this.u, this.t, along(id), view); }
      if (m < 0.55) this.land(g, this.from, smooth(m / 0.55), tilt, along(this.from));
      if (this.to && m > 0.45) this.land(g, this.to, 1 - smooth((m - 0.45) / 0.55), tilt, along(this.to));
    },
    get spaced() { const one = (id) => (id && id[0] === 'x' ? 1 : 0); return one(this.from) * (1 - this.mix) + one(this.to) * this.mix; },
    streaks(g, w, h) {
      for (const m of this.meteors) {
        if (m.life > 1.2) continue;
        const q = 1 - m.life / 1.2, x = w * (m.x - q * 0.34), y = h * (m.y + q * 0.24), a = Math.sin(q * Math.PI), grad = g.createLinearGradient(x, y, x + w * 0.13, y - h * 0.09);
        grad.addColorStop(0, `rgba(255,255,255,${0.8 * a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = grad; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.13, y - h * 0.09); g.stroke();
      }
    },
    aurora(g, w, h, a) {
      if (a <= 0.02) return;
      if (!this.veil) {
        this.veil = ['120,235,170', '150,215,235'].map((col) => { const c = canvas(4, 64), q = c.getContext('2d'), grad = q.createLinearGradient(0, 0, 0, 64); grad.addColorStop(0, `rgba(${col},0)`); grad.addColorStop(0.6, `rgba(${col},0.4)`); grad.addColorStop(0.88, `rgba(${col},1)`); grad.addColorStop(1, `rgba(${col},0)`); q.fillStyle = grad; q.fillRect(0, 0, 4, 64); return c; });
        this.haze = canvas(200, 112);
      }
      const c = this.haze.getContext('2d'), t = this.t;
      if ((this.turn = (this.turn | 0) + 1) % 2) {
        c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, 200, 112); c.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 2; k++) for (let x = -4; x < 200; x += 3) {
          const u = x / 200, y = 50 + k * 16 + Math.sin(u * 5 + t * 0.16 + k * 2) * 13 + Math.sin(u * 11 - t * 0.23 + k) * 4, v = 0.5 + 0.5 * Math.sin(u * 9 + t * 0.4 + k * 1.7) * Math.sin(u * 4.3 - t * 0.27 + k), tall = 34 + 16 * Math.sin(u * 7 + t * 0.2 + k * 3);
          c.globalAlpha = v * v * 0.3; c.drawImage(this.veil[k], x, y - tall, 9, tall);
        }
      }
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.8; g.imageSmoothingQuality = 'high'; g.drawImage(this.haze, -w * 0.05, -h * 0.04, w * 1.1, h * 0.84); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
  };
  const PATTERNS = [
    ['the Southern Cross', [[186.65, -63.1], [187.79, -57.11], [191.93, -59.69], [183.79, -58.75]], [[0, 1], [2, 3]]],
    ['the Big Dipper', [[165.93, 61.75], [165.46, 56.38], [178.46, 53.69], [183.86, 57.03], [193.51, 55.96], [200.98, 54.93], [206.89, 49.31]], [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]]],
    ['Orion', [[88.79, 7.41], [81.28, 6.35], [85.19, -1.94], [84.05, -1.2], [83, -0.3], [86.94, -9.67], [78.63, -8.2]], [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]]],
    ['Scorpius', [[240.08, -22.62], [247.35, -26.43], [252.54, -34.29], [264.33, -43], [263.4, -37.1]], [[0, 1], [1, 2], [2, 3], [3, 4]]],
  ];
  const seek = (ra, dec) => { let best = null, near = 9; for (const s of Sky.catalogue()) { const d = Math.abs(s.dec - dec) + Math.abs(s.ra - ra) * Math.cos((dec * Math.PI) / 180); if (d < near) { near = d; best = s; } } return near < 0.4 ? best : null; };
  World.postcard = function (c, id, seen) {
    const g = c.getContext('2d'), w = c.width, h = c.height;
    this.pattern = '';
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (!seen) { g.fillStyle = '#0d0b1a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d1933'; if (id[0] === 'x') { g.beginPath(); g.arc(w * 0.5, h * 0.5, h * 0.24, 0, TAU); g.fill(); } else g.fillRect(0, h * 0.78, w, h * 0.22); return; }
    if (id[0] === 'x') { Space.postcard(g, +id.slice(1), w, h); return; }
    const land = LANDS[id], look = land.look, k = h / 520, horizon = h - 118 * k, run = Sky.paint(g, w, h, Math.max(0.7, w / 640), look, horizon);
    while (!run.next().done);
    if (look.turn && look.year) {
      const m = Sky.frameOf(look.turn), eye = Sky.lens({ w, h, horizon, ppd: (horizon / 62) * (look.wide || 1), lat: look.lat, lst: look.lst, az: look.az });
      for (const [name, list, bars] of PATTERNS) {
        const at = list.map(([ra, dec]) => { const s = seek(ra, dec); if (!s) return null; const v = Sky.turn(m, Sky.starAt(s, look.year)), p = eye.point(v); return p && eye.altitude(v) > 3 && p[0] > 6 && p[0] < w - 6 && p[1] > 6 ? p : null; });
        if (at.some((p) => !p)) continue;
        g.strokeStyle = 'rgba(190,210,255,0.55)'; g.lineWidth = Math.max(1, w / 460); g.beginPath(); for (const [a, b] of bars) { g.moveTo(at[a][0], at[a][1]); g.lineTo(at[b][0], at[b][1]); } g.stroke(); this.pattern = name; break;
      }
    }
    const mk = k; if (look.moon) moon(g, w * look.moon.x, horizon * look.moon.y, MOON * mk * 1.1, look.moon.lit, look.moon.tilt);
    if (look.comet) comet(g, w * look.comet.x, horizon * look.comet.y, horizon * 0.6 * look.comet.long, look.comet.angle, mk, look.comet.wide);
    if (look.more) look.more(g, w, horizon, k, Sky);
    const shift = -T * 0.24;
    const layer = (q) => { if (!land[q.id]) return; g.save(); g.setTransform(k, 0, 0, k, 0, h - 900 * k); for (const s of [0, T]) { g.save(); g.translate(shift + s, 0); g.beginPath(); g.rect(0, 0, T, 1000); g.clip(); land[q.id](new Pen(g, land.c, (look.seed || Math.abs(look.year | 0) || 7) + q.top)); g.restore(); } g.restore(); };
    const mark = (m) => { g.save(); g.setTransform(k, 0, 0, k, w * (m.under || 0.5 + (m.at || 0)), h - m.up * k); m.draw(new Pen(g, land.c, m.w + m.h)); g.restore(); };
    layer(LAYERS[0]); for (const m of land.marks || []) if (m.behind) mark(m); layer(LAYERS[1]); for (const m of land.marks || []) if (!m.behind) mark(m); layer(LAYERS[2]);
  };
  World.round = `<svg viewBox="0 0 24 24" aria-hidden="true">${TINTS.map(([c], i) => `<circle cx="${(12 + 8.7 * Math.sin((i * Math.PI) / 4)).toFixed(2)}" cy="${(12 - 8.7 * Math.cos((i * Math.PI) / 4)).toFixed(2)}" r="2.6" fill="${c}"/>`).join('')}</svg>`;
  World.moon = moon; World.comet = comet;
  window.PS.DriftWorld = World;
})();
