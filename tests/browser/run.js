const { spawnSync } = require('child_process');
const path = require('path');
const browsers = process.argv.slice(2).length ? process.argv.slice(2) : ['chromium'];
const steps = [['fingerprint.js', { BROWSERS: browsers.join(',') }]];
for (const b of browsers) steps.push(['packages.js', { BROWSER: b }], ['ui.js', { BROWSER: b }]);
let failed = 0;
for (const [file, env] of steps) {
  console.log(`\n== ${file} ${Object.values(env).join(',')}`);
  const r = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit', env: Object.assign({}, process.env, env) });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\nBROWSER TESTS FAILED (${failed} suite runs)` : `\nBROWSER TESTS PASSED (${browsers.join(', ')})`);
process.exit(failed ? 1 : 0);
