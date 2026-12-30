(function () {
  'use strict';
  const { mulberry32, DriftSky: Sky } = window.PS;
  const TAU = Math.PI * 2, T = 1400;

  class Pen {
    constructor(g, colors, seed) { this.g = g; this.c = colors; this.r = mulberry32(seed || 1); this.lit = []; }
    rnd(a, b) { return a === undefined ? this.r() : a + this.r() * (b - a); }
    ink(col) { this.g.fillStyle = this.c[col] || col; return this.g; }
    rect(col, x, y, w, h) { this.ink(col).fillRect(x, y, w, h); }
    poly(col, p) { const g = this.ink(col); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
    oval(col, x, y, rx, ry, a) { const g = this.ink(col); g.beginPath(); g.ellipse(x, y, rx, ry === undefined ? rx : ry, a || 0, 0, TAU); g.fill(); }
    path(col, d) { const g = this.ink(col); g.beginPath(); d(g); g.fill(); }
    line(col, w, p) { const g = this.g; g.strokeStyle = this.c[col] || col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
    curve(col, w, d) { const g = this.g; g.strokeStyle = this.c[col] || col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); d(g); g.stroke(); }
    wrap(x, half, fn, i) {
      const seed = this.r() * 1e9;
      for (const s of [0, -T, T]) if (x + s > -half && x + s < T + half) { this.r = mulberry32(seed); fn(x + s, this.r(), i); }
      this.r = mulberry32(seed + 7);
    }
    many(n, half, fn, calm) { for (let i = 0; i < n; i++) this.wrap(((i + 0.5 + (this.r() - 0.5) * (calm === undefined ? 0.7 : calm)) / n) * T, half, fn, i); }
    hill(col, y, waves) {
      const ph = waves.map(() => this.r() * TAU), f = (x) => { let v = y; for (let i = 0; i < waves.length; i++) v -= Math.sin((x / T) * TAU * waves[i][0] + ph[i]) * waves[i][1]; return v; }, g = this.ink(col);
      g.beginPath(); g.moveTo(0, 990); for (let x = 0; x <= T; x += 7) g.lineTo(x, f(x)); g.lineTo(T, 990); g.closePath(); g.fill();
      return f;
    }
    range(col, y, high, n, rough) {
      const step = T / n, tops = Array.from({ length: n }, () => 0.45 + this.r() * 0.55), lean = tops.map(() => 0.38 + this.r() * 0.24), seed = Math.floor(this.r() * 99), g = this.ink(col), cells = 56;
      const rough1 = (x, size) => { const q = (x / T) * size, i = Math.floor(q), k = q - i, a = Sky.hash(i % size, seed + size), b = Sky.hash((i + 1) % size, seed + size); return a + (b - a) * k - 0.5; };
      const f = (at) => {
        const x = ((at % T) + T) % T, u = x / step, i = Math.floor(u), k = u - i, a = tops[i % n], b = tops[(i + 1) % n], low = Math.min(a, b) * 0.5, m = lean[i % n], h = k < m ? a + (low - a) * (k / m) : low + (b - low) * ((k - m) / (1 - m));
        return y - high * h - rough1(x, cells) * rough - rough1(x, cells * 3) * rough * 0.5;
      };
      g.beginPath(); g.moveTo(0, 990); for (let x = 0; x <= T; x += 5) g.lineTo(x, f(x === T ? 0 : x)); g.lineTo(T, 990); g.closePath(); g.fill();
      return f;
    }
    cone(col, x, y, w, h, top, snow) {
      const t = top || 0;
      this.path(col, (g) => { g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.36, y - h * 0.42, x - t, y - h); g.lineTo(x + t, y - h); g.quadraticCurveTo(x + w * 0.36, y - h * 0.42, x + w, y); g.closePath(); });
      if (snow) this.path(snow, (g) => { const a = t + w * 0.13; g.moveTo(x - t, y - h); g.lineTo(x + t, y - h); g.quadraticCurveTo(x + a * 0.8, y - h * 0.84, x + a, y - h * 0.74); g.lineTo(x + a * 0.45, y - h * 0.8); g.lineTo(x + a * 0.1, y - h * 0.7); g.lineTo(x - a * 0.4, y - h * 0.79); g.lineTo(x - a, y - h * 0.73); g.quadraticCurveTo(x - a * 0.8, y - h * 0.86, x - t, y - h); });
    }
    water(col, glint, y0, y1, n) {
      this.rect(col, 0, y0, T, y1 - y0);
      this.ink(glint);
      for (let i = 0; i < n; i++) { const x = this.r() * (T - 60), k = this.r(); this.g.fillRect(x, y0 + 2 + k * (y1 - y0 - 3), 8 + this.r() * 36, 1.1 + k * 0.7); }
    }
    palm(col, x, y, h) {
      const lean = (this.r() - 0.5) * h * 0.18, cx = x + lean, cy = y - h, s = this.r() * 6;
      this.path(col, (g) => { g.moveTo(x - h * 0.03, y + 3); g.quadraticCurveTo(x - h * 0.012 + lean * 0.3, y - h * 0.5, cx - h * 0.014, cy); g.lineTo(cx + h * 0.014, cy); g.quadraticCurveTo(x + h * 0.022 + lean * 0.3, y - h * 0.5, x + h * 0.035, y + 3); });
      for (let i = 0; i < 13; i++) {
        const a = -Math.PI * (-0.13 + (i / 12) * 1.26), L = h * (0.36 + 0.07 * Math.sin(i * 2.7 + s)), ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L * 0.72 + h * 0.13, mx = cx + Math.cos(a) * L * 0.55, my = cy + Math.sin(a) * L * 0.95 - h * 0.05;
        this.path(col, (g) => { g.moveTo(cx, cy); g.quadraticCurveTo(mx, my - h * 0.025, ex, ey); g.quadraticCurveTo(mx, my + h * 0.045, cx, cy + h * 0.012); });
      }
      this.oval(col, cx, cy + h * 0.03, h * 0.04);
    }
    reeds(col, x, y, h, n, kind) {
      for (let i = 0; i < n; i++) {
        const bx = x + (this.r() - 0.5) * n * h * 0.055, t = h * (0.6 + this.r() * 0.5), l = (this.r() - 0.5) * h * 0.3, tx = bx + l, ty = y - t;
        this.curve(col, Math.max(1, h * 0.014), (g) => { g.moveTo(bx, y + 6); g.quadraticCurveTo(bx + l * 0.2, y - t * 0.6, tx, ty); });
        if (kind === 'papyrus') this.curve(col, Math.max(0.7, h * 0.008), (g) => { for (let k = 0; k < 13; k++) { const a = -Math.PI * (k / 12), L = h * 0.15; g.moveTo(tx, ty); g.quadraticCurveTo(tx + Math.cos(a) * L * 0.6, ty + Math.sin(a) * L, tx + Math.cos(a) * L * 1.05, ty + Math.sin(a) * L * 0.55); } });
        else if (kind === 'head') this.oval(col, tx, ty, h * 0.018, h * 0.075, l / h);
      }
    }
    grass(col, x, y, h, n) { this.curve(col, 1.3, (g) => { for (let i = 0; i < n; i++) { const bx = x + (i / n - 0.5) * n * 3.4, l = (this.r() - 0.5) * h * 0.8; g.moveTo(bx, y + 4); g.quadraticCurveTo(bx + l * 0.2, y - h * 0.5, bx + l, y - h * (0.55 + this.r() * 0.45)); } }); }
    tree(col, x, y, h, wide, flat) {
      const w = wide || 1, f = flat || 1;
      this.path(col, (g) => { g.moveTo(x - h * 0.06, y + 4); g.quadraticCurveTo(x - h * 0.015, y - h * 0.25, x - h * 0.09, y - h * 0.5); g.lineTo(x + h * 0.08, y - h * 0.5); g.quadraticCurveTo(x + h * 0.03, y - h * 0.25, x + h * 0.07, y + 4); });
      for (let i = 0; i < 12; i++) { const a = this.r() * TAU, d = Math.sqrt(this.r()) * h * 0.27; this.oval(col, x + Math.cos(a) * d * 1.3 * w, y - h * 0.68 + Math.sin(a) * d * 0.72 * f, h * 0.17 * w, h * 0.13 * f); }
    }
    cypress(col, x, y, h) { this.path(col, (g) => { g.moveTo(x - h * 0.06, y + 4); g.quadraticCurveTo(x - h * 0.1, y - h * 0.5, x, y - h); g.quadraticCurveTo(x + h * 0.1, y - h * 0.5, x + h * 0.06, y + 4); }); }
    conifer(col, x, y, h, thin, bare) {
      const n = Math.round(h / 9) + 4, w = h * (thin || 0.2);
      this.poly(col, [x - h * 0.018, y + 4, x - 0.6, y - h, x + 0.6, y - h, x + h * 0.018, y + 4]);
      if (bare) { this.curve(col, Math.max(0.8, h * 0.009), (g) => { for (let i = 1; i < n; i++) { const u = i / n, cy = y - h * 0.16 - h * 0.8 * u, L = w * (1 - u) * (0.7 + this.r() * 0.6) + 2; for (const s of [-1, 1]) { g.moveTo(x, cy); g.quadraticCurveTo(x + s * L * 0.6, cy - 1, x + s * L, cy + L * 0.22); } } }); return; }
      this.path(col, (g) => { for (let i = 0; i < n; i++) { const u = i / n, cy = y - h * 0.14 - h * 0.82 * u, L = w * (1 - u) * (0.8 + this.r() * 0.4) + 1.5, d = h * 0.07; g.moveTo(x, cy - d * 1.3); g.lineTo(x + L, cy + d * 0.35); g.lineTo(x, cy); g.lineTo(x - L * (0.85 + this.r() * 0.3), cy + d * 0.35); g.closePath(); } });
    }
    willow(col, x, y, h) {
      this.path(col, (g) => { g.moveTo(x - h * 0.055, y + 4); g.quadraticCurveTo(x - h * 0.02, y - h * 0.3, x - h * 0.09, y - h * 0.62); g.lineTo(x + h * 0.1, y - h * 0.62); g.quadraticCurveTo(x + h * 0.03, y - h * 0.3, x + h * 0.06, y + 4); });
      for (const [a, b, r] of [[-0.2, 0.72, 0.17], [0.02, 0.84, 0.2], [0.22, 0.74, 0.17], [-0.08, 0.68, 0.18], [0.12, 0.68, 0.17]]) this.oval(col, x + a * h, y - b * h, r * h, r * h * 0.74);
      this.curve(col, Math.max(1.2, h * 0.017), (g) => { for (let i = 0; i < 34; i++) { const u = (i + this.r()) / 34 - 0.5, bx = x + u * h * 0.8, top = y - h * (0.86 - u * u * 0.9), len = h * (0.3 + this.r() * 0.36), sway = u * h * 0.12 + (this.r() - 0.5) * h * 0.04; g.moveTo(bx, top); g.quadraticCurveTo(bx + sway * 1.3, top + len * 0.35, bx + sway, top + len); } });
    }
    fern(col, x, y, h, n) { this.curve(col, Math.max(1.2, h * 0.05), (g) => { for (let i = 0; i < n; i++) { const a = -Math.PI * (0.1 + (0.8 * i) / (n - 1)); g.moveTo(x, y + 3); g.quadraticCurveTo(x + Math.cos(a) * h * 0.4, y + Math.sin(a) * h * 1.1, x + Math.cos(a) * h, y + Math.sin(a) * h * 0.62); } }); }
    lamps(x, y, w, h, n, odds) { for (let i = 0; i < n; i++) if (this.r() < (odds || 0.5)) { const at = [x + w * (0.12 + 0.76 * this.r()), y + h * (0.15 + 0.6 * this.r())]; this.rect('lamp', at[0], at[1], 3.2, 4.6); } }
    boxes(col, y, n, w0, w1, h0, h1, odds) {
      this.many(n, 90, (x) => {
        const w = this.rnd(w0, w1), h = this.rnd(h0, h1), base = typeof y === 'function' ? y(x) + 5 : y;
        this.rect(col, x - w / 2, base - h, w, h + 14);
        if (this.r() < 0.45) this.rect(col, x - w * 0.1, base - h - h0 * 0.6, w * 0.4, h0 * 0.7);
        if (odds) this.lamps(x - w / 2, base - h, w, h * 0.8, 2, odds);
      });
    }
    gables(col, y, n, w0, w1, h0, h1, odds) {
      this.many(n, 90, (x) => {
        const w = this.rnd(w0, w1), h = this.rnd(h0, h1), base = typeof y === 'function' ? y(x) + 5 : y;
        this.rect(col, x - w / 2, base - h, w, h + 14); this.poly(col, [x - w / 2 - 4, base - h, x - w * 0.08, base - h - w * 0.27, x + w / 2 + 4, base - h]);
        if (odds) this.lamps(x - w / 2, base - h, w, h * 0.8, 2, odds);
      });
    }
    dome(col, x, y, r, tall, tip) {
      const t = tall || 1;
      this.path(col, (g) => { g.moveTo(x - r, y); g.bezierCurveTo(x - r * 1.03, y - r * 0.72 * t, x - r * 0.42, y - r * t, x, y - r * 1.06 * t); g.bezierCurveTo(x + r * 0.42, y - r * t, x + r * 1.03, y - r * 0.72 * t, x + r, y); });
      if (tip) this.rect(col, x - 0.9, y - r * 1.06 * t - tip, 1.8, tip + 2);
    }
    arcade(col, x, y, w, h, n, round) { const s = w / n, g = this.ink(col); g.beginPath(); for (let i = 0; i < n; i++) { const a = x + s * (i + 0.18), b = x + s * (i + 0.82), r = (b - a) / 2; g.moveTo(a, y); g.lineTo(a, y - h + r); if (round === false) { g.lineTo(a, y - h); g.lineTo(b, y - h); } else g.arc(a + r, y - h + r, r, Math.PI, 0); g.lineTo(b, y); g.closePath(); } g.fill(); }
    panes(col, x, y, w, h, nx, ny, odds, fill) { this.ink(col); const sx = w / nx, sy = h / ny, f = fill || 0.5; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (this.r() < odds) this.g.fillRect(x + sx * (i + (1 - f) / 2), y + sy * (j + (1 - f) / 2), sx * f, sy * f); }
    glow(x, y, r, rgb, a, squash) { const g = this.g; g.save(); g.translate(x, y); g.scale(1, squash || 1); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(0.45, `rgba(${rgb},${a * 0.36})`); q.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    fade(col, x, y, w, h, a0, a1) { const g = this.g, q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${col},${a0})`); q.addColorStop(1, `rgba(${col},${a1})`); g.fillStyle = q; g.fillRect(x, y, w, h); }
  }
  Pen.T = T;
  window.PS.DriftPen = Pen;
})();
