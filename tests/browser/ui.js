const { chromium, firefox, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');
const { serve } = require('./serve.js');
const FX = require('./fixtures.js')();
const { twistFor } = require('../../src/sim.js');
const TODAY_TWIST = twistFor(FX.day);
const REPO = path.join(__dirname, '../..');
const PORT = +(process.env.UI_PORT || 18180);
const BASE = `http://127.0.0.1:${PORT}/`;
const SHOTS = path.join(REPO, 'dist/test-output/shots-ui');
fs.mkdirSync(SHOTS, { recursive: true });
const BROWSER = process.env.BROWSER || 'chromium';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const SHOOT = BROWSER === 'chromium';

const CONFIGS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: BROWSER !== 'firefox', hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

const results = [];
let browser;

function check(cond, msg) { if (!cond) throw new Error(msg); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(cfgName, save, url) {
  const ctx = await browser.newContext(CONFIGS[cfgName]);
  if (BROWSER === 'chromium') await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  await ctx.route(/supabase\.co/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => console.error('CSP violation: ' + e.violatedDirective + ' ' + e.blockedURI));
    window.__dialogs = 0;
  });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push('pageerror: ' + e.message));
  page.on('dialog', (d) => { page.errors.push('unexpected dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  page.cfg = cfgName;
  if (save) {
    await page.goto(BASE + 'privacy.html');
    await page.evaluate((s) => localStorage.setItem('pastself.v1', JSON.stringify(s)), save);
  }
  if (url !== undefined) await page.goto(BASE + url);
  return page;
}
async function close(page) { await page.context().close(); }
const vis = (page, sel, timeout) => page.locator(sel).waitFor({ state: 'visible', timeout: timeout || 8000 });
const hidden = (page, sel, timeout) => page.locator(sel).waitFor({ state: 'hidden', timeout: timeout || 8000 });
const txt = (page, sel) => page.locator(sel).innerText();
async function until(page, fn, arg, timeout) {
  const t0 = Date.now();
  for (;;) {
    const v = await page.evaluate(fn, arg);
    if (v) return v;
    if (Date.now() - t0 > (timeout || 8000)) throw new Error('timed out waiting: ' + fn.toString().slice(0, 80));
    await sleep(80);
  }
}
async function shot(page, name) { if (SHOOT) await page.screenshot({ path: path.join(SHOTS, `${page.cfg}-${name}.png`) }); }
async function startInput(page) {
  if (page.cfg === 'phone') await page.touchscreen.tap(60, 500); else await page.keyboard.press('Space');
}
async function save(page) { return page.evaluate(() => JSON.parse(localStorage.getItem('pastself.v1'))); }
async function noOverflow(page) {
  const bad = await page.evaluate(() => {
    const out = [];
    if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push('page scrolls sideways');
    for (const el of document.querySelectorAll('.screen:not(.hidden) *, #pace:not(.hidden), #watchbar:not(.hidden) *, #toasts *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right > window.innerWidth + 1 || r.left < -1) out.push((el.id || el.className || el.tagName) + ' off-screen');
      const cs = getComputedStyle(el);
      if (cs.display !== 'inline' && el.scrollWidth > el.clientWidth + 1 && cs.overflow === 'visible' && cs.textOverflow !== 'ellipsis' && el.tagName !== 'svg' && !el.closest('svg')) out.push((el.id || el.className || el.tagName) + ' overflows its box');
    }
    return out.slice(0, 5);
  });
  check(!bad.length, 'layout: ' + bad.join(', '));
}
async function tapTarget(page, sel) {
  const ok = await page.evaluate((s) => {
    const el = document.querySelector(s); const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const pts = [[cx, cy - 21.5], [cx, cy + 21.5], [cx - Math.min(21.5, r.width / 2 + 1), cy], [cx + Math.min(21.5, r.width / 2 + 1), cy]];
    return { size: [r.width, r.height], hits: pts.map(([x, y]) => { const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h)); }) };
  }, sel);
  check(ok.hits.every(Boolean), `${sel} tap target under 44px (${ok.size.map(Math.round).join('x')}, ${ok.hits})`);
}
async function rowFits(page, primary, row) {
  const r = await page.evaluate(([a, b]) => {
    const p = document.querySelector(a).getBoundingClientRect(), q = document.querySelector(b).getBoundingClientRect();
    const cut = [...document.querySelectorAll(b + ' .btn span')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    return { dl: Math.round(Math.abs(p.left - q.left)), dr: Math.round(Math.abs(p.right - q.right)), cut };
  }, [primary, row]);
  check(r.dl <= 1 && r.dr <= 1, `${row} lines up with ${primary} (off by ${r.dl}, ${r.dr})`);
  check(!r.cut.length, 'labels cut off: ' + r.cut.join(', '));
}

const T = [];
function test(name, fn, opts) { T.push({ name, fn, opts: opts || {} }); }

const base = { tutorialDone: true, coins: 500, best: 300, games: 4, totalGems: 20, name: '' };
const today = FX.day;

test('menu renders with era card, missions and no nemesis yet', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#era-name')) === 'Fossil', 'fresh player starts at Fossil');
  check(/Next: Stone Age/.test(await txt(p, '#era-next')), 'era next label');
  check(/survived in all runs/.test(await txt(p, '#era-sub')), 'era explains itself');
  check((await p.locator('#missions-list li').count()) === 3, 'three missions, no nemesis line');
  check((await p.locator('.m-nem').count()) === 0, 'no nemesis line before any deaths');
  if (cfg === 'desktop') await vis(p, '#side'); else check(!(await p.locator('#side').isVisible()), 'no side board on phone');
  await noOverflow(p);
  await rowFits(p, '#btn-play', '#menu .acts');
  for (const id of ['#btn-shop', '#btn-records']) await tapTarget(p, id);
  await shot(p, 'menu-fossil');
  return p;
});

test('every secondary action is a full-width button row under its primary', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&ff=300&go=continue&seed=197&mocklb=12&lat=20');
  await vis(p, '#continue');
  const hitsSkip = () => p.evaluate(() => {
    const b = document.getElementById('btn-skip'), r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  });
  check(!(await hitsSkip()), 'a stray tap right as continue opens cannot hit no thanks');
  await sleep(650);
  check(await hitsSkip(), 'no thanks takes taps once the screen settles');
  await tapTarget(p, '#btn-skip');
  await rowFits(p, '#btn-revive', '#continue .acts');
  await noOverflow(p);
  await shot(p, 'continue-actions');
  await p.click('#btn-skip');
  await vis(p, '#over');
  await sleep(900);
  for (const id of ['#btn-share', '#btn-watch', '#btn-over-menu']) await tapTarget(p, id);
  await rowFits(p, '#btn-again', '#over .acts');
  await noOverflow(p);
  await shot(p, 'over-actions');
  const keys = cfg === 'desktop' && BROWSER !== 'webkit';
  const tabTo = async (id) => { for (let i = 0; i < 60 && (await p.evaluate(() => document.activeElement.id)) !== id; i++) await p.keyboard.press('Tab'); };
  if (keys) {
    await tabTo('btn-over-menu');
    await p.keyboard.press('Enter');
    await vis(p, '#menu');
  }
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  if (keys) { await tabTo('btn-play'); await p.keyboard.press('Enter'); } else await p.click('#btn-play');
  await vis(p, '#hint');
  await startInput(p);
  await hidden(p, '#hint');
  await p.click('#btn-pause');
  await vis(p, '#pause');
  await sleep(400);
  for (const id of ['#btn-pause-settings', '#btn-pause-menu']) await tapTarget(p, id);
  await rowFits(p, '#btn-resume', '#pause .acts');
  check((await txt(p, '#btn-pause-menu')) === 'QUIT RUN', 'quit says what happens to the run');
  await noOverflow(p);
  await shot(p, 'pause-actions');
  await p.click('#btn-pause-menu');
  await vis(p, '#menu');
  await p.evaluate(() => document.getElementById('btn-tip').classList.remove('hidden'));
  await sleep(100);
  await rowFits(p, '#btn-play', '#menu .acts');
  await tapTarget(p, '#btn-tip');
  return p;
});

