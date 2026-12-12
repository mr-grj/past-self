const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const { serve } = require('../../tests/browser/serve.js');
const steppedClock = require('./clock.js');
const REPO = path.join(__dirname, '../..');
const OUT = path.join(REPO, 'dist/submission/crazygames');
const PORT = 18192;
const SEED = 1641, FF = 18, WARM = 60, SECS = 17.8, FPS = 60, COVER_FRAMES = 30;
const KINDS = {
  landscape: { viewport: { width: 960, height: 540 }, cover: '.video/landscape.png', file: 'preview-landscape-1920x1080.mp4' },
  portrait: { viewport: { width: 540, height: 810 }, cover: '.video/portrait.png', file: 'preview-portrait-1080x1620.mp4' },
};
async function record(b, kind) {
  const spec = KINDS[kind];
  const cover = path.join(REPO, 'dist/submission', spec.cover);
  if (!fs.existsSync(cover)) throw new Error(`missing ${cover}: run node tools/assets/covers.js first`);
  const ctx = await b.newContext({ viewport: spec.viewport, deviceScaleFactor: 2 });
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(steppedClock);
  await ctx.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#btn-pause{visibility:hidden}'; document.head.appendChild(st); }));
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${PORT}/?bot=1&seed=${SEED}&ff=${FF}`);
  for (let i = 0; i < 200 && !(await p.evaluate(() => !!window.__advance && !document.getElementById('hud').classList.contains('hidden'))); i++) await p.waitForTimeout(20);
  for (let i = 0; i < WARM; i++) await p.evaluate(() => window.__advance(1000 / 60));
  const dest = path.join(OUT, spec.file);
  const ff = spawn('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', '-an', dest], { stdio: ['pipe', 'inherit', 'inherit'] });
  const write = (buf) => new Promise((r) => { if (!ff.stdin.write(buf)) ff.stdin.once('drain', r); else r(); });
  const coverBuf = fs.readFileSync(cover);
  for (let i = 0; i < COVER_FRAMES; i++) await write(coverBuf);
  for (let i = 0; i < Math.round(SECS * FPS); i++) {
    await p.evaluate(() => window.__advance(1000 / 60));
    await write(await p.screenshot({ type: 'png' }));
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
  for (const kind of Object.keys(KINDS)) await record(b, kind);
  await b.close(); srv.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
