(function () {
  'use strict';
  const { mulberry32, ERAS, Render } = window.PS;

  const LOOKS = [
    { top: '#07060f', mid: '#17103a', low: '#4a2a78', glow: '#b9a2ff', year: '66,000,000 BC' },
    { top: '#05070f', mid: '#0f1d38', low: '#37557f', glow: '#b9d2ff', year: '10,000 BC' },
    { top: '#080608', mid: '#251a12', low: '#7a5426', glow: '#ffcf86', year: '3,000 BC' },
    { top: '#040910', mid: '#0a2836', low: '#23716f', glow: '#f3d88f', year: '1500' },
    { top: '#06070a', mid: '#1a1d26', low: '#56504a', glow: '#ffc58f', year: '1850' },
    { top: '#030610', mid: '#08244f', low: '#1b63ad', glow: '#8fd4ff', year: '1955' },
    { top: '#080414', mid: '#22125a', low: '#5b3bb0', glow: '#ffd57c', year: '5,000,000' },
    { top: '#010709', mid: '#04292b', low: '#127369', glow: '#a8f2e4', year: 'After everything' },
  ];
  const TILE = 1400, HIGH = 460, TAU = Math.PI * 2;
  const DEPTH = [{ par: 0.12, size: 0.62, up: 0.3 }, { par: 0.24, size: 0.8, up: 0.2 }, { par: 0.42, size: 1, up: 0.09 }];

  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const mix = (a, b, f) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * f)).join(',')})`; };
  const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

  function hills(base, waves, rng) {
    const phase = waves.map(() => rng() * TAU);
    return (x) => { let y = base; for (let i = 0; i < waves.length; i++) y -= Math.sin((x / TILE) * TAU * waves[i][0] + phase[i]) * waves[i][1]; return y; };
  }
  const poly = (g, pts) => { g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); };

  const LAND = [
    {
      waves: [[[1, 26], [3, 12]], [[2, 26], [5, 9]], [[2, 30], [3, 16]]], count: [3, 5, 4],
      put(g, x, y, k, d, rng) {
        if (d === 0) { const w = 150 + k * 110, h = 110 + k * 110; poly(g, [x - w, y + 30, x - w * 0.16, y - h, x - w * 0.06, y - h + 10, x + w * 0.08, y - h + 8, x + w * 0.17, y - h - 3, x + w, y + 30]); return; }
        if (d === 1) { const h = 70 + k * 70; for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.08 + i * 0.168), r = h * (0.62 + 0.2 * Math.sin(i * 2 + k * 6)); g.moveTo(x - 4, y); g.quadraticCurveTo(x + Math.cos(a) * r * 0.2, y - h, x + Math.cos(a) * r, y - h * 0.86 + Math.sin(a) * r * 0.42); g.quadraticCurveTo(x + Math.cos(a) * r * 0.25, y - h * 0.86, x + 5, y); } return; }
        const s = 0.7 + k * 0.6;
        for (let i = 0; i < 9; i++) { const u = i / 8, bx = x + (u - 0.5) * 260 * s, h = (60 + Math.sin(u * Math.PI) * 90) * s; g.moveTo(bx - 5 * s, y + 12); g.quadraticCurveTo(bx - 34 * s, y - h * 0.7, bx + 22 * s, y - h); g.quadraticCurveTo(bx - 16 * s, y - h * 0.62, bx + 6 * s, y + 12); }
      },
    },
    {
      waves: [[[1, 34], [2, 20]], [[2, 22], [3, 14]], [[1, 20], [4, 8]]], count: [3, 6, 5],
      put(g, x, y, k, d) {
        if (d === 0) { const w = 170 + k * 90, h = 120 + k * 80; poly(g, [x - w, y + 40, x - w * 0.5, y - h * 0.55, x - w * 0.3, y - h * 0.48, x, y - h, x + w * 0.24, y - h * 0.6, x + w * 0.42, y - h * 0.66, x + w, y + 40]); return; }
        const s = (d === 1 ? 0.6 : 1) * (0.8 + k * 0.5), h = 120 * s, w = 20 * s;
        const slab = (cx, tall) => poly(g, [cx - w, y + 14, cx - w * 0.8, y - tall * 0.6, cx - w * 0.62, y - tall, cx + w * 0.7, y - tall + 5 * s, cx + w * 0.86, y - tall * 0.4, cx + w, y + 14]);
        slab(x, h);
        if (k > 0.35) { slab(x + 78 * s, h * 0.98); poly(g, [x - w * 1.3, y - h + 2, x - w * 1.1, y - h - 24 * s, x + 78 * s + w * 1.2, y - h - 28 * s, x + 78 * s + w * 1.4, y - h + 3]); }
      },
    },
    {
      waves: [[[1, 18], [3, 9]], [[2, 16], [3, 8]], [[1, 22], [2, 14]]], count: [3, 4, 4],
      put(g, x, y, k, d) {
        if (d === 2) { const s = 0.8 + k * 0.6; for (let i = 0; i < 4; i++) { const cx = x + i * 46 * s; g.rect(cx, y - 104 * s, 15 * s, 124 * s); g.rect(cx - 5 * s, y - 110 * s, 25 * s, 9 * s); } if (k > 0.3) { g.rect(x - 12 * s, y - 126 * s, 180 * s, 17 * s); } return; }
        const s = d ? 0.8 + k * 0.5 : 1.2 + k * 0.9, steps = 5;
        for (let i = 0; i < steps; i++) { const w = (150 - i * 27) * s, h = 26 * s; g.rect(x - w / 2, y + 16 - (i + 1) * h, w, h + 1); }
        g.rect(x - 9 * s, y + 16 - steps * 26 * s - 16 * s, 18 * s, 18 * s);
      },
    },
    {
      waves: [[[1, 30], [2, 18]], [[2, 26], [3, 12]], [[1, 26], [3, 14]]], count: [3, 5, 9],
      put(g, x, y, k, d) {
        if (d === 2) { const h = 70 + k * 80; g.moveTo(x - 11, y + 14); g.quadraticCurveTo(x - 15, y - h * 0.55, x, y - h); g.quadraticCurveTo(x + 15, y - h * 0.55, x + 11, y + 14); g.closePath(); return; }
        const s = d ? 0.8 + k * 0.4 : 1.1 + k * 0.8;
        if (k > 0.45) {
          g.rect(x - 52 * s, y - 60 * s, 104 * s, 80 * s); g.moveTo(x - 44 * s, y - 60 * s);
          g.bezierCurveTo(x - 46 * s, y - 118 * s, x - 14 * s, y - 138 * s, x, y - 146 * s); g.bezierCurveTo(x + 14 * s, y - 138 * s, x + 46 * s, y - 118 * s, x + 44 * s, y - 60 * s); g.closePath();
          g.rect(x - 6 * s, y - 166 * s, 12 * s, 24 * s); g.moveTo(x - 9 * s, y - 165 * s); g.lineTo(x, y - 186 * s); g.lineTo(x + 9 * s, y - 165 * s); g.closePath();
        } else { g.rect(x - 11 * s, y - 128 * s, 22 * s, 150 * s); g.rect(x - 14 * s, y - 132 * s, 28 * s, 8 * s); poly(g, [x - 12 * s, y - 131 * s, x, y - 164 * s, x + 12 * s, y - 131 * s]); g.rect(x + 11 * s, y - 40 * s, 66 * s, 60 * s); }
      },
    },
    {
      waves: [[[1, 12], [2, 6]], [[1, 8], [3, 5]], [[1, 8], [2, 5]]], count: [4, 5, 4],
      put(g, x, y, k, d) {
        const s = (d === 0 ? 1.1 : d === 1 ? 0.95 : 1.1) * (0.8 + k * 0.5);
        if (d === 2 && k > 0.5) { const r = 86 * s, cy = y + 6, teeth = 16; for (let i = 0; i <= teeth * 4; i++) { const a = (i / (teeth * 4)) * TAU, q = i % 4 < 2 ? r : r * 0.86; if (i) g.lineTo(x + Math.cos(a) * q, cy + Math.sin(a) * q); else g.moveTo(x + q, cy); } g.closePath(); return; }
        const w = 150 * s;
        g.moveTo(x - w / 2, y + 16); g.lineTo(x - w / 2, y - 44 * s);
        for (let i = 0; i < 4; i++) { g.lineTo(x - w / 2 + (i * w) / 4, y - 66 * s); g.lineTo(x - w / 2 + ((i + 1) * w) / 4, y - 44 * s); }
        g.lineTo(x + w / 2, y + 16); g.closePath();
        for (let i = 0; i < 2 + (k > 0.5); i++) { const cx = x - w * 0.34 + i * 34 * s, h = (120 + i * 22) * s; poly(g, [cx - 9 * s, y, cx - 6 * s, y - h, cx + 6 * s, y - h, cx + 9 * s, y]); g.rect(cx - 9 * s, y - h - 5 * s, 18 * s, 6 * s); }
      },
    },
    {
      waves: [[[1, 8]], [[1, 6]], [[1, 6], [2, 4]]], count: [16, 13, 7],
      put(g, x, y, k, d, rng) {
        if (d === 2 && k > 0.6) { const s = 1.15; g.moveTo(x - 62 * s, y + 16); g.quadraticCurveTo(x - 26 * s, y - 60 * s, x - 38 * s, y - 128 * s); g.lineTo(x + 38 * s, y - 128 * s); g.quadraticCurveTo(x + 26 * s, y - 60 * s, x + 62 * s, y + 16); g.closePath(); return; }
        const w = 34 + rng() * 44, h = (d === 0 ? 80 : 50) + k * (d === 0 ? 170 : 120);
        g.rect(x - w / 2, y - h, w, h + 20);
        if (k > 0.55) { g.rect(x - w * 0.28, y - h - 16, w * 0.56, 18); g.rect(x - 1.5, y - h - 58, 3, 44); }
      },
      lit: true,
    },
    {
      waves: [[[1, 26], [3, 12]], [[2, 20], [3, 12]], [[1, 24], [2, 12]]], count: [5, 5, 5],
      put(g, x, y, k, d) {
        const s = (d === 0 ? 1.4 : 1) * (0.8 + k * 0.6), h = 170 * s;
        g.moveTo(x - 26 * s, y + 18); g.quadraticCurveTo(x - 5 * s, y - h * 0.4, x, y - h); g.quadraticCurveTo(x + 5 * s, y - h * 0.4, x + 26 * s, y + 18); g.closePath();
        const ring = (cy, rx) => { g.moveTo(x + rx, cy); g.ellipse(x, cy, rx, rx * 0.24, 0, 0, TAU); g.ellipse(x, cy, rx * 0.8, rx * 0.15, 0, TAU, 0, true); };
        ring(y - h * 0.52, 44 * s); if (k > 0.4) ring(y - h * 0.72, 27 * s);
      },
    },
    {
      waves: [[[1, 5]], [[1, 4]], [[1, 5], [2, 3]]], count: [3, 5, 4],
      put(g, x, y, k, d) {
        if (d === 0) { const r = 90 + k * 90; g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI, true); g.arc(x, y, r * 0.88, Math.PI, 0); g.closePath(); return; }
        const s = d === 1 ? 0.8 + k * 0.6 : 1.1 + k * 0.6, lift = k > 0.5 ? 34 * s : 0, h = 130 * s, w = 17 * s;
        poly(g, [x - w, y + 16 - lift, x - w, y - h - lift, x + w, y - h - lift - 9 * s, x + w, y + 10 - lift]);
      },
    },
  ];

  function ground(era, d) {
    const rng = mulberry32(era * 97 + d * 13 + 5), look = LOOKS[era], land = LAND[era], c = canvas(TILE, HIGH), g = c.getContext('2d');
    const top = hills(HIGH * 0.62, land.waves[d], rng), haze = [0.5, 0.26, 0.06][d];
    const fill = g.createLinearGradient(0, HIGH * 0.12, 0, HIGH);
    fill.addColorStop(0, mix(look.mid, look.low, haze + 0.12)); fill.addColorStop(0.62, mix(look.top, look.low, haze)); fill.addColorStop(1, mix('#04030a', look.mid, haze));
    g.beginPath(); g.moveTo(0, HIGH);
    for (let x = 0; x <= TILE; x += 10) g.lineTo(x, top(x));
    g.lineTo(TILE, HIGH); g.closePath();
    g.fillStyle = fill; g.fill();
    g.strokeStyle = alpha(look.glow, [0.16, 0.14, 0.1][d]); g.lineWidth = 1.2; g.lineJoin = 'round';
    g.beginPath(); for (let x = 0; x <= TILE; x += 10) if (x) g.lineTo(x, top(x)); else g.moveTo(0, top(0)); g.stroke();
    const n = land.count[d], spots = [];
    for (let i = 0; i < n; i++) spots.push([((i + 0.2 + rng() * 0.6) / n) * TILE, rng(), rng() * 1e6]);
    for (const shift of [-TILE, 0, TILE]) for (const [x, k, sd] of spots) {
      g.beginPath(); land.put(g, x + shift, top(x) + 6, k, d, mulberry32(sd));
      g.fill('nonzero'); if (d === 1) { g.save(); g.clip('nonzero'); g.stroke(); g.restore(); }
    }
    if (land.lit) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = alpha(look.glow, [0.22, 0.32, 0.16][d]); for (let i = 0; i < 340; i++) { const x = Math.floor(rng() * (TILE / 9)) * 9, y = HIGH * 0.62 - 6 - Math.floor(rng() * 24) * 10; if (y < top(x) - 4) g.fillRect(x, y, 3, 4); } }
    return c;
  }

  function stars(seed, n, big) {
    const rng = mulberry32(seed), c = canvas(640, 640), g = c.getContext('2d');
    for (let i = 0; i < n; i++) {
      const x = rng() * 640, y = rng() * 640, r = big * (0.4 + rng() * rng() * 1.5);
      g.fillStyle = `rgba(${225 + rng() * 30 | 0},${225 + rng() * 30 | 0},255,${0.25 + rng() * 0.65})`;
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
    return c;
  }
  function soft(size, stops) {
    const c = canvas(size, size), g = c.getContext('2d'), h = size / 2, grad = g.createRadialGradient(h, h, 0, h, h, h);
    for (const [at, col] of stops) grad.addColorStop(at, col);
    g.fillStyle = grad; g.fillRect(0, 0, size, size);
    return c;
  }
  function veil(color) {
    const c = canvas(4, 64), g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 64), rgba = (a) => (color.startsWith('#') ? alpha(color, a) : color.replace('rgb', 'rgba').replace(')', `,${a})`));
    grad.addColorStop(0, rgba(0)); grad.addColorStop(0.6, rgba(0.4)); grad.addColorStop(0.88, rgba(1)); grad.addColorStop(1, rgba(0));
    g.fillStyle = grad; g.fillRect(0, 0, 4, 64);
    return c;
  }
  function emblem(era) {
    const c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;left:-3000px;top:0;width:900px;height:900px';
    document.body.appendChild(c);
    const dpr = Render.dpr; Render.dpr = 1; Render.emblem(c, ERAS[era]); Render.dpr = dpr;
    c.remove();
    const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = LOOKS[era].glow; g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  const WHALE = [[-1.5, -0.34], [-1.22, -0.06], [-1.5, 0.3], [-0.8, 0.02], [-0.3, -0.26], [0.35, -0.36], [0.95, -0.2], [1.22, 0.06], [0.95, 0.24], [0.3, 0.32], [-0.3, 0.22], [0.1, 0.62], [0.34, 0.33], [0.82, -0.02]];
  const BONES = [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 3], [9, 11], [11, 12], [4, 10], [5, 9], [6, 8]];

  const World = {
    LOOKS, sets: new Map(), t: 0, turn: 0, from: 0, to: 0, blend: 1, calm: 1, whaleAt: 0, meteors: [],
    init() {
      this.far = stars(11, 260, 0.8); this.near = stars(23, 60, 1.5);
      this.halo = LOOKS.map((l) => soft(256, [[0, alpha(l.glow, 0.85)], [0.16, alpha(l.glow, 0.42)], [0.45, alpha(l.low, 0.3)], [1, alpha(l.low, 0)]]));
      this.air = canvas(200, 112); this.airCtx = this.air.getContext('2d'); this.haze = canvas(100, 56); this.hazeCtx = this.haze.getContext('2d');
      this.veils = LOOKS.map((l) => [l.glow, mix(l.low, l.glow, 0.35)].map(veil));
    },
    get(era) {
      let s = this.sets.get(era);
      if (!s) {
        s = { ground: [0, 1, 2].map((d) => ground(era, d)), emblem: emblem(era) };
        this.sets.set(era, s);
        if (this.sets.size > 3) for (const k of this.sets.keys()) if (k !== era && k !== this.from && k !== this.to) { this.sets.delete(k); break; }
      }
      return s;
    },
    enter(era, now) {
      if (era === this.to && !now) return;
      this.from = now ? era : this.to; this.to = era; this.blend = now ? 1 : 0;
      this.get(era);
    },
    prepare(era) { if (era <= 7 && !this.sets.has(era) && this.blend >= 1) this.get(era); },
    tick(dt, calm) {
      this.t += dt;
      if (this.blend < 1) this.blend = Math.min(1, this.blend + dt / 3.2);
      this.calm += (calm - this.calm) * Math.min(1, dt * 0.8);
      if (this.whaleAt > 0) { this.whaleAt += dt; if (this.whaleAt > 46) this.whaleAt = 0; }
      for (const m of this.meteors) m.life -= dt;
      this.meteors = this.meteors.filter((m) => m.life > 0);
    },
    whale() { if (!this.whaleAt) this.whaleAt = 0.01; },
    shower(n) { for (let i = 0; i < n; i++) this.meteors.push({ x: 0.2 + Math.random() * 0.9, y: Math.random() * 0.4, life: 1.2 + i * 0.35, wait: i * 0.35 }); },

    sky(g, w, h, look, a) {
      const grad = g.createLinearGradient(0, 0, 0, h), l = LOOKS[look];
      grad.addColorStop(0, l.top); grad.addColorStop(0.5, l.mid); grad.addColorStop(0.92, l.low); grad.addColorStop(1, l.low);
      g.globalAlpha = a; g.fillStyle = grad; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    },
    tile(g, img, x, y, size, w, h) {
      const x0 = -(((x % size) + size) % size), y0 = -(((y % size) + size) % size);
      for (let a = x0; a < w; a += size) for (let b = y0; b < h; b += size) g.drawImage(img, a, b, size, size);
    },
    aurora(g, w, h, look, a) {
      const c = this.airCtx, t = this.t;
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, 200, 112); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const veil = this.veils[look][k % 2];
        for (let x = -4; x < 200; x += 2) {
          const u = x / 200, y = 44 + k * 13 + Math.sin(u * 5 + t * 0.16 + k * 2) * 13 + Math.sin(u * 11 - t * 0.23 + k) * 4;
          const v = 0.5 + 0.5 * Math.sin(u * 9 + t * 0.4 + k * 1.7) * Math.sin(u * 4.3 - t * 0.27 + k), tall = 34 + 16 * Math.sin(u * 7 + t * 0.2 + k * 3);
          c.globalAlpha = v * v * 0.17 * a; c.drawImage(veil, x, y - tall, 7, tall);
        }
      }
      const q = this.hazeCtx; q.clearRect(0, 0, 100, 56); q.drawImage(this.air, 0, 0, 100, 56);
      g.globalCompositeOperation = 'lighter'; g.imageSmoothingQuality = 'high'; g.drawImage(this.haze, -w * 0.05, -h * 0.06, w * 1.1, h * 0.8); g.globalCompositeOperation = 'source-over';
    },
    drawWhale(g, w, h, look) {
      const u = this.whaleAt / 46, t = this.t, s = Math.min(w, h) * 0.2, x = w * (1.25 - u * 1.6), y = h * (0.3 + Math.sin(u * 9) * 0.05), a = Math.min(1, u * 8, (1 - u) * 8);
      const at = WHALE.map(([px, py]) => { const swim = Math.sin(t * 1.1 + px * 1.4) * 0.1 * (1.3 - px); return [x - px * s, y + (py + swim) * s]; });
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = alpha(LOOKS[look].glow, 0.26 * a); g.lineWidth = 1; g.beginPath();
      for (const [p, q] of BONES) { g.moveTo(at[p][0], at[p][1]); g.lineTo(at[q][0], at[q][1]); }
      g.stroke();
      const dot = this.halo[look];
      for (let i = 0; i < at.length; i++) { const r = (i === 13 ? 13 : 9) + Math.sin(t * 2 + i) * 2; g.globalAlpha = a; g.drawImage(dot, at[i][0] - r, at[i][1] - r, r * 2, r * 2); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
    backdrop(g, w, h, look, a, camX, tilt, start) {
      const set = this.get(look), sun = Math.min(w, h), size = sun * 0.78;
      const cx = w * 0.66 - (camX - start) * 0.012 * (w / 1200 + 0.4), cy = h * (0.44 - tilt * 0.06);
      g.globalAlpha = a; g.globalCompositeOperation = 'lighter';
      g.drawImage(this.halo[look], cx - sun * 0.85, cy - sun * 0.62, sun * 1.7, sun * 1.5);
      g.globalAlpha = a; g.save(); g.translate(cx, cy); g.rotate(Math.sin(this.t * 0.05) * 0.06); g.drawImage(set.emblem, -size / 2, -size / 2, size, size); g.restore();
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    },
    land(g, w, h, look, a, camX, tilt) {
      const set = this.get(look), unit = Math.max(0.55, Math.min(1.25, h / 900));
      g.globalAlpha = a;
      for (let d = 0; d < 3; d++) {
        const q = DEPTH[d], tw = TILE * q.size * unit, th = HIGH * q.size * unit, y = h - th * 0.62 - h * q.up * (0.42 - tilt * 0.3) + tilt * h * 0.05 * d;
        const x0 = -((((camX * q.par * unit) % tw) + tw) % tw);
        for (let x = x0; x < w; x += tw - 0.5) g.drawImage(set.ground[d], x, y, tw, th);
        if (y + th < h) { g.fillStyle = '#05040b'; g.fillRect(0, y + th - 1, w, h - y - th + 2); }
      }
      g.globalAlpha = 1;
    },
    draw(main, w, h, camX, tilt, start, dpr) {
      const b = this.blend, f = b * b * (3 - 2 * b), k = Math.min(1.25, dpr);
      if (!this.dome) { this.dome = canvas(4, 4); this.domeCtx = this.dome.getContext('2d', { alpha: false }); }
      const cw = Math.round(w * k), ch = Math.round(h * k), g = this.domeCtx;
      if (this.dome.width !== cw || this.dome.height !== ch) { this.dome.width = cw; this.dome.height = ch; this.turn = 0; }
      if (this.turn++ % 2 === 0) { g.setTransform(k, 0, 0, k, 0, 0); this.paint(g, w, h, camX, tilt, start, b, f); }
      main.drawImage(this.dome, 0, 0, w, h);
      if (b < 1) this.land(main, w, h, this.from, 1, camX, tilt);
      this.land(main, w, h, this.to, b < 1 ? f : 1, camX, tilt);
    },
    paint(g, w, h, camX, tilt, start, b, f) {
      this.sky(g, w, h, this.from, 1); if (b < 1) this.sky(g, w, h, this.to, f); else if (this.from !== this.to) this.from = this.to;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.8; this.tile(g, this.far, camX * 0.02, tilt * 30, 640, w, h * 0.8);
      g.globalAlpha = 0.75 + 0.25 * Math.sin(this.t * 1.7); this.tile(g, this.near, camX * 0.045, tilt * 60, 640, w, h * 0.8);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      if (this.calm > 0.03) this.aurora(g, w, h, this.to, this.calm);
      if (b < 1) this.backdrop(g, w, h, this.from, 1 - f, camX, tilt, start);
      this.backdrop(g, w, h, this.to, b < 1 ? f : 1, camX, tilt, start);
      if (this.whaleAt) this.drawWhale(g, w, h, this.to);
      for (const m of this.meteors) {
        if (m.life > 1.2) continue;
        const q = 1 - m.life / 1.2, x = w * (m.x - q * 0.34), y = h * (m.y + q * 0.24), a = Math.sin(q * Math.PI);
        const grad = g.createLinearGradient(x, y, x + w * 0.13, y - h * 0.09); grad.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = grad; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.13, y - h * 0.09); g.stroke();
      }
    },
  };
  window.PS.DriftWorld = World;
})();