test('veteran save migrates into a later era and keeps everything', async (cfg) => {
  const old = { tutorialDone: true, coins: 2300, best: 812, games: 140, totalGems: 1100, skins: ['comet', 'lime'], skin: 'lime', name: 'Alex', player: '6f1c2a9e-1b2c-4d3e-8f00-112233445566' };
  const p = await open(cfg, old, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#era-name')) === 'Renaissance', 'seeded era from old stats');
  check((await txt(p, '#coins')).replace(/\D/g, '') === '2300', 'coins kept');
  check((await txt(p, '#menu-best')).replace(/\D/g, '') === '812', 'best kept');
  const s = await save(p);
  check(s.v === 2 && s.lifeSec === 1100 * 3 + 140 * 2 && s.skin === 'lime' && s.name === 'Alex', 'save upgraded in place');
  await noOverflow(p);
  await shot(p, 'menu-veteran-era');
  return p;
});

test('tampered save does not crash or grant anything odd', async (cfg) => {
  const p = await open(cfg, null, '?mocklb=12&lat=20');
  await p.evaluate((day) => localStorage.setItem('pastself.v1', JSON.stringify({ tutorialDone: true, coins: '1e9', skins: null, skin: 'void', era: 99, v: 2, lifeSec: 'x', deaths: { 3: [1e99, 1], '<b>': [5, 5] }, form: { normal: 'x' }, daily: { replay: '<img src=x onerror=alert(1)>', day, best: 50 }, missions: 'x' })), today);
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#coins')) === '0', 'string coins ignored');
  check((await txt(p, '#era-name')) === 'Time Lord', 'clamped era is valid');
  check(/Past You #3/.test(await txt(p, '.m-nem')), 'kills clamped, still a sane nemesis line');
  await p.click('#btn-daily');
  await vis(p, '#hint');
  check(!(await p.locator('#pace').isVisible()), 'broken best replay just disables the race');
  await p.keyboard.press('Space');
  await sleep(400);
  await p.goto(BASE + '?mocklb=12&lat=20');
  await p.evaluate(() => localStorage.setItem('pastself.v1', '{{{not json'));
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#hint');
  const fresh = await save(p);
  check(fresh.era === 0 && fresh.coins === 25 && fresh.games === 0 && fresh.skins.length === 1, 'corrupt json falls back to a fresh save, and a fresh save lands in gameplay');
  return p;
});

test('play, pause and resume', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await p.click('#btn-play');
  await vis(p, '#hint');
  check(!(await p.locator('#pace').isVisible()), 'no pace pill in normal runs');
  await startInput(p);
  await hidden(p, '#hint');
  await sleep(700);
  const t1 = parseFloat(await txt(p, '#hud-time'));
  check(t1 > 0.2, 'time runs');
  await p.click('#btn-pause');
  await vis(p, '#pause');
  const t2 = parseFloat(await txt(p, '#hud-time'));
  await sleep(500);
  check(parseFloat(await txt(p, '#hud-time')) === t2, 'paused clock stops');
  await p.click('#btn-resume');
  await vis(p, '#hint');
  await startInput(p);
  await sleep(400);
  check(parseFloat(await txt(p, '#hud-time')) > t2, 'resumed');
  return p;
});

test('revive flow', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&ff=300&go=continue&seed=197&mocklb=12&lat=20');
  await vis(p, '#continue');
  await p.click('#btn-revive');
  await vis(p, '#hint');
  check(!(await p.locator('#hint-extra').isVisible()), 'no extra hint after a revive');
  await startInput(p);
  await hidden(p, '#hint');
  return p;
});

test('game over names the killer and shows form', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { form: { normal: [[120, 20430], [90, 20431], [200, 20432], [150, 20433]], daily: [] } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === `KILLED BY PAST YOU #${FX.seed197.killer}`, 'title names the ghost');
  check((await txt(p, '#over-sub')).length > 5, 'sub line has personality');
  await vis(p, '#over-form');
  check((await p.locator('#form-svg polyline').count()) === 1 && (await p.locator('#form-svg circle').count()) === 1, 'sparkline with this run highlighted');
  check(/YOUR FORM · LAST 5 RUNS/.test(await txt(p, '#form-label')), 'form label: ' + (await txt(p, '#form-label')));
  check((await txt(p, '#form-line')).length > 5, 'context line');
  check(!(await p.locator('#over-era').isVisible()), 'no era-up');
  await sleep(900);
  await noOverflow(p);
  await shot(p, 'over-killer-form');
  const s = await save(p);
  check(s.deaths[FX.seed197.killer][0] === 1, 'death recorded against the ghost number');
  await p.click('#btn-again');
  await vis(p, '#hud');
  return p;
});

test('form needs enough data before making claims', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { form: { normal: [[100, 20430]], daily: [] } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over-form');
  check(/3 more runs to see your trend/.test(await txt(p, '#form-line')), 'honest when data is thin: ' + (await txt(p, '#form-line')));
  return p;
});

