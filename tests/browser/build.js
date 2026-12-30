const { chromium, firefox, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');
const { serve, unzip } = require('./serve.js');

const REPO = path.join(__dirname, '../..');
const WORK = path.join(REPO, 'dist/test-output/web');
const SHOTS = path.join(REPO, 'dist/test-output/shots-build');
const BROWSER = process.env.BROWSER || 'chromium';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const SHOOT = BROWSER === 'chromium';
const PORT = 18101;
const url = (q) => `http://127.0.0.1:${PORT}/${q || ''}`;
const DEVICES = {
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: BROWSER !== 'firefox', hasTouch: true },
  phoneLand: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: BROWSER !== 'firefox', hasTouch: true },
  tablet: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: BROWSER !== 'firefox', hasTouch: true },
};
fs.mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function check(c, m) { if (!c) throw new Error(m); }
let browser;
let CUR_DEV = 'desktop';
const tests = [];
const test = (name, fn, o) => tests.push(Object.assign({ name, fn }, o));

async function open(o) {
  o = o || {};
  const dev = o.device || CUR_DEV;
  const ctx = await browser.newContext(Object.assign({}, DEVICES[dev], o.ctx));
  if (BROWSER === 'chromium') await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const sb = { calls: [], rank: 4 };
  await ctx.route(/supabase\.co/, (route) => {
    const req = route.request(), fn = req.url().split('/rpc/')[1];
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    sb.calls.push({ fn, body });
    let res = [];
    if (fn === 'name_free') res = true;
    if (fn === 'submit_daily') res = sb.rank;
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res) });
  });
  await ctx.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI));
  });
  const page = await ctx.newPage();
  page.errors = []; page.sb = sb; page.device = dev;
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { page.errors.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  if (o.save) {
    await page.goto(url('__seed'));
    await page.evaluate((save) => localStorage.setItem('pastself.v1', JSON.stringify(save)), o.save);
    page.errors.length = 0;
  }
  if (o.q !== undefined) await page.goto(url(o.q));
  return page;
}
const vis = (p, sel, t) => p.locator(sel).first().waitFor({ state: 'visible', timeout: t || 8000 }).catch(async () => {
  const st = await p.evaluate(() => ({ screens: [...document.querySelectorAll('.screen:not(.hidden)')].map((x) => x.id), hint: document.getElementById('hint').className, url: location.href })).catch((x) => String(x));
  throw new Error(`waiting for ${sel}: ${JSON.stringify(st)} ${p.errors.join(' | ')}`);
});
const hid = (p, sel, t) => p.locator(sel).first().waitFor({ state: 'hidden', timeout: t || 8000 });
const isVis = (p, sel) => p.locator(sel).first().isVisible();
async function until(p, fn, arg, t) {
  const t0 = Date.now();
  for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > (t || 8000)) throw new Error('timed out: ' + fn.toString().slice(0, 90)); await sleep(60); }
}
async function shot(p, name) { if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `${p.device}-${name}.png`) }); }
async function tapStart(p) { if (p.device !== 'desktop') await p.touchscreen.tap(40, Math.round((await p.viewportSize()).height * 0.6)); else await p.keyboard.press('ArrowLeft'); }
const base = { tutorialDone: true, coins: 40, best: 300, games: 4, totalGems: 20, name: '' };
const overQ = '?bot=1&ff=300&go=over&once=1&seed=197';
async function noOverflow(p) {
  const bad = await p.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push('page scrolls sideways');
    for (const el of document.querySelectorAll('.screen:not(.hidden) *, .bar:not(.hidden) *, #toasts *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right > window.innerWidth + 1 || r.left < -1) out.push((el.id || el.className || el.tagName) + ' off-screen x');
    }
    return out.slice(0, 5);
  });
  check(!bad.length, 'layout: ' + bad.join(', '));
}

test('packaged build: revive, game over and the PWA manifest', async () => {
  const p = await open({ save: base, q: '?bot=1&ff=300&go=continue&once=1&seed=197' });
  await vis(p, '#continue');
  check(/^REVIVE/.test(await p.locator('#btn-revive').innerText()), 'revive offered');
  await p.click('#btn-revive');
  await vis(p, '#hint');
  await p.goto(url(overQ));
  await vis(p, '#over');
  check(await p.evaluate(() => !!document.querySelector('link[rel=manifest]')), 'manifest linked');
  return p;
});

