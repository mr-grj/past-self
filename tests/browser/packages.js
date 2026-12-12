const { chromium, firefox, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');
const { serve, unzip } = require('./serve.js');
const FX = require('./fixtures.js')();

const REPO = path.join(__dirname, '../..');
const WORK = path.join(REPO, 'dist/test-output/pkgs');
const SHOTS = path.join(REPO, 'dist/test-output/shots-packages');
const BROWSER = process.env.BROWSER || 'chromium';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const SHOOT = BROWSER === 'chromium';
const MOCK_CG = fs.readFileSync(path.join(__dirname, 'mocks/crazygames-sdk.js'), 'utf8');
const MOCK_POKI = fs.readFileSync(path.join(__dirname, 'mocks/poki-sdk.js'), 'utf8');
const PKGS = { web: 18101, 'crazygames-basic': 18102, 'crazygames-full': 18103, poki: 18104 };
const SWAP = 18105;
const HOST = 18110;
const url = (pkg, q) => `http://127.0.0.1:${PKGS[pkg]}/${q || ''}`;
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

async function open(pkg, o) {
  o = o || {};
  const dev = o.device || CUR_DEV;
  const ctx = await browser.newContext(Object.assign({}, DEVICES[dev], o.ctx));
  if (BROWSER === 'chromium') await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const sdkReqs = [];
  const sb = { calls: [], taken: o.taken || [], rank: o.rank || 4 };
  await ctx.route(/sdk\.crazygames\.com|game-cdn\.poki\.com/, async (route) => {
    sdkReqs.push(route.request().url());
    if (o.sdk === 'abort') return route.abort();
    if (o.sdk === 'hang') return;
    const poki = /poki/.test(route.request().url());
    route.fulfill({ status: 200, contentType: 'text/javascript', body: poki ? MOCK_POKI : MOCK_CG });
  });
  await ctx.route(/supabase\.co/, (route) => {
    const req = route.request(), fn = req.url().split('/rpc/')[1];
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    sb.calls.push({ fn, body });
    let res = [];
    if (fn === 'name_free') res = !sb.taken.includes(body.p_name);
    if (fn === 'submit_daily') { if (sb.taken.includes(body.p_name)) return route.fulfill({ status: 400, contentType: 'application/json', body: '{"message":"name taken"}' }); res = sb.rank; }
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(res) });
  });
  if (o.config) {
    await ctx.route(/\/src\/config\.js$/, async (route) => {
      const r = await route.fetch();
      route.fulfill({ response: r, body: (await r.text()) + `\nObject.assign(window.PS_CONFIG, ${JSON.stringify(o.config)});` });
    });
  }
  await ctx.addInitScript((a) => {
    window.__cg = a.cg; window.__poki = a.poki;
    document.addEventListener('securitypolicyviolation', (e) => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI));
  }, { cg: o.cg || {}, poki: o.poki || {} });
  const page = await ctx.newPage();
  page.errors = []; page.sdkReqs = sdkReqs; page.sb = sb; page.pkg = pkg; page.device = dev;
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { page.errors.push('dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  if (o.save || o.cloud || o.local) {
    await page.goto(url(pkg, '__seed'));
    await page.evaluate((a) => {
      if (a.save) localStorage.setItem('pastself.v1', JSON.stringify(a.save));
      if (a.local) for (const k of Object.keys(a.local)) localStorage.setItem(k, a.local[k]);
      if (a.cloud) for (const u of Object.keys(a.cloud)) localStorage.setItem('__cgdata_' + u, JSON.stringify({ 'pastself.v1': JSON.stringify(a.cloud[u]) }));
    }, { save: o.save, cloud: o.cloud, local: o.local });
    page.errors.length = 0;
  }
  if (o.q !== undefined) await page.goto(url(pkg, o.q), { waitUntil: o.sdk === 'hang' ? 'domcontentloaded' : 'load' });
  return page;
}
const vis = (p, sel, t) => p.locator(sel).first().waitFor({ state: 'visible', timeout: t || 8000 }).catch(async (e) => {
  const st = await p.evaluate(() => ({ screens: [...document.querySelectorAll('.screen:not(.hidden)')].map((x) => x.id), hint: document.getElementById('hint').className, url: location.href, busy: window.PS && window.PS.Platform.busy, cg: window.__cgLog })).catch((x) => String(x));
  throw new Error(`waiting for ${sel}: ${JSON.stringify(st)} ${p.errors.join(' | ')}`);
});
const hid = (p, sel, t) => p.locator(sel).first().waitFor({ state: 'hidden', timeout: t || 8000 });
const isVis = (p, sel) => p.locator(sel).first().isVisible();
async function until(p, fn, arg, t) {
  const t0 = Date.now();
  for (;;) { const v = await p.evaluate(fn, arg); if (v) return v; if (Date.now() - t0 > (t || 8000)) throw new Error('timed out: ' + fn.toString().slice(0, 90)); await sleep(60); }
}
const cgLog = (p) => p.evaluate(() => window.__cgLog || []);
const pokiLog = (p) => p.evaluate(() => window.__pokiLog || []);
const saveOf = (p, user) => p.evaluate((u) => {
  if (u !== undefined) { const m = JSON.parse(localStorage.getItem('__cgdata_' + (u || 'guest')) || '{}'); return m['pastself.v1'] ? JSON.parse(m['pastself.v1']) : null; }
  return JSON.parse(localStorage.getItem('pastself.v1') || 'null');
}, user);
async function shot(p, name) { if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `${p.pkg}-${p.device}-${name}.png`) }); }
async function tapStart(p) { if (p.device !== 'desktop') await p.touchscreen.tap(40, Math.round((await p.viewportSize()).height * 0.6)); else await p.keyboard.press('ArrowLeft'); }
async function spyDuck(p) {
  await p.evaluate(() => { const S = window.PS.Sfx, d = S.duck.bind(S); window.__duck = []; S.duck = (on) => { window.__duck.push(on); d(on); }; });
}
const base = { tutorialDone: true, coins: 40, best: 300, games: 4, totalGems: 20, name: '' };
const overQ = '?bot=1&ff=300&go=over&once=1&seed=197';
async function noDupEvents(log) {
  const ev = log.filter((x) => x === 'start' || x === 'stop');
  for (let i = 1; i < ev.length; i++) check(ev[i] !== ev[i - 1], 'duplicate gameplay event in a row: ' + ev.join(','));
}
async function noOverflow(p, frame) {
  const f = frame || p;
  const bad = await f.evaluate(() => {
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

test('standalone web: no SDK, no ad UI, free revive, github share link', async () => {
  const p = await open('web', { save: base, q: '?bot=1&ff=300&go=continue&once=1&seed=197' });
  await vis(p, '#continue');
  check(!(await p.locator('#continue').evaluate((e) => e.classList.contains('ad'))), 'revive is not an ad on web');
  check((await p.locator('#revive-label').innerText()) === 'REVIVE', 'plain revive label');
  await p.click('#btn-revive');
  await vis(p, '#hint');
  await p.goto(url('web', overQ));
  await vis(p, '#over');
  check(!(await isVis(p, '#btn-double')), 'no x2 on web');
  await p.click('#btn-over-menu');
  await p.click('#btn-shop');
  check(!(await isVis(p, '#btn-free-coins')) && !(await isVis(p, '#free-note')), 'no ad offers in the shop');
  check(p.sdkReqs.length === 0, 'no SDK requests: ' + p.sdkReqs.join(','));
  check(await p.evaluate(() => !!document.querySelector('link[rel=manifest]')), 'manifest kept on web');
  check(await p.evaluate(() => window.PS.Platform.name === 'web' && !window.PS.Platform.canRewarded), 'platform web');
  return p;
});

test('first visit lands in gameplay and explains the first death', async () => {
  const p = await open('crazygames-full', { q: '' });
  await vis(p, '#hint');
  check(!(await isVis(p, '#menu')), 'menu skipped for a new player');
  check(/Each gem summons/.test(await p.locator('#hint').innerText()), 'hint explains the mechanic');
  await shot(p, 'first-visit');
  await tapStart(p);
  await hid(p, '#hint');
  await sleep(600);
  check(parseFloat(await p.locator('#hud-time').innerText()) > 0.2, 'clock runs after first input');
  const log = await cgLog(p);
  check(log.includes('start'), 'gameplayStart on first input');
  await p.context().close();
  const q = await open('crazygames-full', { q: overQ });
  await vis(q, '#over', 15000);
  const sub = await q.locator('#over-sub').innerText();
  check(/replaying your own path/.test(sub), 'first death explained: ' + sub);
  await shot(q, 'first-death');
  await q.click('#btn-again');
  await vis(q, '#hint');
  return q;
}, { devices: ['desktop', 'phone'] });

test('CrazyGames Basic: lifecycle, no ads, data module, invite share', async () => {
  const p = await open('crazygames-basic', { save: null, cloud: { guest: base }, q: '' });
  await vis(p, '#menu');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await tapStart(p);
  await hid(p, '#hint');
  await sleep(300);
  await p.keyboard.press('Escape');
  await vis(p, '#pause');
  await p.click('#btn-resume');
  await tapStart(p);
  await sleep(200);
  await p.keyboard.press('KeyP');
  await p.click('#btn-pause-menu');
  await vis(p, '#menu');
  let log = await cgLog(p);
  check(JSON.stringify(log.filter((x) => x === 'start' || x === 'stop')) === '["start","stop","start","stop"]', 'start/stop pairs: ' + log.join(','));
  check(p.sdkReqs.length === 1 && /crazygames-sdk-v3/.test(p.sdkReqs[0]), 'one SDK request');
  await p.goto(url('crazygames-basic', overQ));
  await vis(p, '#over', 15000);
  check(!(await isVis(p, '#btn-double')), 'no x2 in Basic');
  for (let i = 0; i < 3; i++) { await sleep(600); await p.click('#btn-again'); await vis(p, '#hint'); await p.goto(url('crazygames-basic', overQ)); await vis(p, '#over', 15000); }
  log = await cgLog(p);
  check(!log.some((x) => x.startsWith('ad:')), 'no ad requests in Basic');
  const cloud = await saveOf(p, '');
  check(cloud && cloud.games >= 5, 'progress lives in the data module');
  check(!(await saveOf(p)) || (await saveOf(p)).games === base.games, 'legacy local key untouched');
  const foreign = [];
  p.on('request', (r) => { const u = r.url(); if (!/^http:\/\/127\.0\.0\.1/.test(u) && !/^data:|^blob:/.test(u)) foreign.push(u); });
  await p.goto(url('crazygames-basic', ''));
  await vis(p, '#menu');
  await sleep(800);
  check(foreign.every((u) => /^https:\/\/(sdk\.crazygames\.com\/crazygames-sdk-v3\.js|[a-z0-9]+\.supabase\.co\/rest\/v1\/rpc\/)/.test(u)), 'only the SDK and the leaderboard are contacted: ' + foreign.join(','));
  await p.goto(url('crazygames-basic', overQ));
  await vis(p, '#over', 15000);
  await p.click('#btn-share');
  await sleep(400);
  log = await cgLog(p);
  check(log.some((x) => x === 'invite:w'), 'share asks CrazyGames for an invite link');
  if (BROWSER === 'chromium' && p.device === 'desktop') check(/^PAST SELF[\s\S]*https:\/\/www\.crazygames\.com\/game\/past-self\?w=/.test(await p.evaluate(() => navigator.clipboard.readText())), 'copied text carries the CrazyGames link');
  await p.click('#btn-over-menu');
  await p.click('#btn-shop');
  check(!(await isVis(p, '#btn-free-coins')) && !(await isVis(p, '#free-note')), 'no shop ad offers in Basic');
  check(!(await p.evaluate(() => !!document.querySelector('link[rel=manifest]'))), 'no manifest on portals');
  check(!(await isVis(p, '#btn-tip')), 'no external tip link');
  return p;
}, { devices: ['desktop', 'phone'] });

test('CrazyGames Full: x2 coins pays exactly once, blocks input, restores audio', async () => {
  const p = await open('crazygames-full', { save: null, cloud: { guest: base }, q: overQ });
  await vis(p, '#over', 15000);
  await spyDuck(p);
  await vis(p, '#btn-double');
  await shot(p, 'over-x2');
  const before = (await saveOf(p, '')).coins;
  const runCoins = await p.evaluate(() => { const t = document.getElementById('st-coins').textContent; return +t.replace(/[^0-9]/g, ''); });
  await sleep(600);
  await p.click('#btn-double');
  await p.locator('#btn-double').click({ force: true, timeout: 500 }).catch(() => {});
  await until(p, () => window.PS.Platform.busy);
  check(await p.evaluate(() => document.getElementById('ad-veil').classList.contains('on')), 'veil blocks input during the ad');
  await p.keyboard.press('Space');
  await until(p, () => !window.PS.Platform.busy, null, 5000);
  check(await isVis(p, '#over'), 'space during the ad did not start a run');
  const after = await saveOf(p, '');
  const log = await cgLog(p);
  check(log.filter((x) => x.startsWith('ad:rewarded')).length === 1, 'one ad for two clicks');
  check(after.coins > before && after.coins - before <= runCoins, `coins doubled once (${before} -> ${after.coins}, run ${runCoins})`);
  check(!(await isVis(p, '#btn-double')), 'x2 gone after use');
  check(JSON.stringify(await p.evaluate(() => window.__duck)) === '[true,false]', 'audio ducked and restored');
  await p.click('#btn-again');
  await vis(p, '#hint');
  check(!(await cgLog(p)).some((x) => x.startsWith('ad:midgame')), 'no interstitial chained after a rewarded ad');
  return p;
}, { devices: ['desktop', 'phone'] });

for (const mode of ['unfilled', 'adCooldown', 'other', 'nostart', 'dup', 'hang', 'late']) {
  test(`CrazyGames Full: rewarded ${mode}`, async () => {
    const p = await open('crazygames-full', { save: null, cloud: { guest: base }, cg: { adMode: mode, lateMs: 11000 }, q: overQ });
    await vis(p, '#over', 15000);
    await vis(p, '#btn-double');
    const before = (await saveOf(p, '')).coins;
    await sleep(600);
    await p.click('#btn-double');
    await until(p, () => window.PS.Platform.busy);
    await until(p, () => !window.PS.Platform.busy, null, 13000);
    if (mode === 'late') {
      await until(p, () => window.__cgLateStarted && window.PS.Platform.busy, null, 4000);
      check(await p.evaluate(() => document.getElementById('ad-veil').classList.contains('on')), 'late ad blocks again');
      await until(p, () => !window.PS.Platform.busy, null, 4000);
    }
    const after = (await saveOf(p, '')).coins;
    if (mode === 'dup') check(after > before, 'duplicate callbacks still pay once');
    else check(after === before, `no reward on ${mode} (${before} -> ${after})`);
    if (['unfilled', 'adCooldown', 'other', 'hang', 'nostart', 'late'].includes(mode) && mode !== 'nostart') await p.locator('.toast', { hasText: 'No video available' }).first().waitFor({ timeout: 3000 });
    check(await isVis(p, '#over'), 'still on the game over screen');
    await p.click('#btn-again');
    await vis(p, '#hint');
    return p;
  }, { timeout: 45000 });
}

test('CrazyGames Full: ad blocker hides rewarded offers and shows a quiet notice', async () => {
  const p = await open('crazygames-full', { save: null, cloud: { guest: base }, cg: { adblock: true }, q: overQ });
  await vis(p, '#over', 15000);
  check(!(await isVis(p, '#btn-double')), 'no dead x2 button with adblock');
  await p.click('#btn-over-menu');
  await p.click('#btn-shop');
  await vis(p, '#free-note');
  check(!(await isVis(p, '#btn-free-coins')), 'free coins hidden');
  await shot(p, 'shop-adblock');
  await p.click('#btn-shop-back');
  await p.click('#btn-play');
  await vis(p, '#hint');
  return p;
});

test('CrazyGames Full: interstitials respect pacing and never chain', async () => {
  const p = await open('crazygames-full', { save: null, cloud: { guest: Object.assign({}, base, { deathsSinceAd: 9 }) }, q: overQ });
  await vis(p, '#over', 15000);
  await sleep(600);
  await p.click('#btn-again');
  await vis(p, '#hint');
  check(!(await cgLog(p)).some((x) => x.startsWith('ad:')), 'no interstitial in the first 3 minutes of play');
  await p.context().close();
  const q = await open('crazygames-full', { save: null, cloud: { guest: Object.assign({}, base, { deathsSinceAd: 9 }) }, config: { interstitialFirstAfterSec: 0, interstitialEvery: 2, interstitialMinGapSec: 0 }, q: overQ });
  await vis(q, '#over', 15000);
  await spyDuck(q);
  await sleep(600);
  await q.click('#btn-again');
  await until(q, () => window.PS.Platform.busy);
  await until(q, () => !window.PS.Platform.busy, null, 5000);
  await vis(q, '#hint');
  let log = await cgLog(q);
  check(log.filter((x) => x.startsWith('ad:midgame')).length === 1, 'one midgame between runs: ' + log.join(','));
  const i = log.findIndex((x) => x.startsWith('ad:midgame'));
  check(!log.slice(i).includes('start') || log.slice(i).indexOf('start') > 0, 'no gameplay start during the ad');
  check(JSON.stringify(await q.evaluate(() => window.__duck)) === '[true,false]', 'muted during the ad');
  await tapStart(q);
  await sleep(300);
  log = await cgLog(q);
  check(log[log.length - 1] === 'start', 'gameplay starts again after the ad, on input');
  await noDupEvents(log);
  return q;
});

test('CrazyGames Full: unfilled interstitial still starts the next run', async () => {
  const p = await open('crazygames-full', { save: null, cloud: { guest: Object.assign({}, base, { deathsSinceAd: 9 }) }, cg: { adMode: 'unfilled' }, config: { interstitialFirstAfterSec: 0, interstitialMinGapSec: 0 }, q: overQ });
  await vis(p, '#over', 15000);
  await sleep(600);
  await p.click('#btn-again');
  await vis(p, '#hint');
  check((await cgLog(p)).some((x) => x === 'ad:midgame:unfilled'), 'asked once');
  check(!(await p.locator('.toast', { hasText: 'video' }).count()), 'no toast for a failed interstitial');
  return p;
});

test('CrazyGames Full: revive is free and never an ad by default', async () => {
  const p = await open('crazygames-full', { save: null, cloud: { guest: base }, q: '?bot=1&ff=300&go=continue&once=1&seed=197' });
  await vis(p, '#continue', 15000);
  check(!(await p.locator('#continue').evaluate((e) => e.classList.contains('ad'))), 'free revive layout');
  await p.click('#btn-revive');
  await vis(p, '#hint');
  check(!(await cgLog(p)).some((x) => x.startsWith('ad:')), 'no ad for revive');
  return p;
});

test('rewarded revive (opt-in config): equal buttons, normal runs only, daily stays free', async () => {
  const cfg = { rewardedRevive: true };
  const p = await open('crazygames-full', { save: null, cloud: { guest: base }, config: cfg, q: '?bot=1&ff=300&go=continue&once=1&seed=197' });
  await vis(p, '#continue', 15000);
  check(await p.locator('#continue').evaluate((e) => e.classList.contains('ad')), 'ad layout');
  const [a, b] = await Promise.all(['#btn-revive', '#btn-skip'].map((s) => p.locator(s).boundingBox()));
  check(Math.abs(a.width - b.width) < 2 && Math.abs(a.height - b.height) < 2, `continue-without button is the same size (${a.width}x${a.height} vs ${b.width}x${b.height})`);
  check(/REVIVE/.test(await p.locator('#btn-revive').innerText()) && await p.locator('#btn-revive .vid').count() === 1, 'video icon on the reward button');
  const bg = await p.locator('#btn-revive').evaluate((e) => getComputedStyle(e).backgroundImage);
  check(!/141, 255|46, 230, 142/.test(bg), 'reward button is not green');
  await shot(p, 'continue-ad');
  await p.click('#btn-revive');
  await vis(p, '#hint', 6000);
  check((await cgLog(p)).filter((x) => x.startsWith('ad:rewarded')).length === 1, 'revive asked for one ad');
  await p.goto(url('crazygames-full', '?bot=1&ff=300&go=continue&daily=1&once=1&seed=197'));
  await vis(p, '#continue', 15000);
  check(!(await p.locator('#continue').evaluate((e) => e.classList.contains('ad'))), 'daily revive stays free for fairness');
  return p;
});

test('CrazyGames data module: guests migrate, accounts stay separate', async () => {
  const p = await open('crazygames-full', { local: { 'pastself.v1': JSON.stringify(Object.assign({}, base, { games: 17, coins: 777 })) }, q: '' });
  await vis(p, '#menu');
  check((await p.locator('#coins').innerText()).replace(/\D/g, '') >= 777, 'guest progress from this device carried into the data module');
  check((await saveOf(p, '')).games === 17, 'written to the data module');
  await p.context().close();
  const a = await open('crazygames-full', { cg: { user: 'AliceCG' }, cloud: { AliceCG: Object.assign({}, base, { coins: 1234, games: 50 }) }, local: { 'pastself.v1': JSON.stringify(Object.assign({}, base, { games: 99, coins: 5 })) }, q: '' });
  await vis(a, '#menu');
  check(+(await a.locator('#coins').innerText()).replace(/\D/g, '') >= 1234, 'signed-in account keeps its own progress');
  check((await saveOf(a, 'AliceCG')).games === 50, 'account save not overwritten by the device save');
  await a.context().close();
  const b = await open('crazygames-full', { cg: { user: 'BobCG' }, cloud: { AliceCG: Object.assign({}, base, { coins: 1234 }) }, q: '' });
  await vis(b, '#hint');
  check((await saveOf(b, 'BobCG')).games === 0, 'second account starts fresh on the same device');
  return b;
});

test('CrazyGames username becomes the leaderboard name automatically', async () => {
  const p = await open('crazygames-full', { cg: { user: 'CoolCat_99' }, cloud: { CoolCat_99: base }, q: '?bot=1&ff=300&go=over&daily=1' });
  await vis(p, '#over', 15000);
  await p.locator('#lb-status', { hasText: 'today' }).waitFor({ timeout: 8000 });
  check(!(await isVis(p, '#name-form')), 'never asks a signed-in player for a name');
  const sub = p.sb.calls.find((c) => c.fn === 'submit_daily');
  check(sub && sub.body.p_name === 'CoolCat_99', 'submitted with the CrazyGames username');
  const n = p.sb.calls.filter((c) => c.fn === 'submit_daily').length;
  await p.goto(url('crazygames-full', '?bot=1&ff=300&go=over&daily=1&seed=7'));
  await vis(p, '#over', 15000);
  await sleep(1500);
  await p.context().close();
  const q = await open('crazygames-full', { cg: { user: 'TakenName_1' }, cloud: { TakenName_1: base }, taken: ['TakenName_1'], q: '?bot=1&ff=300&go=over&daily=1' });
  await vis(q, '#name-form', 10000);
  check((await q.inputValue('#name-input')) === 'TakenName_1', 'taken username prefilled so they can tweak it');
  return q;
});

test('CrazyGames muteAudio overrides the game sound', async () => {
  const p = await open('crazygames-basic', { cg: { muteAudio: true }, save: null, cloud: { guest: base }, q: '' });
  await vis(p, '#menu');
  check(await p.evaluate(() => window.PS.Sfx.silent), 'game silent');
  check(await p.locator('#btn-mute').evaluate((e) => e.classList.contains('muted')), 'sound icon shows muted');
  await p.click('#btn-mute'); await p.click('#btn-mute');
  check(await p.evaluate(() => window.PS.Sfx.silent), 'in-game toggle cannot re-enable sound');
  await p.evaluate(() => window.__cgSettings({ muteAudio: false }));
  check(!(await p.evaluate(() => window.PS.Sfx.silent)), 'unmuted when the platform allows it');
  return p;
});

test('CrazyGames invite link opens the shared replay', async () => {
  const p = await open('crazygames-full', { cg: { invite: { w: FX.friendShort.code } }, save: null, cloud: { guest: base }, q: '' });
  await vis(p, '#watchbar');
  check(await isVis(p, '#btn-wb-haunt'), 'play inside offered');
  return p;
});

test('SDK blocked or hanging: game still boots and plays, ad-free', async () => {
  for (const mode of ['abort', 'hang']) {
    const t0 = Date.now();
    const p = await open('crazygames-full', { sdk: mode, save: base, q: '' });
    await vis(p, '#menu', 12000);
    const ms = Date.now() - t0;
    check(mode === 'abort' ? ms < 4000 : ms < 11000, `${mode}: menu after ${ms}ms`);
    check(!(await p.evaluate(() => window.PS.Platform.ready)), 'platform not ready');
    p.errors = p.errors.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
    await p.click('#btn-play');
    await vis(p, '#hint');
    await tapStart(p);
    await hid(p, '#hint');
    await p.goto(url('crazygames-full', overQ), { waitUntil: 'domcontentloaded' });
    await vis(p, '#over', 15000);
    check(!(await isVis(p, '#btn-double')), 'no reward button without an SDK');
    p.errors = p.errors.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
    if (mode === 'abort') await p.context().close(); else return p;
  }
}, { timeout: 60000 });

test('Poki: events, commercial breaks on replay and resume, rewarded, no leaderboard requests', async () => {
  const p = await open('poki', { save: base, poki: { showAds: true }, q: '' });
  await vis(p, '#menu');
  check(!(await isVis(p, '#btn-board')), 'leaderboard off until Poki approves the domain');
  await p.click('#btn-play');
  await tapStart(p);
  await sleep(300);
  await p.keyboard.press('Escape');
  await vis(p, '#pause');
  await p.click('#btn-resume');
  await vis(p, '#hint', 5000);
  await tapStart(p);
  await sleep(200);
  let log = await pokiLog(p);
  check(log.indexOf('loaded') < log.indexOf('start'), 'loading finished before the first start');
  check(log.includes('commercial'), 'commercial break when resuming');
  await p.goto(url('poki', overQ));
  await vis(p, '#over', 15000);
  await vis(p, '#btn-double');
  const before = (await saveOf(p)).coins;
  await sleep(600);
  await p.click('#btn-double');
  await until(p, () => !window.PS.Platform.busy && document.getElementById('btn-double').classList.contains('hidden'), null, 5000);
  check((await saveOf(p)).coins > before, 'rewarded paid');
  await p.click('#btn-again');
  await vis(p, '#hint', 5000);
  log = await pokiLog(p);
  check(!log.includes('commercial'), 'no commercial break chained right after a rewarded break: ' + log.join(','));
  await p.goto(url('poki', overQ));
  await vis(p, '#over', 15000);
  await sleep(600);
  await p.click('#btn-again');
  await until(p, () => (window.__pokiLog || []).includes('commercial'), null, 5000);
  await vis(p, '#hint', 5000);
  log = await pokiLog(p);
  await noDupEvents(log);
  check(!p.sb.calls.length, 'no external requests on Poki');
  return p;
});

test('Poki: refused reward pays nothing, init failure plays ad-free', async () => {
  const p = await open('poki', { save: base, poki: { reward: false }, q: overQ });
  await vis(p, '#over', 15000);
  const before = (await saveOf(p)).coins;
  await sleep(600);
  await p.click('#btn-double');
  await sleep(800);
  check((await saveOf(p)).coins === before, 'no coins');
  check(!(await p.locator('.toast', { hasText: 'video' }).count()), 'silent on Poki');
  await p.context().close();
  const q = await open('poki', { save: base, poki: { initReject: true }, q: overQ });
  await vis(q, '#over', 15000);
  check(!(await isVis(q, '#btn-double')), 'no rewarded UI without the SDK');
  check(!(await pokiLog(q)).includes('start'), 'no events after a failed init');
  return q;
});

for (const [w, h] of [[907, 510], [1216, 684], [1077, 606], [821, 462], [1366, 768], [1920, 1080], [1536, 864], [1280, 720], [800, 450], [1080, 607]]) {
  test(`embedded in a sandboxed iframe at ${w}x${h}`, async () => {
    const p = await open('crazygames-full', { cloud: { guest: base }, q: undefined, ctx: { viewport: { width: w + 40, height: h + 40 } } });
    await p.goto(`http://127.0.0.1:${HOST}/host.html?w=${w}&h=${h}&src=${encodeURIComponent(url('crazygames-full', ''))}`);
    const f = p.frameLocator('iframe');
    const frame = p.frames().find((x) => x.url().includes(':' + PKGS['crazygames-full']));
    await f.locator('#menu').waitFor({ state: 'visible', timeout: 8000 });
    await noOverflow(p, frame);
    const play = await f.locator('#btn-play').boundingBox();
    check(play && play.y + play.height <= h + 20 + 2, 'PLAY visible without scrolling at ' + h);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `iframe-${w}x${h}-menu.png`) });
    await f.locator('#btn-play').click();
    await f.locator('#hint').waitFor({ state: 'visible' });
    await p.keyboard.press('ArrowRight');
    await f.locator('#hint').waitFor({ state: 'hidden' });
    await sleep(1500);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `iframe-${w}x${h}-play.png`) });
    await p.keyboard.press('KeyP');
    await f.locator('#pause').waitFor({ state: 'visible' });
    await frame.goto(url('crazygames-full', overQ));
    await f.locator('#over').waitFor({ state: 'visible', timeout: 15000 });
    await noOverflow(p, frame);
    const again = await f.locator('#btn-again').boundingBox();
    check(again && again.y + again.height <= h + 20 + 2, 'PLAY AGAIN visible without scrolling');
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `iframe-${w}x${h}-over.png`) });
    return p;
  }, { devices: ['desktop'] });
}

