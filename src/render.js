/* PAST SELF — canvas renderer + juice (particles, shake, flashes, floaters). */
(function () {
  'use strict';
  const { C } = window.PS;
  const GHOST = '#ff3d6e';
  const GEM_COL = { gem: '#ffe45c', rewind: '#c77dff', phase: '#5cffb0' };

  const R = {
    canvas: null, ctx: null, dpr: 1, w: 0, h: 0,
    scale: 1, ox: 0, oy: 0,
    particles: [], floaters: [], rings: [],
    shake: 0, flash: 0, flashCol: '#fff', bg: null, glow: {},
    t: 0,

    init(canvas) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.resize();
    },

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth, h = window.innerHeight;
      this.dpr = dpr; this.w = w; this.h = h;
      this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
      const top = 56, pad = 10;
      this.scale = Math.min((w - pad * 2) / C.W, (h - top - pad) / C.H);
      this.ox = (w - C.W * this.scale) / 2;
      this.oy = top + (h - top - pad - C.H * this.scale) / 2;
      const root = document.documentElement.style;
      root.setProperty('--ax', this.ox + 'px');
      root.setProperty('--aw', C.W * this.scale + 'px');
      this.buildBg();
    },

    buildBg() {
      const c = document.createElement('canvas');
      c.width = this.canvas.width; c.height = this.canvas.height;
      const g = c.getContext('2d');
      g.scale(this.dpr, this.dpr);
      const grad = g.createRadialGradient(this.w / 2, this.h / 2, 0, this.w / 2, this.h / 2, Math.max(this.w, this.h) * 0.75);
      grad.addColorStop(0, '#120d26'); grad.addColorStop(1, '#05040b');
      g.fillStyle = grad; g.fillRect(0, 0, this.w, this.h);
      g.translate(this.ox, this.oy); g.scale(this.scale, this.scale);
      g.fillStyle = 'rgba(10,8,22,0.85)';
      roundRect(g, 0, 0, C.W, C.H, 18); g.fill();
      g.strokeStyle = 'rgba(140,120,255,0.07)'; g.lineWidth = 1;
      for (let x = 50; x < C.W; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, C.H); g.stroke(); }
      for (let y = 50; y < C.H; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(C.W, y); g.stroke(); }
      g.strokeStyle = 'rgba(150,130,255,0.35)'; g.lineWidth = 2;
      roundRect(g, 0, 0, C.W, C.H, 18); g.stroke();
      this.bg = c;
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
    drawGlow(color, x, y, r) {
      this.ctx.drawImage(this.glowSprite(color), x - r, y - r, r * 2, r * 2);
    },

    // ---------- juice ----------
    burst(x, y, color, n, speed, life, size) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
        this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.5 + Math.random() * 0.5), max: life, color, size: size * (0.5 + Math.random()) });
      }
    },
    ring(x, y, color, r0, r1, life, width) { this.rings.push({ x, y, color, r0, r1, life, max: life, width: width || 3 }); },
    float(x, y, text, color, size, life) { this.floaters.push({ x, y, text, color, size: size || 22, life: life || 0.9, max: life || 0.9 }); },
    kick(amount) { this.shake = Math.max(this.shake, amount); },
    flashScreen(col, a) { this.flashCol = col; this.flash = Math.max(this.flash, a); },

    tick(dt) {
      this.t += dt;
      for (const p of this.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt; }
      this.particles = this.particles.filter((p) => p.life > 0);
      if (this.particles.length > 600) this.particles.splice(0, this.particles.length - 600);
      for (const f of this.floaters) { f.y -= 40 * dt; f.life -= dt; }
      this.floaters = this.floaters.filter((f) => f.life > 0);
      for (const r of this.rings) r.life -= dt;
      this.rings = this.rings.filter((r) => r.life > 0);
      this.shake *= Math.pow(0.0015, dt);
      this.flash *= Math.pow(0.002, dt);
    },

    skinColor(skin, offset) {
      if (skin.color === 'rainbow') return `hsl(${(this.t * 120 + (offset || 0)) % 360},100%,65%)`;
      if (skin.color === 'candy') return Math.floor((offset || 0) / 28) % 2 ? '#ffffff' : '#ff2b4a';
      return skin.color;
    },
    /** A solid colour that represents a skin (glows, particles). */
    skinSolid(skin) { return skin.color === 'rainbow' ? '#ffffff' : skin.color === 'candy' ? '#ff2b4a' : skin.color; },

    // ---------- frame ----------
    draw(sim, skin, opts) {
      opts = opts || {};
      this.ghostCol = opts.ghost || GHOST;
      const ctx = this.ctx, s = this.scale;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.drawImage(this.bg, 0, 0, this.w, this.h);
      const sx = (Math.random() - 0.5) * this.shake, sy = (Math.random() - 0.5) * this.shake;
      ctx.translate(this.ox + sx, this.oy + sy);
      ctx.scale(s, s);
      if (sim) this.drawWorld(sim, skin, opts);
      this.drawFx();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (this.flash > 0.01) {
        ctx.globalAlpha = Math.min(this.flash, 1); ctx.fillStyle = this.flashCol;
        ctx.fillRect(0, 0, this.w, this.h); ctx.globalAlpha = 1;
      }
    },

    drawWorld(sim, skin, opts) {
      const ctx = this.ctx, hx = sim.hx, hy = sim.hy, t = this.t, GHOST = this.ghostCol;

      // origin portal
      const lastGhost = sim.ghosts.length ? sim.ghosts[sim.ghosts.length - 1].spawn : -1e9;
      const pulse = Math.max(0, 1 - (sim.step - lastGhost) / 60);
      ctx.save();
      ctx.translate(sim.ox, sim.oy); ctx.rotate(t * 0.8);
      ctx.strokeStyle = hexA(GHOST, 0.35 + pulse * 0.6); ctx.lineWidth = 2 + pulse * 3;
      ctx.setLineDash([6, 8]);
      ctx.beginPath(); ctx.arc(0, 0, 22 + pulse * 10, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // ghost future previews (where your past self is about to go)
      ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (const g of sim.ghosts) {
        const k = sim.step - g.spawn;
        const end = Math.min(k + 70, sim.step);
        ctx.strokeStyle = hexA(GHOST, 0.16);
        ctx.setLineDash([3, 7]);
        ctx.beginPath(); ctx.moveTo(hx[k], hy[k]);
        for (let j = k + 5; j <= end; j += 5) ctx.lineTo(hx[j], hy[j]);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // ghosts
      ctx.globalCompositeOperation = 'lighter';
      for (const g of sim.ghosts) {
        const k = sim.step - g.spawn;
        const age = k;
        const live = age >= C.GRACE;
        const alpha = live ? 1 : 0.25 + 0.25 * Math.sin(age * 0.4);
        const start = Math.max(0, k - C.TAIL);
        ctx.strokeStyle = hexA(GHOST, 0.55 * alpha);
        ctx.lineWidth = C.GR * 2; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(hx[start], hy[start]);
        for (let j = start + 2; j <= k; j += 2) ctx.lineTo(hx[j], hy[j]);
        ctx.lineTo(hx[k], hy[k]);
        ctx.stroke();
        this.drawGlow(GHOST, hx[k], hy[k], 26 * alpha + 4);
        ctx.fillStyle = hexA('#ffffff', 0.85 * alpha);
        ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR, 0, Math.PI * 2); ctx.fill();
        if (g.near) { ctx.strokeStyle = hexA('#ffffff', 0.5); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(hx[k], hy[k], C.GR + 6, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.globalCompositeOperation = 'source-over';

      // gem
      const gem = sim.gem;
      if (gem && sim.alive) {
        const col = GEM_COL[gem.type];
        const frac = 1 - (sim.step - gem.born) / gem.fuse;
        const urgent = frac < 0.3;
        const bob = Math.sin(t * 5) * 2;
        ctx.globalCompositeOperation = 'lighter';
        this.drawGlow(col, gem.x, gem.y + bob, 40 + (urgent ? Math.sin(t * 20) * 8 : 0));
        ctx.globalCompositeOperation = 'source-over';
        ctx.save(); ctx.translate(gem.x, gem.y + bob); ctx.rotate(t * 1.6);
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(0, -C.GEM_R * 0.9); ctx.lineTo(C.GEM_R * 0.65, 0); ctx.lineTo(0, C.GEM_R * 0.9); ctx.lineTo(-C.GEM_R * 0.65, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
        if (gem.type !== 'gem') {
          ctx.fillStyle = '#0b0818'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(gem.type === 'rewind' ? '⟲' : '◌', gem.x, gem.y + bob + 1);
        }
        // fuse ring — when it runs out, the gem becomes a ghost anyway
        ctx.strokeStyle = urgent ? (Math.floor(t * 10) % 2 ? GHOST : '#fff') : hexA(col, 0.8);
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(gem.x, gem.y + bob, C.GEM_R + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
        // "fast" window marker (first half = chain keeps going)
        if (frac > 0.5) {
          ctx.strokeStyle = hexA('#ffffff', 0.25); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(gem.x, gem.y + bob, C.GEM_R + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (frac - 0.5) * 2); ctx.stroke();
        }
      }

      // player trail
      if (!opts.hidePlayer) {
        const phasing = sim.phasing;
        const n = 60, start = Math.max(0, sim.step - n);
        ctx.lineCap = 'round';
        ctx.globalCompositeOperation = 'lighter';
        for (let j = start + 1; j <= sim.step; j++) {
          const f = (j - start) / n;
          ctx.strokeStyle = this.skinColor(skin, j * 4);
          ctx.globalAlpha = f * (phasing ? 0.35 : 0.7);
          ctx.lineWidth = C.PR * 1.7 * f;
          ctx.beginPath(); ctx.moveTo(hx[j - 1], hy[j - 1]); ctx.lineTo(hx[j], hy[j]); ctx.stroke();
          if (skin.trail === 'spark' && j % 6 === 0 && Math.random() < 0.3) this.burst(hx[j], hy[j], this.skinSolid(skin), 1, 30, 0.4, 2);
          if (skin.trail === 'snow' && j % 5 === 0 && Math.random() < 0.25) this.particles.push({ x: hx[j], y: hy[j], vx: (Math.random() - 0.5) * 20, vy: 25 + Math.random() * 25, life: 0.9, max: 0.9, color: '#ffffff', size: 2.5 });
        }
        ctx.globalAlpha = 1;
        if (sim.alive) {
          const col = this.skinColor(skin, 0);
          const glowCol = this.skinSolid(skin);
          this.drawGlow(glowCol, sim.x, sim.y, 34);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = phasing ? (Math.floor(t * 16) % 2 ? '#ffffff' : col) : '#ffffff';
          ctx.beginPath(); ctx.arc(sim.x, sim.y, C.PR, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
          if (phasing) { ctx.strokeStyle = hexA('#5cffb0', 0.6); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sim.x, sim.y, C.PR + 8 + Math.sin(t * 12) * 2, 0, Math.PI * 2); ctx.stroke(); }
        }
        ctx.globalCompositeOperation = 'source-over';
      }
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
        ctx.font = `900 ${Math.round(f.size * pop)}px system-ui, -apple-system, sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(5,4,11,0.8)';
        ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
    },
  };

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

  window.PS = Object.assign(window.PS || {}, { Render: R, GHOST, GEM_COL });
})();