test('nemesis strikes again', async (cfg) => {
  const k = FX.seed197.killer;
  const p = await open(cfg, Object.assign({}, base, { deaths: { [k]: [13, 3] } }), '?mocklb=12&lat=20');
  await vis(p, '.m-nem');
  check(new RegExp(`Past You #${k} appears`).test(await txt(p, '.m-nem')), 'menu explains the nemesis rule');
  check(/It got you 13 times/.test(await txt(p, '.m-nem')), 'menu shows kill count');
  await shot(p, 'menu-nemesis');
  await p.goto(BASE + '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === `KILLED BY YOUR NEMESIS #${k}`, 'title calls out the nemesis');
  check(/14/.test(await txt(p, '#over-sub')), 'count goes to 14: ' + (await txt(p, '#over-sub')));
  await sleep(900);
  await shot(p, 'over-nemesis-again');
  return p;
});

test('outlasting the nemesis pays coins only', async (cfg) => {
  const n = FX.seed197.dodge;
  const p = await open(cfg, Object.assign({}, base, { deaths: { [n]: [4, 3] } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  await p.locator('.toast', { hasText: `Outlasted nemesis #${n}` }).waitFor({ timeout: 4000 });
  const s = await save(p);
  check(s.best === Math.max(base.best, FX.seed197.score), 'score untouched by the bonus');
  await shot(p, 'over-nemesis-bonus');
  return p;
});

test('era up is celebrated and reskins', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 290, era: 0 }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over-era');
  check((await txt(p, '#over-era')) === 'NEW ERA · STONE AGE', 'era pill');
  await sleep(1200);
  await noOverflow(p);
  await shot(p, 'over-era-up');
  await p.click('#btn-over-menu');
  await vis(p, '#menu');
  check((await txt(p, '#era-name')) === 'Stone Age', 'menu shows the new era');
  check(await p.locator('#era.up').count() === 1, 'menu card glows once');
  await shot(p, 'menu-era-up');
  return p;
});

test('race your best on the daily', async (cfg) => {
  const sv = Object.assign({}, base, { name: 'Me', daily: { day: today, best: FX.todayBest.score, tries: 1, replay: FX.todayBest.code } });
  const p = await open(cfg, sv, '?mocklb=12&lat=20');
  await p.click('#btn-daily');
  await vis(p, '#hint-extra');
  check(/marked YOUR BEST is your best run today/.test(await txt(p, '#hint-extra')), 'first-time race hint');
  await vis(p, '#pace');
  check((await txt(p, '#pace')) === 'Level with your best', 'starts level: ' + (await txt(p, '#pace')));
  await noOverflow(p);
  await shot(p, 'race-hint');
  await p.keyboard.press('Space');
  await hidden(p, '#hint');
  await sleep(300);
  check((await save(p)).seen.race === true, 'hint marked as seen');
  await p.click('#btn-pause');
  await vis(p, '#pause');
  check(await p.locator('#pace').isVisible(), 'pill stays visible while paused');
  await p.click('#btn-pause-menu');
  await vis(p, '#menu');
  await p.click('#btn-daily');
  await vis(p, '#hint');
  if (TODAY_TWIST) check(/^Today's twist: /.test(await txt(p, '#hint-extra')), 'race hint only shows once, the twist stays');
  else check(!(await p.locator('#hint-extra').isVisible()), 'race hint only shows once');
  await p.goto(BASE + '?bot=1&daily=1&ff=8&mocklb=12&lat=20');
  await vis(p, '#pace');
  await until(p, () => /ahead|behind|Level/.test(document.getElementById('pace').textContent));
  await sleep(250);
  await shot(p, 'race-live');
  return p;
});

test('a best the server missed is sent again on the next visit', async (cfg) => {
  const sv = Object.assign({}, base, { name: 'Me', seen: { lb: true }, daily: { day: today, best: FX.todayBest.score, tries: 1, replay: FX.todayBest.code, sent: '' } });
  const p = await open(cfg, sv, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await until(p, (sig) => JSON.parse(localStorage.getItem('pastself.v1')).daily.sent === sig, `${FX.todayBest.score}|Me`, 8000);
  if (cfg === 'desktop') await p.locator('#side-body .sr.me .nm', { hasText: /^Me$/ }).waitFor({ timeout: 8000 });
  return p;
});

test('a player who skipped the name field joins from the board', async (cfg) => {
  const sv = Object.assign({}, base, { daily: { day: today, best: FX.todayBest.score, tries: 1, replay: FX.todayBest.code, sent: '' } });
  const p = await open(cfg, sv, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  if (cfg === 'desktop') {
    await p.locator('#side-more', { hasText: 'Add your name to join' }).waitFor({ timeout: 10000 });
    await p.click('#side-more');
  } else {
    await p.click('#btn-board');
    await vis(p, '#btn-join', 15000);
    check((await txt(p, '#btn-join')).includes(FX.todayBest.score.toLocaleString()), 'join link names the best');
    await p.click('#btn-join');
  }
  await vis(p, '#rename-form', 15000);
  check(await p.evaluate(() => document.activeElement.id === 'rename-input'), 'name field focused');
  check((await txt(p, '#rename-form button')) === 'Join', 'field says join, not save');
  check(/shown publicly/.test(await txt(p, '#toasts')), 'public data notice before joining');
  await shot(p, 'board-join');
  await p.fill('#rename-input', 'Late Joiner');
  await p.click('#rename-form button');
  await p.locator('.lb-row.me .nm', { hasText: /^Late Joiner$/ }).waitFor({ timeout: 15000 });
  await p.locator('#btn-rename', { hasText: 'Rename Late Joiner' }).waitFor({ timeout: 8000 });
  const s = await save(p);
  check(s.name === 'Late Joiner' && s.daily.sent === `${FX.todayBest.score}|Late Joiner`, 'name saved and best marked sent');
  return p;
});

test('a first submit that fails is retried from the board', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&daily=1&ff=300&go=over&once=1&mocklb=12&lat=20');
  await vis(p, '#name-form');
  await p.evaluate(() => {
    const dev = window.PS.Dev, rpc = dev.rpc;
    window.__submits = 0;
    dev.rpc = async (fn, b) => {
      if (fn === 'submit_daily' && ++window.__submits === 1) throw new Error('submit_daily: 503 {"message":"upstream timeout"}');
      return rpc(fn, b);
    };
  });
  await p.fill('#name-input', 'Unlucky');
  await p.click('#name-form button');
  await p.locator('#lb-status', { hasText: 'Retry' }).waitFor({ timeout: 10000 });
  check(/Leaderboard offline/.test(await txt(p, '#lb-status')), 'failure is shown on the results screen');
  check((await save(p)).daily.sent === '', 'best not marked sent');
  await p.click('#lb-status');
  await vis(p, '#board');
  await p.locator('#board-list .lb-row.me .nm', { hasText: /^Unlucky$/ }).waitFor({ timeout: 15000 });
  check(await p.evaluate(() => window.__submits) === 2, 'sent once more, not repeatedly');
  return p;
});

test('no race without a best, and none in normal runs', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await p.click('#btn-daily');
  await vis(p, '#hint');
  check(!(await p.locator('#pace').isVisible()), 'no pace pill with no best yet');
  if (TODAY_TWIST) check(/^Today's twist: /.test(await txt(p, '#hint-extra')), 'only the twist of the day is explained');
  else check(!(await p.locator('#hint-extra').isVisible()), 'clean with no best yet');
  return p;
});

test('daily with mock leaderboard, board and replays', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&daily=1&ff=300&go=over&mocklb=12&lat=20');
  await vis(p, '#over');
  check(/DAILY #/.test(await txt(p, '#over-mode')), 'daily label');
  await vis(p, '#name-form');
  await p.fill('#name-input', 'Tester');
  await p.click('#name-form button');
  await p.locator('#lb-status', { hasText: 'today' }).waitFor({ timeout: 15000 });
  const s = await save(p);
  check(s.daily.tries === 1 && s.daily.replay && s.form.daily.length === 1 && s.form.normal.length === 0, 'daily run recorded separately');
  await p.click('#lb-status');
  await vis(p, '#board');
  await p.locator('#board-list .lb-row').first().waitFor({ timeout: 20000 });
  await p.locator('#board-list .lb-row').last().click();
  await vis(p, '#watchbar');
  check(await p.locator('#btn-wb-haunt').isVisible(), 'board replays offer play inside');
  for (let i = 0; i < 2; i++) await p.click('#btn-speed');
  await vis(p, '#watchend', 90000);
  await vis(p, '#btn-we-haunt');
  await sleep(350);
  await rowFits(p, '#btn-we-play', '#watchend .acts');
  for (const id of ['#btn-we-again', '#btn-we-menu']) await tapTarget(p, id);
  await noOverflow(p);
  await p.click('#btn-we-menu');
  await vis(p, '#board');
  await p.click('#btn-board-back');
  await vis(p, '#menu');
  return p;
}, { timeout: 150000 });

test('wide screen side leaderboard goes live in daily runs', async (cfg) => {
  if (cfg !== 'desktop') return null;
  const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), '?bot=1&daily=1&mocklb=12&lat=20');
  await vis(p, '#side');
  await until(p, () => document.getElementById('side').classList.contains('is-live'), null, 10000);
  await p.locator('#side .sr.live').waitFor({ timeout: 15000 });
  await shot(p, 'side-live');
  return p;
}, { timeout: 60000 });

const panelH = (p, sel) => p.evaluate((s) => document.querySelector(s + ' .panel').offsetHeight, sel);
async function inPanel(p, scr, sel) {
  const ok = await p.evaluate(([a, b]) => {
    const P = document.querySelector(a + ' .panel').getBoundingClientRect(), r = document.querySelector(b).getBoundingClientRect();
    return r.top >= P.top - 1 && r.bottom <= P.bottom + 1;
  }, [scr, sel]);
  check(ok, `${sel} sits inside the ${scr} panel`);
}

test('board renames inline and refuses taken names', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), '?mocklb=12&me=3&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-board');
  await vis(p, '#btn-rename', 15000);
  check(/Rename Me/.test(await txt(p, '#btn-rename')), 'rename link names the player');
  await p.click('#btn-rename');
  await vis(p, '#rename-form');
  check(!(await p.locator('#board-status').isVisible()), 'link swaps for the field');
  check((await p.inputValue('#rename-input')) === 'Me', 'field prefilled with current name');
  check(await p.evaluate(() => document.activeElement.id === 'rename-input'), 'field focused');
  await shot(p, 'rename-open');
  await inPanel(p, '#board', '#btn-board-play');
  await noOverflow(p);
  const other = await p.locator('#board-list .lb-row:not(.me) .nm').first().innerText();
  const swapped = [...other].map((c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())).join('');
  await p.fill('#rename-input', swapped);
  await p.click('#rename-form button');
  await p.locator('.toast', { hasText: "isn't available" }).waitFor();
  check(await p.locator('#rename-form').isVisible(), 'stays open on a taken name');
  check((await save(p)).name === 'Me', 'taken name not saved');
  await p.fill('#rename-input', 'x');
  await p.click('#rename-form button');
  await p.locator('.toast', { hasText: '2 to 14' }).waitFor();
  await p.fill('#rename-input', 'Fresh Name');
  await p.click('#rename-form button');
  await p.locator('#btn-rename', { hasText: 'Rename Fresh Name' }).waitFor({ timeout: 15000 });
  check(!(await p.locator('#rename-form').isVisible()), 'field closes after saving');
  check((await save(p)).name === 'Fresh Name', 'new name saved');
  if (cfg === 'desktop') {
    await p.click('#btn-rename');
    await vis(p, '#rename-form');
    await p.press('#rename-input', 'Escape');
    await hidden(p, '#rename-form');
    check(await p.locator('#board').isVisible() && await p.locator('#btn-rename').isVisible(), 'escape cancels without leaving the board');
  }
  return p;
}, { timeout: 60000 });

