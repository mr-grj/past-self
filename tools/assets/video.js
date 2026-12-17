const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { serve } = require('../../tests/browser/serve.js');
const steppedClock = require('./clock.js');
const REPO = path.join(__dirname, '../..');
const OUT = path.join(REPO, 'dist/submission/crazygames');
const PORT = 18192;
const FPS = 60, COVER_FRAMES = 30;
const SEED = +(process.env.SEED || 9984);
const CUTS = JSON.parse(process.env.CUTS || '[[0,3.5],[16,5],[27,7],[46.73,3.1]]');
const KINDS = {
  landscape: { viewport: { width: 960, height: 1026 }, clip: { width: 960, height: 540 }, cover: '.video/landscape.png', file: 'preview-landscape-1920x1080.mp4' },
  portrait: { viewport: { width: 540, height: 810 }, cover: '.video/portrait.png', file: 'preview-portrait-1080x1620.mp4' },
};
const only = process.argv[2];

function tap() {
  document.addEventListener('DOMContentLoaded', () => {
    const st = document.createElement('style');
    st.textContent = '#btn-pause{visibility:hidden}';
    document.head.appendChild(st);
    const R = window.PS.Render, draw = R.draw;
    R.draw = function (sim, ...rest) { if (sim) window.__sim = sim; return draw.call(this, sim, ...rest); };
  });
}

async function segment(ctx, from, secs, spec, write) {
  const p = await ctx.newPage();
  const ff = Math.max(0, from - 1);
  await p.goto(`http://127.0.0.1:${PORT}/?bot=1&rules=1&seed=${SEED}${ff ? `&ff=${ff}` : ''}`);
  for (let i = 0; i < 200 && !(await p.evaluate(() => !!window.__advance && !document.getElementById('hud').classList.contains('hidden'))); i++) await p.waitForTimeout(20);
  if (from > 0) for (let i = 0; i < 60; i++) await p.evaluate(() => window.__advance(1000 / 60));
  const frames = Math.round(secs * FPS);
  let camY = null;
  for (let i = 0; i < frames; i++) {
    if (i) await p.evaluate(() => window.__advance(1000 / 60));
    if (!spec.clip) { await write(await p.screenshot({ type: 'png' })); continue; }
    const pts = await p.evaluate(() => {
      const s = window.__sim, R = window.PS.Render, Y = (v) => R.oy + v * R.scale;
      if (!s) return { py: Y(450), all: [Y(450)] };
      const all = [Y(s.y)];
      if (s.gem && s.alive) all.push(Y(s.gem.y - 30), Y(s.gem.y + 30));
      if (s.time < 4) all.push(Y(s.oy - 60), Y(s.oy + 40));
      return { py: Y(s.y), all };
    });
    const hud = 56, m = 70, H = spec.clip.height, max = spec.viewport.height - H;
    const lo = Math.min(...pts.all), hi = Math.max(...pts.all);
    let target = (lo + hi) / 2 - (hud + (H - hud) / 2);
    target = Math.max(pts.py - H + m, Math.min(pts.py - hud - m, target));
    target = Math.max(0, Math.min(max, target));
    camY = camY === null ? target : camY + (target - camY) * (1 - Math.exp(-1 / FPS / 0.45));
    const y = Math.round(camY * 2) / 2;
    await p.evaluate((y) => { document.getElementById('hud').style.transform = `translateY(${y}px)`; }, y);
    await write(await p.screenshot({ type: 'png', clip: { x: 0, y, width: spec.clip.width, height: spec.clip.height } }));
  }
  const t = await p.evaluate(() => document.getElementById('hud-time').textContent);
  await p.close();
  return t;
}

async function record(b, kind) {
  const spec = KINDS[kind];
  const cover = path.join(REPO, 'dist/submission', spec.cover);
  if (!fs.existsSync(cover)) throw new Error(`missing ${cover}: run node tools/assets/covers.js first`);
  const ctx = await b.newContext({ viewport: spec.viewport, deviceScaleFactor: 2 });
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(steppedClock);
  await ctx.addInitScript(tap);
  const dest = path.join(OUT, spec.file);
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-an', dest], { stdio: ['pipe', 'inherit', 'inherit'] });
  const write = (buf) => new Promise((r) => { if (!ff.stdin.write(buf)) ff.stdin.once('drain', r); else r(); });
  const coverBuf = fs.readFileSync(cover);
  for (let i = 0; i < COVER_FRAMES; i++) await write(coverBuf);
  const ends = [];
  for (const [from, secs] of CUTS) {
    ends.push(await segment(ctx, from, secs, spec, write));
    process.stdout.write(`  ${kind} cut ${from}s +${secs}s -> ${ends[ends.length - 1]}\n`);
  }
  ff.stdin.end();
  const code = await new Promise((r) => ff.on('close', r));
  if (code !== 0) throw new Error('ffmpeg failed');
  console.log(`crazygames/${spec.file}  ${(fs.statSync(dest).size / 1048576).toFixed(1)} MB`);
  await ctx.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(REPO, PORT);
  const b = await chromium.launch();
  for (const kind of Object.keys(KINDS)) if (!only || only === kind) await record(b, kind);
  await b.close(); srv.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