test('first visit lands in gameplay and explains the first death', async () => {
  const p = await open({ q: '' });
  await vis(p, '#hint');
  check(!(await isVis(p, '#menu')), 'menu skipped for a new player');
  check(/Each gem summons/.test(await p.locator('#hint').innerText()), 'hint explains the mechanic');
  await shot(p, 'first-visit');
  await tapStart(p);
  await hid(p, '#hint');
  await sleep(600);
  check(parseFloat(await p.locator('#hud-time').innerText()) > 0.2, 'clock runs after first input');
  await p.context().close();
  const q = await open({ q: overQ });
  await vis(q, '#over', 15000);
  const sub = await q.locator('#over-sub').innerText();
  check(/replaying your own path/.test(sub), 'first death explained: ' + sub);
  await shot(q, 'first-death');
  await q.click('#btn-again');
  await vis(q, '#hint');
  return q;
}, { devices: ['desktop', 'phone'] });

for (const [w, h] of [[907, 510], [1216, 684], [1077, 606], [821, 462], [1366, 768], [1920, 1080], [1536, 864], [1280, 720], [800, 450], [1080, 607]]) {
  test(`small and large windows at ${w}x${h}: menu, play and game over fit`, async () => {
    const p = await open({ save: base, q: '', ctx: { viewport: { width: w, height: h } } });
    await vis(p, '#menu');
    await noOverflow(p);
    const play = await p.locator('#btn-play').boundingBox();
    check(play && play.y + play.height <= h + 2, 'PLAY visible without scrolling at ' + h);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `window-${w}x${h}-menu.png`) });
    await p.click('#btn-play');
    await vis(p, '#hint');
    await p.keyboard.press('ArrowRight');
    await hid(p, '#hint');
    await sleep(1500);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `window-${w}x${h}-play.png`) });
    await p.keyboard.press('KeyP');
    await vis(p, '#pause');
    await p.goto(url(overQ));
    await vis(p, '#over', 15000);
    await noOverflow(p);
    const again = await p.locator('#btn-again').boundingBox();
    check(again && again.y + again.height <= h + 2, 'PLAY AGAIN visible without scrolling');
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `window-${w}x${h}-over.png`) });
    return p;
  }, { devices: ['desktop'] });
}

test('mobile layouts: portrait, landscape and tablet play and show the game over screen', async () => {
  for (const dev of ['phone', 'phoneLand', 'tablet']) {
    const p = await open({ device: dev, save: base, q: '' });
    await vis(p, '#menu');
    await noOverflow(p);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-menu.png`) });
    await p.locator('#btn-play').tap();
    await vis(p, '#hint');
    await tapStart(p);
    await hid(p, '#hint');
    await sleep(1200);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-play.png`) });
    await p.goto(url(overQ));
    await vis(p, '#over', 15000);
    await noOverflow(p);
    const again = await p.locator('#btn-again').boundingBox();
    const vp = p.viewportSize();
    check(again.y + again.height <= vp.height + 1, `${dev}: PLAY AGAIN on screen`);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-over.png`) });
    await p.goto(url(overQ.replace('go=over', 'go=continue')));
    await vis(p, '#continue', 15000);
    await noOverflow(p);
    const skip = await p.locator('#btn-skip').boundingBox();
    check(skip.y + skip.height <= vp.height + 1, `${dev}: NO THANKS on screen`);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-continue.png`) });
    if (p.errors.length) throw new Error(dev + ': ' + p.errors.join(' | '));
    await p.context().close();
  }
}, { devices: ['phone'] });

test('packaged build loads clean', async () => {
  const p = await open({ q: '' });
  await vis(p, '#hint');
  const bad = [];
  p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await p.reload();
  await vis(p, '#hint');
  await sleep(500);
  check(!bad.length, 'broken requests: ' + bad.join(','));
  return p;
});

test('physics are identical at 30, 60, 144 and 165 Hz', async () => {
  const out = {};
  for (const hz of [60, 30, 144, 165]) {
    const ctx = await browser.newContext({ viewport: { width: 540, height: 810 } });
    await ctx.addInitScript(() => {
      let now = 1000; const q = [];
      performance.now = () => now;
      window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
      window.__advance = (ms) => { now += ms; const run = q.splice(0); for (const cb of run) cb(now); };
    });
    const p = await ctx.newPage();
    await p.goto(url('?bot=1&seed=197'));
    await until(p, () => window.__advance && !document.getElementById('hud').classList.contains('hidden'));
    out[hz] = await p.evaluate((h) => {
      for (let i = 0; i < h * 120 && document.getElementById('continue').classList.contains('hidden'); i++) window.__advance(1000 / h);
      return [document.getElementById('hud-score').textContent, document.getElementById('hud-time').textContent, document.getElementById('hud-ghosts').textContent].join(' ');
    }, hz);
    await ctx.close();
  }
  check(new Set(Object.values(out)).size === 1, 'same run at every refresh rate: ' + JSON.stringify(out));
  console.log('      ' + JSON.stringify(out));
});