test('over screen join refuses taken names; saved taken name asks again', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&daily=1&ff=300&go=over&mocklb=12&lat=20');
  await vis(p, '#name-form', 20000);
  await p.fill('#name-input', 'mira');
  await p.click('#name-form button');
  await p.locator('.toast', { hasText: "isn't available" }).waitFor();
  check(await p.locator('#name-form').isVisible() && !(await p.locator('#lb-status').isVisible()), 'form stays for a taken name');
  check(!(await save(p)).name, 'taken name not saved');
  await p.fill('#name-input', 'Unique1');
  await p.click('#name-form button');
  await p.locator('#lb-status', { hasText: 'today' }).waitFor({ timeout: 15000 });
  await close(p);
  const q = await open(cfg, Object.assign({}, base, { name: 'Zed' }), '?bot=1&daily=1&ff=300&go=over&mocklb=12&lat=20');
  await vis(q, '#over', 20000);
  await q.locator('.toast', { hasText: "isn't available" }).waitFor({ timeout: 15000 });
  await vis(q, '#name-form');
  check((await q.inputValue('#name-input')) === 'Zed', 'form prefilled with the clashing name');
  check(!(await save(q)).name, 'clashing name cleared');
  return q;
}, { timeout: 90000 });

test('board and skins panels keep one size across tabs and states', async (cfg) => {
  const sizes = [];
  for (const n of [3, 60]) {
    const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), `?mocklb=${n}&me=2&lat=400`);
    await vis(p, '#menu');
    await p.click('#btn-board');
    await vis(p, '#board .gload');
    sizes.push(['loading', n, await panelH(p, '#board')]);
    await vis(p, '#btn-rename', 20000);
    sizes.push(['today', n, await panelH(p, '#board')]);
    await inPanel(p, '#board', '#btn-board-play');
    if (n === 60) {
      const sc = await p.evaluate(() => { const l = document.getElementById('board-list'); return l.scrollHeight > l.clientHeight + 4 && getComputedStyle(l).overflowY === 'auto'; });
      check(sc, 'long board scrolls inside the panel');
    }
    await p.click('#board-tabs button[data-day=yesterday]');
    await vis(p, '#btn-rename', 20000);
    sizes.push(['yesterday', n, await panelH(p, '#board')]);
    await shot(p, `board-${n}-yesterday`);
    await p.click('#btn-rename');
    sizes.push(['rename', n, await panelH(p, '#board')]);
    await noOverflow(p);
    await close(p);
  }
  const b = sizes.map((x) => x[2]);
  check(b.every((h) => h === b[0]), 'board height constant: ' + sizes.map((x) => x.join(':')).join(' '));
  const p = await open(cfg, Object.assign({}, base, { coins: 100, skins: ['comet', 'frost', 'candy', 'heart', 'bloom', 'solstice', 'pumpkin'] }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await vis(p, '#shop');
  const w0 = await p.evaluate(() => document.querySelector('#shop .panel').offsetWidth);
  const h0 = await panelH(p, '#shop');
  await shot(p, 'shop-you');
  await p.click('#shop-tabs button[data-tab=ghost]');
  await p.locator('.skin', { hasText: 'Inferno' }).waitFor();
  const h1 = await panelH(p, '#shop');
  const w1 = await p.evaluate(() => document.querySelector('#shop .panel').offsetWidth);
  await shot(p, 'shop-past');
  check(h0 === h1 && w0 === w1 && h0 === b[0], `shop size constant (${w0}x${h0} vs ${w1}x${h1}, board ${b[0]})`);
  await p.click('#shop-tabs button[data-tab=trail]');
  const g = await p.evaluate(() => { const e = document.getElementById('shop-grid'); return { sh: e.scrollHeight, ch: e.clientHeight }; });
  if (g.sh > g.ch + 4) {
    await p.evaluate(() => { const e = document.getElementById('shop-grid'); e.scrollTop = e.scrollHeight; });
    await p.locator('.skin', { hasText: 'Void' }).click();
    await p.locator('.toast', { hasText: 'more' }).waitFor();
  }
  await noOverflow(p);
  return p;
}, { timeout: 90000 });

async function tapDraw(p) {
  await p.evaluate(() => {
    const R = PS.Render, d = R.draw;
    R.draw = function (sim, skin, o) { window.__sim = sim; window.__best = !!(o && o.best); window.__opts = o ? Object.assign({}, o) : {}; return d.apply(this, arguments); };
  });
}
const heading = (p) => p.evaluate(() => window.__sim.h);
async function stickBase(p) {
  return p.evaluate(() => {
    const m = document.getElementById('stick').style.transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px/);
    const k = document.querySelector('#stick i').style.transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px/);
    return { x: +m[1], y: +m[2], kx: +k[1], ky: +k[2], on: document.getElementById('stick').classList.contains('on') };
  });
}
async function settleHeading(p, want, label) {
  if (want === null) { const s = await stickBase(p); want = ((Math.round(Math.atan2(s.ky, s.kx) / (2 * Math.PI) * 172)) + 172) % 172; }
  await sleep(650);
  const a = await heading(p); await sleep(120); const b = await heading(p);
  const off = Math.min(Math.abs(a - want), 172 - Math.abs(a - want));
  check(off <= 1 && a === b, `${label}: heading ${a}/${b}, want ${want}`);
}

test('settings: gear right of sound, toggles persist, back and escape', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const m = await p.locator('#btn-mute').boundingBox(), g = await p.locator('#btn-settings').boundingBox();
  const bar = await p.locator('#topbar').boundingBox();
  check(g.x >= m.x + m.width && Math.abs(g.y - m.y) < 1, 'gear sits right of the sound button');
  check(Math.abs(g.x + g.width - (bar.x + bar.width)) < 1 && g.x + g.width <= p.viewportSize().width - 9.5, 'gear is the right-most item, inside the gutter');
  await p.click('#btn-settings');
  await vis(p, '#settings');
  const hasVib = await p.evaluate(() => typeof navigator.vibrate === 'function');
  check((await p.locator('.set-row').count()) === (hasVib ? 4 : 3), 'vibration row only where supported');
  const st = (k) => p.getAttribute(`.set-row[data-key=${k}]`, 'aria-checked');
  check(await st('stick') === 'false' && await st('raceFx') === 'true' && await st('shake') === 'true', 'defaults');
  await tapTarget(p, '.set-row[data-key=stick]');
  await noOverflow(p);
  await shot(p, 'settings');
  await p.click('.set-row[data-key=stick]');
  check(await st('stick') === 'true', 'joystick switch on');
  check((await save(p)).stick === true, 'joystick saved');
  check(await p.evaluate(() => document.body.classList.contains('stick')), 'body knows joystick mode');
  await p.click('.set-row[data-key=shake]');
  check(await p.evaluate(() => { const R = PS.Render; R.shake = 0; R.flash = 0; R.kick(20); R.flashScreen('#fff', 0.5); return R.calm && R.shake === 0 && R.flash === 0; }), 'shake and flash off');
  await shot(p, 'settings-changed');
  await p.click('#btn-settings-back');
  await vis(p, '#menu');
  await p.reload();
  await vis(p, '#menu');
  await p.click('#btn-settings');
  await vis(p, '#settings');
  check(await st('stick') === 'true' && await st('shake') === 'false', 'settings survive a reload');
  check(await p.evaluate(() => PS.Render.calm === true), 'shake setting applied on boot');
  if (cfg === 'desktop') {
    await p.keyboard.press('Escape');
    await vis(p, '#menu');
    await p.keyboard.press('Space');
    await vis(p, '#hint');
  }
  return p;
});