test('mobile layouts: portrait, landscape and tablet play and show the game over screen', async () => {
  for (const dev of ['phone', 'phoneLand', 'tablet']) {
    const p = await open('crazygames-full', { device: dev, cloud: { guest: base }, q: '' });
    await vis(p, '#menu');
    await noOverflow(p);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-menu.png`) });
    await p.locator('#btn-play').tap();
    await vis(p, '#hint');
    await tapStart(p);
    await hid(p, '#hint');
    await sleep(1200);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-play.png`) });
    await p.goto(url('crazygames-full', overQ));
    await vis(p, '#over', 15000);
    await noOverflow(p);
    const again = await p.locator('#btn-again').boundingBox();
    const vp = p.viewportSize();
    check(again.y + again.height <= vp.height + 1, `${dev}: PLAY AGAIN on screen`);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `mobile-${dev}-over.png`) });
    if (p.errors.length) throw new Error(dev + ': ' + p.errors.join(' | '));
    await p.context().close();
  }
}, { devices: ['phone'] });

test('every package loads clean from its own origin', async () => {
  for (const pkg of Object.keys(PKGS)) {
    const p = await open(pkg, { q: '' });
    await vis(p, '#hint');
    const bad = [];
    p.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
    await p.reload();
    await vis(p, '#hint');
    await sleep(500);
    check(!bad.length, pkg + ' broken requests: ' + bad.join(','));
    if (p.errors.length) throw new Error(pkg + ': ' + p.errors.join(' | '));
    await p.context().close();
  }
});