test('safe areas keep the arena clear of notches and home bars', async () => {
  const p = await open({ device: 'phone', save: base, q: '' });
  await vis(p, '#menu');
  const r = await p.evaluate(() => {
    document.getElementById('safe-probe').style.padding = '47px 0 34px 0';
    window.dispatchEvent(new Event('resize'));
    const R = window.PS.Render;
    return { top: R.oy, bottom: R.oy + 900 * R.scale, h: innerHeight };
  });
  check(r.top >= 56 + 47 - 0.5 && r.bottom <= r.h - 34 - 10 + 0.5, 'arena inside the safe area: ' + JSON.stringify(r));
  return p;
}, { devices: ['phone'] });

const REFERENCE_MS = 76;
const benchmark = (p) => p.evaluate(() => {
  const lap = () => {
    const t0 = performance.now();
    for (let k = 1; k <= 25; k++) {
      const s = new PS.Sim(k * 7919, 1);
      while (s.alive && s.time < 60) { s.update(s.botTurn()); s.events.length = 0; }
    }
    return performance.now() - t0;
  };
  lap();
  return Math.min(lap(), lap(), lap(), lap(), lap());
});

test('runs smoothly on a slow phone (6x CPU throttle)', async () => {
  const p = await open({ device: 'phone', save: base, q: '' });
  const cost = await benchmark(p), rate = Math.max(2, Math.min(6, (6 * REFERENCE_MS) / cost));
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  await p.addInitScript(() => {
    window.__ft = [];
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    const tick = (t) => { if (last) window.__ft.push(t - last); last = t; raf(tick); };
    raf(tick);
  });
  await p.goto(url('?bot=1&seed=1641&ff=20'));
  await sleep(6000);
  const ft = (await p.evaluate(() => window.__ft)).slice(30).sort((a, b) => a - b);
  const med = ft[Math.floor(ft.length / 2)], p95 = ft[Math.floor(ft.length * 0.95)];
  console.log(`      ${rate.toFixed(1)}x throttle (benchmark ${cost.toFixed(0)}ms): median ${med.toFixed(1)}ms (${(1000 / med).toFixed(0)} fps), p95 ${p95.toFixed(1)}ms, ${ft.length} frames`);
  check(med < 20 && p95 < 40, 'smooth under 6x throttle');
  return p;
}, { devices: ['phone'], browsers: ['chromium'] });

test('drift: the packaged game opens it, keeps its logic light on a slow phone and works offline', async () => {
  const p = await open({ save: base, q: '' });
  await vis(p, '#menu');
  const cost = await benchmark(p), rate = BROWSER === 'chromium' ? Math.max(2, Math.min(6, (6 * REFERENCE_MS) / cost)) : 1;
  await p.evaluate(() => navigator.serviceWorker.register('sw.js'));
  await until(p, () => navigator.serviceWorker.ready.then(() => true), null, 8000);
  await p.reload();
  await until(p, () => !!navigator.serviceWorker.controller, null, 8000);
  await p.click('#btn-drift');
  await vis(p, '#sky');
  await until(p, () => PS.Music.peek().id === 'singularity', null, 15000);
  if (BROWSER === 'chromium') {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });
    const ms = await p.evaluate(() => { const t = []; for (let i = 0; i < 300; i++) { const a = performance.now(); PS.DriftPlay.skip(1 / 60); t.push(performance.now() - a); } return t.sort((a, b) => a - b); });
    console.log(`      drift logic at ${rate.toFixed(1)}x throttle: median ${ms[150].toFixed(2)}ms, p95 ${ms[285].toFixed(2)}ms a frame`);
    check(ms[150] < 2 && ms[285] < 5, 'light enough for 60 fps');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  if (BROWSER !== 'firefox') {
    await until(p, () => caches.open('pastselfsongs-1').then((c) => c.keys()).then((k) => k.length >= 2), null, 8000);
    await p.context().setOffline(true);
    await p.reload();
    await vis(p, '#menu');
    await p.click('#btn-drift');
    await until(p, () => PS.Music.peek().id === 'singularity' && PS.DriftPlay.peek().sim.x > 100, null, 15000);
    await p.click('#btn-d-pause'); await p.click('#btn-pause-museum'); await vis(p, '#museum');
    check((await p.locator('.mu-card').count()) === 7 && (await p.locator('#mu-eras .j-tab').count()) === 8, 'the museum opens offline too');
    await p.context().setOffline(false);
  }
  check(p.sb.calls.every((c) => !/submit/.test(c.fn)), 'nothing was sent');
  p.errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|network connection/i.test(e));
  return p;
}, { devices: ['phone'], timeout: 60000 });

