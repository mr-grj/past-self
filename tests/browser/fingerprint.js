const { chromium, firefox, webkit } = require('playwright');
const fs = require('fs'), path = require('path');
const repo = path.join(__dirname, '../..');
const BROWSERS = (process.env.BROWSERS || 'chromium,firefox,webkit').split(',');
const files = ['src/sim.js', 'src/replay.js', 'tests/fingerprint.js'].map((f) => fs.readFileSync(path.join(repo, f), 'utf8'));
(async () => {
  const node = (() => { delete require.cache; const PS = require(path.join(repo, 'src/sim.js')), R = require(path.join(repo, 'src/replay.js')), F = require(path.join(repo, 'tests/fingerprint.js')); const t = Date.now(); const fp = F.all(PS, R); return { fp, ms: Date.now() - t }; })();
  console.log('node    ', node.fp, node.ms + 'ms');
  const out = { node: node.fp };
  for (const [name, bt] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]].filter(([n]) => BROWSERS.includes(n))) {
    const b = await bt.launch(); const p = await b.newPage();
    await p.setContent('<!doctype html><html><body></body></html>');
    for (const c of files) await p.addScriptTag({ content: c });
    const r = await p.evaluate(() => { const t = performance.now(); const fp = PSFingerprint.all(PS, PS.Replay); return { fp, ms: Math.round(performance.now() - t) }; });
    console.log(name.padEnd(8), r.fp, r.ms + 'ms');
    out[name] = r.fp;
    await b.close();
  }
  const all = new Set(Object.values(out));
  const node0 = require(path.join(repo, 'tests/fingerprint.js')).EXPECTED_ALL;
  console.log(all.size === 1 && out.node === node0 ? 'ALL MATCH ' + [...all][0] : 'MISMATCH, expected ' + node0);
  if (all.size !== 1 || out.node !== node0) process.exit(1);
})();