const SWAP_DIR = path.join(WORK, 'swap');
function swapTo(pkg) {
  fs.rmSync(SWAP_DIR, { recursive: true, force: true });
  fs.cpSync(path.join(WORK, pkg), SWAP_DIR, { recursive: true });
}
async function sessionCtx() {
  const ctx = await browser.newContext(DEVICES[CUR_DEV]);
  await ctx.route(/sdk\.crazygames\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: MOCK_CG }));
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(() => { try { window.__cg = JSON.parse(localStorage.getItem('__cgopts') || '{}'); } catch (e) { window.__cg = {}; } });
  const page = await ctx.newPage();
  page.errors = []; page.pkg = 'swap'; page.device = CUR_DEV;
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  await page.goto(`http://127.0.0.1:${SWAP}/__seed`);
  page.errors.length = 0;
  return page;
}
async function boot(p, cg, q) {
  await p.evaluate((o) => localStorage.setItem('__cgopts', JSON.stringify(o)), cg || {});
  await p.goto(`http://127.0.0.1:${SWAP}/${q || ''}`);
  await until(p, () => window.PS && window.PS.Save && window.PS.Save.data.player && document.querySelector('.screen:not(.hidden), #hint:not(.hidden)'), null, 12000);
}
const cloudSave = (p, user) => p.evaluate((u) => { const m = JSON.parse(localStorage.getItem('__cgdata_' + u) || '{}'); return m['pastself.v1'] ? JSON.parse(m['pastself.v1']) : null; }, user);
const strip = (s) => { const c = JSON.parse(JSON.stringify(s)); delete c.deathsSinceAd; delete c.lastAdAt; return c; };