test('joystick steers toward the drag and stays out of the way', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { stick: true }), '?seed=197&mocklb=12&lat=20');
  await vis(p, '#menu');
  await tapDraw(p);
  await p.click('#btn-play');
  await vis(p, '#hint');
  check(/drag anywhere to steer/i.test(await txt(p, '#hint-how')), 'hint explains the joystick');
  check(!(await p.locator('.hint-sides').isVisible()), 'no hold-a-side labels');
  check(!(await stickBase(p).catch(() => ({ on: false }))).on, 'joystick hidden before touching');
  const vp = p.viewportSize(), cx = Math.round(vp.width / 2), cy = Math.round(vp.height * 0.75);
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await hidden(p, '#hint');
  let s = await stickBase(p);
  check(s.on && Math.abs(s.x - cx) < 1 && Math.abs(s.y - cy) < 1, 'joystick appears under the finger');
  check(await p.evaluate(() => getComputedStyle(document.getElementById('stick')).pointerEvents === 'none'), 'joystick never eats taps');
  const h0 = await heading(p);
  await sleep(300);
  check(await heading(p) === h0 && h0 === 129, 'resting thumb keeps going straight');
  await p.mouse.move(cx + 90, cy, { steps: 6 });
  s = await stickBase(p);
  check(Math.hypot(s.kx, s.ky) <= 40.5 && Math.abs(s.x - (cx + 50)) < 1, 'knob clamps and the base follows the thumb');
  await shot(p, 'stick-right');
  await settleHeading(p, 0, 'right');
  s = await stickBase(p);
  await p.mouse.move(s.x, s.y - 80, { steps: 6 });
  s = await stickBase(p);
  check(s.ky < -30 && Math.abs(s.kx) < 20, 'knob points up');
  await settleHeading(p, null, 'up');
  s = await stickBase(p);
  await p.mouse.move(s.x - 80, s.y, { steps: 6 });
  await settleHeading(p, null, 'left');
  s = await stickBase(p);
  await p.mouse.move(s.x - 40, s.y + 30, { steps: 1 });
  s = await stickBase(p);
  check(Math.abs(Math.hypot(s.kx, s.ky) - 40) < 0.6, 'knob rides the rim');
  await settleHeading(p, null, 'down-left');
  await p.mouse.up();
  await sleep(250);
  check(!(await stickBase(p)).on, 'joystick fades on release');
  const hr = await heading(p); await sleep(300);
  check(await heading(p) === hr, 'no turning once released');
  if (BROWSER === 'chromium' && cfg === 'phone') {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx, y: cy + i * 15 }] });
    check((await stickBase(p)).on, 'touch shows the joystick');
    await settleHeading(p, 43, 'touch down');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx + 1, y: cy + 90 }] });
    await settleHeading(p, 43, 'small wobble keeps the line');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(250);
    check(!(await stickBase(p)).on, 'touch end hides it');
  }
  await p.click('#btn-pause');
  await vis(p, '#pause');
  check(!(await stickBase(p)).on, 'pause clears the joystick');
  await p.click('#btn-resume');
  await vis(p, '#hint');
  await p.keyboard.press('ArrowLeft');
  await hidden(p, '#hint');
  return p;
}, { timeout: 60000 });

test('settings from pause: race toggle applies mid-run, returns to pause', async (cfg) => {
  const sv = Object.assign({}, base, { name: 'Me', raceFx: false, seen: { race: true }, daily: { day: today, best: FX.todayBest.score, tries: 1, replay: FX.todayBest.code } });
  const p = await open(cfg, sv, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await tapDraw(p);
  await p.click('#btn-daily');
  await vis(p, '#hint');
  await sleep(100);
  check(!(await p.locator('#pace').isVisible()) && !(await p.evaluate(() => window.__best)), 'race off: no pill, no ring');
  await startInput(p);
  await hidden(p, '#hint');
  await sleep(300);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  await p.click('#btn-pause-settings');
  await vis(p, '#settings');
  await p.click('.set-row[data-key=raceFx]');
  await p.click('#btn-settings-back');
  await vis(p, '#pause');
  check(await p.locator('#pace').isVisible(), 'pill back on in pause');
  const t = parseFloat(await txt(p, '#hud-time'));
  await p.click('#btn-resume');
  await vis(p, '#hint');
  await startInput(p);
  await sleep(300);
  check(parseFloat(await txt(p, '#hud-time')) > t, 'run carries on after settings');
  check(await p.evaluate(() => window.__best), 'ring drawn after turning race on');
  await p.click('#btn-pause');
  await p.click('#btn-pause-settings');
  await vis(p, '#settings');
  await p.click('.set-row[data-key=raceFx]');
  if (cfg === 'desktop') await p.keyboard.press('Escape'); else await p.click('#btn-settings-back');
  await vis(p, '#pause');
  check(!(await p.locator('#pace').isVisible()), 'pill gone once race is off');
  await p.click('#btn-resume');
  await startInput(p);
  await sleep(200);
  check(!(await p.evaluate(() => window.__best)), 'ring gone once race is off');
  return p;
}, { timeout: 60000 });

test('vibration toggle silences haptics', async (cfg) => {
  if (cfg !== 'phone') return null;
  let p = null;
  for (const haptics of [true, false]) {
    if (p) await close(p);
    p = await open(cfg, Object.assign({}, base, { haptics }));
    await p.context().addInitScript(() => {
      window.__vib = [];
      Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value(ms) { window.__vib.push(ms); return true; } });
    });
    await p.goto(BASE + '?bot=1&seed=197&mocklb=12&lat=20');
    await until(p, () => +document.getElementById('hud-score').textContent > 0, null, 25000);
    await sleep(300);
    const n = await p.evaluate(() => window.__vib.length);
    check(haptics ? n > 0 : n === 0, `haptics ${haptics}: ${n} buzzes`);
  }
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-settings');
  await p.locator('.set-row[data-key=haptics]').click();
  check(await p.evaluate(() => window.__vib.includes(15)), 'turning vibration on gives a tiny buzz');
  return p;
}, { timeout: 90000 });

test('shop buy and equip', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await vis(p, '#shop');
  const before = +(await txt(p, '#shop-coins')).replace(/\D/g, '');
  await p.locator('.skin', { hasText: 'Acid' }).click();
  await p.locator('.skin.eq', { hasText: 'Acid' }).waitFor();
  check(+(await txt(p, '#shop-coins')).replace(/\D/g, '') === before - 150, 'coins spent');
  await p.click('#shop-tabs button[data-tab=ghost]');
  await p.locator('.skin', { hasText: 'Inferno' }).waitFor();
  await p.click('#btn-shop-back');
  await vis(p, '#menu');
  return p;
});