test('privacy notice is visible to new players', async () => {
  const p = await open({ save: base, q: '' });
  await vis(p, '#menu');
  await p.click('#btn-settings');
  await vis(p, '#settings');
  const txt = await p.locator('#set-privacy').innerText();
  check(/score and replay are public/.test(txt) && /no ads, analytics or tracking/.test(txt), 'settings explain what is public: ' + txt);
  await p.goto(url('?bot=1&ff=300&go=over&daily=1&once=1&seed=197'));
  await vis(p, '#over', 15000);
  await vis(p, '#lb-note');
  await p.fill('#name-input', 'Tester');
  await p.click('#name-form button');
  await p.locator('#lb-status', { hasText: 'today' }).waitFor({ timeout: 8000 });
  await p.goto(url('?bot=1&ff=300&go=over&daily=1&once=1&seed=5'));
  await vis(p, '#over', 15000);
  check(!(await isVis(p, '#lb-note')), 'shown until the first submission, then quiet');
  return p;
});

test('PWA: service worker caches its own files, works offline, updates without touching other caches', async () => {
  const p = await open({ q: '' });
  await vis(p, '#hint');
  await p.evaluate(async () => { await caches.open('other-app-v1'); await caches.open('pastself-v8'); });
  await p.evaluate(() => navigator.serviceWorker.register('sw.js'));
  await until(p, () => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, 8000);
  await p.reload();
  await until(p, () => !!navigator.serviceWorker.controller, null, 8000);
  const keys = await p.evaluate(() => caches.keys());
  check(keys.includes('other-app-v1'), 'unrelated cache kept: ' + keys);
  check(!keys.includes('pastself-v8'), 'stale own cache removed: ' + keys);
  check(keys.filter((k) => /^pastself-[0-9a-f]{10}$/.test(k)).length === 1, 'one versioned cache: ' + keys);
  const song = (id) => until(p, (x) => PS.Music.peek().id === x, id, 15000);
  await p.evaluate(() => { PS.Sfx.init(); PS.Music.arm(true); });
  await song('orbital');
  await until(p, () => caches.open('pastselfsongs-1').then((c) => c.keys()).then((k) => k.length === 1), null, 5000);
  if (BROWSER !== 'firefox') {
    await p.context().setOffline(true);
    await p.reload();
    await vis(p, '#hint');
    check(await p.evaluate(() => document.fonts.load('800 16px Oxanium').then((f) => f.length === 1)), 'font works offline');
    await p.evaluate(() => { PS.Sfx.init(); PS.Music.arm(true); });
    await song('orbital');
    await p.goto(url('?seed=5'));
    await vis(p, '#hint');
    await p.context().setOffline(false);
  }
  const sw = fs.readFileSync(path.join(WORK, 'sw.js'), 'utf8');
  fs.writeFileSync(path.join(WORK, 'sw.js'), sw.replace(/const VERSION = PREFIX \+ '[0-9a-f]+';/, "const VERSION = PREFIX + 'feedbeef00';"));
  try {
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await until(p, () => caches.keys().then((k) => k.includes('pastself-feedbeef00') && k.filter((x) => x.startsWith('pastself-')).length === 1), null, 10000);
    check((await p.evaluate(() => caches.keys())).includes('other-app-v1'), 'unrelated cache still kept after update');
    check((await p.evaluate(() => caches.keys())).includes('pastselfsongs-1'), 'songs survive a release');
  } finally { fs.writeFileSync(path.join(WORK, 'sw.js'), sw); }
  p.errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|network connection/i.test(e));
  return p;
}, { timeout: 40000 });

(async () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  const zip = path.join(REPO, 'dist/past-self-web.zip');
  if (!fs.existsSync(zip)) { console.error(`missing ${zip}: run npm run build first`); process.exit(1); }
  fs.mkdirSync(WORK, { recursive: true });
  unzip(zip, WORK);
  await serve(WORK, PORT);
  browser = await { chromium, firefox, webkit }[BROWSER].launch();
  let passed = 0, total = 0;
  for (const t of tests) {
    if (ONLY && !ONLY.test(t.name)) continue;
    if (t.browsers && !t.browsers.includes(BROWSER)) continue;
    for (const dev of t.devices || ['desktop']) {
      total++;
      const t0 = Date.now();
      let page, err;
      CUR_DEV = dev;
      try {
        page = await Promise.race([t.fn(dev), sleep(t.timeout || 40000).then(() => { throw new Error('test timeout'); })]);
        if (page && page.errors && page.errors.length) throw new Error('console: ' + page.errors.join(' | '));
      } catch (e) { err = e; }
      if (page && page.context) await page.context().close().catch(() => {});
      if (!err) passed++;
      console.log(`${err ? 'FAIL' : 'pass'}  [${BROWSER}/${dev}] ${t.name} (${Date.now() - t0}ms)${err ? '\n      ' + String(err.message).split('\n').slice(0, 3).join(' / ') : ''}`);
    }
  }
  console.log(`\n${passed}/${total} passed on ${BROWSER}`);
  await browser.close();
  process.exit(passed === total ? 0 : 1);
})();