function richSave() {
  const today = new Date().toISOString().slice(0, 10), dn = Math.floor(Date.now() / 86400000);
  return {
    v: 2, coins: 2345, best: 1500, games: 57, totalGems: 400, lifeSec: 4000, era: 3,
    skins: ['comet', 'lime', 'gold'], skin: 'gold', ghostSkins: ['crimson', 'inferno'], ghostSkin: 'inferno',
    muted: true, tutorialDone: true, stick: true, raceFx: false, haptics: false, shake: false,
    missions: [{ t: 0, target: 14, progress: 9, reward: 65 }, { t: 3, target: 750, progress: 420, reward: 90 }, { t: 7, target: 10, progress: 6, reward: 65 }],
    missionLevel: { 0: 1, 3: 2, 7: 1 },
    daily: { day: FX.day, best: FX.todayBest.score, tries: 3, replay: FX.todayBest.code, sent: '' },
    streak: { last: today, count: 4 }, deaths: { 3: [2, 50], 5: [1, 55] }, form: { normal: [[300, dn], [420, dn], [380, dn]], daily: [[FX.todayBest.score, dn]] },
    seen: { race: true, haunt: true }, deathsSinceAd: 2, lastAdAt: 0, freeCoinsDay: '', freeCoinsUsed: 0,
    name: 'Basic_Player', player: '6f1c2a9e-1b2c-4d3e-8f00-112233445566',
  };
}

