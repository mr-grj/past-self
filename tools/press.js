(function () {
  'use strict';
  const { Sim, C, Render } = window.PS;
  const q = new URLSearchParams(location.search);
  const KINDS = {
    landscape: { w: 1920, h: 1080, region: [0.47, 0.97, 0.1, 0.84], fit: [3.1, 5.4], title: { x: 0.075, y: 0.43, size: 250, align: 'left' } },
    portrait: { w: 800, h: 1200, region: [0.05, 0.95, 0.4, 0.86], fit: [2.1, 3.4], title: { x: 0.5, y: 0.215, size: 178, align: 'center' } },
    square: { w: 800, h: 800, region: [0.05, 0.95, 0.43, 0.87], fit: [1.55, 3], title: { x: 0.5, y: 0.215, size: 136, align: 'center' } },
    thumb: { w: 1024, h: 1024, region: [0.1, 0.9, 0.12, 0.88], fit: [3, 4.6], title: null },
  };
  const kind = KINDS[q.get('kind')] ? q.get('kind') : 'landscape';
  const K = Object.assign({}, KINDS[kind]);
  const r = q.get('w') ? +q.get('w') / K.w : 1;
  if (r !== 1) {
    K.w = Math.round(K.w * r); K.h = Math.round(K.h * r); K.fit = K.fit.map((v) => v * r);
    if (K.title) K.title = Object.assign({}, K.title, { size: K.title.size * r });
  }
  const CYAN = '#5cf2ff', RED = '#ff3d6e', GOLD = '#ffe45c';
  const E = 1.35, TRAIL = 110, NEAR = 110;
  const cv = document.getElementById('c'), g = cv.getContext('2d');
  cv.width = K.w; cv.height = K.h;
  cv.style.width = K.w + 'px'; cv.style.height = K.h + 'px';

  function scene(s) {
    const px = s.x, py = s.y;
    let hdx = px - s.hx[s.step - 10], hdy = py - s.hy[s.step - 10];
    const hl = Math.hypot(hdx, hdy) || 1; hdx /= hl; hdy /= hl;
    const near = [];
    let live = 0, clear = 1e9;
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      if (k < C.GRACE) continue;
      live++;
      let d = 1e9;
      for (let j = Math.max(0, k - TRAIL); j <= k; j += 2) d = Math.min(d, Math.hypot(s.hx[j] - px, s.hy[j] - py));
      clear = Math.min(clear, d);
      let td = 1e9;
      for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) if (k - t >= 0) td = Math.min(td, Math.hypot(s.hx[k - t] - px, s.hy[k - t] - py));
      const hd = Math.hypot(s.hx[k] - px, s.hy[k] - py);
      if (hd < NEAR) near.push({ k, d, td, hd, side: Math.sign(hdx * (s.hy[k] - py) - hdy * (s.hx[k] - px)), ahead: hdx * (s.hx[k] - px) + hdy * (s.hy[k] - py) });
    }
    return { hdx, hdy, near, live, clear };
  }
  function bbox(s, sc) {
    const xs = [s.x, s.gem.x], ys = [s.y, s.gem.y];
    for (const n of sc.near) { xs.push(s.hx[n.k]); ys.push(s.hy[n.k]); }
    const pad = 44;
    return { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
  }
  function rate(s) {
    const gem = s.gem;
    if (!gem || gem.type !== 'gem' || s.ghosts.length < 7 || s.phasing) return -1;
    if (s.x < 90 || s.x > 510 || s.y < 110 || s.y > 790) return -1;
    if ((s.step - gem.born) / gem.fuse > 0.4) return -1;
    const sc = scene(s);
    if (sc.clear < 28 || sc.near.length < 3) return -1;
    for (const n of sc.near) {
      for (let j = s.step - 100; j <= s.step; j += 2) if (Math.hypot(s.hx[j] - s.hx[n.k], s.hy[j] - s.hy[n.k]) < 26) return -1;
      for (const o of sc.near) if (o !== n && Math.hypot(s.hx[o.k] - s.hx[n.k], s.hy[o.k] - s.hy[n.k]) < 30) return -1;
    }
    const gx = gem.x - s.x, gy = gem.y - s.y, gd = Math.hypot(gx, gy);
    if (gd < 70 || gd > 170) return -1;
    const aim = (gx * sc.hdx + gy * sc.hdy) / gd;
    if (aim < 0.8) return -1;
    const b = bbox(s, sc), bw = b.x1 - b.x0, bh = b.y1 - b.y0;
    const sides = new Set(sc.near.filter((n) => n.ahead > -20).map((n) => n.side));
    const graze = sc.near.filter((n) => n.td < C.GRAZE_D + 6).length;
    return Math.min(sc.near.length, 5) * 12 + (sc.clear < 38 ? 30 : sc.clear < 46 ? 15 : 0) + (sides.size > 1 ? 20 : 0)
      + Math.min(graze, 2) * 8 + aim * 15 + Math.min(sc.live, 12) - Math.max(0, bw - 270) * 1 - Math.max(0, bh - 220) * 1;
  }
  function pick() {
    if (q.get('seed') && q.get('step')) return { seed: +q.get('seed'), step: +q.get('step') };
    const found = [];
    for (let i = 1; i <= 1200; i++) {
      const seed = (i * 2654435761) >>> 0, s = new Sim(seed);
      let pending = [], best = null;
      while (s.alive && s.time < 90) {
        s.update(s.botTurn());
        for (const e of s.events) {
          if (e.type === 'death') pending = [];
          if (e.type === 'gem') {
            for (const c of pending) if (c.gx === e.x && c.gy === e.y && (!best || c.r > best.r)) best = c;
            pending = pending.filter((c) => c.gx !== e.x || c.gy !== e.y);
          }
        }
        s.events.length = 0;
        if (s.step % 6) continue;
        const v = rate(s);
        if (v > 0) pending.push({ r: v, seed, step: s.step, gx: s.gem.x, gy: s.gem.y });
      }
      if (best) found.push(best);
    }
    found.sort((a, b) => b.r - a.r);
    return found[+(q.get('rank') || 0)];
  }
  function simAt(m) {
    const s = new Sim(m.seed);
    while (s.alive && s.step < m.step) { s.update(s.botTurn()); s.events.length = 0; }
    return s;
  }
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

  function background(view, focus) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0b0920'; g.fillRect(0, 0, K.w, K.h);
    const rg = g.createRadialGradient(focus[0], focus[1], 0, focus[0], focus[1], Math.max(K.w, K.h) * 0.85);
    rg.addColorStop(0, '#2c1f66'); rg.addColorStop(0.45, '#181040'); rg.addColorStop(1, '#0a081c');
    g.fillStyle = rg; g.fillRect(0, 0, K.w, K.h);
    const cg = g.createRadialGradient(focus[0], focus[1], 0, focus[0], focus[1], Math.min(K.w, K.h) * 0.42);
    cg.addColorStop(0, 'rgba(92,242,255,0.10)'); cg.addColorStop(1, 'rgba(92,242,255,0)');
    g.fillStyle = cg; g.fillRect(0, 0, K.w, K.h);
    g.setTransform(view.s, 0, 0, view.s, view.tx, view.ty);
    g.strokeStyle = 'rgba(160,140,255,0.11)'; g.lineWidth = 1.4 / view.s * Math.max(1, view.s / 2.4);
    const x0 = Math.floor(-view.tx / view.s / 50) * 50, x1 = (K.w - view.tx) / view.s;
    const y0 = Math.floor(-view.ty / view.s / 50) * 50, y1 = (K.h - view.ty) / view.s;
    for (let x = x0; x < x1; x += 50) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke(); }
    for (let y = y0; y < y1; y += 50) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
  }

  function trail(hx, hy, from, to, color, width, alpha) {
    if (to - from < 2) return;
    const grad = g.createLinearGradient(hx[from], hy[from], hx[to], hy[to]);
    grad.addColorStop(0, hexA(color, 0));
    grad.addColorStop(0.6, hexA(color, alpha * 0.55));
    grad.addColorStop(1, hexA(color, alpha));
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(hx[from], hy[from]);
    for (let j = from + 2; j <= to; j += 2) g.lineTo(hx[j], hy[j]);
    g.lineTo(hx[to], hy[to]);
    g.save();
    g.shadowColor = hexA(color, 0.9); g.shadowBlur = width * 1.6 * (g.getTransform().a || 1);
    g.strokeStyle = grad; g.lineWidth = width; g.stroke();
    g.restore();
  }
  function glow(color, x, y, rad) { g.drawImage(Render.glowSprite(color), x - rad, y - rad, rad * 2, rad * 2); }

  function world(s, view) {
    g.setTransform(view.s, 0, 0, view.s, view.tx, view.ty);
    const hx = s.hx, hy = s.hy;
    const ghosts = s.ghosts.map((gh) => {
      const k = s.step - gh.spawn, d = Math.hypot(hx[k] - s.x, hy[k] - s.y);
      let td = 1e9;
      for (let t = 0; t <= C.TAIL; t += C.TAIL_STRIDE) if (k - t >= 0) td = Math.min(td, Math.hypot(hx[k - t] - s.x, hy[k - t] - s.y));
      const p = [view.tx + hx[k] * view.s, view.ty + hy[k] * view.s];
      const hidden = view.title && p[0] > view.title[0] && p[0] < view.title[1] && p[1] > view.title[2] && p[1] < view.title[3];
      return { k, d, graze: k >= C.GRACE && td < C.GRAZE_D, a: hidden ? 0.22 : d < NEAR * 1.3 ? 1 : 0.62 };
    });
    g.setLineDash([3, 9]); g.lineWidth = 1.8; g.strokeStyle = hexA(RED, 0.2);
    g.beginPath(); g.moveTo(hx[0], hy[0]);
    for (let j = 4; j <= s.step; j += 4) g.lineTo(hx[j], hy[j]);
    g.stroke(); g.setLineDash([]);
    for (const o of ghosts) trail(hx, hy, Math.max(0, o.k - TRAIL), o.k, RED, C.GR * 1.9 * E, 0.85 * o.a);
    g.globalCompositeOperation = 'lighter';
    for (const o of ghosts) glow(RED, hx[o.k], hy[o.k], 34 * o.a);
    g.globalCompositeOperation = 'source-over';
    for (const o of ghosts) {
      g.fillStyle = hexA('#ffffff', 0.92 * o.a);
      g.beginPath(); g.arc(hx[o.k], hy[o.k], C.GR * E, 0, Math.PI * 2); g.fill();
      if (o.graze) {
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
        g.beginPath(); g.arc(hx[o.k], hy[o.k], C.GR * E + 7, 0, Math.PI * 2); g.stroke();
      }
    }
    const gem = s.gem, gr = C.GEM_R * 1.25;
    g.globalCompositeOperation = 'lighter';
    glow(GOLD, gem.x, gem.y, 58);
    g.globalCompositeOperation = 'source-over';
    g.save(); g.translate(gem.x, gem.y); g.rotate(0.35);
    g.fillStyle = GOLD;
    g.beginPath(); g.moveTo(0, -gr * 0.95); g.lineTo(gr * 0.68, 0); g.lineTo(0, gr * 0.95); g.lineTo(-gr * 0.68, 0); g.closePath(); g.fill();
    g.restore();
    const frac = 1 - (s.step - gem.born) / gem.fuse;
    g.strokeStyle = hexA(GOLD, 0.9); g.lineWidth = 3.5;
    g.beginPath(); g.arc(gem.x, gem.y, gr + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); g.stroke();
    trail(hx, hy, Math.max(0, s.step - 100), s.step, CYAN, C.PR * 1.7 * E, 1);
    g.globalCompositeOperation = 'lighter';
    glow(CYAN, s.x, s.y, 64);
    glow(CYAN, s.x, s.y, 30);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(s.x, s.y, C.PR * E, 0, Math.PI * 2); g.fill();
    g.strokeStyle = CYAN; g.lineWidth = 4; g.stroke();
  }

  function title(t) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const x = K.w * t.x, y = K.h * t.y, size = t.size;
    if (t.align === 'left') {
      const lg = g.createLinearGradient(0, 0, K.w * 0.55, 0);
      lg.addColorStop(0, 'rgba(8,6,22,0.62)'); lg.addColorStop(1, 'rgba(8,6,22,0)');
      g.fillStyle = lg; g.fillRect(0, 0, K.w * 0.55, K.h);
    } else {
      const lg = g.createLinearGradient(0, 0, 0, y + size * 1.4);
      lg.addColorStop(0, 'rgba(8,6,22,0.6)'); lg.addColorStop(1, 'rgba(8,6,22,0)');
      g.fillStyle = lg; g.fillRect(0, 0, K.w, y + size * 1.4);
    }
    g.textAlign = t.align; g.textBaseline = 'alphabetic';
    g.font = `italic 1000 ${size}px Nunito`;
    const line2 = y + size * 0.86;
    g.save();
    g.shadowColor = 'rgba(92,242,255,0.75)'; g.shadowBlur = size * 0.22;
    g.fillStyle = CYAN; g.fillText('PAST', x, y);
    g.restore();
    const echoes = [[0.16, 0.09], [0.11, 0.17], [0.06, 0.3]];
    echoes.forEach(([d, a]) => {
      g.fillStyle = hexA(RED, a);
      g.fillText('SELF', x + size * d * 1.15, line2 + size * d * 0.75);
    });
    g.save();
    g.shadowColor = 'rgba(255,61,110,0.8)'; g.shadowBlur = size * 0.2;
    g.fillStyle = RED; g.fillText('SELF', x, line2);
    g.restore();
  }

  function vignette() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const vg = g.createRadialGradient(K.w / 2, K.h / 2, Math.min(K.w, K.h) * 0.4, K.w / 2, K.h / 2, Math.max(K.w, K.h) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.38)');
    g.fillStyle = vg; g.fillRect(0, 0, K.w, K.h);
  }

  function frame(s) {
    const b = bbox(s, scene(s));
    const [rx0, rx1, ry0, ry1] = K.region;
    const rw = (rx1 - rx0) * K.w, rh = (ry1 - ry0) * K.h;
    const sc = Math.max(K.fit[0], Math.min(K.fit[1], rw / (b.x1 - b.x0), rh / (b.y1 - b.y0)));
    const cx = (b.x0 + b.x1) / 2 * 0.8 + s.x * 0.2, cy = (b.y0 + b.y1) / 2 * 0.8 + s.y * 0.2;
    const fx = (rx0 + rx1) / 2 * K.w, fy = (ry0 + ry1) / 2 * K.h;
    const t = K.title;
    const box = t && (t.align === 'left' ? [0, K.w * t.x + t.size * 2.9, K.h * t.y - t.size * 0.85, K.h * t.y + t.size * 1.5] : [K.w * t.x - t.size * 1.55, K.w * t.x + t.size * 1.55, 0, K.h * t.y + t.size * 1.1]);
    return { s: sc, tx: fx - cx * sc, ty: fy - cy * sc, title: box };
  }

  async function draw() {
    await document.fonts.load('italic 1000 100px Nunito');
    const m = pick();
    const s = simAt(m);
    const view = frame(s);
    background(view, [view.tx + s.x * view.s, view.ty + s.y * view.s]);
    world(s, view);
    vignette();
    if (K.title) title(K.title);
    const sc = scene(s);
    window.__press = { kind, seed: m.seed, step: m.step, ghosts: s.ghosts.length, near: sc.near.length, clear: +sc.clear.toFixed(1), scale: +view.s.toFixed(2), time: +s.time.toFixed(1) };
    const ui = document.getElementById('ui');
    ui.textContent = `${kind} ${K.w}x${K.h} · ${JSON.stringify(window.__press)} `;
    cv.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `past-self-${kind}.png`; a.textContent = 'download PNG';
      ui.appendChild(a);
      window.__pressDone = true;
    }, 'image/png');
  }
  draw();
})();
