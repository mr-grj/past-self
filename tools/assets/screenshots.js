const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { serve } = require('../../tests/browser/serve.js');
const steppedClock = require('./clock.js');
const REPO = path.join(__dirname, '../..');
const OUT = path.join(REPO, 'dist/submission/poki');
const PORT = 18191;
const SHOTS = [
  { name: 'screenshot-1.png', viewport: { width: 960, height: 540 }, t: 23.2 },
  { name: 'screenshot-2.png', viewport: { width: 540, height: 810 }, t: 30.4 },
  { name: 'screenshot-3.png', viewport: { width: 960, height: 540 }, t: 35.2 },
];
const SEED = 1641;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve(REPO, PORT);
  const b = await chromium.launch();
  for (const s of SHOTS) {
    const ctx = await b.newContext({ viewport: s.viewport, deviceScaleFactor: 2 });
    await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
    await ctx.addInitScript(steppedClock);
    const p = await ctx.newPage();
    const ff = Math.floor(s.t) - 2;
    await p.goto(`http://127.0.0.1:${PORT}/?bot=1&rules=1&seed=${SEED}&ff=${ff}`);
    for (let i = 0; i < 200 && !(await p.evaluate(() => !!window.__advance && !document.getElementById('hud').classList.contains('hidden'))); i++) await p.waitForTimeout(20);
    for (let i = 0; i < Math.round((s.t - ff) * 60); i++) await p.evaluate(() => window.__advance(1000 / 60));
    await p.screenshot({ path: path.join(OUT, s.name) });
    console.log(`poki/${s.name}  ${(fs.statSync(path.join(OUT, s.name)).size / 1024).toFixed(0)} KB  at ${await p.evaluate(() => document.getElementById('hud-time').textContent)}`);
    await ctx.close();
  }
  await b.close(); srv.close();
})();