for (const user of ['', 'Basic_Player']) {
  test(`Basic to Full Launch: ${user ? 'signed-in' : 'guest'} progress carries over exactly`, async () => {
    swapTo('crazygames-basic');
    const p = await sessionCtx();
    const who = user || 'guest';
    await p.evaluate((a) => localStorage.setItem('__cgdata_' + a.who, JSON.stringify({ 'pastself.v1': JSON.stringify(a.save) })), { who, save: richSave() });
    await boot(p, { user }, '');
    await vis(p, '#menu');
    const seeded = await cloudSave(p, who);
    for (const k of ['coins', 'best', 'games', 'skins', 'skin', 'ghostSkins', 'ghostSkin', 'missions', 'missionLevel', 'daily', 'streak', 'deaths', 'name', 'player', 'stick', 'shake', 'haptics', 'raceFx', 'muted', 'lifeSec', 'era'])
      check(JSON.stringify(seeded[k]) === JSON.stringify(richSave()[k]), `Basic kept ${k}: ${JSON.stringify(seeded[k])}`);
    await boot(p, { user }, overQ);
    await vis(p, '#over', 15000);
    const afterBasic = await cloudSave(p, who);
    check(afterBasic.games === 58, 'one Basic run recorded');
    swapTo('crazygames-full');
    await boot(p, { user }, '');
    await vis(p, '#menu');
    const afterUpgrade = await cloudSave(p, who);
    check(JSON.stringify(strip(afterUpgrade)) === JSON.stringify(strip(afterBasic)), 'upgrading to Full changes nothing in the save');
    check(await p.evaluate(() => document.body.classList.contains('stick') && window.PS.Render.calm && window.PS.Sfx.silent), 'settings applied after the upgrade');
    check((await p.locator('#coins').innerText()).replace(/\D/g, '') === String(afterBasic.coins), 'menu shows the same coins');
    check(!(await p.evaluate(() => localStorage.getItem('pastself.v1'))), 'no stray local copy was written');
    await boot(p, { user }, overQ);
    await vis(p, '#over', 15000);
    const earned = +(await p.locator('#st-coins').innerText()).replace(/\D/g, '');
    const afterFull = await cloudSave(p, who);
    check(afterFull.games === 59, 'one Full run recorded, nothing replayed twice');
    check(afterFull.coins === afterBasic.coins + earned, `coins grew by exactly this run (${afterBasic.coins} + ${earned} = ${afterFull.coins})`);
    check(afterFull.player === richSave().player && afterFull.name === 'Basic_Player', 'leaderboard identity kept');
    check(JSON.stringify(afterFull.skins) === JSON.stringify(richSave().skins) && afterFull.skin === 'gold', 'skins kept');
    return p;
  }, { timeout: 60000 });
}

