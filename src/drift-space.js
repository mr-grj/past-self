(function () {
  'use strict';
  const { mulberry32, D, DriftSky: Sky } = window.PS;
  const TAU = Math.PI * 2, KINDS = ['dust', 'hole', 'pulsar', 'rings', 'eclipse', 'sling', 'dark', 'worm'];
  const canvas = Sky.canvas, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (v) => { const u = clamp(v, 0, 1); return u * u * (3 - 2 * u); };
  const LOOK = {
    dust: { sky: [[0, '#03050e'], [1, '#0a1428']], milky: 0.9, seed: 71 },
    hole: { sky: [[0, '#02030b'], [1, '#090d20']], milky: 1.1, seed: 72 },
    pulsar: { sky: [[0, '#04040f'], [1, '#0e0f2a']], milky: 0.8, seed: 77 },
    rings: { sky: [[0, '#04050b'], [1, '#0f0e16']], milky: 0.4, seed: 74 },
    eclipse: { sky: [[0, '#02040a'], [1, '#081222']], milky: 0.25, seed: 75 },
    sling: { sky: [[0, '#03040c'], [1, '#0b1022']], milky: 0.8, seed: 79 },
    dark: { sky: [[0, '#02030a'], [1, '#060a18']], milky: 0.7, seed: 73 },
    worm: { sky: [[0, '#010106'], [1, '#05040f']], milky: 0, seed: 78 },
  };
  const COUNT = 460, HOLE_SPAN = 262, RS = 25;

  function field(seed) {
    const rng = mulberry32(seed * 977), list = [];
    for (let i = 0; i < COUNT; i++) { const m = rng(); list.push({ a: rng() * TAU, d: Math.sqrt(rng()), size: 0.8 + 1.9 * m * m * m * m + 0.6 * m, tint: rng() < 0.2 ? 0 : rng() < 0.65 ? 1 : rng() < 0.7 ? 2 : 3, a0: 0.42 + 0.58 * m }); }
    return list.sort((p, q) => p.tint - q.tint);
  }

  function bend(b) {
    const n = 240, step = (2.7 * Math.PI) / n, out = new Float32Array(n + 1);
    let u = 0, v = 1 / b;
    for (let i = 1; i <= n; i++) {
      for (let k = 0; k < 4; k++) { const h = step / 4, a1 = 1.5 * u * u - u, um = u + (v * h) / 2, vm = v + (a1 * h) / 2, a2 = 1.5 * um * um - um; u += vm * h; v += a2 * h; if (u > 1 || u < 0) { for (let j = i; j <= n; j++) out[j] = u > 1 ? 9 : 0; return out; } }
      out[i] = u;
    }
    return out;
  }
  function* traceHole(size) {
    const c = canvas(size, size * 0.62), g = c.getContext('2d'), w = c.width, h = c.height, im = g.createImageData(w, 1), scale = (HOLE_SPAN * 2) / RS / w, tilt = (81 * Math.PI) / 180, rows = [], steps = 260, far = (HOLE_SPAN / RS) * 1.05;
    for (let i = 0; i < steps; i++) { rows.push(bend(0.02 + (i / (steps - 1)) * far)); if (i % 12 === 0) yield; }
    const roll = -0.16, cr = Math.cos(roll), sr = Math.sin(roll);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const X0 = (x + 0.5 - w / 2) * scale, Y0 = (y + 0.5 - h / 2) * scale, X = X0 * cr + Y0 * sr, Y = -X0 * sr + Y0 * cr, b = Math.sqrt(X * X + Y * Y), p = x * 4;
        let light = 0, cover = 0;
        const row = rows[Math.min(steps - 1, Math.round(((b - 0.02) / far) * (steps - 1)))], up = -Y / (b || 1), base = Math.atan2(Math.cos(tilt), -up * Math.sin(tilt));
        for (let n = 0; n < 3; n++) {
          const phi = base + n * Math.PI, at = (phi / (2.7 * Math.PI)) * 240;
          if (at >= 240) break;
          const i = Math.floor(at), u = row[i] + (row[i + 1] - row[i]) * (at - i);
          if (u > 1.2) break;
          const r = u > 0 ? 1 / u : 1e9;
          if (r < 2.9 || r > 9.6) continue;
          const side = -X / Math.max(b, 0.5), speed = Math.sqrt(1 / (2 * (r - 1))), boost = Math.pow(1 / Math.max(0.35, 1 - speed * side * 0.92), 3) * (1 - 1 / r), fall = smooth((r - 2.9) / 0.5) * Math.pow(3.1 / r, 2.3) * smooth((9.6 - r) / 4), grain = 0.72 + 0.28 * Math.sin(r * 11 + Math.sin(r * 4.3) * 2);
          const e = fall * boost * grain;
          light += e * (1 - cover) * 0.9; cover = Math.min(1, cover + fall * 0.9);
        }
        const ring = Math.exp(-Math.pow((b - 2.63) / 0.045, 2)) * 0.75 + Math.exp(-Math.pow((b - 2.68) / 0.16, 2)) * 0.22, shade = b < 2.6 ? 1 : 0, v = 1 - Math.exp(-(light * 1.15 + ring));
        im.data[p] = 168 + 87 * v; im.data[p + 1] = 190 + 65 * v; im.data[p + 2] = 255; im.data[p + 3] = 255 * Math.min(1, v * 1.05);
        if (shade) { const q = im.data[p + 3] / 255; im.data[p] *= q; im.data[p + 1] *= q; im.data[p + 2] *= q; im.data[p + 3] = 255 * smooth((2.6 - b) / 0.04 + q); }
      }
      g.putImageData(im, 0, y);
      if (y % 2 === 0) yield;
    }
    return c;
  }
  function* planet(size) {
    const c = canvas(size, size), g = c.getContext('2d'), n = c.width, im = g.createImageData(n, 1), bands = [[0, 118, 104, 100], [0.14, 146, 128, 112], [0.27, 176, 158, 136], [0.36, 128, 92, 72], [0.45, 190, 176, 154], [0.55, 196, 182, 160], [0.62, 134, 98, 76], [0.72, 172, 152, 130], [0.86, 138, 122, 110], [1, 108, 98, 98]], R = n / 2 - 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const X = (x - n / 2) / R, Y = (y - n / 2) / R, d = Math.sqrt(X * X + Y * Y), p = x * 4;
        if (d > 1.02) { im.data[p + 3] = 0; continue; }
        const Z = Math.sqrt(Math.max(0, 1 - d * d)), lon = Math.atan2(X, Z), swirl = Sky.noise(lon * 7 + 20, Y * 16 + 8) - 0.5, fine = Sky.noise(lon * 18, Y * 46) - 0.5;
        let v = clamp((Y + 1) / 2 + swirl * 0.035 + fine * 0.012, 0, 0.999), i = 0;
        while (bands[i + 1][0] < v) i++;
        const a = bands[i], b = bands[i + 1], f = smooth((v - a[0]) / (b[0] - a[0])), sx = (lon - 0.28) / 0.24, sy = (Y - 0.36) / 0.105, spot = smooth(1.3 - Math.sqrt(sx * sx + sy * sy)), light = 0.16 + 0.84 * smooth((X * -0.62 + Y * -0.34 + Z * 0.7 + 0.12) / 1.05), edge = smooth((1.012 - d) / 0.02);
        for (let k = 0; k < 3; k++) { const base = a[k + 1] + (b[k + 1] - a[k + 1]) * f, red = [186, 110, 74][k]; im.data[p + k] = (base + (red - base) * spot * 0.85) * light * 0.86; }
        im.data[p + 3] = 255 * edge;
      }
      g.putImageData(im, 0, y);
      if (y % 3 === 0) yield;
    }
    return c;
  }
  function* veil(seed, tints) {
    const w = 260, h = 150, c = canvas(w, h), g = c.getContext('2d'), im = g.createImageData(w, 1);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = x / w, v = y / h, n = Sky.noise(u * 5 + seed, v * 3) * 0.5 + Sky.noise(u * 11 + 3, v * 7 + seed) * 0.3 + Sky.noise(u * 26, v * 17) * 0.2, arc = Math.abs(Math.sqrt((u - 0.6) * (u - 0.6) * 1.6 + (v - 1.25) * (v - 1.25)) - 0.92 - (n - 0.5) * 0.22), a = Math.pow(clamp(1 - arc * 4.2, 0, 1), 1.7) * (0.25 + n * 0.9) * smooth(u * 5) * smooth((1 - u) * 5) * smooth(v * 5) * smooth((1 - v) * 4), q = smooth(n * 1.6 - 0.35 + u * 0.2), p = x * 4;
        for (let k = 0; k < 3; k++) im.data[p + k] = tints[0][k] + (tints[1][k] - tints[0][k]) * q;
        im.data[p + 3] = 255 * Math.min(0.62, a * 0.72);
      }
      g.putImageData(im, 0, y);
      if (y % 5 === 0) yield;
    }
    return c;
  }

  const Space = {
    turn: 0, near: 0,
    *bake(s, era, w, h, k) {
      const kind = KINDS[era], look = Object.assign({ limit: -9, count: 0, dust: 0.5, lat: -30, lst: 16.1, az: 150 }, LOOK[kind]), q = k * 0.6, c = canvas(w * q, h * q);
      s.space = era; s.kind = kind; s.sky = c; s.layers = []; s.marks = [];
      yield* Sky.paint(c.getContext('2d', { alpha: false }), c.width, c.height, q, look, c.height * 1.7);
      s.stars = field(look.seed);
      const px = Math.max(w / 690, h / 740) * Math.min(2, k * 1.3);
      if (kind === 'hole') s.art = yield* traceHole(Math.min(900, HOLE_SPAN * 2 * Math.min(1.5, px)));
      if (kind === 'sling') s.art = yield* planet(Math.min(520, D.PLANET_R * 2 * Math.min(1.5, px)));
      if (kind === 'dust') s.art = yield* veil(4, [[96, 150, 190], [236, 190, 130]]);
      if (kind === 'pulsar') s.art = yield* veil(9, [[90, 110, 210], [130, 210, 230]]);
      if (s.art) s.layers.push(s.art);
    },
    free() { this.near = 0; },
    tick(dt, sim) {
      const q = sim.cross;
      let near = 0;
      if (q && q.kind === 'hole') { const dx = q.x - sim.x, dy = q.cy - sim.y; near = clamp(1 - (Math.sqrt(dx * dx + dy * dy) - 90) / 620, 0, 1); }
      this.near += (near - this.near) * Math.min(1, dt * 3);
      this.turn += dt * (0.006 + 0.13 * this.near * this.near) * (sim.rewinding ? -3 : 1);
    },
    back(g, s, w, h, a, view) {
      g.drawImage(s.sky, 0, 0, w, h);
      const q = view.sim.space && view.sim.space.era === s.space ? view.sim.space : null, R = Math.sqrt(w * w + h * h) * 0.62, cx = w * 0.42, cy = h * 0.62, ct = Math.cos(this.turn), st = Math.sin(this.turn);
      const mass = q && (s.kind === 'hole' || s.kind === 'eclipse'), roll = q ? clamp((view.x - q.x0) / q.len, 0, 1) : 0;
      let hx = 0, hy = 0, E = 0, hide = 0;
      if (mass && s.kind === 'hole') { hx = view.X(q.x); hy = view.Y(q.cy); E = RS * 3.9 * view.s; hide = RS * 2.6 * view.s; }
      if (s.kind === 'eclipse') { [hx, hy, hide] = this.sun(w, h, roll); E = hide * 0.62; }
      if (s.kind === 'dust' || s.kind === 'pulsar') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.75; g.drawImage(s.art, -w * 0.12 - roll * w * 0.14, h * 0.02, w * 1.4, h * 0.96); g.globalCompositeOperation = 'source-over'; }
      if (s.kind === 'dark') this.galaxies(g, w, h, a, roll);
      let tint = -1;
      g.lineCap = 'round';
      for (let i = 0; i < s.stars.length; i++) {
        const o = s.stars[i], c = Math.cos(o.a), n = Math.sin(o.a), r = o.d * R;
        let x = cx + (c * ct - n * st) * r, y = cy + (n * ct + c * st) * r, size = o.size, al = o.a0;
        if (s.kind === 'dark') { const out = 0.12 + (1 - o.size / 2.8) * 0.95 + (i % 7) * 0.02; al *= 1 - smooth((roll - out) / 0.03); if (roll > out - 0.03 && roll < out) size *= 1.6; if (al <= 0.01) continue; }
        if (o.tint !== tint) { tint = o.tint; g.fillStyle = g.strokeStyle = `rgb(${Sky.TINT[tint]})`; }
        if (E) {
          const dx = x - hx, dy = y - hy, b = Math.sqrt(dx * dx + dy * dy) || 0.01, d = Math.sqrt(b * b + 4 * E * E), far = (b + d) / 2, grow = Math.min(16, far / b);
          if (b > E * 7) { x = hx + (dx / b) * far; y = hy + (dy / b) * far; }
          else {
            const ang = Math.atan2(dy, dx), half = Math.min(0.9, (size * grow * 0.5) / far), inner = (d - b) / 2;
            if (far < hide * 1.02) continue;
            g.globalAlpha = a * Math.min(1, al * (0.7 + grow * 0.12)); g.lineWidth = size;
            g.beginPath(); g.arc(hx, hy, far, ang - half, ang + half); g.stroke();
            if (inner > hide * 1.03 && s.kind === 'hole') { g.globalAlpha *= 0.55; g.beginPath(); g.arc(hx, hy, inner, ang + Math.PI - half, ang + Math.PI + half); g.stroke(); }
            continue;
          }
        }
        if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
        g.globalAlpha = a * al; g.fillRect(x - size / 2, y - size / 2, size, size);
      }
      g.globalAlpha = a;
      if (s.kind === 'eclipse') this.eclipse(g, w, h, a, roll, hx, hy, hide, E);
      if (s.kind === 'rings') this.saturn(g, w, h, a, roll);
      g.globalAlpha = 1;
    },
    sun(w, h, roll) { return [w * (0.72 - roll * 0.12), h * 0.3, Math.min(w, h) * 0.085]; },
    eclipse(g, w, h, a, roll, x, y, r, E) {
      const corona = g.createRadialGradient(x, y, r * 0.9, x, y, r * 4.2);
      corona.addColorStop(0, 'rgba(240,246,255,0.85)'); corona.addColorStop(0.12, 'rgba(214,228,255,0.38)'); corona.addColorStop(0.4, 'rgba(170,196,240,0.1)'); corona.addColorStop(1, 'rgba(150,180,230,0)');
      g.fillStyle = corona; g.fillRect(x - r * 4.2, y - r * 4.2, r * 8.4, r * 8.4);
      g.globalAlpha = a * 0.35; g.fillStyle = '#dfe9ff';
      for (let i = 0; i < 14; i++) { const u = (i / 14) * TAU + 0.2, L = r * (1.7 + 0.8 * Math.abs(Math.sin(i * 2.3))); g.beginPath(); g.moveTo(x + Math.cos(u - 0.13) * r, y + Math.sin(u - 0.13) * r); g.quadraticCurveTo(x + Math.cos(u) * L * 0.7, y + Math.sin(u) * L * 0.7, x + Math.cos(u) * L, y + Math.sin(u) * L); g.quadraticCurveTo(x + Math.cos(u) * L * 0.7, y + Math.sin(u) * L * 0.7, x + Math.cos(u + 0.13) * r, y + Math.sin(u + 0.13) * r); g.fill(); }
      g.globalAlpha = a; g.fillStyle = '#020308'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.4; g.stroke();
      for (const [ang, q, size] of [[-2.7, 1.75, 2.6], [-1.9, 2.5, 2.2], [-0.7, 1.9, 2.8], [0.35, 2.4, 2.3], [1.5, 1.8, 2.6], [2.5, 2.35, 2.2]]) {
        const b = r * q, far = (b + Math.sqrt(b * b + 4 * E * E)) / 2, c = Math.cos(ang), n = Math.sin(ang), shown = smooth(roll * 4 - 0.3), at = b + (far - b) * shown;
        g.globalAlpha = a * 0.75 * shown; g.strokeStyle = '#8fd4ff'; g.lineWidth = 1.3; g.beginPath(); g.arc(x + c * b, y + n * b, 4.6, 0, TAU); g.stroke();
        g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x + c * (b + 6), y + n * (b + 6)); g.lineTo(x + c * at, y + n * at); g.stroke(); g.setLineDash([]);
        g.globalAlpha = a; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + c * at, y + n * at, size, 0, TAU); g.fill();
      }
      g.globalAlpha = a;
    },
    saturn(g, w, h, a, roll) {
      const r = Math.max(w, h) * 0.62, x = w * (0.86 - roll * 0.1), y = -r * 0.62, grad = g.createRadialGradient(x - r * 0.3, y + r * 0.2, r * 0.3, x, y, r);
      grad.addColorStop(0, '#6d5c48'); grad.addColorStop(0.7, '#40352c'); grad.addColorStop(1, '#191512');
      g.globalAlpha = a; g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.save(); g.clip(); g.fillStyle = 'rgba(20,14,10,0.2)'; for (let i = 0; i < 7; i++) g.fillRect(x - r, y + r * (0.36 + i * 0.1), r * 2, r * 0.035); g.restore();
    },
    galaxies(g, w, h, a, roll) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) { const x = ((i * 0.377 + 0.1) % 1) * w, y = ((i * 0.618 + 0.13) % 1) * h * 0.86, r = 9 + (i % 4) * 6, off = 0.3 + i * 0.07; g.save(); g.translate(x, y); g.rotate(i * 1.3); g.scale(1, 0.34); g.globalAlpha = a * 0.4 * (1 - smooth((roll - off) / 0.12)); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(230,225,255,0.9)'); q.addColorStop(0.3, 'rgba(170,185,240,0.35)'); q.addColorStop(1, 'rgba(150,170,230,0)'); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
      g.globalCompositeOperation = 'source-over';
    },

    front(g, V, sim, set) {
      const q = sim.space;
      if (!q || q.x0 > V.r || q.x0 + q.len < V.l) return;
      this.flow(g, V, q, sim);
      if (q.kind === 'hole') this.hole(g, V, q, set);
      else if (q.kind === 'pulsar') this.pulsar(g, V, q, sim);
      else if (q.kind === 'rings') this.rings(g, V, q, sim);
      else if (q.kind === 'sling') this.jupiter(g, V, q, sim, set);
      else if (q.kind === 'worm') this.mouth(g, V, q, sim);
    },
    flow(g, V, q, sim) {
      const step = 160;
      g.strokeStyle = '#cfe0ff'; g.lineWidth = 2.2; g.lineCap = 'round';
      for (let i = Math.ceil((Math.max(V.l, q.x0) - q.x0) / step), x = q.x0 + i * step; x < Math.min(V.r, q.x0 + q.len - 20); i++, x += step) {
        const mid = sim.lane(q, x - q.x0);
        for (const side of [-1, 1]) {
          const at = x + side * 24, base = mid + side * (62 + 50 * Sky.hash(i, 7 + side)), force = sim.pullAt(q, at, base);
          if (Math.abs(force) < 18) continue;
          const run = (V.t * 0.8 + Sky.hash(i, 11 + side)) % 1, way = Math.sign(force), y = base + way * (run - 0.5) * 84, long = way * (12 + Math.min(140, Math.abs(force)) * 0.16);
          g.globalAlpha = 0.42 * Math.sin(run * Math.PI);
          g.beginPath(); g.moveTo(at, y - long); g.lineTo(at, y + long); g.moveTo(at - 5.5, y + long - way * 6.5); g.lineTo(at, y + long); g.lineTo(at + 5.5, y + long - way * 6.5); g.stroke();
        }
      }
      g.globalAlpha = 1;
    },
    hole(g, V, q, set) {
      if (!V.on(q.x, HOLE_SPAN + 20)) return;
      if (set && set.art) g.drawImage(set.art, q.x - HOLE_SPAN, q.cy - HOLE_SPAN * 0.62, HOLE_SPAN * 2, HOLE_SPAN * 1.24);
      g.strokeStyle = 'rgba(207,224,255,0.6)'; g.lineWidth = 2; g.setLineDash([9, 7]); g.lineDashOffset = V.t * 12; g.beginPath(); g.arc(q.x, q.cy, q.r, 0, TAU); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    },
    pulsar(g, V, q, sim) {
      const long = 2100, a = sim.beam() * TAU - Math.PI / 2, x = q.x, y = q.cy;
      if (x - long > V.r || x + long < V.l) return;
      g.save(); g.translate(x, y); g.globalCompositeOperation = 'lighter';
      for (const [turn, alpha] of [[a, 0.34], [a + Math.PI, 0.12]]) {
        g.save(); g.rotate(turn); const grad = g.createLinearGradient(0, 0, long, 0); grad.addColorStop(0, `rgba(190,225,255,${alpha * 2})`); grad.addColorStop(0.12, `rgba(160,205,255,${alpha})`); grad.addColorStop(1, 'rgba(140,190,255,0)');
        g.fillStyle = grad; g.beginPath(); g.moveTo(0, -3); g.lineTo(long, -long * 0.075); g.lineTo(long, long * 0.075); g.lineTo(0, 3); g.closePath(); g.fill(); g.restore();
      }
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, 62); glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.16, 'rgba(190,225,255,0.75)'); glow.addColorStop(1, 'rgba(120,180,255,0)'); g.fillStyle = glow; g.fillRect(-62, -62, 124, 124);
      g.restore(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill();
    },
    lit(sim, q, x, y) {
      let a = Math.atan2(y - q.cy, x - q.x) + Math.PI / 2; if (a < 0) a += TAU;
      let since = sim.beam() - a / TAU; if (since < 0) since += 1;
      return Math.max(0.07, 1 - since * 1.5, since > 0.97 ? 1 : 0);
    },
    rings(g, V, q, sim) {
      const from = Math.max(V.l, q.x0 + 40), to = Math.min(V.r, q.x0 + q.len), step = Math.max(18, V.vw / 46);
      if (to <= from) return;
      const xs = [], mid = [], wide = [];
      for (let x = from; x <= to + step; x += step) { xs.push(x); mid.push(sim.gapAt(q, x)); wide.push(sim.gapWide(q, x)); }
      const top = V.y0 - 60, end = V.y0 + V.vh + 60;
      for (const s of [-1, 1]) for (let j = 0; j < 12; j++) {
        const near = j * j * 4.2 + j * 9, next = (j + 1) * (j + 1) * 4.2 + (j + 1) * 9, calm = 1 / (1 + j * 0.3), calm2 = 1 / (1 + (j + 1) * 0.3);
        if ((s < 0 ? D.H / 2 - 200 - near < top - 500 : D.H / 2 + 200 + near > end + 500)) break;
        const tone = [0.5, 0.26, 0.42, 0.18, 0.36, 0.3, 0.12, 0.32, 0.24, 0.3, 0.14, 0.22][j];
        g.fillStyle = `rgba(${206 - j * 7},${186 - j * 7},${156 - j * 5},${tone})`; g.beginPath();
        for (let i = 0; i < xs.length; i++) { const y = D.H / 2 + (mid[i] - D.H / 2) * calm + s * (wide[i] + near); if (i) g.lineTo(xs[i], y); else g.moveTo(xs[i], y); }
        for (let i = xs.length - 1; i >= 0; i--) g.lineTo(xs[i], D.H / 2 + (mid[i] - D.H / 2) * calm2 + s * (wide[i] + next - 2.4));
        g.closePath(); g.fill();
        if (!j) { g.strokeStyle = 'rgba(255,240,214,0.75)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < xs.length; i++) { const y = mid[i] + s * wide[i]; if (i) g.lineTo(xs[i], y); else g.moveTo(xs[i], y); } g.stroke(); }
      }
      const mx = V.x + Math.min(520, V.vw * 0.55), inside = mx > q.x0 + 500 && mx < q.x0 + q.len - 300;
      if (inside) { const my = sim.gapAt(q, mx); g.fillStyle = '#cfc4b2'; g.beginPath(); g.ellipse(mx, my, 15, 12, 0.2, 0, TAU); g.fill(); g.fillStyle = 'rgba(30,24,22,0.55)'; g.beginPath(); g.ellipse(mx + 4, my + 3, 12.5, 10, 0.2, 0, TAU); g.fill(); g.fillStyle = 'rgba(60,50,44,0.6)'; g.beginPath(); g.arc(mx - 5, my - 3, 2.8, 0, TAU); g.fill(); }
    },
    mouth(g, V, q, sim) {
      const r = q.r * (1 + 0.03 * Math.sin(V.t * 2)), World = window.PS.DriftWorld, next = World.sets.get(World.leg(sim.ageOf(q.n) + 1, 0));
      if (q.done || !V.on(q.x, r * 5)) return;
      g.save(); g.beginPath(); g.arc(q.x, q.cy, r, 0, TAU); g.clip();
      if (next && next.sky) { const w = r * 3.4, h = (w * next.sky.height) / next.sky.width; g.drawImage(next.sky, q.x - w / 2, q.cy - Math.max(h, r * 2) / 2, w, Math.max(h, r * 2)); } else { g.fillStyle = '#22325e'; g.fillRect(q.x - r, q.cy - r, r * 2, r * 2); }
      const rim = g.createRadialGradient(q.x, q.cy, r * 0.62, q.x, q.cy, r); rim.addColorStop(0, 'rgba(216,204,255,0)'); rim.addColorStop(1, 'rgba(216,204,255,0.55)'); g.fillStyle = rim; g.fillRect(q.x - r, q.cy - r, r * 2, r * 2); g.restore();
      this.arcs(g, q.x, q.cy, r, r * 4.6, 90, 1);
      g.strokeStyle = '#d8ccff'; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.cy, r, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(180,150,255,0.28)'; g.lineWidth = 13; g.beginPath(); g.arc(q.x, q.cy, r + 6, 0, TAU); g.stroke();
    },
    arcs(g, x, y, r, far, n, a) {
      g.strokeStyle = '#e6e9ff'; g.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const an = i * 2.39996, b = Math.sqrt((i + 0.5) / n) * far * 1.25, at = (b + Math.sqrt(b * b + 1.6 * r * r)) / 2, half = Math.min(0.5, 0.006 + (0.012 * r * r) / (b * b + 1)); if (at < r * 1.02) continue;
        g.globalAlpha = a * (0.35 + 0.6 * ((i * 0.618) % 1)); g.lineWidth = 0.9 + ((i * 0.37) % 1) * 1.3; g.beginPath(); g.arc(x, y, at, an - half, an + half); g.stroke();
      }
      g.globalAlpha = 1;
    },
    jupiter(g, V, q, sim, set) {
      const y = sim.planetY(q, V.x), r = q.r;
      if (!V.on(q.x, r + 200)) return;
      g.globalCompositeOperation = 'lighter'; const glow = g.createRadialGradient(q.x, y, r * 0.9, q.x, y, r * 1.6); glow.addColorStop(0, 'rgba(230,200,160,0.2)'); glow.addColorStop(1, 'rgba(230,200,160,0)'); g.fillStyle = glow; g.fillRect(q.x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2); g.globalCompositeOperation = 'source-over';
      if (set && set.art) g.drawImage(set.art, q.x - r, y - r, r * 2, r * 2);
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath();
      for (let i = 0; i < 3; i++) { const v = y + q.dir * (r + 26 + i * 15 + ((V.t * 20) % 15)); g.moveTo(q.x - 12, v - q.dir * 8); g.lineTo(q.x, v); g.lineTo(q.x + 12, v - q.dir * 8); }
      g.stroke();
      if (!q.done) { V.put(V.label('FASTER', '#5cffb0', 800, 17, 1.4), q.x - r * 0.2, y - q.dir * (r + 118), 0.95); V.put(V.label('SLOWER', '#c9c2ea', 800, 17, 1.4), q.x - r * 0.2, y + q.dir * (r + 96), 0.85); }
    },
  };
  Space.postcard = function (g, era, w, h) {
    const kind = KINDS[era], look = LOOK[kind], sky = g.createLinearGradient(0, 0, 0, h), r = h * 0.2, x = w * 0.5, y = h * 0.5;
    for (const [at, col] of look.sky) sky.addColorStop(at, col);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const v = Sky.hash(i, 3); if (kind === 'dark' && v > 0.55) continue; g.globalAlpha = 0.3 + 0.6 * v; g.fillStyle = `rgb(${Sky.TINT[i % 4]})`; const q = (0.6 + v) * Math.max(1, h / 130); g.fillRect(Sky.hash(i, 1) * w, Sky.hash(i, 2) * h, q, q); }
    g.globalAlpha = 1;
    const run = (it) => { let s = it.next(); while (!s.done) s = it.next(); return s.value; };
    if (kind === 'hole') { const a = run(traceHole(Math.min(520, w * 0.72))); g.drawImage(a, x - a.width / 2, y - a.height / 2); }
    else if (kind === 'sling') { const a = run(planet(Math.round(h * 0.62))); g.drawImage(a, x - h * 0.31, y - h * 0.31); g.strokeStyle = '#5cffb0'; g.lineWidth = h * 0.014; g.lineCap = 'round'; g.beginPath(); g.moveTo(w * 0.06, h * 0.86); g.bezierCurveTo(x - h * 0.5, h * 0.72, x - h * 0.44, h * 0.08, x + h * 0.08, h * 0.1); g.quadraticCurveTo(x + h * 0.5, h * 0.12, w * 0.94, h * 0.26); g.stroke(); }
    else if (kind === 'eclipse') this.eclipse(g, w, h, 1, 1, x, y, r * 0.8, r * 0.5);
    else if (kind === 'dust') { const a = run(veil(4, [[96, 150, 190], [236, 190, 130]])); g.globalCompositeOperation = 'lighter'; g.drawImage(a, -w * 0.1, -h * 0.1, w * 1.2, h * 1.25); g.globalCompositeOperation = 'source-over'; }
    else if (kind === 'pulsar') { g.save(); g.translate(x, y); g.rotate(-0.5); for (const s of [1, -1]) { const q = g.createLinearGradient(0, 0, s * w * 0.5, 0); q.addColorStop(0, 'rgba(200,230,255,0.9)'); q.addColorStop(1, 'rgba(140,190,255,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(0, -1); g.lineTo(s * w * 0.5, -h * 0.09); g.lineTo(s * w * 0.5, h * 0.09); g.lineTo(0, 1); g.fill(); } g.restore(); g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x, y, h * 0.05, 0, TAU); g.fill(); }
    else if (kind === 'rings') { for (const s of [-1, 1]) for (let j = 0; j < 9; j++) { g.strokeStyle = `rgba(${212 - j * 8},${190 - j * 8},${158 - j * 6},${[0.8, 0.3, 0.6, 0.25, 0.5, 0.4, 0.2, 0.4, 0.3][j]})`; g.lineWidth = h * 0.03; g.beginPath(); for (let i = 0; i <= 40; i++) { const X = (i / 40) * w, Y = y + s * (h * 0.17 + j * h * 0.04) + (Math.sin((i / 40) * 9) * h * 0.07) / (1 + j * 0.5); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.stroke(); } g.fillStyle = '#d8cdb8'; g.beginPath(); g.arc(w * 0.52, y, h * 0.045, 0, TAU); g.fill(); }
    else if (kind === 'worm') { g.fillStyle = '#22325e'; g.beginPath(); g.arc(x, y, r * 1.2, 0, TAU); g.fill(); g.fillStyle = '#ffcf86'; g.beginPath(); g.moveTo(x - r * 0.8, y + r * 0.7); g.lineTo(x - r * 0.1, y - r * 0.2); g.lineTo(x + r * 0.25, y + r * 0.25); g.lineTo(x + r * 0.45, y + r * 0.05); g.lineTo(x + r * 0.85, y + r * 0.7); g.fill(); this.arcs(g, x, y, r * 1.2, w * 0.5, 70, 1); g.strokeStyle = '#d8ccff'; g.lineWidth = Math.max(1, h * 0.012); g.beginPath(); g.arc(x, y, r * 1.2, 0, TAU); g.stroke(); }
    else if (kind === 'dark') { for (const [a, b, on] of [[0.2, 0.3, 1], [0.44, 0.62, 0], [0.7, 0.34, 0], [0.82, 0.7, 1]]) { g.strokeStyle = g.fillStyle = on ? '#ffd9a8' : 'rgba(170,160,215,0.6)'; g.lineWidth = Math.max(1, h * 0.012); g.beginPath(); g.arc(w * a, h * b, h * 0.045, 0, TAU); if (on) g.fill(); else g.stroke(); } }
  };
  window.PS.DriftSpace = Space;
})();
