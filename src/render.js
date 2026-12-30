(function () {
  'use strict';
  const { C, ITEMS, PERK_INFO, FOREVER, ICONS } = window.PS;
  const GHOST = '#ff3d6e';
  const colours = (kind) => Object.fromEntries(ITEMS.filter((i) => i.kind === kind).map((i) => [i.id, i.color]));
  const GEM_COL = colours('grab');
  const TRAP_COL = colours('avoid');
  const ICE = GEM_COL.stasis, RUSH = TRAP_COL.haste, WARP = GEM_COL.warp, VOLT = TRAP_COL.volt, HUNT = GEM_COL.hunt;
  const PERK = Object.fromEntries(PERK_INFO.map((p) => [p.id, p]));
  const FONT = "Oxanium, 'SF Pro Rounded', system-ui, -apple-system, sans-serif";
  const DANGER = '#ff3b30';
  const GLYPH = {};
  const LAUNCH = 180;
  const JUMP = 200;
  const jumped = (hx, hy, a, b) => Math.abs(hx[a] - hx[b]) > JUMP || Math.abs(hy[a] - hy[b]) > JUMP;
  function trace(ctx, hx, hy, from, to, stride) {
    ctx.moveTo(hx[from], hy[from]);
    let prev = from;
    for (let j = from + stride; j <= to; j += stride) {
      if (jumped(hx, hy, prev, j)) ctx.moveTo(hx[j], hy[j]); else ctx.lineTo(hx[j], hy[j]);
      prev = j;
    }
    if (prev !== to && to > from) { if (jumped(hx, hy, prev, to)) ctx.moveTo(hx[to], hy[to]); else ctx.lineTo(hx[to], hy[to]); }
  }
  const FRIEND = '#b48cff';
  const SHARD = ITEMS.find((i) => i.id === 'shard').color;
  const DARK = 'rgba(5,4,11,0.94)';
  const CHAPTER_COL = ['#5cf2ff', '#b48cff', '#ffd23f', '#5cffb0', '#ff7ad9', '#ff9a3c'];
  const chapterCol = (n) => CHAPTER_COL[(n - 2) % CHAPTER_COL.length];
  const circle = (g, x, y, rad) => { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.stroke(); };
  function cog(g, x, y, rad, teeth, turn) {
    g.beginPath();
    for (let i = 0; i < teeth * 4; i++) {
      const a = turn + ((i + 0.5) / (teeth * 4)) * Math.PI * 2, d = i % 4 < 2 ? rad : rad * 0.86;
      if (i) g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    g.closePath(); g.stroke();
    circle(g, x, y, rad * 0.62); circle(g, x, y, rad * 0.18);
    for (let i = 0; i < 5; i++) {
      const a = turn + (i / 5) * Math.PI * 2;
      g.beginPath(); g.moveTo(x + Math.cos(a) * rad * 0.18, y + Math.sin(a) * rad * 0.18); g.lineTo(x + Math.cos(a) * rad * 0.62, y + Math.sin(a) * rad * 0.62); g.stroke();
    }
  }
  const BACKDROP = {
    fossil(g) {
      const at = (a) => { const d = 11 * Math.exp(0.165 * a); return [Math.cos(a) * d, Math.sin(a) * d]; };
      const end = Math.PI * 6;
      g.beginPath();
      for (let a = 0; a <= end; a += 0.08) { const [x, y] = at(a); if (a) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
      for (let a = Math.PI * 2; a <= end; a += 0.2) {
        const [x, y] = at(a), [u, v] = at(a - Math.PI * 2);
        g.beginPath(); g.moveTo(u, v); g.quadraticCurveTo((x + u) / 2 - y * 0.09, (y + v) / 2 + x * 0.09, x, y); g.stroke();
      }
    },
    stone(g) {
      for (const [x, w, h] of [[-190, 38, 150], [-108, 34, 146], [-36, 40, 210], [36, 38, 212], [112, 36, 144], [192, 40, 150]]) {
        g.beginPath(); g.moveTo(x - w / 2, 130); g.lineTo(x - w * 0.42, 130 - h * 0.6); g.lineTo(x - w * 0.36, 130 - h); g.lineTo(x + w * 0.38, 130 - h + 4); g.lineTo(x + w * 0.46, 130 - h * 0.4); g.lineTo(x + w / 2, 130); g.closePath(); g.stroke();
      }
      for (const [x, y, w] of [[-149, -20, 146], [0, -80, 134], [152, -18, 146]]) { g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2 + 5, y - 28); g.lineTo(x + w / 2 - 4, y - 30); g.lineTo(x + w / 2, y); g.closePath(); g.stroke(); }
      g.beginPath(); g.moveTo(-250, 130); g.lineTo(250, 130); g.stroke();
      circle(g, 0, -170, 46);
    },
    bronze(g) {
      for (const d of [52, 66, 150, 164, 236, 246]) circle(g, 0, 0, d);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, b = a + Math.PI / 8, c = a - Math.PI / 8;
        g.beginPath(); g.moveTo(Math.cos(c) * 66, Math.sin(c) * 66); g.lineTo(Math.cos(a) * 150, Math.sin(a) * 150); g.lineTo(Math.cos(b) * 66, Math.sin(b) * 66); g.stroke();
      }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; circle(g, Math.cos(a) * 200, Math.sin(a) * 200, i % 2 ? 7 : 15); }
    },
    renaissance(g) {
      const d = 232, q = 188;
      circle(g, 0, -20, d); g.strokeRect(-q, -q + 24, q * 2, q * 2);
      g.beginPath();
      for (const [x, y] of [[-q, -q + 24], [q, -q + 24]]) { g.moveTo(x, y); g.lineTo(-x, y + q * 2); }
      g.moveTo(0, -20 - d); g.lineTo(0, d - 20); g.moveTo(-d, -20); g.lineTo(d, -20); g.stroke();
      circle(g, 0, -20, 88); circle(g, 0, -20, 143);
      for (let i = 0; i < 36; i++) { const a = (i / 36) * Math.PI * 2, e = i % 3 ? d - 7 : d - 15; g.beginPath(); g.moveTo(Math.cos(a) * e, Math.sin(a) * e - 20); g.lineTo(Math.cos(a) * d, Math.sin(a) * d - 20); g.stroke(); }
    },
    industrial(g) {
      cog(g, -72, 62, 158, 18, 0);
      cog(g, 118, -122, 104, 12, 0.13);
      cog(g, 158, 118, 66, 8, 0.2);
    },
    atomic(g, edge, grid) {
      g.strokeStyle = grid; g.globalAlpha = 1;
      for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * Math.PI) / 3); g.beginPath(); g.ellipse(0, 0, 230, 80, 0, 0, Math.PI * 2); g.stroke(); g.restore(); }
    },
    timelord(g) {
      g.globalAlpha = 0.18;
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * Math.PI * 2, r1 = 250, r0 = i % 5 ? 240 : 222;
        g.lineWidth = i % 5 ? 1 : 2;
        g.beginPath(); g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); g.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); g.stroke();
      }
    },
    end(g) {
      for (let i = 0; i < 6; i++) {
        const w = 250 - i * 34;
        g.beginPath();
        for (let a = 0; a <= 126; a++) {
          const t = (a / 126) * Math.PI * 2, d = 1 + Math.sin(t) * Math.sin(t), x = (w * Math.cos(t)) / d, y = (w * 1.25 * Math.sin(t) * Math.cos(t)) / d;
          if (a) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.closePath(); g.stroke();
      }
      circle(g, 0, 0, 262); circle(g, 0, 0, 276);
    },
  };
  function paintBackdrop(g, id, edge, grid) {
    if (!BACKDROP[id]) return;
    g.strokeStyle = edge; g.globalAlpha = 0.26; g.lineWidth = 1.5; g.lineCap = 'round'; g.lineJoin = 'round';
    BACKDROP[id](g, edge, grid);
  }
  const ERA_BG = ['#120d26', 'rgba(140,120,255,0.07)', 'rgba(150,130,255,0.35)'];

  function gemMark(ctx, type, x, y) {
    ctx.strokeStyle = '#0b0818'; ctx.lineWidth = type === 'spare' ? 2.2 : 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (type === 'stasis') {
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3 + Math.PI / 2, cx = Math.cos(a) * 5.5, cy = Math.sin(a) * 5.5;
        ctx.moveTo(x - cx, y - cy); ctx.lineTo(x + cx, y + cy);
      }
    } else if (type === 'warp') {
      ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y);
      ctx.moveTo(x - 2.6, y - 2.6); ctx.lineTo(x - 5, y); ctx.lineTo(x - 2.6, y + 2.6);
      ctx.moveTo(x + 2.6, y - 2.6); ctx.lineTo(x + 5, y); ctx.lineTo(x + 2.6, y + 2.6);
    } else if (type === 'hunt') {
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * 3.4, y + dy * 3.4); ctx.lineTo(x + dx * 6.2, y + dy * 6.2); }
    } else { ctx.moveTo(x - 4.5, y); ctx.lineTo(x + 4.5, y); ctx.moveTo(x, y - 4.5); ctx.lineTo(x, y + 4.5); }
    ctx.stroke();
  }
  function trapMark(ctx, type, x, y) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (type === 'haste') {
      for (const dx of [-2.5, 2]) { ctx.moveTo(x + dx - 2, y - 3.5); ctx.lineTo(x + dx + 1.5, y); ctx.lineTo(x + dx - 2, y + 3.5); }
    } else if (type === 'volt') {
      ctx.moveTo(x + 1.5, y - 5); ctx.lineTo(x - 2, y + 0.5); ctx.lineTo(x + 2, y - 0.5); ctx.lineTo(x - 1.5, y + 5);
    } else if (type === 'blackout') {
      ctx.moveTo(x + 3.4, y + 2.6); ctx.arc(x, y, 4.3, 0.65, Math.PI * 1.65); ctx.quadraticCurveTo(x - 1.6, y + 1.6, x + 3.4, y + 2.6);
    } else {
      ctx.arc(x - 2, y, 2.6, 0, Math.PI * 2); ctx.moveTo(x + 4.6, y); ctx.arc(x + 2, y, 2.6, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  const R = {
    canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
    scale: 1, ox: 0, oy: 0,
    particles: [], floaters: [], rings: [], images: {}, tints: new Map(),
    shake: 0, flash: 0, flashCol: '#fff', bg: null, glow: {},
    t: 0, eraBg: ERA_BG, eraId: 'fossil', labels: new Map(), callout: null,

    setEra(era) {
      if (!era || era.id === this.eraId) return;
      this.eraId = era.id; this.eraBg = era.bg || ERA_BG;
      if (this.canvas) this.buildBg();
    },

    init(canvas, bgCanvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.bgCanvas = bgCanvas;
      this.resize();
    },

    safeArea() {
      let el = document.getElementById('safe-probe');
      if (!el) { el = document.createElement('div'); el.id = 'safe-probe'; document.body.appendChild(el); }
      const cs = getComputedStyle(el), px = (v) => parseFloat(v) || 0;
      return { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      this.dpr = dpr; this.w = w; this.h = h;
      for (const cv of [this.canvas, this.bgCanvas]) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        cv.style.width = w + 'px'; cv.style.height = h + 'px';
      }
      const sa = this.safeArea();
      const top = 56 + sa.t, pad = 10, bottom = pad + sa.b, left = pad + sa.l, right = pad + sa.r, side = this.sideW || 0;
      this.scale = Math.min((w - left - right - side) / C.W, (h - top - bottom) / C.H);
      this.ox = left + (w - left - right - C.W * this.scale - side) / 2;
      this.oy = top + (h - top - bottom - C.H * this.scale) / 2;
      const root = document.documentElement.style;
      root.setProperty('--ax', this.ox + 'px');
      root.setProperty('--aw', C.W * this.scale + 'px');
      root.setProperty('--ay', this.oy + 'px');
      root.setProperty('--ah', C.H * this.scale + 'px');
      root.setProperty('--sx', this.ox + C.W * this.scale + 32 + 'px');
      this.buildBg();
    },

    buildBg() {
      const c = this.bgCanvas;
      const g = c.getContext('2d');
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      g.clearRect(0, 0, this.w, this.h);
      const grad = g.createRadialGradient(this.w / 2, this.h / 2, 0, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      const [center, grid, edge] = this.eraBg;
      grad.addColorStop(0, center); grad.addColorStop(1, '#05040b');
      g.fillStyle = grad; g.fillRect(0, 0, this.w, this.h);
      g.translate(this.ox, this.oy); g.scale(this.scale, this.scale);
      g.fillStyle = 'rgba(10,8,22,0.85)';
      roundRect(g, 0, 0, C.W, C.H, 18); g.fill();
      g.strokeStyle = grid; g.lineWidth = 1;
      for (let x = 50; x < C.W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, C.H); g.stroke(); }
      for (let y = 50; y < C.H; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(C.W, y); g.stroke(); }
      g.save(); g.translate(C.W / 2, C.H / 2);
      paintBackdrop(g, this.eraId, edge, grid);
      g.restore();
      g.strokeStyle = edge; g.lineWidth = 2;
      roundRect(g, 0, 0, C.W, C.H, 18); g.stroke();
    },

    emblem(canvas, era) {
      const dpr = this.dpr, w = canvas.clientWidth, h = canvas.clientHeight, g = canvas.getContext('2d');
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      const k = (Math.max(w, h) * dpr) / 560;
      g.setTransform(k, 0, 0, k, canvas.width / 2, canvas.height / 2);
      paintBackdrop(g, era.id, era.bg[2], era.bg[2].replace(/[\d.]+\)$/, '0.16)'));
    },

    glowSprite(color) {
      if (this.glow[color]) return this.glow[color];
      const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, hexA(color, 0.9)); grad.addColorStop(0.25, hexA(color, 0.35)); grad.addColorStop(1, hexA(color, 0));
      g.fillStyle = grad; g.fillRect(0, 0, s, s);
      return (this.glow[color] = c);
    },
    label(text, color, weight, size) {
      const key = text + '|' + color + '|' + weight + '|' + size;
      const hit = this.labels.get(key);
      if (hit) return hit;
      const k = 3, c = document.createElement('canvas'), g = c.getContext('2d');
      const font = `${weight} ${size}px ${FONT}`;
      g.font = font;
      const w = Math.ceil(g.measureText(text).width) + 8, h = size + 8;
      c.width = w * k; c.height = h * k;
      g.scale(k, k); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(5,4,11,0.85)';
      g.strokeText(text, w / 2, h / 2); g.fillStyle = color; g.fillText(text, w / 2, h / 2);
      const out = { c, w, h };
      if (this.labels.size > 32) this.labels.clear();
      this.labels.set(key, out);
      return out;
    },
    drawLabel(text, color, weight, size, x, y) {
      const l = this.label(text, color, weight, size);
      this.ctx.drawImage(l.c, x - l.w / 2, y - l.h / 2, l.w, l.h);
    },
    drawGlow(color, x, y, r) {
      this.ctx.drawImage(this.glowSprite(color), x - r, y - r, r * 2, r * 2);
    },

    burst(x, y, color, n, speed, life, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
        this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, color, size: size * (0.5 + Math.random()) });
      }
    },
    ring(x, y, color, r0, r1, life, width) { this.rings.push({ x, y, color, r0, r1, life, max: life, width: width || 3 }); },
    float(x, y, text, color, size, life) {
      const half = Math.min(C.W / 2, text.length * (size || 22) * 0.31 + 6);
      x = Math.max(half, Math.min(C.W - half, x));
      this.floaters.push({ x, y, text, color, size: size || 22, life: life || 0.9, max: life || 0.9 });
    },
    kick(amount) { if (!this.calm) this.shake = Math.max(this.shake, amount); },
    flashScreen(col, a) { if (!this.calm) { this.flashCol = col; this.flash = Math.max(this.flash, a); } },

    tick(dt) {
      this.t += dt;
      const drag = Math.pow(0.94, dt * 60);
      const ps = this.particles;
      let n = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= drag; p.vy *= drag;
        ps[n++] = p;
      }
      ps.length = n;
      if (n > 600) ps.splice(0, n - 600);
      compact(this.floaters, (f) => { f.y -= 40 * dt; f.life -= dt; return f.life > 0; });
      compact(this.rings, (r) => { r.life -= dt; return r.life > 0; });
      if (this.callout && (this.callout.life -= dt) <= 0) this.callout = null;
      this.shake *= Math.pow(0.0015, dt);
      this.flash *= Math.pow(0.002, dt);
    },

    skinColor(skin, offset) {
      if (skin.color === 'rainbow') return `hsl(${(this.t * 120 + (offset || 0)) % 360},100%,65%)`;
      if (skin.color === 'lord') return `hsl(${(362 + 40 * Math.sin(this.t * 1.6 - (offset || 0) * 0.012)) % 360},100%,66%)`;
      if (skin.color === 'loop') return `hsl(${268 + 84 * Math.sin(this.t * 1.4 - (offset || 0) * 0.014)},100%,68%)`;
      if (skin.color === 'candy') return Math.floor((offset || 0) / 28) % 2 ? '#ffffff' : '#ff2b4a';
      return skin.color;
    },
    skinSolid(skin) { return skin.color === 'rainbow' ? '#ffffff' : skin.color === 'lord' ? '#ffb45c' : skin.color === 'loop' ? '#b48cff' : skin.color === 'candy' ? '#ff2b4a' : skin.color; },
    sprite(form, color, wash) {
      if (!form || !form.file) return null;
      const key = form.id + color, hit = this.tints.get(key);
      if (hit) return hit;
      const img = this.images[form.id] || (this.images[form.id] = Object.assign(new Image(), { src: form.file }));
      if (!img.complete || !img.naturalWidth) return null;
      const s = img.naturalWidth, c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = c.height = s;
      if (color === 'rainbow' && g.createConicGradient) {
        const grad = g.createConicGradient(0, s / 2, s / 2);
        for (let i = 0; i <= 6; i++) grad.addColorStop(i / 6, `hsl(${i * 60},100%,65%)`);
        g.fillStyle = grad;
      } else if (color === 'lord') {
        const grad = g.createLinearGradient(0, 0, 0, s);
        grad.addColorStop(0.15, '#ffd23f'); grad.addColorStop(0.85, '#ff4fd8');
        g.fillStyle = grad;
      } else if (color === 'loop') {
        const grad = g.createLinearGradient(0, 0, 0, s);
        grad.addColorStop(0.15, '#5cf2ff'); grad.addColorStop(0.5, '#b48cff'); grad.addColorStop(0.85, '#ff4f8b');
        g.fillStyle = grad;
      } else g.fillStyle = color === 'rainbow' ? '#ffffff' : color === 'candy' ? '#ff2b4a' : color;
      g.fillRect(0, 0, s, s);
      if (color === 'candy') {
        g.fillStyle = '#ffffff';
        for (let i = 0; i < 4; i++) g.fillRect(0, s * (0.14 + i * 0.22), s, s * 0.11);
      }
      if (wash) {
        g.fillStyle = `rgba(255,255,255,${wash})`; g.fillRect(0, 0, s, s);
        g.globalCompositeOperation = 'multiply'; g.drawImage(img, 0, 0);
      }
      g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0);
      if (this.tints.size > 24) this.tints.clear();
      this.tints.set(key, c);
      return c;
    },
    stamp(c, x, y, angle, r) {
      const ctx = this.ctx;
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle + Math.PI / 2);
      ctx.drawImage(c, -r, -r, r * 2, r * 2);
      ctx.restore();
    },
    heading(hx, hy, k, last) {
      let a = k - 1, b = k;
      if (a < 0 || jumped(hx, hy, a, b)) { a = k; b = Math.min(k + 1, last); }
      const dx = hx[b] - hx[a], dy = hy[b] - hy[a];
      return dx || dy ? Math.atan2(dy, dx) : -Math.PI / 2;
    },
    riftColor(rift) { return !rift || rift === 'ghost' ? this.ghostCol : rift === 'rainbow' ? `hsl(${(this.t * 90) % 360},100%,65%)` : rift; },

    draw(sim, skin, opts) {
      opts = opts || {};
      this.ghostCol = opts.ghost || GHOST;
      const ctx = this.ctx, s = this.scale;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.w, this.h);
      const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(this.ox + sx, this.oy + sy);
      ctx.scale(s, s);
      if (sim) this.drawWorld(sim, skin, opts);
      this.drawFx();
      if (sim && opts.kill && !sim.alive) this.drawKillLabel(sim, opts.kill);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.flash > 0.01) {
        ctx.globalAlpha = Math.min(this.flash, 1); ctx.fillStyle = this.flashCol;
        ctx.fillRect(0, 0, this.w, this.h); ctx.globalAlpha = 1;
      }
    },

    drawWorld(sim, skin, opts) {
      const ctx = this.ctx, hx = sim.hx, hy = sim.hy, t = this.t, GHOST = this.ghostCol;

      const lastGhost = sim.ghosts.length ? sim.lastGhostAt : -1e9;
      const pulse = Math.max(0, 1 - (sim.step - lastGhost) / 60);
      const frozen = sim.frozen, hasted = sim.hasted;
      const thaw = frozen && sim.stasisUntil - sim.step < 75 && Math.floor(t * 12) % 2 === 0;
      const ice = frozen && !thaw;
      const prey = sim.hunting && (sim.huntUntil - sim.step > 75 || Math.floor(t * 12) % 2 === 0);
      const gcol = prey ? HUNT : ice ? ICE : GHOST, glowCol = prey ? HUNT : ice ? ICE : hasted ? RUSH : GHOST;
      const tail = sim.tail;
      if (sim.chapter > 1) {
        ctx.strokeStyle = hexA(chapterCol(sim.chapter), 0.45); ctx.lineWidth = 3;
        roundRect(ctx, 1.5, 1.5, C.W - 3, C.H - 3, 17); ctx.stroke();
      }
      const riftCol = this.riftColor(opts.rift);
      ctx.save();
      ctx.translate(sim.ox, sim.oy); ctx.rotate(t * 0.8);
      ctx.strokeStyle = hexA(riftCol, 0.35 + pulse * 0.6); ctx.lineWidth = 2 + pulse * 3;
      ctx.setLineDash([6, 8]);
      const shape = this.sprite(opts.shape, opts.rift === 'rainbow' ? 'rainbow' : riftCol, 0);
      if (!shape) { ctx.beginPath(); ctx.arc(0, 0, 22 + pulse * 10, 0, Math.PI * 2); ctx.stroke(); }
      ctx.setLineDash([]);
      if (shape) {
        const r = 56 + pulse * 16;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6 + pulse * 0.4;
        ctx.rotate(t * 0.5);
        ctx.drawImage(shape, -r, -r, r * 2, r * 2);
      }
      ctx.restore();

      ctx.lineWidth = 2; ctx.lineCap = 'round';
      const near2 = 180 * 180;
      for (const g of sim.ghosts) {
        const k = sim.gIdx(g);
        const end = Math.min(k + 70, sim.step);
        ctx.strokeStyle = hasted ? hexA(RUSH, 0.34) : hexA(gcol, 0.16);
        ctx.setLineDash([3, 7]);
        ctx.beginPath(); trace(ctx, hx, hy, k, k + Math.floor((end - k) / 5) * 5, 5);
        ctx.stroke();
        const dx = hx[k] - sim.x, dy = hy[k] - sim.y;
        if (sim.alive && !opts.dark && dx * dx + dy * dy < near2 && end > k + 5) {
          ctx.strokeStyle = hexA(hasted ? RUSH : gcol, 0.5);
          const e = Math.min(k + 40, end);
          ctx.beginPath(); trace(ctx, hx, hy, k, k + Math.floor((e - k) / 5) * 5, 5);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);

      const pastShip = this.sprite(opts.ship, gcol, 0.62);
      ctx.globalCompositeOperation = 'lighter';
      for (const g of sim.ghosts) {
        const k = sim.gIdx(g);
        const age = sim.gAge(g);
        const live = age >= C.GRACE;
        const alpha = live ? 1 : 0.25 + 0.25 * Math.sin(age * 0.4);
        const start = Math.max(g.base, k - tail);
        ctx.strokeStyle = hexA(gcol, 0.55 * alpha);
        ctx.lineWidth = C.GR * 2; ctx.lineJoin = 'round';
        ctx.beginPath(); trace(ctx, hx, hy, start, k, 2);
        ctx.stroke();
        this.drawGlow(glowCol, hx[k], hy[k], 26 * alpha + 4);
        if (!pastShip) {
          ctx.fillStyle = hexA('#ffffff', 0.85 * alpha);
          ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR, 0, Math.PI * 2); ctx.fill();
        }
        if (prey && live) { ctx.strokeStyle = HUNT; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR + 7 + Math.sin(t * 10) * 2, 0, Math.PI * 2); ctx.stroke(); }
        if (g.near) { ctx.strokeStyle = hexA('#ffffff', 0.5); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR + 6, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.globalCompositeOperation = 'source-over';
      if (pastShip) {
        for (const g of sim.ghosts) {
          const k = sim.gIdx(g), age = sim.gAge(g);
          ctx.globalAlpha = age >= C.GRACE ? 1 : 0.45 + 0.25 * Math.sin(age * 0.4);
          this.stamp(pastShip, hx[k], hy[k], this.heading(hx, hy, k, sim.step), 18);
        }
        ctx.globalAlpha = 1;
      }
      if (ice && sim.ghosts.length) {
        const r = C.GR + 6, sx = r * 0.5, sy = r * 0.866;
        ctx.strokeStyle = hexA(ICE, 0.8); ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const g of sim.ghosts) {
          const k = sim.gIdx(g), x = hx[k], y = hy[k];
          ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
          ctx.moveTo(x - sx, y - sy); ctx.lineTo(x + sx, y + sy);
          ctx.moveTo(x + sx, y - sy); ctx.lineTo(x - sx, y + sy);
        }
        ctx.stroke();
      }

      if (opts.friend) this.drawFriend(sim, opts.friend, sim.hauntNear);
      if (opts.pack) for (let i = 0; i < opts.pack.length; i++) this.drawFriend(sim, opts.pack[i], sim.pack[i] && sim.pack[i].near);
      if (opts.best) this.drawBest(sim, opts.best);
      if (opts.dark || (sim.blacked && sim.alive)) this.drawDark(sim, glowCol, opts.dark ? 1 : Math.min(1, (C.BLACKOUT_TIME * C.HZ - sim.blackUntil + sim.step) / 24, (sim.blackUntil - sim.step) / 40));
      if (sim.wraps && sim.alive) this.drawExits(sim);
      if (sim.voltOn || sim.warping) this.drawWalls(sim);
      if (sim.trap && sim.alive) this.drawTrap(sim, sim.trap);
      if (sim.alive) for (const sh of sim.shards) this.drawShard(sim, sh);
      if (sim.gate && sim.alive) {
        const gt = sim.gate;
        if (gt.alt) {
          ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.5; ctx.setLineDash([2, 9]);
          ctx.beginPath(); ctx.moveTo(gt.x, gt.y); ctx.lineTo(gt.alt.x, gt.alt.y); ctx.stroke();
          ctx.setLineDash([]);
          this.drawGate(sim, gt, gt.alt.x, gt.alt.y, gt.alt.perk);
        }
        this.drawGate(sim, gt, gt.x, gt.y, gt.perk);
      }

      const gem = sim.gem;
      if (gem && sim.alive) {
        const frac = 1 - (sim.step - gem.born) / gem.fuse;
        if (gem.alt) {
          ctx.strokeStyle = hexA(GEM_COL.gem, 0.22); ctx.lineWidth = 1.5; ctx.setLineDash([2, 9]);
          ctx.beginPath(); ctx.moveTo(gem.x, gem.y); ctx.lineTo(gem.alt.x, gem.alt.y); ctx.stroke();
          ctx.setLineDash([]);
          this.drawGem(gem, gem.alt.x, gem.alt.y, frac);
        }
        this.drawGem(gem, gem.x, gem.y, frac);
      }

      if (!opts.hidePlayer) {
        const phasing = sim.phasing;
        const n = skin.trail === 'long' ? 180 : 60, start = Math.max(0, sim.step - n);
        const heat = this.heat = (this.heat || 0) + ((sim.mult - 1) / 9 - (this.heat || 0)) * 0.08, wide = C.PR * 1.7 * (1 + 0.35 * heat), glow = phasing ? 0.35 : 0.7 + 0.3 * heat;
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        for (let j = start + 1; j <= sim.step; j++) {
          if (jumped(hx, hy, j - 1, j)) continue;
          const f = (j - start) / n;
          ctx.strokeStyle = this.skinColor(skin, j * 4);
          ctx.globalAlpha = f * glow;
          ctx.lineWidth = wide * f;
          ctx.beginPath(); ctx.moveTo(hx[j - 1], hy[j - 1]); ctx.lineTo(hx[j], hy[j]); ctx.stroke();
          if (skin.trail === 'spark' && j % 6 === 0 && Math.random() < 0.3) this.burst(hx[j], hy[j], this.skinSolid(skin), 1, 30, 0.4, 2);
          if (skin.trail === 'star' && j % 9 === 0 && Math.random() < 0.3) this.particles.push({ x: hx[j] + (Math.random() - 0.5) * 12, y: hy[j] + (Math.random() - 0.5) * 12, vx: 0, vy: 0, life: 0.7, max: 0.7, color: '#ffffff', size: 1.5 + Math.random() * 2.5 });
          if (skin.trail === 'snow' && j % 5 === 0 && Math.random() < 0.25) this.particles.push({ x: hx[j], y: hy[j], vx: (Math.random() - 0.5) * 20, vy: 25 + Math.random() * 25, life: 0.9, max: 0.9, color: '#ffffff', size: 2.5 });
        }
        ctx.globalAlpha = 1;
        if (sim.alive) {
          const col = this.skinColor(skin, 0);
          const glowCol = this.skinSolid(skin);
          this.drawGlow(glowCol, sim.x, sim.y, 34);
          ctx.globalCompositeOperation = 'source-over';
          const blink = phasing && Math.floor(t * 16) % 2;
          const ship = this.sprite(opts.ship, blink ? '#ffffff' : skin.color, 0.3);
          if (ship) this.stamp(ship, sim.x, sim.y, sim.angle, 25);
          else {
            ctx.fillStyle = phasing && !blink ? col : '#ffffff';
            ctx.beginPath(); ctx.arc(sim.x, sim.y, C.PR, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
          }
          if (phasing) { ctx.strokeStyle = hexA('#5cffb0', 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sim.x, sim.y, C.PR + 8 + Math.sin(t * 12) * 2, 0, Math.PI * 2); ctx.stroke(); }
          if (sim.warping) this.drawPortal(sim);
          this.drawTimers(sim, phasing);
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (this.callout && sim.alive) this.drawCallout(sim, this.callout);
      if (opts.kill && !sim.alive) this.drawKill(sim, opts.kill);
    },

    drawGem(gem, x, y, frac) {
      const ctx = this.ctx, t = this.t, col = GEM_COL[gem.type];
      const urgent = frac < 0.3;
      const bob = Math.sin(t * 5) * 2;
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(col, x, y + bob, 40 + (urgent ? Math.sin(t * 20) * 8 : 0));
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(x, y + bob); ctx.rotate(t * 1.6);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(0, -C.GEM_R * 0.9); ctx.lineTo(C.GEM_R * 0.65, 0); ctx.lineTo(0, C.GEM_R * 0.9); ctx.lineTo(-C.GEM_R * 0.65, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      if (gem.type === 'stasis' || gem.type === 'warp' || gem.type === 'hunt') gemMark(ctx, gem.type, x, y + bob);
      else if (gem.type === 'spare') {
        gemMark(ctx, 'spare', x, y + bob);
        ctx.strokeStyle = hexA('#ffffff', 0.35 + 0.3 * Math.sin(t * 6)); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, y + bob, C.GEM_R + 3 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
      } else if (gem.type !== 'gem') {
        this.glyph(gem.type === 'rewind' ? 'rewind' : 'ghost', x, y + bob, 13, '#0b0818');
      }
      ctx.strokeStyle = urgent ? (Math.floor(t * 10) % 2 ? this.ghostCol : '#fff') : hexA(col, 0.8);
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y + bob, C.GEM_R + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
      if (frac > 0.5) {
        ctx.strokeStyle = hexA('#ffffff', 0.25); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y + bob, C.GEM_R + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (frac - 0.5) * 2); ctx.stroke();
      }
    },

    drawGate(sim, gt, x, y, perk) {
      const ctx = this.ctx, t = this.t, R = C.GATE_R;
      const age = (sim.step - gt.born) / C.HZ, left = (gt.born + gt.life - sim.step) / gt.life;
      const grow = 0.5 + 0.5 * easeOut(Math.min(1, age / 0.35));
      ctx.globalAlpha = left * gt.life < 1.5 * C.HZ ? 0.4 + 0.6 * Math.abs(Math.cos(t * 8)) : 1;
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow('#ffffff', x, y, 46 * grow);
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(x, y);
      ctx.lineCap = 'round';
      ctx.rotate(t * 1.1);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([9, 6]);
      ctx.beginPath(); ctx.arc(0, 0, R * grow, 0, Math.PI * 2); ctx.stroke();
      ctx.rotate(-t * 2.4);
      ctx.strokeStyle = hexA(chapterCol(sim.chapter + 1), 0.9); ctx.lineWidth = 2; ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.arc(0, 0, (R - 7) * grow, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.strokeStyle = hexA('#ffffff', 0.55); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, R + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      const p = PERK[perk];
      if (p) {
        this.glyph(p.icon, x, y, 32, '#ffffff');
        const up = y > C.H - 80;
        this.drawLabel(p.name, '#ffffff', 900, 18, Math.max(72, Math.min(C.W - 72, x)), up ? y - R - 20 : y + R + 23);
      } else this.drawLabel('CH ' + (sim.chapter + 1), '#ffffff', 900, 10, x, y);
      ctx.globalAlpha = 1;
    },

    glyph(id, x, y, size, color) {
      const ctx = this.ctx, k = size / 512;
      GLYPH[id] = GLYPH[id] || new Path2D(ICONS[id]);
      ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k);
      ctx.fillStyle = color; ctx.fill(GLYPH[id]);
      ctx.restore();
    },

    drawShard(sim, sh) {
      const ctx = this.ctx, t = this.t;
      const age = (sim.step - sh.born) / C.HZ, left = (sh.born + sh.life - sim.step) / C.HZ;
      const grow = easeOut(Math.min(1, age / 0.25));
      ctx.globalAlpha = left < 0.8 ? 0.35 + 0.65 * Math.abs(Math.cos(t * 10)) : 1;
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(SHARD, sh.x, sh.y, 24 * grow + 2);
      ctx.globalCompositeOperation = 'source-over';
      ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(-t * 2.2);
      const r = C.SHARD_R * grow;
      ctx.fillStyle = SHARD;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.6, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.6, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    },

    darkSprite(px) {
      if (this.darkCv && this.darkCv.width === px) return this.darkCv;
      const c = document.createElement('canvas'); c.width = c.height = px;
      const g = c.getContext('2d'), h = px / 2, grad = g.createRadialGradient(h, h, px * 0.15, h, h, h);
      grad.addColorStop(0, 'rgba(5,4,11,0)'); grad.addColorStop(1, DARK);
      g.fillStyle = grad; g.fillRect(0, 0, px, px);
      return (this.darkCv = c);
    },

    drawDark(sim, glowCol, level) {
      const ctx = this.ctx, hx = sim.hx, hy = sim.hy, m = ctx.getTransform(), R = 200;
      const px = Math.max(16, Math.round(2 * R * m.a)), side = px / m.a;
      const x0 = (Math.round((sim.x - R) * m.a + m.e) - m.e) / m.a, y0 = (Math.round((sim.y - R) * m.d + m.f) - m.f) / m.d;
      const x1 = x0 + side, y1 = y0 + side;
      const cx0 = Math.max(0, x0), cx1 = Math.min(C.W, x1), cy0 = Math.max(0, y0), cy1 = Math.min(C.H, y1);
      ctx.globalAlpha = Math.max(0, level);
      ctx.fillStyle = DARK;
      if (cy0 > 0) ctx.fillRect(0, 0, C.W, cy0);
      if (cy1 < C.H) ctx.fillRect(0, cy1, C.W, C.H - cy1);
      if (cx0 > 0) ctx.fillRect(0, cy0, cx0, cy1 - cy0);
      if (cx1 < C.W) ctx.fillRect(cx1, cy0, C.W - cx1, cy1 - cy0);
      const sp = this.darkSprite(px);
      ctx.drawImage(sp, (cx0 - x0) * m.a, (cy0 - y0) * m.a, (cx1 - cx0) * m.a, (cy1 - cy0) * m.a, cx0, cy0, cx1 - cx0, cy1 - cy0);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(150,130,255,0.3)'; ctx.lineWidth = 2;
      roundRect(ctx, 0, 0, C.W, C.H, 18); ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      for (const gh of sim.ghosts) {
        const k = sim.gIdx(gh);
        this.drawGlow(glowCol, hx[k], hy[k], 16);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (const gh of sim.ghosts) {
        const k = sim.gIdx(gh);
        ctx.beginPath(); ctx.arc(hx[k], hy[k], 3, 0, Math.PI * 2); ctx.fill();
      }
    },

    drawKill(sim, kill) {
      const ctx = this.ctx, hx = sim.hx, hy = sim.hy, k = kill.k;
      const a = Math.min(1, kill.age / 0.25);
      ctx.globalAlpha = 0.45 * a;
      ctx.fillStyle = '#05040b';
      roundRect(ctx, 0, 0, C.W, C.H, 18); ctx.fill();
      ctx.globalAlpha = a;
      if (kill.wall) {
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = hexA(VOLT, 0.9); ctx.lineWidth = 4;
        roundRect(ctx, 2, 2, C.W - 4, C.H - 4, 17); ctx.stroke();
        const start = Math.max(0, sim.step - 60);
        ctx.strokeStyle = hexA('#ffffff', 0.5); ctx.lineWidth = 3;
        ctx.beginPath(); trace(ctx, hx, hy, start, sim.step, 2); ctx.stroke();
        ctx.globalCompositeOperation = 'lighter';
        this.drawGlow(VOLT, kill.x, kill.y, 60);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(kill.x, kill.y, C.PR + 6 + Math.sin(this.t * 10) * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      const start = Math.max(kill.base, k - 90);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = hexA(this.ghostCol, 0.9); ctx.lineWidth = 4;
      ctx.beginPath(); trace(ctx, hx, hy, start, k, 2);
      ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      this.drawGlow(this.ghostCol, hx[k], hy[k], 30);
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR + 6 + Math.sin(this.t * 10) * 2, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    },

    drawKillLabel(sim, kill) {
      const ctx = this.ctx, k = kill.k, hx = kill.wall ? kill.x : sim.hx[k], hy = kill.wall ? kill.y : sim.hy[k];
      const x = Math.max(80, Math.min(C.W - 80, hx)), y = hy < 90 ? hy + 46 : hy - 62;
      ctx.globalAlpha = Math.min(1, kill.age / 0.25);
      ctx.fillStyle = 'rgba(5,4,11,0.78)';
      roundRect(ctx, x - 70, y - 12, 140, 38, 10); ctx.fill();
      this.drawLabel(kill.title, kill.wall ? VOLT : this.ghostCol, 900, 13, x, y);
      this.drawLabel(kill.text, '#f2efff', 700, 12, x, y + 16);
      ctx.globalAlpha = 1;
    },

    drawTimers(sim, phasing) {
      const ctx = this.ctx;
      let ring = 0;
      const arc = (col, f) => {
        const r = C.PR + 15 + ring * 5;
        ring++;
        ctx.strokeStyle = hexA(col, 0.22); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(sim.x, sim.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = col;
        ctx.beginPath(); ctx.arc(sim.x, sim.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, f))); ctx.stroke();
      };
      ctx.lineCap = 'round';
      if (phasing && sim.phaseLen) arc('#5cffb0', (sim.phaseUntil - sim.step) / sim.phaseLen);
      if (sim.frozen) arc(ICE, (sim.stasisUntil - sim.step) / (sim.stasisLen || C.STASIS_TIME * C.HZ));
      if (sim.hasted && sim.hasteUntil < FOREVER) arc(RUSH, (sim.hasteUntil - sim.step) / (C.HASTE_TIME * C.HZ));
      if (sim.warping && sim.warpUntil < FOREVER) arc(WARP, (sim.warpUntil - sim.step) / (sim.warpLen || C.WARP_TIME * C.HZ));
      if (sim.hunting && sim.huntUntil < FOREVER) arc(HUNT, (sim.huntUntil - sim.step) / sim.huntLen);
      if (sim.blacked) arc(TRAP_COL.blackout, (sim.blackUntil - sim.step) / (C.BLACKOUT_TIME * C.HZ));
      if (sim.voltOn && sim.voltUntil < FOREVER) arc(VOLT, (sim.voltUntil - sim.step) / ((C.VOLT_ARM + C.VOLT_TIME) * C.HZ));
    },

    drawWalls(sim) {
      const ctx = this.ctx, t = this.t, W = C.W, H = C.H;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (sim.warping) {
        const left = (sim.warpUntil - sim.step) / C.HZ;
        const a = left < 1 ? 0.35 + 0.65 * Math.abs(Math.cos(t * 9)) : 1;
        if (sim.voltOn) {
          ctx.strokeStyle = hexA(VOLT, 0.35 * a); ctx.lineWidth = 2;
          roundRect(ctx, 7, 7, W - 14, H - 14, 13); ctx.stroke();
        }
        ctx.globalAlpha = a;
        ctx.strokeStyle = hexA(WARP, 0.16); ctx.lineWidth = 12;
        roundRect(ctx, 0, 0, W, H, 18); ctx.stroke();
        ctx.strokeStyle = WARP; ctx.lineWidth = 3.5; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -t * 60;
        roundRect(ctx, 0, 0, W, H, 18); ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
        ctx.globalAlpha = 1;
        return;
      }
      if (!sim.alive) return;
      const left = (sim.voltUntil - sim.step) / C.HZ;
      if (!sim.wallsLive) {
        const on = Math.floor(t * 14) % 2 === 0;
        ctx.strokeStyle = hexA(VOLT, on ? 0.9 : 0.25); ctx.lineWidth = on ? 4 : 2;
        roundRect(ctx, 0, 0, W, H, 18); ctx.stroke();
        return;
      }
      const a = left < 0.8 ? 0.4 + 0.6 * Math.abs(Math.cos(t * 10)) : 1;
      const band = 46;
      ctx.globalAlpha = a;
      for (const [x0, y0, x1, y1] of [[0, 0, 0, band], [0, H, 0, H - band], [0, 0, band, 0], [W, 0, W - band, 0]]) {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, hexA(VOLT, 0.26)); g.addColorStop(1, hexA(VOLT, 0));
        ctx.fillStyle = g;
        if (x1 === x0) ctx.fillRect(0, Math.min(y0, y1), W, band); else ctx.fillRect(Math.min(x0, x1), 0, band, H);
      }
      ctx.globalCompositeOperation = 'lighter';
      const zig = (w, col) => {
        ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath();
        const seg = 15, j = () => (Math.random() - 0.5) * 6;
        ctx.moveTo(2, 2);
        for (let x = seg; x < W; x += seg) ctx.lineTo(x, 2 + Math.abs(j()));
        ctx.lineTo(W - 2, 2);
        for (let y = seg; y < H; y += seg) ctx.lineTo(W - 2 - Math.abs(j()), y);
        ctx.lineTo(W - 2, H - 2);
        for (let x = W - seg; x > 0; x -= seg) ctx.lineTo(x, H - 2 - Math.abs(j()));
        ctx.lineTo(2, H - 2);
        for (let y = H - seg; y > 0; y -= seg) ctx.lineTo(2 + Math.abs(j()), y);
        ctx.closePath(); ctx.stroke();
      };
      zig(9, hexA(VOLT, 0.22));
      zig(3, VOLT);
      zig(1.2, hexA('#ffffff', 0.7));
      const m = sim.edgeD(sim.x, sim.y);
      if (m < 110) {
        const px = sim.x === m ? 0 : C.W - sim.x === m ? C.W : sim.x, py = sim.y === m ? 0 : C.H - sim.y === m ? C.H : sim.y;
        this.drawGlow(VOLT, px, py, 40 + (110 - m) * 0.7);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    },

    drawPortal(sim) {
      const ctx = this.ctx, t = this.t, R = 60;
      const near = [];
      if (sim.x < R) near.push([C.W, sim.y, sim.x]);
      else if (sim.x > C.W - R) near.push([0, sim.y, C.W - sim.x]);
      if (sim.y < R) near.push([sim.x, C.H, sim.y]);
      else if (sim.y > C.H - R) near.push([sim.x, 0, C.H - sim.y]);
      for (const [x, y, d] of near) {
        const a = 1 - d / R;
        ctx.globalCompositeOperation = 'lighter';
        this.drawGlow(WARP, x, y, 22 + 16 * a);
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = hexA(WARP, 0.4 + 0.5 * a); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 10 + Math.sin(t * 10) * 2, 0, Math.PI * 2); ctx.stroke();
      }
    },

    drawExits(sim) {
      const ctx = this.ctx, hx = sim.hx, hy = sim.hy, t = this.t, look = 72;
      for (const g of sim.ghosts) {
        const k = sim.gIdx(g), end = Math.min(k + look, sim.step);
        for (let j = k + 1; j <= end; j++) {
          if (!jumped(hx, hy, j - 1, j)) continue;
          const a = 1 - (j - k) / look, x = hx[j], y = hy[j];
          ctx.globalCompositeOperation = 'lighter';
          this.drawGlow(this.ghostCol, x, y, 14 + 22 * a);
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = hexA(this.ghostCol, 0.35 + 0.6 * a); ctx.lineWidth = 2; ctx.setLineDash([3, 4]);
          ctx.beginPath(); ctx.arc(x, y, 12 + Math.sin(t * 12) * 2, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
      }
    },

    drawTrap(sim, tp) {
      const ctx = this.ctx, t = this.t, col = TRAP_COL[tp.type];
      const age = (sim.step - tp.born) / C.HZ, left = (tp.born + tp.life - sim.step) / C.HZ;
      const grow = 0.4 + 0.6 * easeOut(Math.min(1, age / 0.3));
      ctx.globalAlpha = left < 1.2 ? 0.35 + 0.65 * Math.abs(Math.cos(t * 9)) : 1;
      ctx.save(); ctx.translate(tp.x, tp.y);
      const beat = 0.5 + 0.5 * Math.sin(t * 7);
      ctx.rotate(t * 0.6);
      ctx.fillStyle = hexA(DANGER, tp.near ? 0.26 : 0.1 + beat * 0.08);
      ctx.beginPath(); ctx.arc(0, 0, C.SKIM_D * grow, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = hexA(DANGER, tp.near ? 1 : 0.5 + beat * 0.25); ctx.lineWidth = tp.near ? 2.5 : 2;
      ctx.setLineDash([9, 5.92]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(-t * 1.3);
      const ro = C.TRAP_R * 1.55 * grow, ri = C.TRAP_R * 0.8 * grow;
      ctx.fillStyle = col;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8, r = i % 2 ? ri : ro;
        if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); else ctx.moveTo(r, 0);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#12060d';
      ctx.beginPath(); ctx.arc(0, 0, C.TRAP_R * 0.72 * grow, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      trapMark(ctx, tp.type, tp.x, tp.y);
      ctx.globalAlpha = 1;
    },

    drawCallout(sim, c) {
      const at = c.at;
      if (at !== sim.trap && at !== sim.gem && at !== sim.gate && !(sim.gate && at === sim.gate.alt) && !(sim.gem && at === sim.gem.alt) && !sim.shards.includes(at)) { this.callout = null; return; }
      const a = Math.min(1, c.life / 0.35, (c.max - c.life) / 0.2);
      const x = Math.max(72, Math.min(C.W - 72, at.x));
      const down = c.trap ? 56 : c.gate ? 86 : 42, up = c.trap ? 70 : c.gate ? 60 : 52;
      if (c.below === undefined) {
        const other = c.trap ? sim.gem : sim.trap;
        const room = (y) => {
          if (y < 20 || y > C.H - 36) return -1;
          let m = Math.hypot(sim.x - x, sim.y - y - 8);
          if (other) m = Math.min(m, Math.hypot(other.x - x, other.y - y - 8));
          return m;
        };
        c.below = room(at.y + down) > room(at.y - up);
      }
      const y1 = c.below ? at.y + down : at.y - up, y2 = y1 + 16;
      this.ctx.globalAlpha = Math.max(0, a);
      this.drawLabel(c.name, c.color, 900, 14, x, y1);
      this.drawLabel(c.text, '#f2efff', 700, 12, x, y2);
      this.ctx.globalAlpha = 1;
    },
    showCallout(item, at, trap) {
      this.callout = { at, trap, gate: item.kind === 'gate', name: trap ? `AVOID · ${item.name}` : item.name, text: item.text, color: trap ? DANGER : item.color, life: 2.6, max: 2.6 };
    },

    drawFriend(sim, f, near) {
      const tr = f.track, from = tr.from || 0, k = Math.max(sim.step, from);
      if (k > tr.end) return;
      const ctx = this.ctx, hx = tr.hx, hy = tr.hy;
      const live = sim.step >= Math.max(from, C.GRACE);
      const alpha = live ? 1 : 0.3 + 0.25 * Math.sin(sim.step * 0.4);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const end = Math.min(Math.max(k + 70, C.GRACE + 60), tr.end);
      if (end > k) {
        ctx.strokeStyle = hexA(FRIEND, 0.22); ctx.lineWidth = 2;
        ctx.setLineDash([3, 7]);
        ctx.beginPath(); trace(ctx, hx, hy, k, k + Math.floor((end - k) / 5) * 5, 5);
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.globalCompositeOperation = 'lighter';
      const start = Math.max(from, k - C.TAIL);
      ctx.strokeStyle = hexA(FRIEND, 0.6 * alpha); ctx.lineWidth = C.GR * 2;
      ctx.beginPath(); trace(ctx, hx, hy, start, k, 2); ctx.stroke();
      this.drawGlow(FRIEND, hx[k], hy[k], 28 * alpha + 4);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = hexA('#ffffff', 0.9 * alpha);
      ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR, 0, Math.PI * 2); ctx.fill();
      const wait = from - sim.step;
      if (wait > LAUNCH) return;
      if (wait > 0) {
        ctx.strokeStyle = hexA(FRIEND, 0.75); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(hx[k], hy[k], 17, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * wait) / LAUNCH); ctx.stroke();
      }
      if (near) { ctx.strokeStyle = hexA('#ffffff', 0.5); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR + 6, 0, Math.PI * 2); ctx.stroke(); }
      this.drawLabel(f.label, FRIEND, 900, 12, hx[k], hy[k] - 20);
    },

    drawBest(sim, tr) {
      const k = sim.step;
      if (k > tr.end) return;
      const ctx = this.ctx, x = tr.hx[k], y = tr.hy[k];
      ctx.lineCap = 'round';
      const start = Math.max(0, k - 24);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 3;
      ctx.beginPath(); trace(ctx, tr.hx, tr.hy, start, start + Math.floor((k - start) / 3) * 3, 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.arc(x, y, C.PR + 2, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      this.drawLabel('YOUR BEST', 'rgba(255,255,255,0.62)', 800, 11, x, y - 21);
    },

    drawFx() {
      const ctx = this.ctx;
      ctx.globalCompositeOperation = 'lighter';
      for (const p of this.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      for (const r of this.rings) {
        const f = 1 - r.life / r.max;
        ctx.globalAlpha = 1 - f; ctx.strokeStyle = r.color; ctx.lineWidth = r.width;
        ctx.beginPath(); ctx.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * easeOut(f), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const f of this.floaters) {
        const k = f.life / f.max;
        ctx.globalAlpha = Math.min(1, k * 2);
        const pop = 1 + Math.max(0, (k - 0.8) * 2.5);
        ctx.font = `900 ${Math.round(f.size * pop)}px ${FONT}`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,4,11,0.8)';
        ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    },
  };

  function compact(arr, keep) {
    let n = 0;
    for (let i = 0; i < arr.length; i++) if (keep(arr[i])) arr[n++] = arr[i];
    arr.length = n;
  }
  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function hexA(hex, a) {
    if (hex.startsWith('hsl')) return hex;
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }

  window.PS = Object.assign(window.PS || {}, { Render: R, gemMark, trapMark, FONT, GHOST, GEM_COL, TRAP_COL, FRIEND, SHARD, WARP, VOLT, HUNT, chapterCol });
})();