test('Data module unavailable, then available, then guest logs in: nothing lost', async () => {
  swapTo('crazygames-full');
  const p = await sessionCtx();
  await boot(p, { dataBroken: true }, overQ);
  await vis(p, '#over', 15000);
  const local = await p.evaluate(() => JSON.parse(localStorage.getItem('pastself.v1')));
  check(local && local.games === 1 && local.coins > 0, 'progress falls back to local storage while the data module is off');
  check(!(await cloudSave(p, 'guest')), 'nothing written to the disabled data module');
  await boot(p, {}, '');
  await vis(p, '#menu');
  const guest = await cloudSave(p, 'guest');
  check(guest && guest.games === 1 && guest.coins === local.coins, 'local progress moved into the data module once it works');
  check(guest.player === local.player, 'same player id');
  await boot(p, { user: 'NewAccount', copyGuest: true }, '');
  await vis(p, '#menu');
  const acct = await cloudSave(p, 'NewAccount');
  check(acct && acct.games === guest.games && acct.coins === guest.coins && acct.player === guest.player, 'guest progress is on the account after login');
  await boot(p, { user: 'OtherAccount' }, '');
  await vis(p, '#hint');
  check((await cloudSave(p, 'OtherAccount')).games === 0, 'a different account on this device starts fresh');
  check((await cloudSave(p, 'NewAccount')).games === guest.games, 'and the first account is untouched');
  p.errors = p.errors.filter((e) => !/data module/i.test(e));
  return p;
}, { timeout: 60000 });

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
    await p.goto(url('web', '?bot=1&seed=197'));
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
  const p = await open('web', { device: 'phone', save: base, q: '' });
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

