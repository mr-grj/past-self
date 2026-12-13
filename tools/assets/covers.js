const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { serve } = require('../../tests/browser/serve.js');
const REPO = path.join(__dirname, '../..');
const OUT = path.join(REPO, 'dist/submission');
const PORT = 18190;
const SCENE = process.env.SCENE === 'search' ? '' : '&seed=247592081&step=2670';
const JOBS = [
  ['landscape', '', 'crazygames/cover-landscape-1920x1080.png'],
  ['portrait', '', 'crazygames/cover-portrait-800x1200.png'],
  ['square', '', 'crazygames/cover-square-800x800.png'],
  ['thumb', '', 'poki/thumbnail-1024.png'],
  ['landscape', '', '.video/landscape.png'],
  ['portrait', '&w=1080', '.video/portrait.png'],
];
(async () => {
  const srv = await serve(REPO, PORT);
  const b = await chromium.launch();
  let pin = SCENE;
  for (const [kind, extra, file] of JOBS) {
    const p = await b.newPage({ viewport: { width: 2000, height: 1700 }, deviceScaleFactor: 1 });
    p.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
    await p.goto(`http://127.0.0.1:${PORT}/tools/press.html?kind=${kind}${extra}${pin}`);
    for (let i = 0; i < 1800 && !(await p.evaluate(() => window.__pressDone)); i++) await p.waitForTimeout(100);
    const info = await p.evaluate(() => window.__press);
    pin = `&seed=${info.seed}&step=${info.step}`;
    const data = await p.evaluate(() => document.getElementById('c').toDataURL('image/png'));
    const dest = path.join(OUT, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(data.split(',')[1], 'base64'));
    console.log(`${file}  ${(fs.statSync(dest).size / 1024).toFixed(0)} KB  ${JSON.stringify(info)}`);
    await p.close();
  }
  await b.close(); srv.close();
})();
