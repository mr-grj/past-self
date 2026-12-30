(function () {
  'use strict';
  const { D, handAt, lineY, DRIFT_ITEMS, PERK_INFO, ICONS, Render, gemMark, trapMark, FONT, DriftWorld: World, DriftSpace: Space, DriftEras: Eras, DriftFinds: Finds, DriftSky: Sky } = window.PS;
  const TAU = Math.PI * 2;
  const COL = Object.fromEntries(DRIFT_ITEMS.map((i) => [i.id, i.color]));
  const AVOID = new Set(DRIFT_ITEMS.filter((i) => i.kind === 'avoid').map((i) => i.id)), DANGER = '#ff3b30', INK = '#f2efff';
  const GLYPH = { rewind: 'rewind', phase: 'ghost', truce: 'heart', leap: 'arrows' };
  const MAP = { back: 260, span: 2560, pad: 60 };
  const PERK = Object.fromEntries(PERK_INFO.map((p) => [p.id, p]).concat([['light', { id: 'light', name: 'LIGHT', icon: 'star', text: 'Halfway to a new light' }]]));
  const NAME = Object.fromEntries(DRIFT_ITEMS.map((i) => [i.id, i.name])), CLEAR = { top: 138, low: 106 };
  const paths = {}, sprites = {}, labels = new Map();

  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ease = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  function glow(color) {
    if (sprites[color]) return sprites[color];
    const c = canvas(96, 96), g = c.getContext('2d'), grad = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, hexA(color, 0.95)); grad.addColorStop(0.2, hexA(color, 0.42)); grad.addColorStop(0.5, hexA(color, 0.12)); grad.addColorStop(1, hexA(color, 0));
    g.fillStyle = grad; g.fillRect(0, 0, 96, 96);
    return (sprites[color] = c);
  }
  function label(text, color, weight, size, spacing, fine) {
    const key = [text, color, weight, size, spacing, fine].join('|'), hit = labels.get(key);
    if (hit) return hit;
    const k = fine || 2.5, c = canvas(4, 4), g = c.getContext('2d'), font = `${weight} ${size}px ${FONT}`, sp = spacing || 0;
    g.font = font;
    let w = 0; const adv = [...text].map((ch) => { const m = g.measureText(ch).width + sp; w += m; return m; });
    w = Math.ceil(w - sp) + 12; const h = Math.ceil(size * 1.4) + 8;
    c.width = w * k; c.height = h * k; g.scale(k, k); g.font = font; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = Math.max(3, size * 0.14); g.strokeStyle = 'rgba(5,4,11,0.55)'; g.fillStyle = color;
    let x = 6; [...text].forEach((ch, i) => { g.strokeText(ch, x, h / 2); x += adv[i]; });
    x = 6; [...text].forEach((ch, i) => { g.fillText(ch, x, h / 2); x += adv[i]; });
    if (labels.size > 110) labels.delete(labels.keys().next().value);
    const out = { c, w, h }; labels.set(key, out);
    return out;
  }

  const V = {
    COL, PERK, GLYPH, DANGER, hexA, label,
    w: 0, h: 0, dpr: 1, scale: 1, front: 0.2, camX: 0, camY: D.H / 2, zoom: 1, t: 0, shake: 0, flash: 0, flashCol: '#ffffff', back: 0, best: 0,
    parts: [], rings: [], floats: [], card: null, tag: null, quality: 1, streaks: [], shot: null, door: 0,

    init(cv) {
      this.cv = cv; this.g = cv.getContext('2d', { alpha: false });
      this.map = document.getElementById('radar'); this.mapCtx = this.map.getContext('2d'); this.mapTurn = 0;
      for (let i = 0; i < 46; i++) this.streaks.push([Math.random(), Math.random(), 0.5 + Math.random()]);
    },
    free() { this.cv.width = this.cv.height = 1; this.map.width = this.map.height = 1; this.hole = null; labels.clear(); World.free(); },
    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.w = w; this.h = h; this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
      this.cv.width = Math.round(w * this.dpr); this.cv.height = Math.round(h * this.dpr);
      World.size(w, h, this.dpr);
      this.fit();
    },
    X(x) { return (x - this.camX) * this.s; }, Y(y) { return (y - this.camY + this.vh / 2) * this.s; },
    fit() {
      const w = this.w, h = this.h;
      this.base = Math.max(Math.min(w / 690, h / 740), w / 2300);
      this.front = clamp(0.15 + (w / h - 0.7) * 0.09, 0.15, 0.27);
      const mw = Math.round(clamp(w * 0.17, Math.min(136, w * 0.37), 240)), mh = Math.round(mw * (D.H + MAP.pad * 2) / MAP.span), k = Math.min(2, window.devicePixelRatio || 1);
      this.box = { w: mw, h: mh, k };
      this.map.width = Math.round(mw * k); this.map.height = Math.round(mh * k); this.mapTurn = 0;
      this.map.style.width = mw + 'px'; this.map.style.height = mh + 'px';
    },
    ahead() { return ((1 - this.front) * this.w) / (this.base * this.zoom); },

    burst(x, y, color, n, speed, life, size, drift) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, v = speed * (0.25 + Math.random() * 0.75);
        this.parts.push({ x, y, vx: Math.cos(a) * v + (drift || 0), vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, color, size: size * (0.5 + Math.random()) });
      }
      if (this.parts.length > 420) this.parts.splice(0, this.parts.length - 420);
    },
    ring(x, y, color, r0, r1, life, width) { this.rings.push({ x, y, color, r0, r1, life, max: life, width: width || 3 }); },
    float(x, y, text, color, size) { this.floats.push({ x, y, l: label(text, color, 800, size || 19, 0.6), life: 1, max: 1 }); if (this.floats.length > 8) this.floats.shift(); },
    kick(n) { if (!this.calm) this.shake = Math.max(this.shake, n); },
    pop(col, a) { if (!this.calm) { this.flashCol = col; this.flash = Math.max(this.flash, a); } },
    paintAhead(floats, tags) { this.cold = floats.map(([text, color, size]) => [text, color, 800, size, 0.6]).concat(tags.map(([text, color, size]) => [text, color, 800, size, 1.4])); },
    title(name, sub, color) { this.card = { name: this.big(name, color), sub: label(sub, INK, 600, 17, 3), life: 4.6, max: 4.6 }; },
    prime(soon) {
      if (this.next) return true;
      const part = soon.part = (soon.part || 0) + 1;
      if (part > 2) return false;
      this.made = false;
      this.next = part === 1 ? this.big(soon[0], soon[2]) : label(soon[1], INK, 600, 17, 3);
      return true;
    },
    big(name, color) { const long = name.length > 22, wide = name.length * (long ? 32 : 44); return label(name.toUpperCase(), color, 300, long ? 38 : 48, long ? 7 : 11, Math.round(clamp(this.dpr * 1.1 * Math.min(1, (this.w * 0.84) / wide), 0.8, 2.5) * 10) / 10); },
    say(at, name, color) { this.tag = { at, name: label(name, color, 800, 20, 1.4), life: 3.6, max: 3.6 }; },
    reset() { this.parts.length = this.rings.length = this.floats.length = 0; this.card = this.tag = this.shot = this.mouth = this.next = null; this.back = 0; },

    tick(dt, sim) {
      this.t += dt; Render.t = this.t;
      const drag = Math.pow(0.95, dt * 60), sift = (list, f) => { let n = 0; for (const o of list) if (f(o)) list[n++] = o; list.length = n; };
      sift(this.parts, (p) => { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= drag; p.vy *= drag; return p.life > 0; });
      sift(this.rings, (r) => (r.life -= dt) > 0);
      sift(this.floats, (f) => { f.y -= 44 * dt; return (f.life -= dt) > 0; });
      if (this.card && !(this.door > 0) && (this.card.life -= dt) <= 0) this.card = null;
      if (this.tag && (this.tag.life -= dt) <= 0) this.tag = null;
      if (this.shot) this.shot.t += dt;
      if (this.door && (this.door += dt) > 2.7) { this.door = 0; this.mouth = null; }
      this.shake *= Math.pow(0.002, dt); this.flash *= Math.pow(0.004, dt);
      this.back += ((sim && sim.rewinding ? 1 : 0) - this.back) * Math.min(1, dt * 12);
    },

    look(sim, x, y, dt, snap) {
      const fast = sim.leaping ? 1 : sim.flow / D.FLOW_MAX * 0.45, z = 1 - 0.13 * fast;
      this.zoom += (z - this.zoom) * (snap ? 1 : Math.min(1, dt * 2));
      const s = this.base * this.zoom, vh = this.h / s, vw = this.w / s;
      this.camX = x - this.front * vw;
      const lead = y + sim.vy * 0.2, tall = this.h > this.w * 1.1, top = tall ? CLEAR.top / s : 70, low = tall ? CLEAR.low / s : 70, want = vh >= D.H + top + low ? D.H / 2 + (low - top) / 2 : clamp(lead, vh / 2 - top, D.H + low - vh / 2);
      this.camY += (want - this.camY) * (snap ? 1 : 1 - Math.exp(-dt * 3.4));
      this.vw = vw; this.vh = vh; this.s = s; this.slack = Math.max(0, D.H + top + low - vh);
    },

    draw(sim, f, o) {
      const g = this.g, w = this.w, h = this.h, dpr = this.dpr;
      const x = sim.px + (sim.x - sim.px) * f, y = sim.py + (sim.y - sim.py) * f;
      this.x = x; this.y = y;
      const tilt = clamp(this.camY / D.H, 0, 1);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      World.draw(g, w, h, tilt, this.view(sim, x));
      if (this.door) this.wormhole(g, w, h);
      if (this.card && !this.door) this.drawCard(g, w, h);
      if (!this.next && this.cold && this.cold.length && (this.coldAt = (this.coldAt | 0) + 1) % 6 === 0) { this.next = label(...this.cold.shift()); this.made = false; }
      else if (this.next && !this.made) this.made = true;
      else if (this.next) { g.globalAlpha = 0.01; g.drawImage(this.next.c, 0, 0, 2, 2); g.globalAlpha = 1; this.next = null; }
      const k = this.s * dpr, sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
      this.x0 = this.camX; this.y0 = this.camY - this.vh / 2;
      g.setTransform(k, 0, 0, k, (sx - this.x0 * this.s) * dpr, (sy - this.y0 * this.s) * dpr);
      this.open = sim.warping; this.r = this.camX + this.vw + 60; this.l = this.camX - 60;
      Space.front(g, this, sim, sim.space && World.sets.get('x' + sim.space.era));
      this.edges(g, sim); this.ambers(g, sim); this.lines(g, sim, f, o);
      if (this.best > 0 && this.best > this.l && this.best < this.r) this.flag(g);
      for (const q of sim.gates) if (this.on(q.x, 80)) this.gate(g, sim, q); else if (q.x > this.r && q.x < this.r + 700) this.warm(g, q);
      for (const q of sim.walls) if (this.on(q.x, 60)) this.wall(g, q, sim);
      for (const q of sim.clocks) if (this.on(q.x, q.r + 20)) this.clock(g, sim, q, f);
      for (const q of sim.shards) if (!q.taken && this.on(q.x, 20)) this.shard(g, q, q.veiled ? Space.lit(sim, sim.space, q.x, q.y) : 1);
      for (const q of sim.frames) if (!q.waiting && !q.taken) if (this.on(q.x, 90)) this.frame(g, q); else if (q.x > this.r && q.x < this.r + 700) this.warm(g, q);
      for (const q of sim.gems) if (!q.taken && this.on(q.x, 60)) this.gem(g, q);
      for (const q of sim.traps) if (!q.hit && this.on(q.x, 50)) this.trap(g, q);
      this.past(g, sim, f, o);
      if (sim.scar) this.scar(g, sim.scar);
      if (!o.hide) this.ship(g, sim, x, y, f, o);
      this.fx(g);
      if (sim.dark) this.night(g, sim, x, y, f, o);
      if (this.tag) this.drawTag(g);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.rush(g, sim, w, h);
      if (!o.quiet) { this.alerts(g, sim, w, h); this.picture(g); }
      if (o.radar !== this.mapOn) { this.mapOn = o.radar; this.map.classList.toggle('hidden', !o.radar); }
      if (o.radar && this.mapTurn++ % 3 === 0) this.chart(this.mapCtx, sim, x, y, o);
      g.globalAlpha = 1;
      if (this.back > 0.02) this.tape(g, w, h);
      if (this.flash > 0.01) { g.globalAlpha = Math.min(1, this.flash); g.fillStyle = this.flashCol; g.fillRect(0, 0, w, h); g.globalAlpha = 1; }
    },
    wormhole(g, w, h) {
      const u = clamp(this.door / 2.7, 0, 1), far = Math.sqrt(w * w + h * h) * 0.62, q = this.mouth, r = (q ? q.r : Math.min(w, h) * 0.1) + far * Math.pow(u, 3.2), x = q ? q.x + (w / 2 - q.x) * u : w * (0.62 - 0.12 * u), y = q ? q.y + (h / 2 - q.y) * u : h * (0.44 + 0.06 * u), a = 1 - Math.pow(u, 9);
      const small = Math.min(1, Math.max((r * 2.75) / h, (r * 2.1) / w, 0.2)), dw = w * small, dh = h * small;
      if (small < 1) { g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.drawImage(this.cv, x - dw * 0.5, y - dh * 0.62, dw, dh); g.restore(); }
      g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(x, y, r, 0, TAU, true); g.clip(); g.globalAlpha = a; g.fillStyle = '#04040d'; g.fillRect(0, 0, w, h);
      Space.arcs(g, x, y, r, far, 150, a);
      g.restore(); g.globalAlpha = a; g.strokeStyle = '#d8ccff'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(180,150,255,0.3)'; g.lineWidth = 12; g.beginPath(); g.arc(x, y, r + 5, 0, TAU); g.stroke(); g.globalAlpha = 1;
    },
    view(sim, x) { const o = this.eye || (this.eye = { X: (v) => this.X(v), Y: (v) => this.Y(v) }); o.sim = sim; o.x = x; o.s = this.s; return o; },
    on(x, r) { return x + r > this.l && x - r < this.r; },
    get type() { return Math.max(1, 0.74 / this.s); },
    put(l, x, y, a) { const k = this.type, w = l.w * k, h = l.h * k; this.g.globalAlpha = a; this.g.drawImage(l.c, x - w / 2, y - h / 2, w, h); this.g.globalAlpha = 1; },
    shade() { if (!this.dim) { this.dim = canvas(64, 64); const g = this.dim.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(8,5,16,0.62)'); q.addColorStop(0.5, 'rgba(8,5,16,0.42)'); q.addColorStop(1, 'rgba(8,5,16,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } return this.dim; },
    halo(color, x, y, r) { this.g.drawImage(glow(color), x - r, y - r, r * 2, r * 2); },
    glyph(id, x, y, size, color) {
      const g = this.g, k = size / 512; paths[id] = paths[id] || new Path2D(ICONS[id]);
      g.save(); g.translate(x - size / 2, y - size / 2); g.scale(k, k); g.fillStyle = color; g.fill(paths[id]); g.restore();
    },

    drawCard(g, w, h) {
      const c = this.card, a = Math.min(1, (c.max - c.life) / 0.9, c.life / 1.3), low = h < 480, k = Math.min(low ? 0.66 : 1, (w * (low ? 0.5 : 0.84)) / c.name.w), y = h * (low ? 0.2 : 0.24), slide = (1 - ease((c.max - c.life) / 1.6)) * 26, mid = low ? w * 0.57 : w / 2;
      g.globalAlpha = a; g.drawImage(c.name.c, mid - (c.name.w * k) / 2 + slide, y - (c.name.h * k) / 2, c.name.w * k, c.name.h * k);
      const q = clamp(k * 1.5, 0.78, 1); g.globalAlpha = a * 0.85; g.drawImage(c.sub.c, mid - (c.sub.w * q) / 2 - slide, y + 32 * k + 4, c.sub.w * q, c.sub.h * q); g.globalAlpha = 1;
    },
    drawTag(g) {
      const t = this.tag, x = t.at.x, dy = t.at.r ? t.at.r + 34 : 52, y = t.at.y - this.y0 > 130 ? t.at.y - dy - 12 : t.at.y + dy, a = Math.min(1, (t.max - t.life) / 0.25, t.life / 0.5);
      this.put(t.name, x, y, a);
    },
    edges(g, sim) {
      const open = sim.warping && (sim.warpUntil - sim.clock > 90 || Math.floor(this.t * 9) % 2 === 0);
      for (const [y, d] of [[0, 1], [D.H, -1]]) {
        if (y < this.y0 - 90 || y > this.y0 + this.vh + 90) continue;
        const grad = g.createLinearGradient(0, y - d * 70, 0, y + d * 50);
        grad.addColorStop(0, 'rgba(180,170,255,0.10)'); grad.addColorStop(0.58, 'rgba(180,170,255,0.05)'); grad.addColorStop(1, 'rgba(180,170,255,0)');
        g.fillStyle = grad; g.fillRect(this.l, Math.min(y - d * 70, y + d * 50), this.r - this.l, 120);
        if (!open) continue;
        const at = y + d * (D.EDGE - 12);
        g.strokeStyle = hexA(COL.warp, 0.2); g.lineWidth = 12; g.beginPath(); g.moveTo(this.l, at); g.lineTo(this.r, at); g.stroke();
        g.strokeStyle = COL.warp; g.lineWidth = 3; g.setLineDash([16, 12]); g.lineDashOffset = -this.t * 60; g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
      }
    },
    ambers(g, sim) {
      for (const a of sim.ambers) {
        if (!this.on(a.x, a.rx)) continue;
        const p = 1 + Math.sin(this.t * 0.9 + a.x) * 0.02;
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(glow(COL.amber), a.x - a.rx * 1.5 * p, a.y - a.ry * 1.5 * p, a.rx * 3 * p, a.ry * 3 * p); g.globalAlpha = 1;
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = hexA(COL.amber, 0.09); g.strokeStyle = hexA(COL.amber, 0.4); g.lineWidth = 1.5;
        g.beginPath(); g.ellipse(a.x, a.y, a.rx * p, a.ry * p, 0, 0, TAU); g.fill(); g.stroke();
        g.fillStyle = hexA(COL.amber, 0.35);
        for (let i = 0; i < 12; i++) { const u = ((i * 0.618 + this.t * 0.018 * (1 + (i % 3))) % 1) * 2 - 1, v = Math.sin(i * 2.4 + this.t * 0.4) * 0.72 * Math.sqrt(1 - u * u), r = 2 + (i % 4) * 1.6; g.beginPath(); g.arc(a.x - u * a.rx, a.y + v * a.ry, r, 0, TAU); g.fill(); }
      }
    },
    lines(g, sim, f, o) {
      g.lineCap = 'round'; g.lineJoin = 'round';
      const col = o.ghost, from = Math.max(this.l, this.x - 60);
      for (const n of [sim.n, sim.n + 1]) {
        const x0 = sim.startOf(n), len = sim.lenOf(n);
        for (let age = 3; age >= 1; age--) {
          if ((age === 2 && n < D.SECOND) || (age === 3 && n < D.THIRD)) continue;
          const line = sim.lineOf(n - age); if (!line) continue;
          const a = Math.max(from, x0 + 300), b = Math.min(this.r, x0 + Math.min(len - 250, line.known * D.GRID));
          if (b <= a) continue;
          g.beginPath();
          const s0 = Math.floor((a - x0) / 20) * 20;
          let was = 0;
          for (let s = s0; s <= b - x0; s += 20) { const y = lineY(line, s); if (s === s0 || Math.abs(y - was) > D.JUMP) g.moveTo(x0 + s, y); else g.lineTo(x0 + s, y); was = y; }
          g.setLineDash([]); if (age === 1) { g.strokeStyle = 'rgba(9,5,18,0.4)'; g.lineWidth = 6; g.stroke(); } g.strokeStyle = hexA(col, [0, 0.14, 0.08, 0.06][age]); g.lineWidth = 9; g.stroke();
          g.setLineDash([3, 9]); g.lineDashOffset = this.t * 40 * (sim.frozen ? 0 : 1); g.strokeStyle = hexA(col, [0, 0.85, 0.5, 0.36][age]); g.lineWidth = 2.2; g.stroke(); g.setLineDash([]);
        }
      }
    },
    flag(g) {
      const x = this.best, grad = g.createLinearGradient(0, this.y0, 0, this.y0 + this.vh);
      grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(x - 1, this.y0, 2, this.vh); this.put(label('YOUR BEST', INK, 700, 15, 2), x, this.camY - this.vh * 0.2, 0.9);
    },
    signs(q) {
      if (q.id) {
        const find = Eras.FIND[q.id], p = find.place, far = find.else;
        return [[find.name.toUpperCase(), '#ffffff', 800, 18, 0.8], [far ? (/^in |^deep s/.test(far) ? far[0].toUpperCase() + far.slice(1) : `${far[0].toUpperCase() + far.slice(1)}, same year`) : `Here, ${Eras.yearText(p).toLowerCase().replace('bc', 'BC')}`, '#cfc8ee', 600, 15, 0.2]];
      }
      const lead = q.next, name = (p) => (PERK[p] ? [PERK[p].name, '#ffffff'] : [NAME[p], COL[p]]), make = [];
      for (const p of [q.p1, q.p2]) { const [text, col] = name(p); make.push([text, col, 800, 17, 1]); }
      if (lead) make.push(['NEXT', INK, 700, 13, 2], [lead === 'past' ? 'PAST YOUS' : NAME[lead], lead === 'past' ? this.ghostCol : AVOID.has(lead) ? '#ff8a80' : COL[lead], 800, 19, 1.2]);
      return make;
    },
    warm(g, q) {
      if (!q.signs) q.signs = this.signs(q);
      const n = q.warm || 0, art = q.id && n === q.signs.length;
      q.warm = n + 1;
      if (n >= q.signs.length && !art) return;
      g.globalAlpha = 0.01; g.drawImage(art ? this.art(q) : label(...q.signs[n]).c, this.camX, this.y0, 1, 1); g.globalAlpha = 1;
    },
    gate(g, sim, q) {
      const signs = q.signs || (q.signs = this.signs(q));
      const past = q.done, a = past ? 0.3 : 1, t = this.t;
      const grad = g.createLinearGradient(q.x - 60, 0, q.x + 60, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.5, `rgba(255,255,255,${0.17 * a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.globalCompositeOperation = 'lighter'; g.fillStyle = grad; g.fillRect(q.x - 60, this.y0 - 20, 120, this.vh + 40);
      g.fillStyle = `rgba(255,255,255,${0.35 * a})`; g.fillRect(q.x - 0.7, this.y0 - 20, 1.4, this.vh + 40); g.globalCompositeOperation = 'source-over';
      for (const [y, p, i] of [[q.y1, q.p1, 1], [q.y2, q.p2, 2]]) {
        const k = PERK[p] || { name: NAME[p] }, won = q.won === i, R = D.GATE_R - 4;
        g.globalAlpha = past ? (won ? 1 : 0.2) : 1;
        g.globalCompositeOperation = 'lighter'; this.halo('#ffffff', q.x, y, 92); g.globalCompositeOperation = 'source-over';
        g.save(); g.translate(q.x, y); g.rotate(t * 0.7); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.setLineDash([11, 7.3]); g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
        g.rotate(-t * 1.6); g.strokeStyle = this.tint(sim); g.lineWidth = 2; g.setLineDash([4, 8]); g.beginPath(); g.arc(0, 0, R - 8, 0, TAU); g.stroke(); g.setLineDash([]); g.restore();
        if (k.icon) this.glyph(k.icon, q.x, y, 36, '#ffffff'); else this.power(g, p, q.x, y, 21);
        this.put(label(...signs[i - 1]), q.x, i === 1 ? y - R - 18 : y + R + 18, g.globalAlpha);
      }
      g.globalAlpha = 1;
      if (!q.next || past) return;
      const mid = (q.y1 + q.y2) / 2;
      this.put(label(...signs[2]), q.x, mid - 14 * this.type, 0.9);
      this.put(label(...signs[3]), q.x, mid + 9 * this.type, 1);
    },
    power(g, id, x, y, r) {
      this.diamond(g, x, y, r * 1.12, 0, COL[id]);
      if (GLYPH[id]) this.glyph(GLYPH[id], x, y, 17, '#0b0818'); else { g.save(); g.translate(x, y); g.scale(1.35, 1.35); gemMark(g, id, 0, 0); g.restore(); }
    },
    tint(sim) { return World.TINTS[sim.era][0]; },
    wall(g, q, sim) {
      const W = D.WALL_W, col = this.tint(sim);
      g.globalAlpha = this.open ? 0.3 : 1;
      for (const [a, b, inner] of [[q.top, q.y - q.gap, q.y - q.gap], [q.y + q.gap, q.bottom, q.y + q.gap]]) {
        const out = inner === a ? b : a, grad = g.createLinearGradient(0, inner, 0, out);
        grad.addColorStop(0, 'rgba(24,10,26,0.97)'); grad.addColorStop(1, 'rgba(24,10,26,0.86)');
        g.fillStyle = grad; g.fillRect(q.x - W, a, W * 2, b - a);
        g.save(); g.beginPath(); g.rect(q.x - W, a, W * 2, b - a); g.clip();
        g.strokeStyle = hexA(col, 0.32); g.lineWidth = 1.6; g.beginPath(); const d = inner === a ? 1 : -1;
        for (let y = inner; d > 0 ? y < out + 30 : y > out - 30; y += d * 21) { g.moveTo(q.x - W, y + d * 14); g.lineTo(q.x, y); g.lineTo(q.x + W, y + d * 14); }
        g.stroke(); g.restore();
        g.strokeStyle = hexA(DANGER, 0.85); g.lineWidth = 2.5; g.setLineDash([9, 6]); g.strokeRect(q.x - W, a, W * 2, b - a); g.setLineDash([]);
        g.globalCompositeOperation = 'lighter'; this.halo(DANGER, q.x, inner, 46); g.globalCompositeOperation = 'source-over';
        g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(q.x - W, inner); g.lineTo(q.x + W, inner); g.lineTo(q.x, inner - d * 9); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    },
    clock(g, sim, q, f) {
      const at = sim.clock + (sim.rewinding ? 0 : f), a = handAt(q, at, [0, 0]), b = handAt(q, at + D.CLOCK_TICK, [0, 0]), close = Math.hypot(q.x - this.x, q.y - this.y) < q.r + 60;
      g.fillStyle = 'rgba(10,6,18,0.42)'; g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.fill();
      g.strokeStyle = hexA(DANGER, close ? 0.95 : 0.6); g.lineWidth = 2; g.setLineDash([9, 7]); g.lineDashOffset = 0; g.stroke(); g.setLineDash([]);
      g.strokeStyle = 'rgba(242,239,255,0.5)'; g.lineWidth = 2; g.beginPath();
      for (let i = 0; i < 12; i++) { const u = (i / 12) * TAU, r0 = q.r - (i % 3 ? 11 : 19), r1 = q.r - 6; g.moveTo(q.x + Math.cos(u) * r0, q.y + Math.sin(u) * r0); g.lineTo(q.x + Math.cos(u) * r1, q.y + Math.sin(u) * r1); }
      g.stroke();
      const u0 = Math.atan2(a[1] - q.y, a[0] - q.x), u1 = Math.atan2(b[1] - q.y, b[0] - q.x);
      g.fillStyle = hexA(DANGER, 0.2); g.beginPath(); g.moveTo(q.x, q.y); g.arc(q.x, q.y, q.r - 8, u0, u1, q.dir < 0); g.closePath(); g.fill();
      g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; this.halo(DANGER, a[0], a[1], 40);
      g.strokeStyle = hexA(DANGER, 0.45); g.lineWidth = 16; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(a[0], a[1]); g.stroke(); g.globalCompositeOperation = 'source-over';
      g.strokeStyle = '#ffe9e4'; g.lineWidth = 6; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(a[0], a[1]); g.stroke();
      g.fillStyle = '#ffe9e4'; g.beginPath(); g.arc(q.x, q.y, 10, 0, TAU); g.fill(); g.fillStyle = '#12060d'; g.beginPath(); g.arc(q.x, q.y, 4.5, 0, TAU); g.fill();
    },
    ribbon(g, x, y, dir, long, n, half, at, fill) {
      const xs = [x], ys = [y];
      for (let i = 1; i <= n; i++) { const px = x + (dir * long * i) / n; xs.push(px); ys.push(at(px)); }
      const side = (i, s) => {
        const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = xs[b] - xs[a], dy = ys[b] - ys[a], len = Math.sqrt(dx * dx + dy * dy) || 1, r = half * (1 - i / n) * s;
        g.lineTo(xs[i] - (dy / len) * r, ys[i] + (dx / len) * r);
      };
      g.fillStyle = fill; g.beginPath();
      for (let i = 0; i <= n; i++) side(i, 1);
      for (let i = n; i >= 0; i--) side(i, -1);
      g.closePath(); g.fill();
    },
    diamond(g, x, y, r, turn, color) { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = color; g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.7, 0); g.lineTo(0, r); g.lineTo(-r * 0.7, 0); g.closePath(); g.fill(); g.restore(); },
    shard(g, q, a) { const y = q.y + Math.sin(this.t * 3 + q.x * 0.02) * 2; g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; this.halo(COL.shard, q.x, y, 21); g.globalCompositeOperation = 'source-over'; this.diamond(g, q.x, y, 8, Math.sin(this.t * 2 + q.x) * 0.5, COL.shard); g.globalAlpha = 1; },
    corners(g, x, y, w, h, l, width, color) {
      g.strokeStyle = color; g.lineWidth = width; g.lineCap = g.lineJoin = 'round'; g.beginPath();
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(x + i * w, y + j * (h - l)); g.lineTo(x + i * w, y + j * h); g.lineTo(x + i * (w - l), y + j * h); }
      g.stroke();
    },
    art(q) { return Finds.sprite(q.id, '#e2ddf6', '#0a0817'); },
    frame(g, q) {
      const W = D.FRAME_W, H = D.FRAME_H, signs = q.signs || (q.signs = this.signs(q)), breathe = 1 + Math.sin(this.t * 2.6) * 0.025;
      g.fillStyle = 'rgba(6,5,14,0.62)'; g.beginPath(); g.roundRect(q.x - W, q.y - H, W * 2, H * 2, 9); g.fill();
      this.corners(g, q.x, q.y, (W + 5) * breathe, (H + 5) * breathe, 20, 4, INK);
      const art = this.art(q); g.drawImage(art, q.x - W * 0.94, q.y - W * 0.94 * (art.height / art.width), W * 1.88, W * 1.88 * (art.height / art.width));
      this.put(label(...signs[0]), q.x, q.y + H + 8 + 15 * this.type, 1);
      this.put(label(...signs[1]), q.x, q.y + H + 8 + 35 * this.type, 1);
    },
    snap(q, target) { this.shot = { q, target, t: 0, sx: this.X(q.x), sy: this.Y(q.y), s: this.s }; },
    picture(g) {
      const p = this.shot; if (!p) return;
      const hold = 0.55, u = clamp((p.t - hold) / 0.75, 0, 1), e = u * u * (3 - 2 * u), W = D.FRAME_W * p.s, H = D.FRAME_H * p.s, k = 1 + 0.18 * Math.min(1, p.t / 0.12) - e * (1 - (p.target.w / (W * 2))), x = p.sx + (p.target.x - p.sx) * e, y = p.sy + (p.target.y - p.sy) * e - Math.sin(u * Math.PI) * 30;
      if (p.t > hold + 0.75) { this.shot = null; return; }
      g.save(); g.translate(x, y); g.scale(k, k); g.rotate(-0.05 * (1 - e));
      g.fillStyle = '#f4f1ff'; g.beginPath(); g.roundRect(-W - 5, -H - 5, W * 2 + 10, H * 2 + 10, 5); g.fill();
      g.fillStyle = '#17142c'; g.fillRect(-W, -H, W * 2, H * 2);
      const art = Finds.sprite(p.q.id, '#f2efff', '#17142c'), aw = W * 1.88, ah = aw * (art.height / art.width); g.drawImage(art, -aw / 2, -ah / 2, aw, ah);
      if (p.q.bomb) { const bx = W * 0.56, by = -H * 0.5, grad = g.createLinearGradient(bx, 0, W, 0); grad.addColorStop(0, hexA(this.ghostCol, 0.95)); grad.addColorStop(1, hexA(this.ghostCol, 0)); g.strokeStyle = grad; g.lineWidth = H * 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx, by); g.lineTo(W - 2, by + 3); g.stroke(); g.globalCompositeOperation = 'lighter'; this.g.drawImage(glow(this.ghostCol), bx - 15, by - 15, 30, 30); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(bx, by, H * 0.09, 0, TAU); g.fill(); }
      g.restore();
      if (p.t < 0.3) { g.globalAlpha = (0.3 - p.t) / 0.3; g.fillStyle = '#ffffff'; g.fillRect(p.sx - W - 5, p.sy - H - 5, W * 2 + 10, H * 2 + 10); g.globalAlpha = 1; }
    },
    gem(g, q) {
      const col = COL[q.type], y = q.y + Math.sin(this.t * 2.4 + q.x * 0.01) * 4, power = q.type !== 'gem', r = power ? 21 : 15;
      if (q.first) { g.strokeStyle = hexA(col, 0.4); g.lineWidth = 1.5; g.setLineDash([2, 9]); g.beginPath(); g.moveTo(q.x, y + 20); g.lineTo(q.twin.x, q.twin.y - 20); g.stroke(); g.setLineDash([]); }
      g.globalCompositeOperation = 'lighter'; this.halo(col, q.x, y, power ? 66 : 44); g.globalCompositeOperation = 'source-over';
      if (power) {
        g.strokeStyle = hexA(col, 0.8); g.lineWidth = 2; g.beginPath(); g.arc(q.x, y, 29 + Math.sin(this.t * 4) * 2, 0, TAU); g.stroke();
        this.power(g, q.type, q.x, y, r);
      } else { this.diamond(g, q.x, y, r, Math.sin(this.t * 1.6 + q.x) * 0.35, col); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(q.x, y - 10); g.lineTo(q.x + 4, y - 2); g.lineTo(q.x, y + 1); g.lineTo(q.x - 4, y - 2); g.closePath(); g.fill(); }
    },
    trap(g, q) {
      const t = this.t, beat = 0.5 + 0.5 * Math.sin(t * 7);
      g.save(); g.translate(q.x, q.y); g.rotate(t * 0.6); g.fillStyle = hexA(DANGER, 0.1 + beat * 0.08); g.strokeStyle = hexA(DANGER, 0.55 + beat * 0.25); g.lineWidth = 2; g.setLineDash([9, 5.9]);
      g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]); g.rotate(-t * 1.9); g.fillStyle = COL[q.type]; g.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? 10 : 20; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); g.fillStyle = '#12060d'; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill(); g.restore();
      trapMark(g, q.type, q.x, q.y);
    },
    self(g, x, y, turn, col, o, a, size) {
      g.globalAlpha = a; g.globalCompositeOperation = 'lighter'; this.halo(col, x, y, 36); g.globalCompositeOperation = 'source-over';
      const img = Render.sprite(o.form, col, 0.62);
      if (img) { g.save(); g.translate(x, y); g.rotate(turn + Math.PI / 2); g.drawImage(img, -size, -size, size * 2, size * 2); g.restore(); }
      else { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, D.GR + 2, 0, TAU); g.fill(); g.strokeStyle = col; g.lineWidth = 3; g.stroke(); }
      g.globalAlpha = 1;
    },
    past(g, sim, f, o) {
      const blink = (until) => until - sim.clock > 70 || Math.floor(this.t * 12) % 2 === 0;
      const col = sim.hunting && blink(sim.huntUntil) ? COL.hunt : sim.frozen && blink(sim.stasisUntil) ? COL.stasis : sim.hasted ? COL.haste : o.ghost, step = sim.rewinding ? 0 : (1 - f) * sim.pastV * D.DT;
      for (const q of sim.ghosts) {
        if (q.gone || !this.on(q.x, 60)) continue;
        const x = q.x + step, s = x - q.x0, y = lineY(q.line, s), behind = x < this.x - 30, a = behind ? 0.4 : 1;
        g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        g.globalCompositeOperation = 'source-over'; g.drawImage(this.shade(), x - 30, y - 30, 60, 60); g.globalCompositeOperation = 'lighter';
        const tail = g.createLinearGradient(x, 0, x + 58, 0); tail.addColorStop(0, hexA(col, 0.85 * a)); tail.addColorStop(1, hexA(col, 0));
        this.ribbon(g, x, y, 1, 58, 6, 7, (px) => lineY(q.line, px - q.x0), tail);
        g.globalCompositeOperation = 'source-over';
        this.self(g, x, y, Math.atan2(y - lineY(q.line, s + 24), -24), col, o, a, 20);
        if (sim.frozen) { g.strokeStyle = hexA(COL.stasis, 0.9); g.lineWidth = 1.5; g.beginPath(); for (let i = 0; i < 3; i++) { const u = (i * Math.PI) / 3; g.moveTo(x - Math.cos(u) * 15, y - Math.sin(u) * 15); g.lineTo(x + Math.cos(u) * 15, y + Math.sin(u) * 15); } g.stroke(); }
        if (sim.hunting) { g.strokeStyle = COL.hunt; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 18 + Math.sin(this.t * 10) * 2, 0, TAU); g.stroke(); }
      }
      for (const q of sim.mirrors) {
        if (q.axis < 0 || q.gone || !this.on(q.x, 420)) continue;
        const grad = g.createLinearGradient(q.x - 380, 0, q.x + 380, 0); grad.addColorStop(0, 'rgba(232,247,255,0)'); grad.addColorStop(0.5, 'rgba(232,247,255,0.55)'); grad.addColorStop(1, 'rgba(232,247,255,0)');
        g.strokeStyle = grad; g.lineWidth = 1.5; g.beginPath(); g.moveTo(q.x - 380, q.axis); g.lineTo(q.x + 380, q.axis); g.stroke();
        g.strokeStyle = hexA(DANGER, 0.7); g.lineWidth = 2; g.setLineDash([8, 6]); g.beginPath(); g.arc(q.x, q.y, 27, 0, TAU); g.stroke(); g.setLineDash([]);
        this.self(g, q.x, q.y, Math.PI - Math.atan2(sim.vy, sim.spd) * -1, '#ffffff', o, q.x < this.x - 30 ? 0.35 : 1, 21);
      }
      for (const q of sim.allies) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = hexA(COL.truce, 0.5); g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x - 30, q.y); g.lineTo(q.x, q.y); g.stroke(); this.self(g, q.x, q.y, 0, COL.truce, o, 1, 18); }
      const s = sim.shadow;
      if (s && s.x) {
        const a = clamp((s.gap - 10) / 40, 0.4, 1);
        g.strokeStyle = `rgba(8,4,14,${0.75 * a})`; g.lineWidth = 15; g.lineCap = 'round'; g.beginPath(); g.moveTo(s.x, s.y); for (let i = 1; i < 7; i++) g.lineTo(s.x - i * 13, sim.yAt(s.x - i * 13)); g.stroke();
        this.halo(DANGER, s.x, s.y, 44); this.self(g, s.x, s.y, 0, '#5a2a4a', o, 1, 24);
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(s.x + 5, s.y, 2.6, 0, TAU); g.fill();
      }
    },
    scar(g, q) {
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2; g.setLineDash([2, 8]); g.beginPath(); g.moveTo(q.x, q.y); for (let i = 0; i < q.pts.length; i += 2) g.lineTo(q.pts[i], q.pts[i + 1]); g.stroke(); g.setLineDash([]);
      g.strokeStyle = hexA(DANGER, 0.9); g.lineWidth = 3.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(q.x - 9, q.y - 9); g.lineTo(q.x + 9, q.y + 9); g.moveTo(q.x + 9, q.y - 9); g.lineTo(q.x - 9, q.y + 9); g.stroke();
    },
    ship(g, sim, x, y, f, o) {
      const skin = o.skin, n = 30, stay = skin.trail === 'long' ? 1 : 2, heat = sim.flow / D.FLOW_MAX, wide = 15 * (1 + 0.5 * heat), solid = Render.skinSolid(skin), leap = sim.leaping;
      const lean = sim.rewinding ? 0 : sim.vy / Math.max(120, sim.spd), at = (px) => { const back = x - px, m = clamp((back - 10) / 26, 0, 1); return m < 1 ? (y - lean * back) * (1 - m) + sim.yAt(px) * m : sim.yAt(px); }, long = Math.min(this.front * this.vw, 330) + 30, fade = g.createLinearGradient(x, 0, x - long, 0);
      const plain = skin.color.startsWith('#');
      for (let i = 0; i <= 8; i++) {
        const q = 1 - i / 8, a = Math.pow(q, stay) * (0.75 + 0.25 * heat), c = plain ? skin.color : Render.skinColor(skin, i * 40);
        fade.addColorStop(i / 8, c.startsWith('#') ? hexA(c, a) : c.replace('hsl(', 'hsla(').replace(')', `,${a})`));
      }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      this.ribbon(g, x, y, -1, long, n, wide / 2, at, fade);
      g.globalAlpha = 0.55; this.ribbon(g, x, y, -1, long * 0.45, n >> 1, wide / 5, at, '#ffffff');
      if (skin.trail === 'star') { g.globalAlpha = 1; for (let i = 0; i < 13; i++) { const px = x - 24 - i * 24 - ((x * 1.0) % 24), q = clamp(1 - (x - px) / (long * 1.05), 0, 1), k = Math.floor(px / 24 + 0.5), py = at(px) + (Sky.hash(k, 3) - 0.5) * 17, r = (1.6 + 3.4 * Sky.hash(k, 7)) * (0.55 + 0.45 * Math.sin(this.t * 5 + k)) * q; if (r > 0.3) { g.globalAlpha = q; g.fillStyle = '#ffffff'; g.beginPath(); for (let j = 0; j < 8; j++) { const u = (j * Math.PI) / 4, d = j % 2 ? r * 0.36 : r * 1.7; g.lineTo(px + Math.cos(u) * d, py + Math.sin(u) * d); } g.fill(); } } }
      g.globalAlpha = 1; this.halo(solid, x, y, 46 + heat * 16 + (leap ? 40 : 0)); g.globalCompositeOperation = 'source-over';
      const safe = sim.step < sim.safeUntil && !sim.rewinding, blink = (safe || sim.phasing) && Math.floor(this.t * 14) % 2;
      const ship = Render.sprite(o.form, blink ? '#ffffff' : skin.color, 0.3), turn = Math.atan2(sim.vy, Math.max(180, sim.spd)) * 0.9;
      if (ship) { g.save(); g.translate(x, y); g.rotate(turn + Math.PI / 2); g.drawImage(ship, -26, -26, 52, 52); g.restore(); }
      else { g.fillStyle = blink ? solid : '#ffffff'; g.beginPath(); g.arc(x, y, D.PR + 1, 0, TAU); g.fill(); g.strokeStyle = Render.skinColor(skin, 0); g.lineWidth = 3; g.stroke(); }
      for (let i = 0; i < sim.maxLights; i++) {
        const u = this.t * 1.5 + (i * TAU) / sim.maxLights, lx = x - 4 + Math.cos(u) * 27, ly = y + Math.sin(u) * 27, have = i < sim.lights;
        if (have) { g.globalCompositeOperation = 'lighter'; this.halo('#ffffff', lx, ly, 13); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(lx, ly, 3.1, 0, TAU); g.fill(); }
        else { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.4; g.beginPath(); g.arc(lx, ly, 4, 0, TAU); g.stroke(); if (i === sim.lights) { g.strokeStyle = COL.shard; g.lineWidth = 2.4; g.beginPath(); g.arc(lx, ly, 4, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, sim.spark / sim.lightCost)); g.stroke(); } }
      }
      let ring = 0;
      for (const [id, len] of [['phase', D.PHASE], ['stasis', D.STASIS], ['hunt', D.HUNT], ['truce', D.TRUCE], ['leap', D.LEAP], ['warp', D.WARP], ['haste', D.HASTE], ['dark', D.DARK]]) {
        const left = sim[id + 'Until'] - sim.clock; if (left <= 0) continue;
        const r = 38 + ring++ * 6; g.lineWidth = 2.6; const col = COL[id] || COL.blackout; g.strokeStyle = hexA(col, 0.2); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
        g.strokeStyle = col; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, left / (sim.spans[id] || len * D.HZ))); g.stroke();
      }
    },
    fx(g) {
      g.globalCompositeOperation = 'lighter';
      for (const p of this.parts) { g.globalAlpha = p.life / p.max; g.fillStyle = p.color; g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
      for (const r of this.rings) { const f = 1 - r.life / r.max; g.globalAlpha = 1 - f; g.strokeStyle = r.color; g.lineWidth = r.width; g.beginPath(); g.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * ease(f), 0, TAU); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      for (const f of this.floats) { const half = (f.l.w * this.type) / 2 + 8 / this.s; this.put(f.l, clamp(f.x, this.camX + half, this.camX + this.vw - half), f.y, Math.min(1, f.life * 2.2)); }
    },
    rush(g, sim, w, h) {
      const v = clamp((sim.spd - 250) / 420, 0, 1); if (v < 0.04 || sim.rewinding) return;
      g.strokeStyle = '#ffffff'; g.lineWidth = 1.2; g.lineCap = 'round';
      for (const q of this.streaks) { const len = (40 + 260 * v) * q[2], x = w + len - (((this.camX * this.base * 1.6 * q[2]) / 1 + q[0] * 4000) % (w + len * 2)); g.globalAlpha = 0.03 + 0.22 * v * q[2]; g.beginPath(); g.moveTo(x, q[1] * h); g.lineTo(x + len, q[1] * h); g.stroke(); }
      g.globalAlpha = 1;
    },
    night(g, sim, x, y, f, o) {
      const left = sim.darkUntil - sim.clock, a = Math.min(1, (D.DARK * D.HZ - left) / 24, left / 40), R = 260, col = 'rgba(5,4,11,0.93)';
      if (!this.hole) { this.hole = canvas(256, 256); const c = this.hole.getContext('2d'), grad = c.createRadialGradient(128, 128, 26, 128, 128, 128); grad.addColorStop(0, 'rgba(5,4,11,0)'); grad.addColorStop(1, col); c.fillStyle = grad; c.fillRect(0, 0, 256, 256); }
      const l = this.l, r = this.r, t = this.y0 - 40, b = this.y0 + this.vh + 40;
      g.globalAlpha = Math.max(0, a); g.fillStyle = col;
      g.fillRect(l, t, r - l, y - R - t + 0.5); g.fillRect(l, y + R - 0.5, r - l, b - y - R); g.fillRect(l, y - R, x - R - l + 0.5, R * 2); g.fillRect(x + R - 0.5, y - R, r - x - R, R * 2);
      g.drawImage(this.hole, x - R, y - R, R * 2, R * 2); g.globalAlpha = 1;
      this.lines(g, sim, f, o);
      g.globalCompositeOperation = 'lighter';
      for (const q of sim.ghosts) if (!q.gone && this.on(q.x, 40)) { this.halo(o.ghost, q.x, q.y, 22); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(q.x, q.y, 4, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'source-over'; g.lineWidth = 2; g.strokeStyle = hexA(DANGER, 0.8); g.setLineDash([9, 7]);
      for (const q of sim.clocks) if (this.on(q.x, q.r)) { const h = handAt(q, sim.clock, [0, 0]); g.beginPath(); g.arc(q.x, q.y, q.r, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(h[0], h[1]); g.stroke(); }
      for (const q of sim.walls) if (this.on(q.x, 40)) for (const [m, n] of [[q.top, q.y - q.gap], [q.y + q.gap, q.bottom]]) g.strokeRect(q.x - D.WALL_W, m, D.WALL_W * 2, n - m);
      g.setLineDash([]);
    },
    chart(g, sim, x, y, o) {
      const b = this.box, k = b.w / MAP.span, x0 = x - MAP.back, X = (v) => (v - x0) * k, Y = (v) => (v + MAP.pad) * k, dot = (px, py, r, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(px, py - r * 1.3); g.lineTo(px + r, py); g.lineTo(px, py + r * 1.3); g.lineTo(px - r, py); g.fill(); };
      const inside = (v) => v > x0 && v < x0 + MAP.span;
      g.setTransform(b.k, 0, 0, b.k, 0, 0); g.clearRect(0, 0, b.w, b.h);
      if (sim.dark) { g.fillStyle = 'rgba(154,146,200,0.35)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * b.w, Math.random() * b.h, 2, 1); }
      else {
        g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(X(this.camX), Y(this.y0), this.vw * k, this.vh * k);
        g.fillStyle = hexA(COL.amber, 0.28); for (const q of sim.ambers) { g.beginPath(); g.ellipse(X(q.x), Y(q.y), q.rx * k, q.ry * k, 0, 0, TAU); g.fill(); }
        g.lineWidth = 1;
        for (const n of [sim.n, sim.n + 1]) for (let age = 1; age <= 3; age++) {
          const line = (age === 2 && n < D.SECOND) || (age === 3 && n < D.THIRD) ? null : sim.lineOf(n - age), at = sim.startOf(n);
          if (!line) continue;
          const from = Math.max(x, at + 300), to = Math.min(x0 + MAP.span, at + Math.min(sim.lenOf(n) - 250, line.known * D.GRID));
          g.strokeStyle = hexA(o.ghost, [0, 0.75, 0.4, 0.28][age]); g.beginPath(); let was = 1e9;
          for (let s = from; s <= to; s += 60) { const v = lineY(line, s - at); if (Math.abs(v - was) > D.JUMP) g.moveTo(X(s), Y(v)); else g.lineTo(X(s), Y(v)); was = v; }
          g.stroke();
        }
        g.strokeStyle = 'rgba(255,255,255,0.7)'; for (const q of sim.gates) if (inside(q.x) && !q.done) { g.beginPath(); g.moveTo(X(q.x), 0); g.lineTo(X(q.x), b.h); g.stroke(); for (const v of [q.y1, q.y2]) { g.beginPath(); g.arc(X(q.x), Y(v), 3, 0, TAU); g.stroke(); } }
        g.strokeStyle = DANGER; g.lineWidth = 1.3;
        for (const q of sim.clocks) { g.beginPath(); g.arc(X(q.x), Y(q.y), q.r * k, 0, TAU); g.stroke(); }
        g.lineWidth = 2.4; for (const q of sim.walls) { g.beginPath(); g.moveTo(X(q.x), Y(q.top)); g.lineTo(X(q.x), Y(q.y - q.gap)); g.moveTo(X(q.x), Y(q.y + q.gap)); g.lineTo(X(q.x), Y(q.bottom)); g.stroke(); }
        g.fillStyle = COL.shard; for (const q of sim.shards) if (!q.taken && inside(q.x)) g.fillRect(X(q.x) - 1, Y(q.y) - 1, 2, 2);
        for (const q of sim.gems) if (!q.taken && inside(q.x)) dot(X(q.x), Y(q.y), q.type === 'gem' ? 2.3 : 4, COL[q.type]);
        g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.lineCap = 'butt';
        for (const q of sim.frames) if (!q.waiting && !q.taken && inside(q.x)) { const px = X(q.x), py = Y(q.y), r = 5 + Math.sin(this.t * 4) * 0.6; g.beginPath(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(px + i * r, py + j * 1.8); g.lineTo(px + i * r, py + j * r); g.lineTo(px + i * 1.8, py + j * r); } g.stroke(); }
        this.chartSpace(g, sim, X, Y, k, inside);
        for (const q of sim.traps) if (!q.hit && inside(q.x)) { g.fillStyle = DANGER; g.beginPath(); g.arc(X(q.x), Y(q.y), 2.6, 0, TAU); g.fill(); }
        for (const q of sim.ghosts) if (!q.gone && inside(q.x)) { g.fillStyle = o.ghost; g.beginPath(); g.arc(X(q.x), Y(q.y), 2.4, 0, TAU); g.fill(); }
        g.fillStyle = '#ffffff'; for (const q of sim.mirrors) if (!q.gone && q.axis > 0) { g.beginPath(); g.arc(X(q.x), Y(q.y), 2.2, 0, TAU); g.fill(); }
        if (sim.shadow && sim.shadow.x) { g.fillStyle = DANGER; g.beginPath(); g.arc(X(sim.shadow.x), Y(sim.shadow.y), 2.4, 0, TAU); g.fill(); }
      }
      const px = X(x), py = Y(y); g.fillStyle = Render.skinSolid(o.skin); g.beginPath(); g.moveTo(px + 6, py); g.lineTo(px - 4, py - 4.4); g.lineTo(px - 4, py + 4.4); g.fill();
    },
    chartSpace(g, sim, X, Y, k, inside) {
      const q = sim.space; if (!q) return;
      if (q.kind === 'hole' && inside(q.x)) { g.fillStyle = '#000000'; g.strokeStyle = '#cfe0ff'; g.lineWidth = 1.4; g.beginPath(); g.arc(X(q.x), Y(q.cy), q.r * k + 1, 0, TAU); g.fill(); g.stroke(); }
      if (q.kind === 'sling' && inside(q.x)) { g.fillStyle = '#c9a883'; g.beginPath(); g.arc(X(q.x), Y(sim.planetY(q, this.x)), q.r * k, 0, TAU); g.fill(); }
      if (q.kind === 'pulsar' && inside(q.x)) { g.fillStyle = '#bfe1ff'; g.beginPath(); g.arc(X(q.x), Y(q.cy), 2.4, 0, TAU); g.fill(); }
      if (q.kind === 'worm' && inside(q.x) && !q.done) { g.fillStyle = '#22325e'; g.strokeStyle = '#d8ccff'; g.lineWidth = 1.4; g.beginPath(); g.arc(X(q.x), Y(q.cy), q.r * k, 0, TAU); g.fill(); g.stroke(); }
      if (q.kind === 'rings') { g.strokeStyle = 'rgba(226,206,172,0.8)'; g.lineWidth = 1.2; for (const s of [-1, 1]) { g.beginPath(); let on = false; for (let x = q.x0; x <= q.x0 + q.len; x += 80) if (inside(x)) { const y = Y(sim.gapAt(q, x) + s * sim.gapWide(q, x)); if (on) g.lineTo(X(x), y); else g.moveTo(X(x), y); on = true; } g.stroke(); } }
    },
    alerts(g, sim, w, h) {
      const edge = w - 16, reach = (sim.spd + sim.pastV) * 0.9, right = this.camX + this.vw, arrow = (wy, col, a) => {
        const sy = clamp((wy - this.y0) * this.s, 26, h - 26);
        g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.moveTo(edge - 9, sy); g.lineTo(edge + 3, sy - 8); g.lineTo(edge + 3, sy + 8); g.closePath(); g.fill(); g.globalAlpha = 1;
      };
      const soon = (x) => x > right && x < right + reach, level = (y) => y > this.y0 - 80 && y < this.y0 + this.vh + 80, a = 0.45 + 0.4 * Math.sin(this.t * 14);
      for (const q of sim.ghosts) if (!q.gone && soon(q.x) && level(q.y)) arrow(q.y, this.ghostCol, a);
      for (const q of sim.walls) if (soon(q.x) && level(q.y)) arrow(q.y, '#ffffff', a);
      for (const q of sim.clocks) if (soon(q.x - q.r) && level(q.y)) arrow(q.y, DANGER, a * 0.8);
      const s = sim.shadow;
      if (s) { const near = clamp(1 - s.gap / 330, 0, 1), y = clamp((sim.yAt(sim.x - s.gap) - this.y0) * this.s, 40, h - 40), R = h * 0.4, wide = Math.min(1, (w * 0.62) / R), grad = g.createRadialGradient(0, 0, 0, 0, 0, R); grad.addColorStop(0, hexA(DANGER, 0.2 + 0.4 * near)); grad.addColorStop(1, hexA(DANGER, 0)); g.save(); g.translate(0, y); g.scale(wide, 1); g.fillStyle = grad; g.fillRect(0, -R, R, R * 2); g.restore(); }
      if (sim.lights === 0) { g.globalAlpha = 0.16 + 0.08 * Math.sin(this.t * 4); g.fillStyle = DANGER; const b = 5; g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b); g.fillRect(0, 0, b, h); g.fillRect(w - b, 0, b, h); g.globalAlpha = 1; }
    },
    tape(g, w, h) {
      const a = this.back; g.globalAlpha = 0.24 * a; g.fillStyle = '#2b2a66'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 7; i++) { const y = ((i * 0.173 + this.t * 0.9) % 1) * h; g.globalAlpha = 0.07 * a; g.fillRect(0, y, w, 1 + (i % 3) * 5); }
      const s = Math.min(76, w * 0.17); g.globalAlpha = 0.85 * a; this.glyph('rewind', w / 2, h * 0.28, s, '#ffffff'); g.globalAlpha = 1;
    },
  };
  window.PS.DriftView = V;
})();