test('runs smoothly on a slow phone (6x CPU throttle)', async () => {
  const p = await open('crazygames-basic', { device: 'phone', save: base, q: undefined });
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await p.addInitScript(() => {
    window.__ft = [];
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    const tick = (t) => { if (last) window.__ft.push(t - last); last = t; raf(tick); };
    raf(tick);
  });
  await p.goto(url('crazygames-basic', '?bot=1&seed=1641&ff=20'));
  await sleep(6000);
  const ft = (await p.evaluate(() => window.__ft)).slice(30).sort((a, b) => a - b);
  const med = ft[Math.floor(ft.length / 2)], p95 = ft[Math.floor(ft.length * 0.95)];
  console.log(`      6x throttle: median ${med.toFixed(1)}ms (${(1000 / med).toFixed(0)} fps), p95 ${p95.toFixed(1)}ms, ${ft.length} frames`);
  check(med < 20 && p95 < 40, 'smooth under 6x throttle');
  return p;
}, { devices: ['phone'], browsers: ['chromium'] });

test('privacy notice is visible to new players where the leaderboard runs', async () => {
  const p = await open('crazygames-full', { cloud: { CoolCat_99: base }, cg: { user: 'CoolCat_99' }, q: '' });
  await vis(p, '#menu');
  await p.click('#btn-privacy');
  await vis(p, '#settings');
  check(/CrazyGames username/.test(await p.locator('#set-privacy').innerText()), 'settings explain what is public');
  await p.goto(url('crazygames-full', '?bot=1&ff=300&go=over&daily=1&once=1&seed=197'));
  await vis(p, '#over', 15000);
  await vis(p, '#lb-note');
  await p.locator('#lb-status', { hasText: 'today' }).waitFor({ timeout: 8000 });
  await p.goto(url('crazygames-full', '?bot=1&ff=300&go=over&daily=1&once=1&seed=5'));
  await vis(p, '#over', 15000);
  check(!(await isVis(p, '#lb-note')), 'shown until the first submission, then quiet');
  await p.context().close();
  const q = await open('poki', { save: base, q: '' });
  await vis(q, '#menu');
  check(!(await isVis(q, '#btn-privacy')), 'no leaderboard, no data collected, no link on Poki');
  return q;
});