test('share link opens a replay; play inside works from it', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  await sleep(600);
  let link = null;
  if (BROWSER === 'chromium') {
    await p.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {} });
    await p.click('#btn-share');
    await p.locator('.toast', { hasText: 'Copied' }).waitFor();
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    link = (clip.match(/#w=[A-Za-z0-9_-]+/) || [])[0];
    check(link, 'share text has a replay link');
  } else link = '#w=' + FX.friendStraight.code;
  await p.goto(BASE + '?mocklb=12&lat=20' + link);
  await vis(p, '#watchbar');
  await vis(p, '#btn-wb-haunt');
  await tapTarget(p, '#btn-wb-haunt');
  await shot(p, 'watch-link-play-inside');
  await p.click('#btn-wb-haunt');
  await vis(p, '#hint-extra');
  check(/is the violet ghost/.test(await txt(p, '#hint-extra')), 'haunt hint');
  return p;
});

test('haunt: friend gets you', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), '?mocklb=12&lat=20#w=' + FX.friendStraight.code);
  await vis(p, '#watchbar');
  check((await txt(p, '#wb-name')) === 'Alex', 'name shown');
  await p.click('#btn-watch-exit');
  await vis(p, '#menu');
  await p.goto('about:blank');
  await p.goto(BASE + '?mocklb=12&lat=20#w=' + FX.friendStraight.code);
  await vis(p, '#btn-wb-haunt');
  await p.click('#btn-wb-haunt');
  await vis(p, '#hint-extra');
  check(/^Alex is the violet ghost/.test(await txt(p, '#hint-extra')), 'haunt hint names the friend');
  await vis(p, '#pace');
  check(/^Outlive Alex: \d+s to go$/.test(await txt(p, '#pace')), 'pace pill: ' + (await txt(p, '#pace')));
  check((await txt(p, '#hud-mode')) === 'HAUNT', 'hud mode');
  check(!/#w=/.test(await p.evaluate(() => location.hash)), 'link cleared once you play');
  await noOverflow(p);
  await shot(p, 'haunt-ready');
  await p.keyboard.press('Space');
  await vis(p, '#over', 10000);
  check((await txt(p, '#over-title')) === 'ALEX GOT YOU AT 0.8S', 'title: ' + (await txt(p, '#over-title')));
  check((await txt(p, '#over-mode')) === 'HAUNT · ALEX', 'mode label');
  check(/don't count toward your best/.test(await txt(p, '#over-best')), 'explains it is unranked');
  check(!(await p.locator('#over-lb').isVisible()) && !(await p.locator('#over-form').isVisible()), 'no leaderboard or form on haunt runs');
  await sleep(900);
  await noOverflow(p);
  await shot(p, 'haunt-over-got-you');
  const s = await save(p);
  check(s.best === base.best && s.daily.tries === 0 && !Object.keys(s.deaths).length, 'no best, no daily, no nemesis kill from a friend');
  if (BROWSER === 'chromium') {
    await p.evaluate(() => { try { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); } catch (e) {} });
    await p.click('#btn-share');
    await p.locator('.toast', { hasText: 'Copied' }).waitFor();
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    check(/Alex got me at 0\.8s/.test(clip), 'share line: ' + clip.split('\n')[1]);
    const link = (clip.match(/#h=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/) || [])[0];
    check(link, 'haunt share embeds both runs');
    const q = await open(cfg, base, '?mocklb=12&lat=20' + link);
    await vis(q, '#watchbar', 10000);
    check(/HAUNTING ALEX/.test(await txt(q, '#wb-mode')), 'watch label');
    await vis(q, '#watchend', 15000);
    check((await txt(q, '#we-title')) === 'ALEX GOT ME AT 0.8S', 'replayed outcome: ' + (await txt(q, '#we-title')));
    check(/verified/.test(await txt(q, '#we-sub')), 'haunt replay re-simulates exactly');
    check((await txt(q, '#we-haunt-title')) === "PLAY INSIDE ALEX'S RUN", 'offers the original run');
    await tapTarget(q, '#btn-we-haunt');
    await noOverflow(q);
    await shot(q, 'haunt-link-watchend');
    await q.click('#btn-we-haunt');
    await vis(q, '#hint-extra');
    check(/^Alex is the violet ghost/.test(await txt(q, '#hint-extra')), 'chain: play inside the original');
    if (q.errors.length) throw new Error('second page errors: ' + q.errors.join(' | '));
    await close(q);
  }
  await p.click('#btn-again');
  await vis(p, '#hint-extra');
  check(/^Alex/.test(await txt(p, '#hint-extra')), 'play again keeps haunting Alex');
  return p;
});

test('haunt: you outlive them, then replay it', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&ff=300&go=over&mocklb=12&lat=20#w=' + FX.friendShort.code);
  await vis(p, '#watchbar');
  await p.click('#btn-wb-haunt');
  await vis(p, '#over', 15000);
  check((await txt(p, '#over-title')) === 'YOU OUTLIVED ALEX', 'title: ' + (await txt(p, '#over-title')));
  check((await txt(p, '#over-sub')).startsWith(`Alex lasted ${FX.friendShort.time.toFixed(1)}s.`), 'sub: ' + (await txt(p, '#over-sub')));
  await sleep(900);
  await noOverflow(p);
  await shot(p, 'haunt-over-outlived');
  await p.click('#btn-watch');
  await vis(p, '#watchbar');
  check(!(await p.locator('#btn-wb-haunt').isVisible()), 'no play inside on your own replay');
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await sleep(2600);
  await shot(p, 'haunt-replay-friend-ended');
  await vis(p, '#watchend', 30000);
  check(/OUTLIVED ALEX/.test(await txt(p, '#we-title')), 'replay outcome: ' + (await txt(p, '#we-title')));
  check(/verified/.test(await txt(p, '#we-sub')), 'verified');
  return p;
}, { timeout: 60000 });

test('haunt in-run view and countdown', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=' + FX.friendShort.code);
  await vis(p, '#btn-wb-haunt');
  await p.goto(BASE + '?bot=1&ff=3&mocklb=12&lat=20#w=' + FX.friendShort.code);
  await vis(p, '#btn-wb-haunt');
  await p.click('#btn-wb-haunt');
  await vis(p, '#pace');
  await sleep(500);
  check(/^Outlive Alex: \d+s to go$/.test(await txt(p, '#pace')), 'countdown: ' + (await txt(p, '#pace')));
  await shot(p, 'haunt-live');
  await p.locator('#pace', { hasText: 'You outlived Alex' }).waitFor({ timeout: 20000 });
  await sleep(200);
  await shot(p, 'haunt-live-outlived');
  return p;
}, { timeout: 60000 });

test('haunting a daily run never touches the daily', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&ff=300&go=over&mocklb=12&lat=20#w=' + FX.friendDaily.code);
  await vis(p, '#btn-wb-haunt');
  await p.click('#btn-wb-haunt');
  await vis(p, '#over', 15000);
  check(!(await p.locator('#over-lb').isVisible()), 'no submit UI');
  check((await txt(p, '#over-mode')).startsWith('HAUNT'), 'haunt label');
  const s = await save(p);
  check(s.daily.tries === 0 && !s.daily.replay && s.daily.best === 0 && s.form.daily.length === 0, 'daily untouched');
  return p;
}, { timeout: 30000 });

