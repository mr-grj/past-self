(function () {
  'use strict';
  const { Sim, C, Render } = window.PS;
  const q = new URLSearchParams(location.search);
  const KINDS = {
    landscape: { w: 1920, h: 1080, scale: 2.35, focus: [0.71, 0.5], title: { x: 0.075, y: 0.43, size: 250, align: 'left' } },
    portrait: { w: 800, h: 1200, scale: 1.75, focus: [0.5, 0.69], title: { x: 0.5, y: 0.2, size: 178, align: 'center' } },
    square: { w: 800, h: 800, scale: 1.45, focus: [0.52, 0.79], title: { x: 0.5, y: 0.215, size: 136, align: 'center' } },
    thumb: { w: 1024, h: 1024, scale: 2.4, focus: [0.5, 0.5], title: null },
  };
  const kind = KINDS[q.get('kind')] ? q.get('kind') : 'landscape';
  const K = Object.assign({}, KINDS[kind]);
  const r = q.get('w') ? +q.get('w') / K.w : 1;
  if (r !== 1) {
    K.w = Math.round(K.w * r); K.h = Math.round(K.h * r); K.scale *= r;
    if (K.title) K.title = Object.assign({}, K.title, { size: K.title.size * r });
  }
  const CYAN = '#5cf2ff', RED = '#ff3d6e', GOLD = '#ffe45c';
  const cv = document.getElementById('c'), g = cv.getContext('2d');
  cv.width = K.w; cv.height = K.h;
  cv.style.width = K.w + 'px'; cv.style.height = K.h + 'px';

  function rate(s) {
    if (!s.gem || s.ghosts.length < 7) return -1;
    let near = 0, close = 1e9;
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      if (k < C.GRACE) continue;
      const d = Math.hypot(s.hx[k] - s.x, s.hy[k] - s.y);
      close = Math.min(close, d);
      if (d < 230) near++;
    }
    const gem = Math.hypot(s.gem.x - s.x, s.gem.y - s.y);
    const edge = s.x < 110 || s.x > 490 || s.y < 140 || s.y > 760;
    return near * 10 + (close > 34 && close < 80 ? 18 : 0) + (gem > 90 && gem < 230 ? 8 : 0) - (edge ? 30 : 0);
  }
  function pick() {
    if (q.get('seed') && q.get('step')) return { seed: +q.get('seed'), step: +q.get('step') };
    let best = null;
    for (let i = 1; i <= 80; i++) {
      const seed = (i * 2654435761) >>> 0, s = new Sim(seed);
      while (s.alive && s.time < 75) {
        s.update(s.botTurn()); s.events.length = 0;
        if (s.step % 24) continue;
        const r = rate(s);
        if (r > 0 && (!best || r > best.r)) best = { r, seed, step: s.step };
      }
    }
    return best;
  }
  function simAt(m) {
    const s = new Sim(m.seed);
    while (s.alive && s.step < m.step) { s.update(s.botTurn()); s.events.length = 0; }
    return s;
  }
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

  function background(view) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#06050d'; g.fillRect(0, 0, K.w, K.h);
    const [fx, fy] = [K.w * K.focus[0], K.h * K.focus[1]];
    const rg = g.createRadialGradient(fx, fy, 0, fx, fy, Math.max(K.w, K.h) * 0.8);
    rg.addColorStop(0, '#1d1446'); rg.addColorStop(0.55, '#0d0a22'); rg.addColorStop(1, '#05040b');
    g.fillStyle = rg; g.fillRect(0, 0, K.w, K.h);
    g.setTransform(view.s, 0, 0, view.s, view.tx, view.ty);
    g.strokeStyle = 'rgba(150,130,255,0.075)'; g.lineWidth = 1.2 / view.s * r;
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
  function glow(color, x, y, r) { g.drawImage(Render.glowSprite(color), x - r, y - r, r * 2, r * 2); }

  function world(s, view) {
    g.setTransform(view.s, 0, 0, view.s, view.tx, view.ty);
    const hx = s.hx, hy = s.hy;
    g.setLineDash([3, 9]); g.lineWidth = 1.6; g.strokeStyle = hexA(RED, 0.16);
    g.beginPath(); g.moveTo(hx[0], hy[0]);
    for (let j = 4; j <= s.step; j += 4) g.lineTo(hx[j], hy[j]);
    g.stroke(); g.setLineDash([]);
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      trail(hx, hy, Math.max(0, k - 110), k, RED, C.GR * 1.9, 0.8);
    }
    g.globalCompositeOperation = 'lighter';
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      glow(RED, hx[k], hy[k], 30);
    }
    g.globalCompositeOperation = 'source-over';
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.beginPath(); g.arc(hx[k], hy[k], C.GR, 0, Math.PI * 2); g.fill();
    }
    const gem = s.gem;
    if (gem) {
      g.globalCompositeOperation = 'lighter';
      glow(GOLD, gem.x, gem.y, 46);
      g.globalCompositeOperation = 'source-over';
      g.save(); g.translate(gem.x, gem.y); g.rotate(0.35);
      g.fillStyle = GOLD;
      g.beginPath(); g.moveTo(0, -C.GEM_R * 0.95); g.lineTo(C.GEM_R * 0.68, 0); g.lineTo(0, C.GEM_R * 0.95); g.lineTo(-C.GEM_R * 0.68, 0); g.closePath(); g.fill();
      g.restore();
      g.strokeStyle = hexA(GOLD, 0.85); g.lineWidth = 3;
      g.beginPath(); g.arc(gem.x, gem.y, C.GEM_R + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.72); g.stroke();
    }
    trail(hx, hy, Math.max(0, s.step - 90), s.step, CYAN, C.PR * 1.7, 0.95);
    g.globalCompositeOperation = 'lighter';
    glow(CYAN, s.x, s.y, 44);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#ffffff';
    g.beginPath(); g.arc(s.x, s.y, C.PR, 0, Math.PI * 2); g.fill();
    g.strokeStyle = CYAN; g.lineWidth = 3; g.stroke();
  }

  function title(t) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const x = K.w * t.x, y = K.h * t.y, size = t.size;
    if (t.align === 'left') {
      const lg = g.createLinearGradient(0, 0, K.w * 0.55, 0);
      lg.addColorStop(0, 'rgba(5,4,11,0.72)'); lg.addColorStop(1, 'rgba(5,4,11,0)');
      g.fillStyle = lg; g.fillRect(0, 0, K.w * 0.55, K.h);
    } else {
      const lg = g.createLinearGradient(0, 0, 0, y + size * 1.4);
      lg.addColorStop(0, 'rgba(5,4,11,0.7)'); lg.addColorStop(1, 'rgba(5,4,11,0)');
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
    echoes.forEach(([d, a], i) => {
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
    const vg = g.createRadialGradient(K.w / 2, K.h / 2, Math.min(K.w, K.h) * 0.35, K.w / 2, K.h / 2, Math.max(K.w, K.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = vg; g.fillRect(0, 0, K.w, K.h);
  }

  async function draw() {
    await document.fonts.load('italic 1000 100px Nunito');
    const m = pick();
    const s = simAt(m);
    let cx = s.x, cy = s.y, n = 1;
    for (const gh of s.ghosts) {
      const k = s.step - gh.spawn;
      if (k >= C.GRACE && Math.hypot(s.hx[k] - s.x, s.hy[k] - s.y) < 230) { cx += s.hx[k] * 0.35; cy += s.hy[k] * 0.35; n += 0.35; }
    }
    cx /= n; cy /= n;
    const sc = K.scale;
    const view = { s: sc, tx: K.w * K.focus[0] - cx * sc, ty: K.h * K.focus[1] - cy * sc };
    background(view);
    world(s, view);
    vignette();
    if (K.title) title(K.title);
    window.__press = { kind, seed: m.seed, step: m.step, ghosts: s.ghosts.length, time: s.time };
    const ui = document.getElementById('ui');
    ui.textContent = `${kind} ${K.w}x${K.h} · seed ${m.seed} step ${m.step} (${s.time.toFixed(1)}s, ${s.ghosts.length} ghosts) `;
    cv.toBlob((b) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `past-self-${kind}.png`; a.textContent = 'download PNG';
      ui.appendChild(a);
      window.__pressDone = true;
    }, 'image/png');
  }
  draw();
})();