test('PWA: service worker caches its own files, works offline, updates without touching other caches', async () => {
  const p = await open('web', { q: '' });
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
  if (BROWSER !== 'firefox') {
    await p.context().setOffline(true);
    await p.reload();
    await vis(p, '#hint');
    await p.goto(url('web', '?seed=5'));
    await vis(p, '#hint');
    await p.context().setOffline(false);
  }
  const dir = path.join(WORK, 'web');
  const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');
  fs.writeFileSync(path.join(dir, 'sw.js'), sw.replace(/const VERSION = PREFIX \+ '[0-9a-f]+';/, "const VERSION = PREFIX + 'feedbeef00';"));
  try {
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await until(p, () => caches.keys().then((k) => k.includes('pastself-feedbeef00') && k.filter((x) => x.startsWith('pastself-')).length === 1), null, 10000);
    check((await p.evaluate(() => caches.keys())).includes('other-app-v1'), 'unrelated cache still kept after update');
  } finally { fs.writeFileSync(path.join(dir, 'sw.js'), sw); }
  p.errors = p.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|network connection/i.test(e));
  return p;
}, { timeout: 40000 });

(async () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  for (const pkg of Object.keys(PKGS)) {
    const dir = path.join(WORK, pkg), zip = path.join(REPO, `dist/past-self-${pkg}.zip`);
    if (!fs.existsSync(zip)) { console.error(`missing ${zip}: run npm run build first`); process.exit(1); }
    fs.mkdirSync(dir, { recursive: true });
    unzip(zip, dir);
    await serve(dir, PKGS[pkg]);
  }
  await serve(SWAP_DIR, SWAP);
  await serve(WORK, HOST, { pages: { '/host.html': `<!doctype html><html><body style="margin:0;padding:20px;background:#222"><script>
    const q = new URLSearchParams(location.search), f = document.createElement('iframe');
    f.src = q.get('src'); f.width = q.get('w'); f.height = q.get('h'); f.style.border = '0';
    f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-pointer-lock');
    f.setAttribute('allow', 'autoplay; fullscreen; clipboard-write; web-share; gamepad');
    document.body.appendChild(f);</script></body></html>` } });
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