test('broken and hostile links', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=@@@');
  await p.locator('.toast', { hasText: 'broken' }).waitFor();
  await vis(p, '#menu');
  for (const h of ['#w=AAAA', '#h=AAAA.BBBB', '#h=' + FX.friendStraight.code + '.' + FX.friendStraight.code, '#w=' + 'A'.repeat(130000)]) {
    await p.goto('about:blank');
    await p.goto(BASE + '?mocklb=12&lat=20' + h);
    await p.locator('.toast', { hasText: 'broken' }).first().waitFor();
    check(!(await p.evaluate(() => location.hash)), 'broken link is cleared');
    await vis(p, '#menu');
  }
  await p.goto('about:blank');
  await p.goto(BASE + '?mocklb=12&lat=20#w=' + FX.hostile.code);
  await vis(p, '#watchbar');
  check((await txt(p, '#wb-name')) === 'Someone', 'hostile name dropped');
  check((await p.locator('img').count()) === 0, 'nothing injected');
  await p.click('#btn-wb-haunt');
  await vis(p, '#hint-extra');
  check(/^Your friend is the violet ghost/.test(await txt(p, '#hint-extra')), 'fallback name');
  check((await p.locator('img').count()) === 0, 'still nothing injected');
  await p.goto('about:blank');
  await p.goto(BASE + '?mocklb=12&lat=20#w=' + FX.tooLong.code);
  await vis(p, '#btn-wb-haunt');
  await p.click('#btn-wb-haunt');
  await p.locator('.toast', { hasText: 'too long to play inside' }).waitFor();
  check(await p.locator('#watchbar').isVisible(), 'stays in the replay');
  return p;
});

test('changing the link while on the menu opens the replay', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.evaluate((h) => { location.hash = h; }, 'w=' + FX.friendShort.code);
  await vis(p, '#watchbar');
  return p;
});

test('field guide: beside the board on wide screens, in pause on phones', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const rows = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi')].map((li) => [li.dataset.id, li.querySelector('b').textContent, li.classList.contains('unknown')]));
  check(rows.length === 9, 'nine items');
  check(rows.slice(0, 3).every((r) => !r[2]) && rows.slice(3).every((r) => r[1] === '???' && r[2]), 'new items start undiscovered: ' + JSON.stringify(rows));
  const hints = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi.unknown small')].map((e) => e.textContent));
  check(hints.join('|') === 'Can appear after 5 gems|Can appear after 2 gems|Can appear in chapter 3|Can appear after 8 gems|Can appear after 6 gems|Can appear after 6 gems', 'hints say what is possible, not promised: ' + hints);
  const cut = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi-t small')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  check(cfg !== 'desktop' || cut === 0, 'no guide text is cut off: ' + cut);
  if (cfg === 'desktop') {
    await vis(p, '#rail #guide');
    const box = await p.evaluate(() => { const g = document.getElementById('guide').getBoundingClientRect(), s = document.getElementById('side').getBoundingClientRect(); return { gap: s.top - g.bottom, left: g.left === s.left, w: g.width }; });
    check(box.left && box.gap >= 8 && box.gap <= 16, 'guide sits above the board: ' + JSON.stringify(box));
  } else check(!(await p.locator('#rail').isVisible()), 'no rail on phones');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await startInput(p);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  check((await p.locator('#pause .pause-guide').isVisible()) === (cfg === 'phone'), 'pause shows the guide only when there is no rail');
  check((await p.locator('#pause-guide-list .gi').count()) === 9, 'pause guide lists all items');
  await noOverflow(p);
  await shot(p, 'pause-guide');
  return p;
});

for (const [force, name, trap] of [['stasis', 'STASIS', false], ['haste', 'HASTE', true], ['echo', 'ECHO', true]]) {
  test(`${force}: first meeting explains it, guide learns it, effect shows`, async (cfg) => {
    const p = await open(cfg, Object.assign({}, base, { seen: {} }), `?bot=1&seed=77&ff=2&force=${force}&mocklb=12&lat=20`);
    await tapDraw(p);
    await until(p, () => !!window.__sim, null, 4000);
    await until(p, (f) => JSON.parse(localStorage.getItem('pastself.v1')).seen[f] === true, force, 15000);
    const row = await p.evaluate((f) => { const li = document.querySelector(`#guide-list [data-id="${f}"]`); return [li.querySelector('b').textContent, li.classList.contains('unknown')]; }, force);
    check(row[0] === name && !row[1], 'guide row discovered: ' + row);
    check(await p.evaluate(() => !!PS.Render.callout), 'callout on the field');
    await shot(p, `${force}-callout`);
    if (trap) await p.evaluate(() => { const s = window.__sim; if (s.trap) { s.trap.x = s.x + Math.cos(s.angle) * 30; s.trap.y = s.y + Math.sin(s.angle) * 30; } });
    const active = force === 'stasis' ? () => window.__sim.frozen : force === 'haste' ? () => window.__sim.hasted : () => window.__sim.trapHits > 0;
    await until(p, active, null, 15000);
    if (cfg === 'desktop' && force !== 'echo') {
      await until(p, (f) => document.querySelector(`#guide-list [data-id="${f}"]`).classList.contains('act'), force, 2000);
      await sleep(400);
      const w = await p.evaluate((f) => { const i = document.querySelector(`#guide-list [data-id="${f}"] .gi-bar i`); return +getComputedStyle(i).transform.split(',')[0].replace('matrix(', ''); }, force);
      check(w > 0 && w < 1, 'countdown bar running: ' + w);
    }
    if (force === 'echo') check(await p.evaluate(() => window.__sim.ghosts.some((g) => window.__sim.gIdx(g) < 120)), 'echo ghosts on the field');
    await shot(p, `${force}-active`);
    return p;
  }, { timeout: 60000 });
}

test('a run with new items replays and verifies', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { seen: { stasis: true, haste: true, echo: true, gate: true, shard: true, fork: true } }), `?bot=1&seed=${FX.rich.seed}&ff=400&go=over&mocklb=12&lat=20`);
  await vis(p, '#over');
  check((await txt(p, '#st-chapter')) === String(FX.rich.chapter), 'chapter stat: ' + (await txt(p, '#st-chapter')));
  await p.click('#btn-watch');
  await vis(p, '#watchbar');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.rules === 3, null, 4000);
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 40000);
  check(/verified/.test(await txt(p, '#we-sub')), 'rules 3 replay verified: ' + (await txt(p, '#we-sub')));
  check(await p.evaluate((fx) => window.__sim.gates >= 1 && window.__sim.shardsGot === fx.shards && window.__sim.score === fx.score, FX.rich), 'the replay passed a gate and took the same shards');
  return p;
}, { timeout: 60000 });

test('rules 2 replay links still play and verify', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=' + FX.rules2.code);
  await vis(p, '#watchbar');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.rules === 2, null, 4000);
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 40000);
  check((await txt(p, '#we-score')).replace(/\D/g, '') === String(FX.rules2.score), 'rules 2 score reproduced');
  check(/verified/.test(await txt(p, '#we-sub')), 'rules 2 replay verified');
  return p;
}, { timeout: 60000 });

for (const [force, name] of [['gate', 'GATE'], ['fork', 'FORK'], ['shard', 'SHARD']]) {
  test(`${force}: first meeting explains it and the guide learns it`, async (cfg) => {
    const p = await open(cfg, Object.assign({}, base, { seen: {} }), `?bot=1&seed=77&ff=2&force=${force}&mocklb=12&lat=20`);
    await tapDraw(p);
    await until(p, () => !!window.__sim, null, 4000);
    await until(p, (f) => JSON.parse(localStorage.getItem('pastself.v1')).seen[f] === true, force, 15000);
    const row = await p.evaluate((f) => { const li = document.querySelector(`#guide-list [data-id="${f}"]`); return [li.querySelector('b').textContent, li.classList.contains('unknown')]; }, force);
    check(row[0] === name && !row[1], 'guide row discovered: ' + row);
    check(await p.evaluate((n) => !!PS.Render.callout && PS.Render.callout.name === n, name), 'callout on the field');
    await shot(p, `${force}-callout`);
    if (force === 'gate') {
      await until(p, () => window.__sim.chapter === 2, null, 15000);
      await until(p, () => document.getElementById('hud-mode').textContent === 'CHAPTER 2', null, 2000);
      const moved = await p.evaluate(() => { const s = window.__sim; return [s.ox, s.oy, s.hx[s.base], s.hy[s.base], s.base > 0]; });
      check(moved[4] && Math.abs(moved[0] - moved[2]) < 0.01 && Math.abs(moved[1] - moved[3]) < 0.01, 'rift moved to the gate pass: ' + moved);
      await shot(p, 'gate-passed');
    } else if (force === 'fork') {
      check(await p.evaluate(() => { const g = window.__sim.gem; return !!g.alt && Math.hypot(g.x - g.alt.x, g.y - g.alt.y) >= 199; }), 'two gems apart');
      const gems = await p.evaluate(() => window.__sim.gems);
      await until(p, (n) => window.__sim.gems > n, gems, 15000);
    } else {
      await until(p, () => window.__sim.shardsGot >= 1, null, 15000);
    }
    return p;
  }, { timeout: 60000 });
}

test('kill-cam shows the move that got you, and a tap skips it', async (cfg) => {
  const p = await open(cfg, base, `?bot=1&seed=197&ff=${Math.max(0, Math.floor(FX.seed197.time) - 2)}&mocklb=12&lat=20`);
  await tapDraw(p);
  await p.evaluate(() => { const R = PS.Render, t = R.drawKill; R.drawKill = function (sim, kill) { window.__kill = { title: kill.title, text: kill.text, at: performance.now() }; return t.apply(this, arguments); }; });
  await until(p, () => !!window.__kill, null, 20000);
  const k = await p.evaluate(() => window.__kill);
  check(k.title === `PAST YOU #${FX.seed197.killer}`, 'kill-cam names the killer: ' + k.title);
  check(/^your move at \d+\.\ds$/.test(k.text), 'kill-cam names the moment: ' + k.text);
  await sleep(250);
  await shot(p, 'kill-cam');
  await sleep(200);
  const t0 = Date.now();
  if (cfg === 'phone') await p.touchscreen.tap(200, 500); else await p.keyboard.press('Space');
  await p.locator('#continue:not(.hidden), #over:not(.hidden)').first().waitFor({ timeout: 3000 });
  check(Date.now() - t0 < 800, 'a tap skips the kill-cam: ' + (Date.now() - t0) + 'ms');
  return p;
}, { timeout: 60000 });

test('daily medals: targets on the button, a medal on the over screen', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), '?mocklb=12&lat=20');
  await vis(p, '#daily-medals', 10000);
  const par = (await save(p)).daily.par;
  check(par.length === 3 && par[0] < par[1] && par[1] < par[2], 'targets computed and saved: ' + par);
  const shown = await p.evaluate(() => [...document.querySelectorAll('#daily-medals .md')].map((e) => e.textContent.replace(/\D/g, '')));
  check(shown.join() === par.join(), 'button shows the three targets');
  if (TODAY_TWIST) check(/^Twist: /.test(await txt(p, '#daily-sub')), 'button names the twist');
  await noOverflow(p);
  await shot(p, 'menu-medals');
  await p.goto(BASE + '?bot=1&daily=1&ff=300&go=over&mocklb=12&lat=20');
  await vis(p, '#over-medal', 10000);
  const sv = await save(p), score = sv.daily.best, m = par.filter((v) => score >= v).length;
  check(sv.daily.medal === m, `medal saved: ${sv.daily.medal} for ${score} vs ${par}`);
  const line = await txt(p, '#over-medal');
  check(m === 3 ? /Top medal today/.test(line) : new RegExp(`more for (bronze|silver|gold)`).test(line), 'medal line: ' + line);
  await sleep(900);
  await noOverflow(p);
  await shot(p, 'over-medal');
  return p;
}, { timeout: 60000 });

test('records: best runs are kept, watchable, and the logbook fills in', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&seed=197&ff=300&go=over&mocklb=12&lat=20');
  await vis(p, '#over');
  const sv = await save(p);
  check(sv.hall.length === 1 && sv.hall[0].score === FX.seed197.score, 'run kept in the hall');
  await p.click('#btn-over-menu');
  await vis(p, '#menu');
  await p.click('#btn-records');
  await vis(p, '#records');
  check((await txt(p, '#records-count')) === '1/5', 'count');
  check((await p.locator('.hall-row').count()) === 1, 'one run listed');
  check(new RegExp(FX.seed197.score.toLocaleString('en-US')).test(await txt(p, '.hall-row')), 'score shown');
  await sleep(350);
  await tapTarget(p, '.hall-share');
  await noOverflow(p);
  await shot(p, 'records-runs');
  await p.click('.hall-row');
  await vis(p, '#watchbar');
  await p.click('#btn-watch-exit');
  await vis(p, '#records');
  await p.click('#records-tabs [data-tab=log]');
  await sleep(450);
  check((await p.locator('#records-list .log').count()) === 12, 'twelve logbook entries');
  const got = await p.locator('#records-list .log.got').count();
  check((await txt(p, '#records-count')) === `${got}/12`, 'logbook count');
  await noOverflow(p);
  await shot(p, 'records-logbook');
  await p.click('#btn-records-back');
  await vis(p, '#menu');
  return p;
});

test('rift skins: buy one and your rift wears it', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { coins: 900 }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=rift]');
  await vis(p, '#shop-note');
  const before = (await save(p)).coins;
  await p.locator('.skin', { hasText: 'Aurora' }).click();
  await p.locator('.toast', { hasText: 'Unlocked' }).waitFor();
  const sv = await save(p);
  check(sv.rift === 'aurora' && sv.rifts.includes('aurora') && sv.coins === before - 400, 'bought and equipped');
  await noOverflow(p);
  await shot(p, 'shop-rift');
  await p.click('#btn-shop-back');
  await tapDraw(p);
  await p.click('#btn-play');
  await vis(p, '#hint');
  await until(p, () => window.__opts && window.__opts.rift === '#5cffb0', null, 3000);
  return p;
});

test('lights out twist darkens the field but keeps ghosts and gems visible', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&daily=1&twist=dark&ff=6&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => window.__opts && window.__opts.dark === true && window.__sim.twist === 'dark', null, 5000);
  await sleep(300);
  await shot(p, 'twist-dark');
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await tapDraw(p);
  await p.click('#btn-play');
  await vis(p, '#hint');
  await sleep(200);
  check(await p.evaluate(() => window.__opts.dark === false && window.__sim.twist === ''), 'normal runs never get a twist');
  return p;
});

test('replay links from before the new items still play and verify', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=' + FX.rules1.code);
  await vis(p, '#watchbar');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.rules === 1, null, 4000);
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 40000);
  check((await txt(p, '#we-score')).replace(/\D/g, '') === String(FX.rules1.score), 'old score reproduced');
  check(/verified/.test(await txt(p, '#we-sub')), 'old replay verified');
  return p;
}, { timeout: 60000 });

(async () => {
  await serve(REPO, PORT);
  const bt = { chromium, firefox, webkit }[BROWSER];
  browser = await bt.launch();
  const cfgs = (process.env.CFG || 'phone,desktop').split(',');
  for (const t of T) {
    if (ONLY && !ONLY.test(t.name)) continue;
    for (const cfg of cfgs) {
      const t0 = Date.now();
      let page = null, err = null;
      try {
        page = await Promise.race([t.fn(cfg), sleep(t.opts.timeout || 45000).then(() => { throw new Error('test timeout'); })]);
        if (page) {
          await sleep(150);
          if (page.errors.length) throw new Error('console: ' + page.errors.join(' | '));
        }
      } catch (e) { err = e; if (page && page.errors && page.errors.length) err.message += ' | console: ' + page.errors.join(' | '); }
      if (page) await close(page).catch(() => {});
      results.push({ name: t.name, cfg, ok: !err, ms: Date.now() - t0, err: err && err.message.split('\n')[0] });
      console.log(`${err ? 'FAIL' : 'pass'}  [${BROWSER}/${cfg}] ${t.name} (${Date.now() - t0}ms)${err ? '\n      ' + err.message.split('\n')[0] : ''}`);
    }
  }
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed on ${BROWSER}`);
  process.exit(failed ? 1 : 0);
})();
