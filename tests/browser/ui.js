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
      if (cs.display !== 'inline' && el.scrollWidth > el.clientWidth + 1 && cs.overflow === 'visible' && cs.textOverflow !== 'ellipsis' && el.tagName !== 'svg' && !el.closest('svg')) out.push((el.id || el.className || el.tagName) + ' overflows its box: ' + el.textContent.slice(0, 40));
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
    const cut = [...document.querySelectorAll(b + ' button span')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    return { dl: Math.round(Math.abs(p.left - q.left)), dr: Math.round(Math.abs(p.right - q.right)), cut };
  }, [primary, row]);
  check(r.dl <= 1 && r.dr <= 1, `${row} lines up with ${primary} (off by ${r.dl}, ${r.dr})`);
  check(!r.cut.length, 'labels cut off: ' + r.cut.join(', '));
}

const T = [];
function test(name, fn, opts) { T.push({ name, fn, opts: opts || {} }); }

const base = { tutorialDone: true, coins: 500, best: 300, games: 4, totalGems: 20, name: '' };
const today = FX.day;

async function goalsOf(p) {
  await p.click('#btn-goals');
  await vis(p, '#goals');
  const out = await p.evaluate(() => { const t = (id) => document.getElementById(id).innerText.trim(), nem = document.getElementById('nemesis'); return { era: t('era-name'), sub: t('era-sub'), missions: [...document.querySelectorAll('#missions-list .m-text')].map((e) => e.textContent), nem: nem.classList.contains('hidden') ? '' : t('nem-text') }; });
  await p.click('#btn-goals-back');
  await vis(p, '#menu');
  return out;
}

test('menu for a new player: what the game is, where to tap, one goal and nothing empty', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { games: 1, v: 2, lifeSec: 22, missions: [{ t: 0, target: 8, progress: 0, reward: 40 }, { t: 7, target: 5, progress: 0, reward: 40 }, { t: 2, target: 30, progress: 0, reward: 40 }] }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check(/Don't touch it/.test(await txt(p, '#menu-tag')), 'the rule is said once');
  check((await txt(p, '#play-sub')) === 'New level every run' && (await txt(p, '#drift-sub')) === 'Endless' && (await txt(p, '#journey-sub')) === '36 stages', 'each mode says what it is');
  check(/^(Same for all|\d+[hm] left)$/.test(await txt(p, '#daily-sub')), 'daily: ' + (await txt(p, '#daily-sub')));
  check((await txt(p, '#aim-text')) === 'Grab 8 gems in one run' && !(await p.locator('#aim-bar').isVisible()), 'one goal, and no empty bar');
  for (const id of ['#rail', '#side', '#guide']) check(!(await p.locator(id).isVisible()), id + ' stays out of the menu');
  await noOverflow(p);
  await rowFits(p, '#btn-play', '#menu .dock');
  for (const id of ['#btn-shop', '#btn-records', '#btn-board', '#btn-goals', '#btn-daily', '#btn-drift', '#btn-journey']) await tapTarget(p, id);
  await shot(p, 'menu-new');
  const g = await goalsOf(p);
  check(g.missions.length === 3 && !g.nem && g.era === 'Fossil', 'goals: ' + JSON.stringify(g));
  check(/^\d+m( \d+s)? to Stone Age and the Flint ship$/.test(g.sub), 'the era says what comes next: ' + g.sub);
  check((await p.locator('#missions-list .bar-p').count()) === 0, 'no empty bars there either');
  return p;
});

test('menu for a returning player: best, targets and the closest goal, each said once', async (cfg) => {
  const stages = { fossil1: 3, fossil2: 2 };
  const p = await open(cfg, Object.assign({}, base, { v: 2, games: 40, best: 1061, lifeSec: 400, era: 1, stages, name: 'Me', daily: { day: today, best: 700, medal: 1, par: [600, 1250, 2500] }, missions: [{ t: 7, target: 10, progress: 2, reward: 60 }, { t: 0, target: 20, progress: 17, reward: 90 }, { t: 2, target: 90, progress: 30, reward: 70 }], drift: { best: 5200, flights: 4, era: 1, open: 1, found: { trex: 1, flute: 1 } } }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check(!(await p.locator('#menu-tag').isVisible()) && (await txt(p, '#play-sub')) === 'Best 1,061', 'no rule for those who know it, their best instead');
  check((await txt(p, '#daily-sub')) === '1,250 for silver' && (await p.getAttribute('#daily-medal', 'class')) === 'm1', 'daily shows the medal won and the next one');
  check((await txt(p, '#drift-sub')) === '2 of 48 found' && (await txt(p, '#journey-sub')) === '5 of 108', 'drift and journey show how far');
  check((await p.textContent('#daily-day')) === String(new Date().getUTCDate()), 'the calendar shows today');
  check((await txt(p, '#aim-text')) === 'Grab 20 gems in one run' && /^\+90$/.test((await txt(p, '#aim-pay')).trim()), 'the closest goal wins: ' + (await txt(p, '#aim-text')));
  const bar = await p.evaluate(() => { const b = document.getElementById('aim-bar'); return b.firstElementChild.getBoundingClientRect().width / b.getBoundingClientRect().width; });
  check(Math.abs(bar - 0.85) < 0.02, 'with its progress: ' + bar);
  const words = await p.evaluate(() => { const out = {}; for (const e of document.querySelectorAll('#menu button')) { const t = e.innerText.toUpperCase(); for (const w of ['LEADERBOARD', 'JOURNEY', 'DAILY', 'DRIFT', 'RECORDS']) if (t.includes(w)) out[w] = (out[w] || 0) + 1; } return out; });
  check(Object.values(words).every((n) => n === 1) && Object.keys(words).length === 5, 'everything is there once: ' + JSON.stringify(words));
  await shot(p, 'menu-returning');
  await p.click('#btn-goals'); await vis(p, '#goals');
  check((await p.locator('#missions-list .bar-p').count()) === 3, 'bars where there is progress');
  await noOverflow(p); await shot(p, 'goals');
  await p.keyboard.press('Escape'); await vis(p, '#menu');
  return p;
});

test('menu: every door opens, by touch, mouse and keyboard, and comes back', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, games: 40 }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const doors = [['btn-goals', '#goals', '#btn-goals-back'], ['btn-journey', '#journey', '#btn-journey-back'], ['btn-shop', '#shop', '#btn-shop-back'], ['btn-records', '#records', '#btn-records-back'], ['btn-board', '#board', '#btn-board-back'], ['btn-guide', '#fieldguide', '#btn-guide-back'], ['btn-settings', '#settings', '#btn-settings-back']];
  for (const [id, scr, back] of doors) {
    if (cfg === 'phone') await p.locator('#' + id).tap(); else await p.click('#' + id);
    await vis(p, scr); await p.click(back); await vis(p, '#menu');
    if (cfg === 'desktop' && BROWSER !== 'webkit') { for (let i = 0; i < 24; i++) { await p.keyboard.press('Tab'); if ((await p.evaluate(() => document.activeElement.id)) === id) break; } await p.keyboard.press('Enter'); await vis(p, scr); await p.click(back); await vis(p, '#menu'); }
  }
  await p.click('#btn-settings');
  check(/public/.test(await txt(p, '#set-privacy')), 'privacy is one tap away, in the settings');
  await p.click('#btn-settings-back');
  if (cfg === 'desktop' && BROWSER !== 'webkit') {
    await p.evaluate(() => document.activeElement.blur());
    const seen = []; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => document.activeElement.id)); }
    const order = ['btn-play', 'btn-daily', 'btn-drift', 'btn-journey', 'btn-goals', 'btn-shop', 'btn-records', 'btn-board'], at = seen.indexOf('btn-play');
    check(at >= 0 && order.every((id, i) => seen[at + i] === id), 'tab goes play, modes, goal, the rest: ' + seen);
  }
  for (const [id, scr] of [['btn-play', '#hint'], ['btn-daily', '#hint'], ['btn-drift', '#dhud']]) { await p.goto(BASE + '?mocklb=12&lat=20'); await vis(p, '#menu'); await p.click('#' + id); await vis(p, scr); }
  return p;
}, { timeout: 60000 });

test('nothing moves behind the menu: the demo plays beside it or not at all', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const look = () => p.evaluate(() => {
    const n = (k) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(k)), g = getComputedStyle(document.getElementById('game')).opacity;
    const inArena = [...document.querySelectorAll('#menu .menu-body, #topbar')].some((e) => { const r = e.getBoundingClientRect(); return r.left < n('--ax') + n('--aw') && r.right > n('--ax') && r.top < n('--ay') + n('--ah') && r.bottom > n('--ay'); });
    return { shown: g === '1', inArena };
  });
  for (const [w, h] of cfg === 'phone' ? [[390, 844], [844, 390], [768, 1024]] : [[1440, 900], [980, 560], [900, 700], [3440, 1440]]) {
    await p.setViewportSize({ width: w, height: h }); await sleep(250);
    const r = await look(), wide = w >= 980;
    check(r.shown === wide && !(r.shown && r.inArena), `at ${w}x${h}: ${JSON.stringify(r)}`);
  }
  await p.evaluate(() => { const R = PS.Render, d = R.draw; window.__draws = 0; R.draw = function (...a) { window.__draws++; return d.apply(this, a); }; });
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(200);
  await p.evaluate(() => { window.__draws = 0; }); await sleep(300);
  check((await p.evaluate(() => window.__draws)) === 0, 'and a phone does not draw what nobody sees');
  await p.click('#btn-play'); await vis(p, '#hint');
  await until(p, () => window.__draws > 0, null, 3000);
  const run = await p.evaluate(() => [getComputedStyle(document.getElementById('game')).opacity, window.__draws, document.body.className]);
  check(run[0] === '1' && run[1] > 0, 'the arena is there for a run: ' + run);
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
  await rowFits(p, '#btn-play', '#menu .dock');
  await tapTarget(p, '#btn-tip');
  return p;
});

test('veteran save migrates into a later era and keeps everything', async (cfg) => {
  const old = { tutorialDone: true, coins: 2300, best: 812, games: 140, totalGems: 1100, skins: ['comet', 'lime'], skin: 'lime', name: 'Alex', player: '6f1c2a9e-1b2c-4d3e-8f00-112233445566' };
  const p = await open(cfg, old, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await goalsOf(p)).era === 'Renaissance', 'seeded era from old stats');
  check((await txt(p, '#coins')).replace(/\D/g, '') === '2325', 'coins kept, plus the daily bonus');
  check((await txt(p, '#play-sub')) === 'Best 812', 'best kept');
  const s = await save(p);
  check(s.v === 2 && s.lifeSec === 1100 * 3 + 140 * 2 && s.skin === 'lime' && s.name === 'Alex', 'save upgraded in place');
  await noOverflow(p);
  await shot(p, 'menu-veteran-era');
  return p;
});

test('the daily streak bonus is on the menu from the start', async (cfg) => {
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const p = await open(cfg, Object.assign({}, base, { coins: 1840, streak: { last: yesterday, count: 2 } }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#coins')) === '1,915' && (await save(p)).coins === 1915, 'menu shows the bonus: ' + (await txt(p, '#coins')));
  await vis(p, '#toasts .toast');
  check(/Day 3 streak!\s*\+75/.test(await txt(p, '#toasts')), 'and says why: ' + (await txt(p, '#toasts')));
  await p.click('#btn-shop');
  check((await txt(p, '#shop-coins')).trim() === '1,915', 'the shop agrees');
  return p;
});

test('tampered save does not crash or grant anything odd', async (cfg) => {
  const p = await open(cfg, null, '?mocklb=12&lat=20');
  await p.evaluate((day) => localStorage.setItem('pastself.v1', JSON.stringify({ tutorialDone: true, coins: '1e9', skins: null, skin: 'void', era: 99, v: 2, lifeSec: 'x', deaths: { 3: [1e99, 1], '<b>': [5, 5] }, form: { normal: 'x' }, daily: { replay: '<img src=x onerror=alert(1)>', day, best: 50 }, missions: 'x' })), today);
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#coins')) === '25', 'string coins ignored, only the daily bonus is there');
  const goals = await goalsOf(p);
  check(goals.era === 'End of Time', 'clamped era is valid');
  check(/Past You #3/.test(goals.nem), 'kills clamped, still a sane nemesis line');
  await p.click('#btn-daily');
  await vis(p, '#hint');
  check(!(await p.locator('#pace').isVisible()), 'broken best replay just disables the race');
  await p.keyboard.press('Space');
  await sleep(400);
  await p.goto(BASE + 'privacy.html');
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

test('game over names the killer, form lives in records', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { form: { normal: [[120, 20430], [90, 20431], [200, 20432], [150, 20433]], daily: [] } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === `KILLED BY PAST YOU #${FX.seed197.killer}`, 'title names the ghost');
  check((await txt(p, '#over-sub')).length > 5, 'sub line has personality');
  check(!(await p.locator('#over-era').isVisible()), 'no era-up');
  await sleep(900);
  await noOverflow(p);
  await shot(p, 'over-killer-form');
  const s = await save(p);
  check(s.deaths[FX.seed197.killer][0] === 1, 'death recorded against the ghost number');
  await p.click('#btn-over-menu');
  await p.click('#btn-records');
  await vis(p, '#rec-form');
  check((await p.locator('#form-svg polyline').count()) === 1 && (await p.locator('#form-svg circle').count()) === 1, 'sparkline with the last run highlighted');
  check(/YOUR FORM · LAST 5 RUNS/.test(await txt(p, '#form-label')), 'form label: ' + (await txt(p, '#form-label')));
  check((await txt(p, '#form-line')).length > 5, 'context line');
  await noOverflow(p);
  await shot(p, 'records-form');
  await p.click('#records-tabs [data-tab=log]');
  check(!(await p.locator('#rec-form').isVisible()), 'form stays out of the logbook');
  return p;
});

test('form needs enough data before making claims', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { form: { normal: [[100, 20430]], daily: [] } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  await p.click('#btn-over-menu');
  await p.click('#btn-records');
  await vis(p, '#rec-form');
  check(/3 more runs to see your trend/.test(await txt(p, '#form-line')), 'honest when data is thin: ' + (await txt(p, '#form-line')));
  return p;
});

test('nemesis strikes again', async (cfg) => {
  const k = FX.seed197.killer;
  const p = await open(cfg, Object.assign({}, base, { deaths: { [k]: [13, 3] } }), '?mocklb=12&lat=20');
  const { nem } = await goalsOf(p);
  check(new RegExp(`Past You #${k} appears`).test(nem), 'goals explain the nemesis rule: ' + nem);
  check(/It got you 13 times/.test(nem), 'and show the kill count');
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
  const p = await open(cfg, Object.assign({}, base, { deaths: { [n]: [4, 3] }, log: { gate: true, x10: true, shards: true, thousand: true, skims: true, chapter5: true } }), '?bot=1&ff=300&go=over&seed=197&mocklb=12&lat=20');
  await vis(p, '#over');
  await p.locator('#over-news li', { hasText: `Outlasted nemesis #${n}` }).waitFor({ timeout: 4000 });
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
  check((await txt(p, '#aim-text')) === 'New era: Stone Age' && await p.locator('#btn-goals.up').count() === 1, 'the menu has news: ' + (await txt(p, '#aim-text')));
  await shot(p, 'menu-era-up');
  check((await goalsOf(p)).era === 'Stone Age', 'goals show the new era');
  check(!/New era/.test(await txt(p, '#aim-text')) && await p.locator('#btn-goals.up').count() === 0, 'news is said once, then the goal is back');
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
  if (cfg === 'desktop') { await p.click('#btn-play'); await p.locator('#side-body .sr.me .nm', { hasText: /^Me$/ }).waitFor({ timeout: 8000 }); }
  return p;
});

test('a player who skipped the name field joins from the board', async (cfg) => {
  const sv = Object.assign({}, base, { daily: { day: today, best: FX.todayBest.score, tries: 1, replay: FX.todayBest.code, sent: '' } });
  const p = await open(cfg, sv, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  if (cfg === 'desktop') {
    await p.click('#btn-play');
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
    window.__tapped = true;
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
  check((await p.locator('.set-row').count()) === (hasVib ? 6 : 5) + (cfg === 'phone' ? 1 : 0), 'vibration row only where supported');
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
  check(!(await p.locator('#over-lb').isVisible()) && !(await p.locator('#btn-stages').isVisible()), 'no leaderboard or stage buttons on haunt runs');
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

const panelBox = (p) => p.evaluate(() => { const e = [...document.querySelectorAll('.screen')].find((x) => !x.classList.contains('hidden')), r = e.querySelector('.panel').getBoundingClientRect(); return { box: [r.left, r.top, r.width, r.height].map(Math.round).join(), page: e.scrollHeight - e.clientHeight }; });

const opened = (p) => until(p, () => { const e = [...document.querySelectorAll('.screen')].find((x) => !x.classList.contains('hidden')), b = e && e.querySelector('.panel'); return !!b && b.getAnimations().every((a) => a.playState === 'finished'); });

test('no modal changes size when you switch tabs, and only its content scrolls', async (cfg) => {
  const seen = Object.fromEntries(require('../../src/storage.js').DRIFT_ITEMS.map((i) => [i.id, 2]));
  const full = Object.assign({}, base, { v: 2, games: 60, best: 1061, lifeSec: 40000, era: 7, name: 'Me', seen: ALL_SEEN, stages: Object.fromEntries(ALL_STAGES.map((id, i) => [id, 1 + (i % 3)])), hall: [5, 4, 3, 2, 1].map((n) => ({ score: n * 1000, gems: 20, time: 60, at: 1, daily: 0, chapter: 3, code: 'AAAA' })), form: { normal: [[100, 1], [200, 1], [300, 1], [250, 1], [400, 1]], daily: [] }, dailyMedals: [36, 24, 18], drift: { best: 900, flights: 60, tries: 60, era: 7, open: 7, seen, found: { trex: 3, flute: 1 }, been: ['hell'] } });
  const p = await open(cfg, full, '?mocklb=12&lat=20'), bad = [];
  const walk = async (at, name, tabs) => {
    await opened(p);
    const got = [await panelBox(p)], n = await p.locator(tabs).count();
    for (let i = 0; i < n; i++) { await p.locator(tabs).nth(i).click(); await sleep(i ? 60 : 380); await opened(p); got.push(await panelBox(p)); }
    if (n < 2 || new Set(got.map((g) => g.box)).size > 1) bad.push(`${at} ${name} changes: ${[...new Set(got.map((g) => g.box))].join(' | ')}`);
    if (got.some((g) => g.page > 1)) bad.push(`${at} ${name} scrolls the page`);
    return got[0].box;
  };
  for (const [w, h] of cfg === 'phone' ? [[320, 568], [360, 640], [390, 844], [568, 320], [667, 375], [844, 390], [768, 1024]] : [[980, 560], [1024, 600], [1440, 900], [3440, 1440]]) {
    const at = `${w}x${h}`;
    await p.setViewportSize({ width: w, height: h });
    await p.goto(BASE + '?mocklb=12&lat=20'); await vis(p, '#menu');
    for (const [btn, back, tabs] of [['#btn-shop', '#btn-shop-back', '#shop-tabs button'], ['#btn-board', '#btn-board-back', '#board-tabs button'], ['#btn-guide', '#btn-guide-back', '#fg-tabs button'], ['#btn-journey', '#btn-journey-back', '#j-eras .j-tab']]) { await p.click(btn); await sleep(380); await walk(at, btn, tabs); await p.click(back); await vis(p, '#menu'); }
    await p.click('#btn-records'); await sleep(380);
    const a = await walk(at, 'records', '#records-tabs button[data-tab]'), tabsAt = (q) => p.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }, q), ta = await tabsAt('#records-tabs');
    await p.click('#btn-museum'); await vis(p, '#museum'); await sleep(200);
    const m = await walk(at, 'museum', '#mu-eras .j-tab');
    if (a !== m || ta !== (await tabsAt('#mu-tabs'))) bad.push(`${at} museum is not the same box as records: ${a} | ${m}`);
    const still = await p.evaluate(() => { const y = () => ['mu-eras', 'mu-tabs'].map((id) => Math.round(document.getElementById(id).getBoundingClientRect().top)).join(), was = y(), body = document.getElementById('mu-body'), hall = document.getElementById('mu-hall'); body.scrollTop = hall.scrollTop = 9999; const f = document.getElementById('mu-key').getBoundingClientRect(), pn = document.querySelector('#museum .panel').getBoundingClientRect(); return { same: was === y(), moved: body.scrollTop + hall.scrollTop, end: f.bottom <= pn.bottom + 1 }; });
    if (!still.same || !still.end || (h < 700 && !still.moved)) bad.push(`${at} museum scroll: ${JSON.stringify(still)}`);
    await p.click('#mu-tabs [data-tab=log]'); await vis(p, '#records'); if (!(await p.locator('#records-tabs [data-tab=log].on').count())) bad.push(at + ' the logbook opens from the museum');
    await p.goto(BASE + '?drift=1&quick=1&seed=5&free=1'); await flying(p); await sleep(200);
    await p.evaluate(() => window.PS.DriftPlay.sim().perks.push('magnet', 'net', 'short', 'dare', 'long')); await p.click('#btn-d-pause'); await vis(p, '#pause'); await sleep(380); await walk(at, 'pause', '#pause-tabs button');
    const last = await p.evaluate(() => { const l = document.getElementById('pause-guide-list'), end = [...l.querySelectorAll('.gi')].pop(); end.scrollIntoView({ block: 'end' }); const r = end.getBoundingClientRect(), b = l.getBoundingClientRect(); return r.bottom <= b.bottom + 2 && r.top >= b.top - 2; });
    if (!last) bad.push(at + ' the last row of the pause guide cannot be reached');
  }
  check(!bad.length, bad.join('\n'));
  return p;
}, { timeout: 180000 });

test('whatever scrolls shows its bar and an arrow, until you reach the end', async (cfg) => {
  const p = await open(cfg, museumSave({ trex: 1 }, []), '?mocklb=12&lat=20');
  await p.setViewportSize(cfg === 'phone' ? { width: 390, height: 700 } : { width: 1280, height: 620 });
  const look = (id) => p.evaluate((q) => {
    const box = document.getElementById(q), panel = box.closest('.panel'), on = (s) => [...panel.querySelectorAll(s)].filter((e) => e.getClientRects().length), b = box.getBoundingClientRect(), mid = (e) => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; }, bars = on('.sbar.on').filter((e) => Math.abs(mid(e) - b.right) < 14), more = on('.smore.on').filter((e) => Math.abs(mid(e) - b.left - b.width / 2) < 4), i = bars[0] && bars[0].firstChild.getBoundingClientRect();
    return { room: box.scrollHeight - box.clientHeight, top: box.scrollTop, bars: bars.length, more: more.length, fades: box.classList.contains('fades'), size: i ? i.height / b.height : 0, at: i ? (i.top - b.top) / (b.height - i.height) : 0, clear: i ? i.left >= b.right - 1 && i.right <= panel.getBoundingClientRect().right : true };
  }, id);
  const walk = async (id) => {
    await sleep(420);
    const a = await look(id);
    check(a.room > 20 && a.bars === 1 && a.more === 1 && a.fades && a.size > 0.05 && a.size < 1 && a.at < 0.02 && a.clear, `${id} says there is more: ${JSON.stringify(a)}`);
    await p.locator('.screen:not(.hidden) .smore.on').first().click(); await sleep(900);
    const b = await look(id);
    check(b.top > a.top + 15 && b.at > a.at, `${id}: the arrow scrolls on: ${JSON.stringify(b)}`);
    await p.evaluate((q) => { const e = document.getElementById(q); e.scrollTop = e.scrollHeight; }, id); await sleep(200);
    const c = await look(id);
    check(c.bars === 1 && !c.more && !c.fades && c.at > 0.98, `${id}: at the end the arrow goes, the bar stays: ${JSON.stringify(c)}`);
  };
  await p.click('#btn-shop'); await walk('shop-grid'); await shot(p, 'scroll-shop'); await p.click('#btn-shop-back');
  await p.click('#btn-guide'); await p.click('#fg-tabs [data-tab=drift]'); await walk('fg-drift'); await p.click('#btn-guide-back');
  await p.click('#btn-records'); await p.click('#records-tabs [data-tab=log]'); if (cfg === 'phone') await walk('records-list');
  await p.click('#btn-museum'); await vis(p, '#museum'); await walk(cfg === 'phone' ? 'mu-body' : 'mu-hall'); await shot(p, 'scroll-museum');
  await p.evaluate(() => { document.getElementById('mu-body').scrollTop = document.getElementById('mu-hall').scrollTop = 0; }); await sleep(150);
  await p.keyboard.press('PageDown'); await sleep(700);
  const paged = await look(cfg === 'phone' ? 'mu-body' : 'mu-hall'); check(paged.top > 60, 'the keyboard scrolls too: ' + paged.top);
  await p.keyboard.press('Home'); await sleep(200); check((await look(cfg === 'phone' ? 'mu-body' : 'mu-hall')).top === 0, 'and goes back up');
  if (cfg === 'phone') {
    await p.setViewportSize({ width: 320, height: 430 }); await p.click('[data-id=trex]'); await sleep(350);
    if (await p.locator('.smore.on').count()) { await p.locator('.smore.on').tap(); await sleep(700); }
    const card = await p.evaluate(() => { const c = document.getElementById('mu-big'); return [c.classList.contains('up'), c.scrollHeight - c.clientHeight, c.scrollTop]; });
    check(card[0] && (card[1] < 7 || card[2] > 0), 'the arrow on an open card scrolls it and does not close it: ' + card);
    await p.click('#btn-mu-close');
  }
  if (cfg === 'desktop') {
    await p.evaluate(() => { document.getElementById('mu-hall').scrollTop = 0; }); await sleep(200);
    const g = await p.locator('#museum .sbar.on i').first().boundingBox();
    await p.mouse.move(g.x + 2, g.y + 10); await p.mouse.down(); await p.mouse.move(g.x + 2, g.y + 70, { steps: 4 }); await p.mouse.up(); await sleep(150);
    check((await look('mu-hall')).top > 30, 'the bar can be dragged');
  }
  await noOverflow(p);
  await p.setViewportSize({ width: 1440, height: 900 }); await p.goto(BASE + '?mocklb=12&lat=20'); await p.click('#btn-guide'); await sleep(420);
  check(!(await p.locator('.sbar.on, .smore.on').count()), 'and nothing is drawn when everything fits');
  return p;
}, { timeout: 60000 });

test('field guide: one tap from the menu, for runs and for drift, with a dot until you have looked', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { games: 1, v: 2, seen: { stasis: true }, drift: { best: 100, flights: 1, seen: { clock: 1 } } }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const order = await p.evaluate(() => ['btn-mute', 'btn-guide', 'btn-settings'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.height)]; }));
  check(order[0][0] < order[1][0] && order[1][0] < order[2][0] && order.every((o) => o[1] === order[0][1] && o[2] === order[0][2]), 'between sound and settings: ' + JSON.stringify(order));
  check(await p.locator('#btn-guide.fresh').count() === 1, 'a dot points new players to it');
  await shot(p, 'menu-guide-dot');
  await p.click('#btn-guide'); await vis(p, '#fieldguide');
  const rows = (id) => p.evaluate((q) => [...document.querySelectorAll(q + ' .gi')].map((e) => [e.dataset.id, e.querySelector('b').textContent]), id);
  const run = await rows('#fg-run');
  check(run.length === 14 && run.find((r) => r[0] === 'stasis')[1] === 'STASIS' && run.find((r) => r[0] === 'hunt')[1] === '???', 'what you met is named, the rest is a hint');
  check(/Grab gems, dodge yourself/.test(await txt(p, '#fg-say')), 'and it says how the game works');
  await noOverflow(p); await shot(p, 'guide-runs');
  await p.click('#fg-tabs [data-tab=drift]');
  const drift = await rows('#fg-drift');
  check(drift.length === 20 && drift.find((r) => r[0] === 'clock')[1] === 'CLOCK' && await p.locator('#fg-drift').isVisible(), 'drift has its own list');
  await noOverflow(p); await shot(p, 'guide-drift');
  await p.keyboard.press('Escape'); await vis(p, '#menu');
  check(await p.locator('#btn-guide.fresh').count() === 0 && (await save(p)).seen.guide === true, 'the dot goes once you looked');
  await p.reload(); await vis(p, '#menu'); check(await p.locator('#btn-guide.fresh').count() === 0, 'and stays away');
  return p;
});

test('field guide: beside the board on wide screens, in pause on phones', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check(!(await p.locator('#rail').isVisible()), 'the menu stays free of it');
  await p.click('#btn-play');
  await vis(p, '#hint');
  const rows = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi')].map((li) => [li.dataset.id, li.querySelector('b').textContent, li.classList.contains('unknown')]));
  check(rows.length === 14, 'fourteen items');
  const avoid = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi-avoid .gi')].map((li) => li.dataset.id).join());
  check(avoid === 'haste,echo,volt,blackout' && (await p.locator('#guide-list .gi-head b').textContent()) === 'AVOID', 'traps sit in their own avoid block: ' + avoid);
  check(rows.slice(0, 3).every((r) => !r[2]) && rows.slice(3).every((r) => r[1] === '???' && r[2]), 'new items start undiscovered: ' + JSON.stringify(rows));
  const hints = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi.unknown small')].map((e) => e.textContent));
  check(hints.join('|') === 'Can appear after 5 gems|Can appear after 4 gems|Can appear after 7 gems|Can appear after 15 gems|Can appear after 2 gems|Can appear in chapter 3|Can appear after 5 gems|Can appear after 6 gems|Can appear after 6 gems|Can appear after 10 gems|Can appear after 6 gems', 'hints say what is possible, not promised: ' + hints);
  const cut = await p.evaluate(() => [...document.querySelectorAll('#guide-list .gi-t small')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  check(cfg !== 'desktop' || cut === 0, 'no guide text is cut off: ' + cut);
  if (cfg === 'desktop') {
    await vis(p, '#rail #guide');
    const box = await p.evaluate(() => { const g = document.getElementById('guide').getBoundingClientRect(), s = document.getElementById('side').getBoundingClientRect(); return { gap: s.top - g.bottom, left: g.left === s.left, w: g.width }; });
    check(box.left && box.gap >= 8 && box.gap <= 16, 'guide sits above the board: ' + JSON.stringify(box));
    await until(p, () => document.querySelectorAll('#side-body .sr').length >= 5, null, 8000);
    for (const [w, h] of [[1440, 900], [1280, 720], [1024, 600], [980, 560]]) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(120);
      const fit = await p.evaluate(() => {
        const g = document.getElementById('guide').getBoundingClientRect(), s = document.getElementById('side'), sb = s.getBoundingClientRect(), body = document.getElementById('side-body').getBoundingClientRect();
        const list = document.getElementById('guide-list');
        return { guideBottom: Math.round(g.bottom), sideBottom: Math.round(sb.bottom), vh: innerHeight, scrolls: list.scrollHeight > list.clientHeight + 1, rows: [...document.querySelectorAll('#side-body .sr')].filter((r) => r.getBoundingClientRect().bottom <= body.bottom + 0.5).length, side: getComputedStyle(s).display };
      });
      check(!fit.scrolls && fit.guideBottom <= fit.vh && fit.sideBottom <= fit.vh, `guide fits without scrolling at ${w}x${h}: ` + JSON.stringify(fit));
      check(fit.side === 'none' || fit.rows >= 3, `the board keeps at least three rows at ${w}x${h}: ` + JSON.stringify(fit));
      await shot(p, `rail-${w}x${h}`);
    }
    await p.setViewportSize(CONFIGS.desktop.viewport);
  } else check(!(await p.locator('#rail').isVisible()), 'no rail on phones');
  await startInput(p);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  check((await p.locator('#pause .pause-guide').isVisible()) === (cfg === 'phone'), 'pause shows the guide only when there is no rail');
  check((await p.locator('#pause-guide-list .gi').count()) === 14, 'pause guide lists all items');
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
  await until(p, () => window.__sim && window.__sim.rules === PS.RULES, null, 4000);
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 40000);
  check(/verified/.test(await txt(p, '#we-sub')), 'latest rules replay verified: ' + (await txt(p, '#we-sub')));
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
    check(await p.evaluate((n) => !!PS.Render.callout && PS.Render.callout.name.replace(/^AVOID · /, '') === n && /^AVOID/.test(PS.Render.callout.name) === PS.Render.callout.trap, name), 'callout on the field');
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
      await until(p, () => { const s = window.__sim, h = s.shards[0]; if (h && !s.shardsGot) { h.x = s.x + Math.cos(s.angle) * 20; h.y = s.y + Math.sin(s.angle) * 20; } return s.shardsGot >= 1; }, null, 15000);
    }
    return p;
  }, { timeout: 60000 });
}

test('rules 3 replay links still play and verify', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=' + FX.rules3.code);
  await vis(p, '#watchbar');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.rules === 3, null, 4000);
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 40000);
  check((await txt(p, '#we-score')).replace(/\D/g, '') === String(FX.rules3.score), 'rules 3 score reproduced');
  check(/verified/.test(await txt(p, '#we-sub')), 'rules 3 replay verified');
  check(await p.evaluate(() => window.__sim.wraps === 0 && window.__sim.volts === 0), 'no rules 4 items in a rules 3 replay');
  return p;
}, { timeout: 60000 });

const learnt = async (p, id, name) => {
  await until(p, (f) => JSON.parse(localStorage.getItem('pastself.v1')).seen[f] === true, id, 20000);
  const row = await p.evaluate((f) => { const li = document.querySelector(`#guide-list [data-id="${f}"]`); return [li.querySelector('b').textContent, li.classList.contains('unknown')]; }, id);
  check(row[0] === name && !row[1], 'guide row discovered: ' + row);
  check(await p.evaluate((n) => !!PS.Render.callout && PS.Render.callout.name.replace(/^AVOID · /, '') === n && /^AVOID/.test(PS.Render.callout.name) === PS.Render.callout.trap, name), 'callout on the field');
};
const guideBar = async (p, id) => {
  await until(p, (f) => document.querySelector(`#guide-list [data-id="${f}"]`).classList.contains('act'), id, 2000);
  await sleep(300);
  return p.evaluate((f) => +getComputedStyle(document.querySelector(`#guide-list [data-id="${f}"] .gi-bar i`)).transform.split(',')[0].replace('matrix(', ''), id);
};

test('warp: walls open, you come out the other side, and your ghost follows', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { seen: {} }), '?bot=1&seed=77&ff=2&force=warp&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => !!window.__sim, null, 4000);
  await learnt(p, 'warp', 'WARP');
  await shot(p, 'warp-callout');
  await until(p, () => window.__sim.warping, null, 20000);
  if (cfg === 'desktop') { const w = await guideBar(p, 'warp'); check(w > 0 && w < 1, 'warp countdown bar running: ' + w); }
  await p.evaluate(() => { const s = window.__sim; s.x = 40; s.y = 450; s.h = PS.C.N_DIR / 2; s.ghosts = []; s.trap = null; });
  await until(p, () => window.__sim.wraps >= 1 && window.__sim.x > PS.C.W - 120, null, 3000);
  check(await p.evaluate(() => window.__sim.alive), 'still alive after flying through a wall');
  await shot(p, 'warp-through');
  await p.evaluate(() => { const s = window.__sim; let at = -1; for (let j = s.step; j > 0; j--) if (Math.abs(s.hx[j] - s.hx[j - 1]) > 300) { at = j; break; } s.ghosts.push({ spawn: s.step - (at - 50), off: 0, near: false, n: 99, base: 0, pi: 0 }); s.phaseUntil = s.step + 400; });
  let calls = 0;
  await p.evaluate(() => { const R = PS.Render, d = R.drawExits; window.__exits = 0; R.drawExits = function () { window.__exits++; return d.apply(this, arguments); }; });
  await until(p, () => window.__exits > 3, null, 2000);
  calls = await p.evaluate(() => window.__exits);
  check(calls > 3, 'exit markers drawn for a ghost about to hop');
  await shot(p, 'warp-ghost-exit');
  await until(p, () => { const s = window.__sim, g = s.ghosts.find((x) => x.n === 99); if (!g) return false; const k = s.gIdx(g); return Math.abs(s.hx[k] - s.hx[k - 1]) > 300 || s.hx[k] > PS.C.W - 100; }, null, 3000);
  return p;
}, { timeout: 60000 });

test('volt: warning, live walls, a wall death named on the over screen', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { seen: {} }), '?bot=1&seed=77&ff=2&force=volt&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => !!window.__sim, null, 4000);
  await learnt(p, 'volt', 'VOLT');
  await shot(p, 'volt-callout');
  await p.evaluate(() => { const s = window.__sim; s.ghosts = []; s.trap.x = s.x + Math.cos(s.angle) * 30; s.trap.y = s.y + Math.sin(s.angle) * 30; });
  await until(p, () => window.__sim.voltOn, null, 15000);
  check(await p.evaluate(() => !window.__sim.wallsLive), 'walls warn before they go live');
  await shot(p, 'volt-arming');
  await until(p, () => window.__sim.wallsLive, null, 3000);
  if (cfg === 'desktop') { const w = await guideBar(p, 'volt'); check(w > 0 && w < 1, 'volt countdown bar running: ' + w); }
  await p.evaluate(() => { const s = window.__sim; s.x = 300; s.y = 450; });
  await sleep(250);
  await shot(p, 'volt-live');
  await p.evaluate(() => { const R = PS.Render, t = R.drawKill; R.drawKill = function (sim, kill) { window.__kill = { title: kill.title, wall: kill.wall }; return t.apply(this, arguments); }; });
  await p.evaluate(() => { const s = window.__sim; s.gems = 1; s.voltUntil = s.step + 600; s.x = 10; s.y = 450; s.h = PS.C.N_DIR / 2; });
  await until(p, () => !window.__sim.alive, null, 3000);
  await until(p, () => !!window.__kill, null, 3000);
  check(await p.evaluate(() => window.__kill.wall && window.__kill.title === 'LIVE WALL'), 'kill-cam names the wall');
  await sleep(250);
  await shot(p, 'volt-killcam');
  await vis(p, '#over', 6000);
  check((await txt(p, '#over-title')) === 'THE WALLS WERE LIVE', 'over title names the walls: ' + (await txt(p, '#over-title')));
  check((await txt(p, '#over-sub')).length > 5, 'over screen has a line about it');
  check(!(await save(p)).deaths || !Object.keys((await save(p)).deaths).length, 'a wall death never feeds the nemesis');
  await noOverflow(p);
  await shot(p, 'volt-over');
  return p;
}, { timeout: 60000 });

test('volt: phase does not save you, revive turns the walls off', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&seed=77&ff=4&force=volt&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.trap, null, 6000);
  await p.evaluate(() => { const s = window.__sim; s.gems = 5; s.trap.x = s.x; s.trap.y = s.y; });
  await until(p, () => window.__sim.voltOn, null, 3000);
  await until(p, () => window.__sim.wallsLive, null, 3000);
  await p.evaluate(() => { const s = window.__sim; s.phaseUntil = s.step + 600; s.phaseLen = 600; s.x = 10; s.y = 450; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#continue', 6000);
  check((await txt(p, '#revive-sub')) === 'clears nearby ghosts', 'free revive text');
  await p.click('#btn-revive');
  await until(p, () => window.__sim.alive && !window.__sim.voltOn, null, 3000);
  await startInput(p);
  await sleep(500);
  check(await p.evaluate(() => window.__sim.alive), 'you survive the wall you died on');
  return p;
}, { timeout: 60000 });

test('spare: rare gem, HUD marker, a second revive, then no third', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { seen: {} }), '?bot=1&seed=77&ff=2&force=spare&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => !!window.__sim, null, 4000);
  await learnt(p, 'spare', 'SPARE');
  await shot(p, 'spare-callout');
  await until(p, () => window.__sim.spares >= 1, null, 20000);
  await vis(p, '#hud-spare');
  await shot(p, 'spare-hud');
  if (cfg === 'desktop') { const w = await guideBar(p, 'spare'); check(w === 1, 'the guide marks the spare you hold: ' + w); }
  await p.evaluate(() => { const s = window.__sim; s.gems = Math.max(s.gems, 4); s.revived = true; s.spares = 1; s.voltAt = s.step; s.voltUntil = s.step + 600; s.x = 10; s.y = 450; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#continue', 6000);
  check(await p.evaluate(() => document.getElementById('btn-revive').classList.contains('spare')), 'revive button shows it uses the spare');
  check(/uses your spare/.test(await txt(p, '#revive-sub')), 'revive text: ' + (await txt(p, '#revive-sub')));
  await sleep(650);
  await noOverflow(p);
  await tapTarget(p, '#btn-revive');
  await shot(p, 'spare-continue');
  await p.click('#btn-revive');
  await until(p, () => window.__sim.alive && window.__sim.spares === 0, null, 3000);
  await hidden(p, '#hud-spare');
  await startInput(p);
  await p.evaluate(() => { const s = window.__sim; s.spares = 0; s.voltAt = s.step; s.voltUntil = s.step + 600; s.x = 10; s.y = 450; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#over', 8000);
  check(await p.locator('#continue').isHidden(), 'no third revive');
  return p;
}, { timeout: 60000 });

test('a replay with a spare revive and wall hops plays and verifies', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20#w=' + FX.spare.code);
  await vis(p, '#watchbar');
  await tapDraw(p);
  await until(p, () => window.__sim && window.__sim.rules === 4, null, 4000);
  await p.evaluate(() => { const f = PS.Render.float; window.__floats = []; PS.Render.float = function (x, y, text) { window.__floats.push(text); return f.apply(this, arguments); }; });
  await p.click('#btn-speed'); await p.click('#btn-speed');
  await vis(p, '#watchend', 50000);
  check((await txt(p, '#we-score')).replace(/\D/g, '') === String(FX.spare.score), 'score reproduced');
  check(/verified/.test(await txt(p, '#we-sub')), 'replay verified: ' + (await txt(p, '#we-sub')));
  const fl = await p.evaluate(() => window.__floats);
  check(fl.includes('REVIVE') && fl.includes('SPARE REVIVE'), 'both revives are paused and labelled: ' + fl.filter((t) => /REVIVE/.test(t)));
  check(await p.evaluate((n) => window.__sim.sparesUsed === n, FX.spare.used), 'the spare was spent in the replay');
  return p;
}, { timeout: 70000 });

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

const lateDay = () => 24 - new Date().getUTCHours() - new Date().getUTCMinutes() / 60 < 3;
test('daily medals: the next target on the button, a medal on the over screen', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { name: 'Me' }), '?mocklb=12&lat=20');
  await until(p, () => JSON.parse(localStorage.getItem('pastself.v1')).daily.par.length === 3, null, 10000);
  const par = (await save(p)).daily.par, late = /^\d+[hm] left$/;
  check(par.length === 3 && par[0] < par[1] && par[1] < par[2], 'targets computed and saved: ' + par);
  const first = `${par[0].toLocaleString('en-US')} for bronze`;
  check(await until(p, ([t, l]) => { const now = document.getElementById('daily-sub').textContent; return l ? /^\d+[hm] left$/.test(now) : now === t; }, [first, lateDay()], 4000), 'the first target, or the time when the day is nearly over');
  if (!lateDay()) check(!late.test(await txt(p, '#daily-sub')), 'no clock while there is time');
  check(!(await p.locator('#daily-medal').isVisible()), 'no medal before one is won');
  check(/^Daily \d+, .+, \d+[hm] left$/.test(await p.getAttribute('#btn-daily', 'aria-label')), 'the number and the time left are there for screen readers');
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
  await p.click('#btn-over-menu');
  await vis(p, '#menu');
  const want = m === 3 ? 'Gold won' : `${par[m].toLocaleString('en-US')} for ${['bronze', 'silver', 'gold'][m]}`;
  check((await txt(p, '#daily-sub')).trim() === want, 'button moves on to the next target: ' + (await txt(p, '#daily-sub')));
  check((await p.locator('#daily-medal').isVisible()) === m > 0, 'the medal shows once won');
  return p;
}, { timeout: 60000 });

test('daily medals: every state of the button, and the count in records', async (cfg) => {
  const par = [430, 960, 1920], lines = ['430 for bronze', '960 for silver', '1,920 for gold', 'Gold won'];
  let p;
  for (let m = 0; m < 4; m++) {
    if (p) { check(!p.errors.length, p.errors.join()); await close(p); }
    p = await open(cfg, Object.assign({}, base, { name: 'Me', daily: { day: FX.day, best: [0, 500, 1043, 2000][m], medal: m, par }, dailyMedals: [12, 5, 1] }), '?mocklb=12&lat=20');
    await vis(p, '#menu');
    const sub = (await txt(p, '#daily-sub')).trim();
    check(sub === lines[m] || (m === 0 && lateDay() && /^\d+[hm] left$/.test(sub)), `medal ${m}: ${sub}`);
    check((await p.getAttribute('#daily-medal', 'class')) === (m ? `m${m}` : 'hidden') && (await p.locator('#daily-medal').isVisible()) === m > 0, 'medal on the calendar: ' + (await p.getAttribute('#daily-medal', 'class')));
    await noOverflow(p);
    await shot(p, `menu-medal-${m}`);
  }
  await p.click('#btn-records');
  await vis(p, '#rec-medals');
  check((await txt(p, '#rec-medals-list')).split(/\s+/).filter(Boolean).join() === '12,5,1', 'lifetime count: ' + (await txt(p, '#rec-medals-list')));
  await sleep(300);
  await noOverflow(p);
  await shot(p, 'records-medals');
  await p.click('#records-tabs [data-tab=log]');
  await hidden(p, '#rec-medals');
  await p.click('#records-tabs [data-tab=runs]');
  await vis(p, '#rec-medals');
  await close(p);
  p = await open(cfg, Object.assign({}, base, { hall: [3, 2, 1].map((n) => ({ score: n * 1000, gems: 20, time: 60, at: 1, daily: 0, chapter: 3, code: 'AAAA' })), form: { normal: [[100, 1], [200, 1], [300, 1], [250, 1], [400, 1]], daily: [] }, dailyMedals: [36, 24, 18] }));
  await p.setViewportSize({ width: 667, height: 375 });
  await p.goto(BASE + '?mocklb=12&lat=20');
  await p.click('#btn-records');
  await vis(p, '#rec-medals');
  await sleep(400);
  const wide = await p.evaluate(() => ({ list: document.querySelector('#records-list').clientHeight, tops: ['#rec-form', '#rec-medals'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().top)) }));
  check(wide.tops[0] === wide.tops[1] && wide.list >= 110, 'landscape phones keep room for the runs: ' + JSON.stringify(wide));
  await noOverflow(p);
  await shot(p, 'records-landscape');
  return p;
}, { timeout: 60000 });

test('daily medals: a gold run finished before the targets still pays', async (cfg) => {
  let p;
  for (const leave of [false, true]) {
    if (p) { check(!p.errors.length, p.errors.join()); await close(p); }
    p = await open(cfg, Object.assign({}, base, { name: 'Me' }));
    await p.route('**/src/main.js*', async (r) => {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: 'PS.Replay.par = () => new Promise((done) => { window.__par = done; });\n' + (await res.text()) });
    });
    await p.goto(BASE + '?bot=1&daily=1&ff=300&go=over&mocklb=12&lat=20');
    await vis(p, '#over', 15000);
    await until(p, () => !!window.__par);
    const was = await save(p), best = was.daily.best;
    check(best > 30 && was.daily.medal === 0 && !was.log.gold, 'the run ends before the targets: ' + best);
    await sleep(700);
    if (leave) { await p.click('#btn-over-menu'); await vis(p, '#menu'); }
    const earned = leave ? 0 : +(await txt(p, '#st-coins')).replace(/\D/g, '');
    await p.evaluate((b) => window.__par([10, 20, b]), best);
    await until(p, () => JSON.parse(localStorage.getItem('pastself.v1')).daily.medal === 3);
    const now = await save(p);
    check(now.log.gold === true && now.coins === was.coins + 200 && now.dailyMedals.join() === '0,0,1', 'gold is counted and paid: ' + JSON.stringify([was.coins, now.coins, now.dailyMedals]));
    if (leave) {
      await vis(p, '#toasts .toast');
      check(/Gold standard\s*\+200/.test(await txt(p, '#toasts')), 'menu says so: ' + (await txt(p, '#toasts')));
      check((await txt(p, '#coins')).replace(/\D/g, '') === String(now.coins), 'menu coins are fresh');
      check((await txt(p, '#daily-sub')).trim() === 'Gold won' && await p.locator('#daily-medal').isVisible(), 'button shows gold');
    } else {
      check(/Gold standard\s*\+200/.test(await txt(p, '#over-news')), 'end screen says so: ' + (await txt(p, '#over-news')));
      check(/GOLD/.test(await txt(p, '#over-medal')), 'gold on the end screen');
      check(+(await txt(p, '#st-coins')).replace(/\D/g, '') === earned + 200, 'coins on the end screen add up');
    }
    await sleep(400);
    await noOverflow(p);
    await shot(p, leave ? 'late-gold-menu' : 'late-gold-over');
  }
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
  const pair = await p.evaluate(() => ['.hall-play', '.hall-share'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.width, b.height, b.top].map((v) => Math.round(v * 10) / 10); }));
  check(JSON.stringify(pair[0]) === JSON.stringify(pair[1]) && pair[0][0] >= 44, 'play and share are the same size and level: ' + JSON.stringify(pair));
  await shot(p, 'records-runs');
  await p.click('.hall-row');
  await vis(p, '#watchbar');
  await p.click('#btn-watch-exit');
  await vis(p, '#records');
  await p.click('#records-tabs [data-tab=log]');
  await sleep(450);
  check((await p.locator('#records-list .log').count()) === 18, 'eighteen logbook entries');
  const got = await p.locator('#records-list .log.got').count();
  check((await txt(p, '#records-count')) === `${got}/18`, 'logbook count');
  await noOverflow(p);
  const sizes = await p.evaluate(() => {
    const row = document.querySelector('#records-list .log:not(.got)'), mid = (b) => b.top + b.height / 2;
    const tick = row.querySelector('.log-ic').getBoundingClientRect(), coin = row.querySelector('.coin').getBoundingClientRect(), pay = row.querySelector('.m-reward').getBoundingClientRect();
    return { tick: tick.width, coin: coin.width, off: Math.abs(mid(tick) - mid(coin)), pay: Math.abs(mid(pay) - mid(coin)) };
  });
  check(sizes.tick === sizes.coin && sizes.off < 2 && sizes.pay < 2, 'the coin matches the tick circle: ' + JSON.stringify(sizes));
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

const music = (p) => p.evaluate(() => PS.Music.peek());
const playing = (p, id) => until(p, (x) => PS.Music.peek().id === x, id, 15000);

test('music starts with the first run, reacts to it and stops when muted', async (cfg) => {
  const p = await open(cfg, base, '?seed=197&mocklb=12&lat=20');
  await vis(p, '#menu');
  const files = [];
  p.on('request', (r) => { if (/assets\/music/.test(r.url())) files.push(r.url()); });
  await sleep(600);
  check(!files.length && !(await music(p)).id, 'nothing loads before a run');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await startInput(p);
  await playing(p, 'orbital');
  check(files.length === 1, 'only one song is fetched: ' + files.length);
  await p.evaluate(() => { const R = PS.Render, d = R.draw; R.draw = function (sim) { window.__sim = sim; return d.apply(this, arguments); }; });
  await until(p, () => !!window.__sim);
  const at = async (fn) => { await p.evaluate(fn); await sleep(120); return music(p); };
  const low = await at(() => { window.__sim.chain = 0; });
  const mid = await at(() => { window.__sim.chain = 4; });
  const top = await at(() => { window.__sim.chain = 9; });
  check(low.cutoff < mid.cutoff && mid.cutoff < top.cutoff && top.cutoff === 17000, `opens with the multiplier: ${low.cutoff} ${mid.cutoff} ${top.cutoff}`);
  const slow = await at(() => { window.__sim.stasisUntil = window.__sim.step + 600; });
  check(slow.rate === 0.7, 'stasis slows the song');
  const back = await at(() => { window.__sim.stasisUntil = 0; });
  check(back.rate === 1, 'and lets go');
  await p.keyboard.press('Escape');
  await vis(p, '#pause');
  await sleep(100);
  check((await music(p)).cutoff === 420, 'pausing hushes it');
  await p.click('#btn-pause-settings');
  await p.click('.set-row[data-key=music]');
  check(!(await music(p)).id && (await save(p)).music === false, 'switching music off stops it');
  await p.click('.set-row[data-key=music]');
  await playing(p, 'orbital');
  check(files.length === 1, 'and on again without another download');
  await p.click('#btn-settings-back');
  await p.click('#btn-pause-menu');
  await vis(p, '#menu');
  await p.click('#btn-mute');
  check(!(await music(p)).id, 'mute stops it');
  await p.click('#btn-mute');
  await playing(p, 'orbital');
  return p;
}, { timeout: 60000 });

test('kill-cam plays the song backwards, then it carries on', async (cfg) => {
  const p = await open(cfg, base, `?bot=1&seed=197&ff=${Math.max(0, Math.floor(FX.seed197.time) - 6)}&mocklb=12&lat=20`);
  await p.evaluate(() => { PS.Sfx.init(); PS.Music.arm(true); });
  await playing(p, 'orbital');
  await until(p, () => PS.Music.peek().reverse, null, 20000);
  check((await music(p)).rate < 0.1, 'the song stops like a tape');
  await p.locator('#continue:not(.hidden), #over:not(.hidden)').first().waitFor({ timeout: 6000 });
  await until(p, () => { const m = PS.Music.peek(); return !m.reverse && m.rate === 1; }, null, 3000);
  return p;
}, { timeout: 60000 });

test('songs: listen before you buy, buy, use, and match my era', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, coins: 700, era: 2, lifeSec: 1000 }), '?mocklb=12&lat=20');
  const row = (id) => `.track[data-id=${id}]`;
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=sound]');
  check(await p.locator('.track').count() === 9, 'eight songs and match my era');
  check(/Synth Wave/.test(await txt(p, row('auto'))), 'names the era song');
  check(/Unlocks in the Industrial era/.test(await txt(p, row('portal'))), 'says when a song unlocks');
  check(/Unlocks with your first boss/.test(await txt(p, row('boss'))), 'the boss song says how to get it');
  await sleep(400);
  for (const id of ['auto', 'portal', 'spacelife', 'boss']) { await p.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'center' }), row(id)); await sleep(160); await tapTarget(p, row(id) + ' .track-main'); }
  await p.locator(row('spacelife')).scrollIntoViewIfNeeded();
  await tapTarget(p, row('spacelife') + ' .track-buy');
  await noOverflow(p);
  await shot(p, 'shop-sound');
  const coins = (await save(p)).coins;
  await p.click(row('portal') + ' .track-main');
  await playing(p, 'portal');
  let sv = await save(p);
  check(sv.track === 'auto' && sv.coins === coins, 'listening costs and changes nothing');
  await shot(p, 'shop-sound-preview');
  await p.click(row('portal') + ' .track-main');
  await playing(p, 'synthwave');
  await p.click(row('spacelife') + ' .track-main');
  await playing(p, 'spacelife');
  await p.click('#btn-shop-back');
  await playing(p, 'synthwave');
  await p.click('#btn-shop');
  await p.click(row('prowler') + ' .track-buy');
  await p.locator('.toast', { hasText: 'more' }).waitFor();
  check(!(await save(p)).tracks.length, 'cannot buy without coins');
  await p.click(row('spacelife') + ' .track-buy');
  await p.locator('.toast', { hasText: 'Unlocked Spacelife' }).waitFor();
  await playing(p, 'spacelife');
  sv = await save(p);
  check(sv.track === 'spacelife' && sv.tracks.join() === 'spacelife' && sv.coins === coins - 600, 'bought and in use');
  check(await p.locator(row('spacelife') + ' .track-buy').count() === 0, 'price is gone');
  await p.reload();
  await vis(p, '#menu');
  check((await save(p)).track === 'spacelife', 'kept after a reload');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=sound]');
  await p.click(row('auto') + ' .track-main');
  await playing(p, 'synthwave');
  check((await music(p)).buffers === 1, 'only the current song stays in memory');
  return p;
}, { timeout: 60000 });

test('rift shapes: earned in the logbook, worn in a run', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { log: { gate: true } }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=rift]');
  await p.click('.shape[data-id=sigil]');
  await p.locator('.toast', { hasText: 'Reach chapter 5' }).waitFor();
  check((await save(p)).riftShape === 'ring', 'locked shape stays locked');
  await p.click('.shape[data-id=swirl]');
  check((await save(p)).riftShape === 'swirl', 'earned shape equips');
  check(await p.locator('#shop-grid > .skin .figure-swirl').count() === 6, 'every colour shows the equipped shape');
  await noOverflow(p);
  await shot(p, 'shop-rift-shapes');
  await p.click('#btn-shop-back');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await until(p, () => [...PS.Render.tints.keys()].some((k) => k.startsWith('swirl')), null, 4000);
  await startInput(p);
  await sleep(700);
  await shot(p, 'rift-swirl');
  return p;
});

test('ships: earned in the logbook, and your past flies the same one', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { log: { x10: true } }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=trail]');
  await p.click('.shape[data-id=manta]');
  await p.locator('.toast', { hasText: 'Survive 120s' }).waitFor();
  check((await save(p)).ship === 'orb', 'locked ship stays locked');
  for (const id of ['orb', 'dart', 'needle', 'manta']) await tapTarget(p, `.shape[data-id=${id}]`);
  await p.click('.shape[data-id=dart]');
  check((await save(p)).ship === 'dart', 'earned ship equips');
  check(await p.locator('#shop-grid > .skin .figure-dart').count() === await p.locator('#shop-grid > .skin').count(), 'every colour shows the ship');
  await noOverflow(p);
  await shot(p, 'shop-ships');
  for (const w of cfg === 'phone' ? [320, 360, 390] : [1440]) {
    await p.setViewportSize({ width: w, height: 844 });
    const gap = await p.evaluate(() => { document.getElementById('shop-coins').textContent = '128,925'; const r = document.createRange(); r.selectNodeContents(document.querySelector('#shop h2')); return document.getElementById('shop-coins').closest('.chip').getBoundingClientRect().left - r.getBoundingClientRect().right; });
    check(gap >= 0, `the title clears a big coin count at ${w}px: ${gap}`);
  }
  await p.setViewportSize(CONFIGS[cfg].viewport);
  await p.click('#shop-tabs [data-tab=ghost]');
  check(await p.locator('#shop-grid .figure-dart').count() > 4 && /whatever you fly/.test(await txt(p, '#shop-note')), 'ghost colours show it too');
  await shot(p, 'shop-ships-past');
  await p.goto(BASE + '?bot=1&seed=197&ff=17&mocklb=12&lat=20');
  await p.evaluate(() => { const R = PS.Render, d = R.stamp; window.__st = []; R.stamp = function (c, x, y, a, r) { window.__st.push([a, r]); return d.apply(this, arguments); }; });
  await until(p, () => window.__st.some((s) => s[1] === 25) && window.__st.some((s) => s[1] === 18), null, 6000);
  check(await p.evaluate(() => window.__st.every((s) => Number.isFinite(s[0]))), 'every ship points somewhere');
  await shot(p, 'ships-in-play');
  return p;
}, { timeout: 40000 });

test('phase, stasis and haste say when they are about to end', async (cfg) => {
  const p = await open(cfg, base, '?bot=1&seed=197&ff=8&mocklb=12&lat=20');
  await p.evaluate(() => {
    window.__cues = [];
    for (const k of ['phaseEnd', 'stasisEnd', 'hasteEnd']) { const f = PS.Sfx[k]; PS.Sfx[k] = function () { window.__cues.push([k, window.__left(k)]); return f.apply(this, arguments); }; }
    const R = PS.Render, d = R.draw;
    window.__left = (k) => window.__sim[{ phaseEnd: 'phaseUntil', stasisEnd: 'stasisUntil', hasteEnd: 'hasteUntil' }[k]] - window.__sim.step;
    R.draw = function (sim) { if (!window.__sim) { window.__sim = sim; sim.phaseUntil = sim.step + 100; sim.hasteUntil = sim.step + 60; } return d.apply(this, arguments); };
  });
  await until(p, () => window.__cues.length === 2, null, 5000);
  const c = await p.evaluate(() => window.__cues);
  const at = Object.fromEntries(c);
  check(at.phaseEnd > 30 && at.phaseEnd <= 60, 'phase warns half a second early: ' + at.phaseEnd);
  check(at.hasteEnd <= 0, 'haste sounds when it is over: ' + at.hasteEnd);
  await p.evaluate(() => { window.__sim.stasisUntil = window.__sim.step + 80; });
  await until(p, () => window.__cues.length === 3, null, 5000);
  check((await p.evaluate(() => window.__cues[2][0])) === 'stasisEnd', 'stasis cracks before it thaws');
  return p;
});

test('a missing song or font never gets in the way', async (cfg) => {
  const p = await open(cfg, base);
  await p.route(/assets\//, (r) => r.fulfill({ status: 404, body: '' }));
  await p.goto(BASE + '?seed=197&mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await startInput(p);
  await sleep(1500);
  const m = await music(p);
  check(!m.id && !m.loading, 'no song, not stuck loading');
  check(+(await txt(p, '#hud-time')).replace('s', '') > 0.5, 'the run goes on');
  p.errors = p.errors.filter((e) => !/404|Failed to (load|decode)|downloadable font|Could not load/i.test(e));
  return p;
});

test('data saver keeps music off the network until asked', async (cfg) => {
  const p = await open(cfg, base);
  await p.context().addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
  const files = [];
  p.on('request', (r) => { if (/assets\/music/.test(r.url())) files.push(r.url()); });
  await p.goto(BASE + '?seed=197&mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await startInput(p);
  await sleep(1200);
  check(!files.length, 'nothing fetched');
  await p.keyboard.press('Escape');
  await p.click('#btn-pause-menu');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=sound]');
  await p.click('.track[data-id=orbital] .track-main');
  await playing(p, 'orbital');
  return p;
}, { timeout: 40000 });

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

const ALL_STAGES = require('../../src/stages.js').STAGES.map((s) => s.id);
const FIT_SIZES = {
  desktop: [[1440, 900], [1366, 768], [1280, 800], [1280, 720], [1180, 820], [1024, 600], [980, 560], [800, 450], [900, 700], [1920, 1080], [2560, 1440], [3440, 1440]],
  phone: [[390, 844], [430, 932], [375, 667], [360, 640], [320, 568], [844, 390], [667, 375], [568, 320], [768, 1024]],
};
async function fitsWindow(p, label) {
  const r = await p.evaluate(() => {
    const sc = document.querySelector('.screen:not(.hidden)');
    const out = { id: sc.id, over: sc.scrollHeight - sc.clientHeight, cut: [] };
    for (const el of sc.querySelectorAll('button, h1, h2, .goals-list, .era, .stats, .set-note')) {
      const b = el.getBoundingClientRect();
      if (b.width && b.height && (b.top < -1 || b.bottom > innerHeight + 1)) out.cut.push(el.id || el.className);
    }
    const tb = document.getElementById('topbar');
    if (sc.id === 'menu' && !tb.classList.contains('hidden')) out.underBar = document.querySelector('#menu .logo').getBoundingClientRect().top < tb.getBoundingClientRect().bottom - 8;
    return out;
  });
  check(r.over <= 0 && !r.cut.length && !r.underBar, `${r.id} fits ${label} without scrolling: ` + JSON.stringify(r));
}
test('menu, settings and game over fit the window at every size without scrolling', async (cfg) => {
  const long = [{ t: 19, target: 105, progress: 80, reward: 1240 }, { t: 9, target: 14, progress: 9, reward: 1240 }, { t: 24, target: 6, progress: 3, reward: 1240 }];
  const heavy = Object.assign({}, base, { v: 2, name: 'Me', coins: 12849500, best: 1284500, games: 4200, lifeSec: 35000, era: 6, deaths: { 138: [2140, 100] }, missions: long, stages: Object.fromEntries(ALL_STAGES.slice(1).map((id) => [id, 3])), drift: { best: 1284500, flights: 90, era: 7, open: 7, found: {} }, daily: { day: today, best: 100, medal: 0, par: [2450, 12500, 25000] } });
  const fresh = Object.assign({}, base, { v: 2, games: 1, lifeSec: 5, missions: long });
  const p = await open(cfg, fresh, '?mocklb=12&me=2&lat=20');
  for (const [who, sv] of [['new', fresh], ['veteran', heavy]]) {
    await p.goto(BASE + 'privacy.html'); await p.evaluate((x) => localStorage.setItem('pastself.v1', JSON.stringify(x)), sv);
    await p.goto(BASE + '?mocklb=12&me=2&lat=20');
    await vis(p, '#menu');
    for (const [w, h] of FIT_SIZES[cfg]) {
      await p.evaluate(() => document.getElementById('btn-tip').classList.remove('hidden'));
      const at = `${who} ${w}x${h}`;
      await p.setViewportSize({ width: w, height: h });
      await sleep(150);
      await fitsWindow(p, at);
      const r = await p.evaluate(() => {
        const box = (q) => { const e = document.querySelector(q), b = e.getBoundingClientRect(); return { shown: !!e.offsetParent || getComputedStyle(e).position === 'fixed', l: b.left, r: b.right, t: b.top, b: b.bottom }; };
        const cut = [...document.querySelectorAll('#menu button span, #menu button small, #menu button b, #topbar b')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map((e) => e.id || e.textContent);
        const spill = [...document.querySelectorAll('.modes small')].filter((e) => { const a = e.getBoundingClientRect(), b = e.closest('button').getBoundingClientRect(); return a.left < b.left + 2 || a.right > b.right - 2; }).map((e) => e.textContent);
        return { cut, spill, coins: box('#topbar .coins'), mute: box('#btn-mute'), all: ['#btn-play', '#btn-daily', '#btn-drift', '#btn-journey', '#btn-goals', '#btn-shop', '#btn-records', '#btn-board', '#btn-tip'].filter((q) => !box(q).shown) };
      });
      check(!r.all.length, `every door shows at ${at}: ` + r.all);
      check(!r.cut.length && !r.spill.length, `no text cut at ${at}: ` + r.cut.concat(r.spill));
      check(r.coins.r <= r.mute.l - 4, `the coins keep their distance at ${at}`);
      await noOverflow(p);
      await shot(p, `fit-menu-${who}-${w}x${h}`);
      await p.click('#btn-goals'); await vis(p, '#goals'); await sleep(350);
      await fitsWindow(p, at); await noOverflow(p);
      await shot(p, `fit-goals-${who}-${w}x${h}`);
      await p.click('#btn-goals-back'); await vis(p, '#menu');
    }
  }
  await p.setViewportSize(CONFIGS[cfg].viewport);
  await p.click('#btn-settings');
  await vis(p, '#settings');
  for (const [w, h] of FIT_SIZES[cfg]) {
    await p.setViewportSize({ width: w, height: h });
    await sleep(120);
    await fitsWindow(p, `${w}x${h}`);
    await shot(p, `fit-settings-${w}x${h}`);
  }
  await p.setViewportSize(CONFIGS[cfg].viewport);
  await p.goto(BASE + '?bot=1&daily=1&ff=25&go=over&mocklb=12&me=2&lat=20');
  await vis(p, '#over', 10000);
  await vis(p, '#lb-status', 10000);
  await sleep(900);
  for (const [w, h] of FIT_SIZES[cfg]) {
    await p.setViewportSize({ width: w, height: h });
    await sleep(150);
    await fitsWindow(p, `${w}x${h}`);
    await noOverflow(p);
    await shot(p, `fit-over-${w}x${h}`);
  }
  await p.setViewportSize(CONFIGS[cfg].viewport);
  await sleep(150);
  check(await p.evaluate(() => !/fit\d/.test(document.getElementById('over').className)), 'a roomy window drops the compact layout again');
  check(await p.evaluate(() => !document.body.classList.contains('bare')), 'the arena frame is always there after a run');
  return p;
}, { timeout: 90000 });
const ALL_SEEN = Object.fromEntries(['stasis', 'haste', 'echo', 'shard', 'fork', 'gate', 'warp', 'spare', 'volt', 'hunt', 'blackout', 'perks'].map((k) => [k, true]));
const BRONZES = { fossil1: 1, fossil2: 1, fossil3: 1, fossil4: 1 };
async function pilot(p) {
  await p.evaluate(() => {
    const code = { '-1': 'ArrowLeft', 1: 'ArrowRight' };
    let held = 0;
    const key = (type, turn) => window.dispatchEvent(new KeyboardEvent(type, { code: code[turn], bubbles: true, cancelable: true }));
    window.__pilot = setInterval(() => {
      if (!document.getElementById('hint').classList.contains('hidden')) { key('keydown', -1); key('keyup', -1); held = 0; return; }
      const s = window.__sim, want = s && s.alive ? s.botTurn() : 0;
      if (want === held) return;
      if (held) key('keyup', held);
      if (want) key('keydown', want);
      held = want;
    }, 4);
  });
}

test('icons: one set everywhere, all of them drawn, no font symbols left', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, seen: ALL_SEEN, log: { gate: true } }), '?mocklb=12&lat=20');
  const audit = async (where) => {
    const bad = await p.evaluate(() => {
      const out = [];
      for (const u of document.querySelectorAll('use')) {
        const t = document.querySelector(u.getAttribute('href'));
        if (!t) { out.push('missing ' + u.getAttribute('href')); continue; }
        if (u.closest('.hidden')) continue;
        const b = u.closest('svg').getBoundingClientRect();
        if (b.width && (b.width < 8 || !u.getBBox().width)) out.push('empty ' + u.getAttribute('href'));
      }
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) { const n = w.currentNode; if (!/SCRIPT|STYLE/.test(n.parentNode.tagName) && /[^\u0000-\u00ff\u2010-\u203a]/.test(n.data)) out.push('symbol in ' + n.data.trim().slice(0, 30)); }
      return out;
    });
    check(!bad.length, where + ': ' + bad.join(', '));
  };
  await audit('menu');
  check(await p.evaluate(() => Object.keys(PS.ICONS).every((k) => { const b = document.querySelector('#i-' + k + ' path'); return b && b.getAttribute('d').length > 20; })), 'every icon has a shape');
  for (const [open, back] of [['#btn-shop', '#btn-shop-back'], ['#btn-records', '#btn-records-back'], ['#btn-journey', '#btn-journey-back'], ['#btn-goals', '#btn-goals-back'], ['#btn-guide', '#btn-guide-back'], ['#btn-board', '#btn-board-back'], ['#btn-settings', '#btn-settings-back']]) {
    await p.click(open);
    await sleep(350);
    if (open === '#btn-shop') { for (const t of ['trail', 'ghost', 'rift', 'sound']) { await p.click(`#shop-tabs [data-tab=${t}]`); await audit('shop ' + t); } }
    await audit(open);
    await noOverflow(p);
    await shot(p, 'icons-' + open.slice(1));
    await p.click(back);
    await vis(p, '#menu');
  }
  await p.click('#btn-mute');
  check(await p.locator('#btn-mute .snd-off').isVisible() && !(await p.locator('#btn-mute .snd-on').isVisible()), 'the speaker shows it is muted');
  await shot(p, 'icons-muted');
  await p.click('#btn-play');
  await vis(p, '#hint');
  await audit('hint');
  const keys = await p.evaluate(() => {
    const host = document.querySelector('.hint-text'), k = host.querySelector('kbd').getBoundingClientRect(), a = host.querySelector('kbd .ic').getBoundingClientRect();
    const r = document.createRange();
    const w = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    while (w.nextNode() && !/start/.test(w.currentNode.data));
    r.selectNodeContents(w.currentNode);
    const t = [...r.getClientRects()].pop();
    return { text: Math.abs(k.top + k.height / 2 - t.top - t.height / 2), inside: Math.abs(k.top + k.height / 2 - a.top - a.height / 2) };
  });
  check(keys.text < 2 && keys.inside < 1, 'key caps sit on the line of text: ' + JSON.stringify(keys));
  await shot(p, 'icons-hint');
  return p;
}, { timeout: 40000 });

const tipOn = (p) => p.evaluate(() => { const t = document.querySelector('#tip'); return t.classList.contains('on') ? t.textContent : ''; });
const untipped = (p) => p.evaluate(() => {
  const out = [];
  for (const b of document.querySelectorAll('button')) {
    if (!b.getClientRects().length || b.disabled) continue;
    const t = b.dataset.tip || '';
    if (!t || t.length > 44 || /undefined|null|NaN|[<>]/.test(t)) out.push((b.id || b.className || b.textContent) + ': "' + t + '"');
  }
  for (const e of document.querySelectorAll('[title]')) out.push('browser tooltip on ' + (e.id || e.className));
  return out;
});

test('tooltips: every button has a short one, on every screen', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, seen: ALL_SEEN, log: { gate: true }, name: 'Zed' }), '?bot=1&seed=197&ff=300&go=over&mocklb=12&lat=20');
  const all = async (where) => { const bad = await untipped(p); check(!bad.length, where + ': ' + bad.join(', ')); };
  await vis(p, '#over');
  await sleep(600);
  await all('over');
  await p.click('#btn-watch');
  await vis(p, '#watchbar');
  await all('watch');
  await p.click('#btn-watch-exit');
  await vis(p, '#menu');
  await sleep(400);
  await all('menu');
  for (const [to, back, tabs] of [['#btn-shop', '#btn-shop-back', '#shop-tabs button'], ['#btn-records', '#btn-records-back', '#records-tabs button[data-tab]'], ['#btn-journey', '#btn-journey-back', '#j-eras .j-tab'], ['#btn-goals', '#btn-goals-back', ''], ['#btn-guide', '#btn-guide-back', '#fg-tabs button'], ['#btn-board', '#btn-board-back', '#board-tabs button'], ['#btn-settings', '#btn-settings-back', '']]) {
    await p.click(to);
    await sleep(300);
    await all(to);
    for (let i = 0; tabs && i < await p.locator(tabs).count(); i++) { await p.locator(tabs).nth(i).click(); await sleep(150); await all(to + ' tab ' + i); }
    await p.click(back);
    await vis(p, '#menu');
  }
  await p.goto(BASE + '?drift=1&quick=1&seed=5&found=20&museum=3');
  await vis(p, '#museum'); await sleep(300); await all('museum');
  await p.click('[data-id=mammoth]'); await sleep(300); await all('museum card');
  await p.keyboard.press('Escape'); if (cfg === 'phone') await p.keyboard.press('Escape');
  await vis(p, '#pause'); await all('drift pause');
  await p.evaluate(() => window.PS.DriftPlay.pretend(['trex', 'hippo'])); await p.click('#btn-pause-menu'); await vis(p, '#flight'); await all('flight end');
  await p.goto(BASE + '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-journey');
  await p.click('#btn-stage-play');
  await vis(p, '#hint');
  await startInput(p);
  await sleep(300);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  await all('stage pause');
  await p.goto(BASE + '?bot=1&seed=197&ff=300&go=continue');
  await vis(p, '#continue');
  await sleep(600);
  await all('revive');
  return p;
}, { timeout: 60000 });

test('tooltips: mouse and keyboard get them, touch never does, and they stay out of the way', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await sleep(500);
  if (cfg === 'phone') {
    await p.locator('#btn-mute').tap();
    await sleep(600);
    check(!(await tipOn(p)), 'a tap shows no tooltip');
    return p;
  }
  const inside = () => p.evaluate(() => { const b = document.querySelector('#tip').getBoundingClientRect(); return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight; });
  await p.hover('#btn-shop');
  check(!(await tipOn(p)), 'it waits a moment');
  check(await until(p, () => document.querySelector('#tip').classList.contains('on')), 'then it shows');
  check((await tipOn(p)) === 'New looks and songs', 'the tip: ' + (await tipOn(p)));
  await sleep(200);
  await shot(p, 'tip-shop');
  for (const [q, word] of [['#btn-settings', 'Tweak how it feels'], ['#btn-mute', 'Shh. Sound off.'], ['#btn-play', 'New level, new mistakes']]) {
    await p.hover(q);
    await sleep(550);
    check((await tipOn(p)) === word && await inside(), q + ' on screen: ' + (await tipOn(p)));
    await shot(p, 'tip-' + q.slice(1));
  }
  await p.click('#btn-mute');
  check(!(await tipOn(p)), 'a click puts it away');
  await p.mouse.move(5, 400);
  await p.hover('#btn-mute');
  await sleep(550);
  check((await tipOn(p)) === 'Bring the noise back', 'it follows the state');
  await p.mouse.move(5, 400);
  await sleep(80);
  check(!(await tipOn(p)), 'leaving hides it');
  await p.focus('#btn-mute');
  if (BROWSER !== 'webkit') {
    await p.keyboard.press('Tab');
    await sleep(600);
    check((await tipOn(p)) === 'What everything does', 'tabbing shows it: ' + (await tipOn(p)));
    check((await p.getAttribute('#btn-guide', 'aria-describedby')) === 'tip', 'and screen readers can find it');
  }
  await p.click('#btn-shop');
  await p.locator('#shop-grid .skin.poor').first().scrollIntoViewIfNeeded();
  await sleep(500);
  const card = await p.locator('#shop-grid .skin.poor').first().boundingBox();
  await p.mouse.move(card.x + 20, card.y + 20);
  await p.mouse.move(card.x + 24, card.y + 24);
  await sleep(600);
  check(/^[\d,]+ coins short$/.test(await tipOn(p)), 'a skin says what is missing: ' + (await tipOn(p)));
  await shot(p, 'tip-poor');
  await p.click('#btn-shop-back');
  await p.hover('#btn-play');
  await sleep(550);
  await p.click('#btn-play');
  await sleep(600);
  check(!(await tipOn(p)), 'nothing in the way of a run');
  return p;
});

test('journey: opens from its own button, explains locks, starts a stage', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 120, seen: ALL_SEEN }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await p.click('#btn-journey');
  await vis(p, '#journey');
  check((await p.locator('.j-tab').count()) === 8 && (await p.locator('.j-tab.shut').count()) === 7, 'eight eras, one open');
  check(await p.evaluate(() => { const l = [...document.querySelectorAll('.j-tab .ic')].map((i) => i.querySelector('use').getAttribute('href')); return new Set(l).size === 8 && [...document.querySelectorAll('.j-tab .ic')].every((i) => { const a = i.getBoundingClientRect(), b = i.parentNode.getBoundingClientRect(); return a.width > 20 && a.left > b.left && a.right < b.right; }); }), 'every era has its own icon, inside its tab');
  check((await p.locator('#journey .node').count()) === 5 && (await p.locator('#journey .node:not(.shut)').count()) === 4, 'four of them open for a new player');
  check((await txt(p, '#stage-name')) === 'First steps', 'the next stage is picked for you');
  check((await txt(p, '#stage-goal')) === 'Grab 5 gems for bronze', 'goal: ' + (await txt(p, '#stage-goal')));
  await noOverflow(p);
  await shot(p, 'journey');
  await p.click('.node[data-id=fossil5]');
  check(/Win a bronze on the other four/.test(await txt(p, '#stage-tip')) && await p.locator('#btn-stage-play').isDisabled(), 'the boss says how to open it');
  await p.keyboard.press('Enter');
  check(await p.locator('#journey').isVisible(), 'a locked stage cannot be started from the keyboard');
  await p.click('.j-tab[data-era="1"]');
  check((await txt(p, '#j-era')) === 'Stone Age' && (await txt(p, '#j-note')) === 'Locked', 'a closed era can be looked at');
  check((await txt(p, '#stage-tip')) === 'Beat Old bones, the Fossil boss, or survive 3m more.', 'and names both keys: ' + (await txt(p, '#stage-tip')));
  await noOverflow(p);
  await shot(p, 'journey-locked');
  await p.click('.j-tab[data-era="0"]');
  await p.click('.node[data-id=fossil3]');
  await p.click('#btn-stage-play');
  await vis(p, '#hint');
  check(/Undo\. Survive 20 seconds for bronze\./.test(await txt(p, '#hint-extra')), 'the hint repeats the goal: ' + (await txt(p, '#hint-extra')));
  check((await txt(p, '#pace')) === '0 / 20 seconds' && (await txt(p, '#hud-mode')) === 'STAGE 3', 'progress pill and stage number');
  await noOverflow(p);
  await shot(p, 'stage-ready');
  await startInput(p);
  await until(p, () => /^[12] \/ 20 seconds$/.test(document.getElementById('pace').textContent), null, 4000);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  await p.click('#btn-pause-menu');
  await vis(p, '#journey');
  check((await txt(p, '#stage-name')) === 'Undo', 'quitting a stage goes back to it');
  await p.keyboard.press('Escape');
  await vis(p, '#menu');
  const s = await save(p);
  check(s.games === base.games && !Object.keys(s.stages).length, 'an abandoned stage counts for nothing');
  return p;
});

test('journey: a stage flown with real key presses ends in a win screen', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 0, seen: ALL_SEEN }), '?mocklb=12&lat=20');
  await vis(p, '#menu');
  await tapDraw(p);
  await p.click('#btn-journey');
  await p.click('.node[data-id=fossil2]');
  const sound = await p.evaluate(() => { window.__won = 0; const w = PS.Sfx.win; PS.Sfx.win = function () { window.__won++; return w.apply(this, arguments); }; return !!w; });
  check(sound, 'win sound exists');
  await p.click('#btn-stage-play');
  await pilot(p);
  let tries = 0;
  for (;;) {
    await vis(p, '#over', 60000);
    if ((await txt(p, '#over-title')) === 'STAGE CLEARED' || ++tries > 4) break;
    await sleep(700);
    await p.evaluate(() => document.getElementById('btn-retry').classList.contains('hidden') ? document.getElementById('btn-again').click() : document.getElementById('btn-retry').click());
    await hidden(p, '#over');
  }
  await p.evaluate(() => clearInterval(window.__pilot));
  check((await txt(p, '#over-title')) === 'STAGE CLEARED', `gold within ${tries} tries`);
  check(await p.evaluate(() => window.__sim.alive && window.__won === 1), 'the run ends alive, with one fanfare');
  check(/GOLD/.test(await txt(p, '#over-medal')) && (await txt(p, '#over-mode')) === 'FOSSIL · QUICK HANDS', 'gold on the end screen');
  check((await txt(p, '#btn-again')) === 'NEXT STAGE', 'next stage is the main button');
  for (const id of ['#btn-share', '#btn-watch']) check(!(await p.locator(id).isVisible()), id + ' makes no sense for a stage');
  for (const id of ['#btn-retry', '#btn-stages', '#btn-over-menu']) check(await p.locator(id).isVisible(), id + ' is there');
  await sleep(800);
  await noOverflow(p);
  await rowFits(p, '#btn-again', '#over .acts');
  await shot(p, 'stage-won');
  const s = await save(p);
  check(s.stages.fossil2 === 3 && s.best === base.best && !s.hall.length && !s.form.normal.length, 'medal saved, best and records untouched');
  check(s.lifeSec >= 180, 'three medals are worth three minutes: ' + s.lifeSec);
  await p.click('#btn-again');
  await vis(p, '#hint');
  check(!(await p.locator('#over').isVisible()) && (await txt(p, '#hud-mode')) === 'STAGE 3', 'on to the next stage');
  return p;
}, { timeout: 150000 });

test('journey: losing a stage retries it at once, with medals kept', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 0, seen: ALL_SEEN }), '?bot=1&once=1&stage=fossil1&ff=120&mocklb=12&lat=20');
  await vis(p, '#over', 12000);
  check((await txt(p, '#over-title')) === 'SILVER WON' && /^Past You #\d+ got you after that\.$/.test(await txt(p, '#over-sub')), 'passing comes first: ' + (await txt(p, '#over-title')) + ' / ' + (await txt(p, '#over-sub')));
  await until(p, () => document.getElementById('over-score').textContent === '9', null, 3000);
  check((await txt(p, '#over-best')) === 'gems' && /SILVER\s*\+75\s*5 more for gold/.test(await txt(p, '#over-medal')), 'medal line: ' + (await txt(p, '#over-medal')));
  check((await save(p)).stages.fossil1 === 2, 'silver saved');
  await sleep(600);
  await p.click('#btn-retry');
  await vis(p, '#hint');
  check((await txt(p, '#hud-mode')) === 'STAGE 1', 'same stage again');
  await tapDraw(p);
  await startInput(p);
  await until(p, () => window.__sim && window.__sim.step > 30, null, 4000);
  await p.evaluate(() => { const s = window.__sim; s.gems = 7; s.voltAt = s.step; s.voltUntil = s.step + 900; s.x = 10; s.y = 450; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#over', 8000);
  check(await p.locator('#continue').isHidden(), 'stages have no revive');
  check((await txt(p, '#over-title')) === 'THE WALLS WERE LIVE', 'wall deaths are named');
  check((await save(p)).stages.fossil1 === 2, 'a worse try keeps the better medal');
  await sleep(600);
  await p.click('#btn-stages');
  await vis(p, '#journey');
  check(await p.evaluate(() => document.querySelector('.node[data-id=fossil1]').classList.contains('m2')), 'silver on the map');
  return p;
}, { timeout: 60000 });

test('journey: the boss is you, and a retry goes straight to round 2', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 1000, era: 2, seen: ALL_SEEN, stages: { bronze1: 1, bronze2: 1, bronze3: 1, bronze4: 1 } }), '?bot=1&once=1&stage=bronze5&ff=120&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => document.getElementById('hud-mode').textContent === 'ROUND 2', null, 15000);
  await vis(p, '#hint');
  check(/Round 2\..*your round 1/.test(await txt(p, '#hint-extra')), 'round 2 explains itself: ' + (await txt(p, '#hint-extra')));
  await until(p, () => window.__opts && window.__opts.friend && window.__opts.friend.label === 'ROUND 1', null, 3000);
  const end = await p.evaluate(() => window.__opts.friend.track.end);
  check(end > 600, 'the rival is the whole first round');
  await noOverflow(p);
  await shot(p, 'boss-round-2');
  check(/leaves a second after you/.test(await txt(p, '#hint-extra')), 'and says when it leaves');
  await startInput(p);
  await p.evaluate(() => { window.__sim.phaseUntil = 260; });
  await until(p, () => window.__sim.step > 200, null, 6000);
  await shot(p, 'boss-round-2-live');
  await p.evaluate(() => { const s = window.__sim, h = s.haunt; s.phaseUntil = 0; s.x = h.hx[s.step]; s.y = h.hy[s.step]; });
  await vis(p, '#over', 8000);
  check((await txt(p, '#over-title')) === 'ROUND 1 YOU GOT YOU', 'title: ' + (await txt(p, '#over-title')));
  check(/in round 2/.test(await txt(p, '#over-best')), 'round named');
  await sleep(700);
  await noOverflow(p);
  await shot(p, 'boss-lost');
  await p.click('#btn-again');
  await vis(p, '#hint');
  check((await txt(p, '#hud-mode')) === 'ROUND 2', 'no need to repeat round 1');
  await until(p, (n) => window.__sim.haunt && window.__sim.haunt.end === n && window.__sim.step === 0, end, 2000);
  return p;
}, { timeout: 60000 });

test('two gates offer two perks: fly through one and it stays', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { seen: Object.assign({}, ALL_SEEN, { perks: false }) }), '?bot=1&once=1&seed=77&ff=1&mocklb=12&lat=20');
  await tapDraw(p);
  await until(p, () => !!window.__sim, null, 4000);
  const offer = await p.evaluate(() => { const s = window.__sim; s.phaseUntil = Infinity; s.spawnGate(); return [s.gate.perk, s.gate.alt.perk, Math.hypot(s.gate.x - s.gate.alt.x, s.gate.y - s.gate.alt.y)]; });
  check(offer[0] && offer[1] && offer[0] !== offer[1] && offer[2] > 180, 'two different perks, well apart: ' + offer);
  await until(p, () => PS.Render.callout && PS.Render.callout.name === 'GATE', null, 3000);
  check((await p.evaluate(() => PS.Render.callout.text)) === 'Pick a perk. Ghosts reset', 'players who know gates still learn about perks');
  await sleep(500);
  await shot(p, 'perk-gates');
  await p.evaluate(() => { const s = window.__sim; s.x = s.gate.alt.x; s.y = s.gate.alt.y; });
  await until(p, () => document.querySelectorAll('#perks i').length === 1, null, 3000);
  const got = await p.evaluate(() => ({ perks: window.__sim.perks.slice(), gate: window.__sim.gate, label: document.querySelector('#perks i').getAttribute('aria-label') || '', drawn: document.querySelector('#perks i svg').getBoundingClientRect().width > 8, tint: document.getElementById('tint').classList.contains('on') }));
  check(got.perks[0] === offer[1] && got.gate === null, 'the one you flew through: ' + JSON.stringify(got));
  check(got.label.length > 8 && got.drawn && got.tint, 'icon in the HUD and a new chapter colour: ' + JSON.stringify(got));
  await until(p, () => +getComputedStyle(document.getElementById('tint')).opacity > 0.2, null, 3000);
  await shot(p, 'perk-taken');
  const box = await p.evaluate(() => { const a = document.getElementById('perks').getBoundingClientRect(), b = document.getElementById('hud').getBoundingClientRect(); return a.top >= b.bottom - 1; });
  check(box, 'perk icons sit below the HUD');
  await p.evaluate(() => { window.__sim.phaseUntil = 0; window.__sim.voltAt = 1; window.__sim.voltUntil = 1e9; window.__sim.x = 10; window.__sim.h = 86; });
  await until(p, () => !document.getElementById('continue').classList.contains('hidden') || !document.getElementById('over').classList.contains('hidden'), null, 8000);
  if (await p.locator('#continue').isVisible()) { await sleep(600); await p.click('#btn-skip'); }
  await vis(p, '#over');
  check(!(await p.locator('#perks').isVisible()), 'and leave with the run');
  return p;
}, { timeout: 60000 });

for (const [force, name] of [['hunt', 'HUNT'], ['blackout', 'DARK']]) {
  test(`${force}: first meeting explains it, the effect shows and ends`, async (cfg) => {
    const p = await open(cfg, Object.assign({}, base, { seen: {} }), `?bot=1&seed=77&ff=2&force=${force}&mocklb=12&lat=20`);
    await tapDraw(p);
    await until(p, (f) => JSON.parse(localStorage.getItem('pastself.v1')).seen[f] === true, force, 15000);
    const row = await p.evaluate((f) => { const li = document.querySelector(`#guide-list [data-id="${f}"]`); return [li.querySelector('b').textContent, li.classList.contains('unknown')]; }, force);
    check(row[0] === name && !row[1], 'guide row discovered: ' + row);
    await shot(p, `${force}-callout`);
    if (force === 'blackout') {
      await p.evaluate(() => { const s = window.__sim; if (s.trap) { s.trap.x = s.x + Math.cos(s.angle) * 30; s.trap.y = s.y + Math.sin(s.angle) * 30; } });
      await until(p, () => window.__sim.blacked, null, 15000);
      await sleep(400);
      await shot(p, 'blackout-active');
      await until(p, () => !window.__sim.blacked || !window.__sim.alive, null, 6000);
    } else {
      await until(p, () => window.__sim.hunting, null, 15000);
      const before = await p.evaluate(() => { const s = window.__sim, g = s.ghosts.find((x) => s.gAge(x) > 95); if (!g) return null; const k = s.gIdx(g); s.x = s.hx[k]; s.y = s.hy[k]; return [s.score, s.caught]; });
      if (before) {
        await until(p, (n) => window.__sim.caught > n, before[1], 3000);
        check(await p.evaluate(() => window.__sim.alive), 'catching is safe');
      }
      await shot(p, 'hunt-active');
    }
    return p;
  }, { timeout: 60000 });
}

test('missions finish in the middle of a run and pay at once', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, seen: ALL_SEEN, missions: [{ t: 0, target: 2, progress: 0, reward: 40 }, { t: 7, target: 90, progress: 1, reward: 40 }, { t: 3, target: 90000, progress: 0, reward: 40 }] }), '?bot=1&seed=197&ff=1&mocklb=12&lat=20');
  await p.evaluate(() => { const f = PS.Render.float; window.__floats = []; PS.Render.float = function (x, y, text) { window.__floats.push(text); return f.apply(this, arguments); }; });
  await until(p, () => window.__floats.includes('MISSION DONE +40'), null, 15000);
  const mid = await save(p);
  check(mid.missions[0].done === true && mid.coins >= base.coins + 40, 'coins are safe before the run ends');
  await p.click('#btn-pause');
  await p.click('#btn-pause-menu');
  await p.reload();
  await until(p, () => !!localStorage.getItem('pastself.v1'), null, 3000);
  await sleep(300);
  const after = await save(p);
  check(after.missions.length === 3 && !after.missions.some((m) => m.t === 0 && m.target === 2), 'quitting keeps the reward and brings a new mission');
  check(after.coins >= mid.coins, 'nothing is taken back');
  return p;
}, { timeout: 40000 });

test('game over shows the closest goal, or what you unlocked', async (cfg) => {
  const quiet = Object.assign({}, base, { v: 2, lifeSec: 3000, era: 3, coins: 0, best: 1e6, seen: ALL_SEEN, log: Object.fromEntries(['gate', 'chapter5', 'shards', 'x10', 'crowd', 'minutes', 'thousand', 'skims', 'grudge', 'gold', 'regular', 'timelord', 'wormhole', 'spare'].map((k) => [k, true])), missions: [{ t: 0, target: 40, progress: 36, reward: 90 }, { t: 7, target: 90, progress: 1, reward: 40 }, { t: 3, target: 90000, progress: 0, reward: 40 }] });
  const p = await open(cfg, quiet, '?bot=1&seed=197&ff=400&go=over&mocklb=12&lat=20');
  await vis(p, '#over-goal');
  check((await txt(p, '#goal-text')) === 'Grab 40 gems in one run' && /^36 \/ 40/.test(await txt(p, '#goal-note')), 'closest goal: ' + (await txt(p, '#goal-text')));
  check(!(await p.locator('#over-news').isVisible()), 'one card at a time');
  await sleep(700);
  await noOverflow(p);
  await shot(p, 'over-goal');
  const q = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 299, seen: ALL_SEEN }), '?bot=1&seed=197&ff=400&go=over&mocklb=12&lat=20');
  await vis(q, '#over-news');
  check(/New ship:\s*Flint/.test(await txt(q, '#over-news')), 'a new era hands over its ship: ' + (await txt(q, '#over-news')));
  check((await q.locator('#over-news li').count()) <= 3 && !(await q.locator('#over-goal').isVisible()), 'the card never grows past three lines');
  check((await q.locator('.toast').count()) === 0, 'and no queue of messages');
  await sleep(700);
  await noOverflow(q);
  await shot(q, 'over-news');
  await q.click('#btn-over-menu');
  await q.click('#btn-shop');
  await q.click('.shape[data-id=flint]');
  check((await save(q)).ship === 'flint', 'the ship is ready to fly');
  await q.click('.shape[data-id=rocket]');
  await q.locator('.toast', { hasText: 'Reach the Atomic Age' }).waitFor();
  check((await save(q)).ship === 'flint', 'later ships stay locked');
  if (q.errors.length) throw new Error(q.errors.join());
  return p;
}, { timeout: 60000 });

test('the Time Lord trail cannot be bought, only reached', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, coins: 99999, lifeSec: 100 }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.locator('.skin', { hasText: 'Time Lord' }).click();
  await p.locator('.toast', { hasText: 'Reach the Time Lord era' }).waitFor();
  const s = await save(p);
  check(s.skin === 'comet' && s.coins === 99999 + 25 && !s.skins.includes('lord'), 'coins do not help: ' + s.coins);
  const q = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 30000, seen: ALL_SEEN }), '?mocklb=12&lat=20');
  await q.click('#btn-shop');
  await q.locator('.skin', { hasText: 'Time Lord' }).click();
  check((await save(q)).skin === 'lord', 'the last era has it');
  await q.goto(BASE + '?bot=1&seed=5&ff=8&mocklb=12&lat=20');
  await sleep(500);
  await shot(q, 'time-lord-trail');
  if (q.errors.length) throw new Error(q.errors.join());
  return p;
});

test('journey fits every window size, with touchable stages', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, lifeSec: 1000, era: 2, stages: Object.assign({ stone1: 3, stone2: 2 }, BRONZES) }), '?mocklb=12&lat=20');
  await p.click('#btn-journey');
  await vis(p, '#journey');
  for (const [w, h] of FIT_SIZES[cfg]) {
    await p.setViewportSize({ width: w, height: h });
    await sleep(150);
    for (let era = 0; era < 8; era++) {
      if (era) await p.keyboard.press('ArrowDown'); else await p.click('.j-tab[data-era="0"]');
      check(await p.evaluate((e) => document.querySelector('.j-tab.on').dataset.era === String(e), era), 'era ' + era);
      for (const id of await p.evaluate(() => [...document.querySelectorAll('.node')].map((n) => n.dataset.id))) {
        await tapTarget(p, `.node[data-id=${id}]`);
        await p.evaluate((x) => document.querySelector(`.node[data-id=${x}]`).click(), id);
        await fitsWindow(p, `${id} at ${w}x${h}`);
        await noOverflow(p);
      }
      const tab = await p.evaluate((e) => { const el = document.querySelector(`.j-tab[data-era="${e}"]`), b = el.getBoundingClientRect(); return [b.width, b.height, el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))]; }, era);
      check(tab[0] >= 28 && tab[1] >= 44 && tab[2], `era tab at ${w}x${h}: ` + tab);
    }
    await shot(p, `fit-journey-${w}x${h}`);
  }
  return p;
}, { timeout: 120000 });

const ALL_BRONZE = Object.fromEntries(require('../../src/stages.js').STAGES.filter((x) => !x.loop).map((x) => [x.id, 1]));
const veteran = (o) => Object.assign({}, base, { v: 2, games: 200, best: 5000, lifeSec: 40000, era: 7, seen: Object.assign({ journey: true }, ALL_SEEN), stages: ALL_BRONZE }, o);
async function pickStage(p, id) {
  await p.evaluate((x) => { const s = PS.STAGES.find((q) => q.id === x), t = document.querySelector(`.j-tab[data-era="${s.era}"]`); if (!t.classList.contains('on')) t.click(); }, id);
  await p.click(`.node[data-id=${id}]`);
}
async function flyStage(p, id) {
  await pickStage(p, id);
  await p.click('#btn-stage-play');
  await onStart(p);
}
async function onStart(p) {
  await vis(p, '#hint');
  await until(p, () => !window.__tapped || (!!window.__sim && window.__sim.step === 0));
}

test('journey map: keys and swipes move through eras and stages', async (cfg) => {
  const p = await open(cfg, veteran(), '?mocklb=12&lat=20');
  await p.click('#btn-journey');
  await vis(p, '#journey');
  check((await txt(p, '#stage-name')) === 'Time Loop', 'what is left is picked: ' + (await txt(p, '#stage-name')));
  await p.keyboard.press('ArrowLeft');
  check((await txt(p, '#stage-name')) === 'Three of you' && (await txt(p, '#j-era')) === 'Time Lord', 'left crosses into the era before');
  await p.keyboard.press('ArrowUp');
  check((await txt(p, '#j-era')) === 'Atomic Age', 'up goes one era back');
  for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowUp');
  check((await txt(p, '#j-era')) === 'Fossil', 'and stops at the first');
  await p.keyboard.press('ArrowLeft');
  check((await txt(p, '#stage-name')) === 'First steps', 'nothing before the first stage');
  await sleep(500);
  const box = await p.locator('#j-map').boundingBox(), y = box.y + box.height - 8, drag = async (from, to) => { await p.mouse.move(box.x + box.width * from, y); await p.mouse.down(); await p.mouse.move(box.x + box.width * to, y, { steps: 4 }); await p.mouse.up(); };
  await drag(0.8, 0.2);
  check((await txt(p, '#j-era')) === 'Stone Age', 'swipe left for the next era');
  await drag(0.2, 0.8);
  check((await txt(p, '#j-era')) === 'Fossil', 'swipe right for the one before');
  await drag(0.5, 0.46);
  check((await txt(p, '#j-era')) === 'Fossil', 'a small slip changes nothing');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  await vis(p, '#hint');
  check((await txt(p, '#hud-mode')) === 'STAGE 2', 'enter plays the picked stage');
  return p;
});

test('journey: every stage starts with its own twists, look and copy', async (cfg) => {
  const p = await open(cfg, veteran(), '?mocklb=12&lat=20');
  await tapDraw(p);
  const list = await p.evaluate(() => PS.STAGES.map((s) => ({ id: s.id, era: PS.ERAS[s.era].id, mods: s.mods || [], perks: (s.perks || []).length, limit: s.limit || 0, boss: !!s.boss })));
  await p.click('#btn-journey');
  for (const st of list) {
    await flyStage(p, st.id);
    await startInput(p);
    await until(p, () => window.__sim && window.__sim.step > 6, null, 5000);
    const got = await p.evaluate(() => { const s = window.__sim; return { era: PS.Render.eraId, open: s.warping, live: s.voltOn, hunt: s.hunting, haste: s.hasted, rush: s.twist === 'rush', short: s.twist === 'short', dark: !!window.__opts.dark, perks: document.querySelectorAll('#perks i').length, time: parseFloat(document.getElementById('hud-time').textContent), rules: s.rules }; });
    check(got.era === st.era && got.rules === 5, `${st.id} wears its era: ${got.era}`);
    for (const m of ['open', 'live', 'hunt', 'haste', 'rush', 'short', 'dark']) check(!!got[m] === st.mods.includes(m), `${st.id} ${m}: ` + JSON.stringify(got));
    check(got.perks === st.perks, `${st.id} shows ${st.perks} perks: ${got.perks}`);
    check(st.limit ? got.time > st.limit - 3 : got.time < 3, `${st.id} clock ${got.time}`);
    await noOverflow(p);
    await shot(p, 'play-' + st.id);
    await p.click('#btn-pause');
    await vis(p, '#pause');
    await p.click('#btn-pause-menu');
    await vis(p, '#journey');
    check((await p.evaluate(() => document.querySelector('.node.on').dataset.id)) === st.id, 'back on the same stage');
  }
  await p.keyboard.press('Escape');
  await vis(p, '#menu');
  await until(p, () => PS.Render.eraId === 'end', null, 3000);
  return p;
}, { timeout: 120000 });

test('journey: beating a boss opens the next era and hands over a ship', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, coins: 0, lifeSec: 0, seen: ALL_SEEN, stages: BRONZES }), '?mocklb=12&lat=20');
  await tapDraw(p);
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=trail]');
  check(/BOSS/.test(await txt(p, '.shape[data-id=lancer]')), 'the shop marks boss prizes');
  await p.click('.shape[data-id=lancer]');
  await p.locator('.toast', { hasText: 'Beat Old bones, the Fossil boss' }).waitFor();
  await p.click('#btn-shop-back');
  await p.click('#btn-journey');
  check((await txt(p, '#stage-name')) === 'Old bones', 'the boss is next');
  await p.click('#btn-stage-play');
  await onStart(p);
  await startInput(p);
  await until(p, () => window.__sim.step > 20);
  await p.evaluate(() => { const s = window.__sim; s.phaseUntil = 1e6; s.gems = 7; });
  await until(p, () => document.getElementById('hud-mode').textContent === 'ROUND 2', null, 6000);
  await onStart(p);
  await startInput(p);
  await until(p, () => window.__sim.step > 20 && window.__sim.haunt);
  await p.evaluate(() => { const s = window.__sim; s.gems = 5; });
  await until(p, async () => JSON.parse(localStorage.getItem('pastself.v1')).stages.fossil5 === 1);
  await p.evaluate(() => { const s = window.__sim; s.phaseUntil = 0; s.warpUntil = 0; s.voltAt = s.step; s.voltUntil = s.step + 9000; s.x = 12; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === 'BRONZE WON' && (await txt(p, '#over-sub')) === 'The walls got you after that.', 'title: ' + (await txt(p, '#over-title')) + ' / ' + (await txt(p, '#over-sub')));
  const news = await txt(p, '#over-news');
  check(/Stone Age\s+stages are open/.test(news) && /New ship:\s+Lancer/.test(news), 'the news: ' + news.replace(/\n/g, ' '));
  check((await txt(p, '#btn-again')) === 'NEXT STAGE', 'next stage');
  await sleep(700);
  await noOverflow(p);
  await fitsWindow(p, 'boss prize');
  await shot(p, 'boss-prize');
  await p.click('#btn-again');
  await vis(p, '#hint');
  check(/Shop day|Stone/.test(await p.evaluate(() => PS.STAGES.find((s) => document.getElementById('hint-extra').textContent.startsWith(s.name)).id.replace('stone1', 'Stone'))), 'which is the first of the Stone Age');
  check(await p.evaluate(() => PS.Render.eraId === 'stone'), 'with the look of its era');
  await p.click('#btn-pause').catch(() => {});
  await p.goto(BASE + '?mocklb=12&lat=20');
  check((await goalsOf(p)).era === 'Fossil', 'your own era still follows your survival time');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=trail]');
  await p.click('.shape[data-id=lancer]');
  check((await save(p)).ship === 'lancer', 'the prize can be flown');
  return p;
}, { timeout: 60000 });

test('journey: the clock and the one miss rule end a stage and say why', async (cfg) => {
  const p = await open(cfg, veteran(), '?mocklb=12&lat=20');
  await tapDraw(p);
  await p.evaluate(() => { PS.STAGES.find((s) => s.id === 'industrial4').limit = 4; window.__cue = []; for (const k of ['tick', 'timeUp']) { const f = PS.Sfx[k]; PS.Sfx[k] = function (n) { window.__cue.push(k + (n || '')); return f.apply(this, arguments); }; } });
  await p.click('#btn-journey');
  await flyStage(p, 'industrial4');
  await startInput(p);
  await until(p, () => window.__sim.step > 20);
  await p.evaluate(() => { window.__sim.phaseUntil = 1e6; });
  await until(p, () => document.getElementById('hud-time').classList.contains('low'));
  await vis(p, '#over', 9000);
  check((await txt(p, '#over-title')) === 'TIME IS UP' && await p.evaluate(() => window.__sim.alive), 'title: ' + (await txt(p, '#over-title')));
  check((await p.evaluate(() => window.__cue.join())).endsWith('tick3,tick2,tick1,timeUp'), 'the last seconds are counted: ' + (await p.evaluate(() => window.__cue.join())));
  check(/more for silver/.test(await txt(p, '#over-medal')), 'aims at the next medal: ' + (await txt(p, '#over-medal')));
  await sleep(600);
  await p.click('#btn-stages');
  await flyStage(p, 'industrial3');
  await startInput(p);
  await until(p, () => window.__sim.step > 20 && window.__sim.step < 400);
  await p.evaluate(() => { const s = window.__sim; s.phaseUntil = 1e6; s.expired = 1; });
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === 'MISSED ONE', 'title: ' + (await txt(p, '#over-title')));
  await sleep(700);
  await noOverflow(p);
  await shot(p, 'missed-one');
  return p;
}, { timeout: 60000 });

test('journey: restart from the pause screen, only in stages', async (cfg) => {
  const p = await open(cfg, veteran(), '?mocklb=12&lat=20');
  await tapDraw(p);
  await p.click('#btn-journey');
  await flyStage(p, 'atomic3');
  await startInput(p);
  await until(p, () => window.__sim.step > 60);
  await p.click('#btn-pause');
  await vis(p, '#pause');
  check(await p.locator('#btn-pause-retry').isVisible(), 'restart is offered');
  await sleep(400);
  await tapTarget(p, '#btn-pause-retry');
  await fitsWindow(p, 'pause with restart');
  await noOverflow(p);
  await shot(p, 'pause-stage');
  await p.click('#btn-pause-retry');
  await onStart(p);
  check(await p.evaluate(() => window.__sim.step === 0 && window.__sim.hasted), 'the same stage from the start');
  check((await save(p)).games === 200, 'a restart is not a finished run');
  const q = await open(cfg, base, '?bot=1&seed=5&mocklb=12&lat=20');
  await until(q, () => !document.getElementById('hud').classList.contains('hidden'));
  await sleep(300);
  await q.click('#btn-pause');
  await vis(q, '#pause');
  check(await q.locator('#btn-pause-retry').isHidden(), 'not in normal runs');
  if (q.errors.length) throw new Error(q.errors.join());
  return p;
}, { timeout: 40000 });

test('time loop: rounds stack up to three hunters, and it never ends by itself', async (cfg) => {
  const p = await open(cfg, veteran({ lifeSec: 0, era: 0 }), '?mocklb=12&lat=20');
  await tapDraw(p);
  await p.evaluate(() => { PS.STAGES.find((s) => s.loop).boss = 50; });
  await p.click('#btn-journey');
  await flyStage(p, 'loop');
  await until(p, () => !!(window.__sim && window.__sim.gem));
  check(/to close the loop/.test(await txt(p, '#hint-extra')), 'round 1 explains itself');
  const seeds = [await p.evaluate(() => [window.__sim.gem.x, window.__sim.gem.y].join())];
  for (let round = 1; round <= 8; round++) {
    await until(p, (n) => document.getElementById('hud-mode').textContent === 'ROUND ' + n && !document.getElementById('hint').classList.contains('hidden') && window.__sim.step === 0, round, 8000);
    const foes = await p.evaluate(() => (window.__opts.friend ? [window.__opts.friend] : []).concat(window.__opts.pack || []).map((f) => f.label).join());
    const want = [1, 2, 3].map((k) => round - k).filter((n) => n > 0).map((n) => 'ROUND ' + n).join();
    check(foes === want, `round ${round} hunters: ${foes}`);
    if (round === 5) { check(/Your last 3 rounds hunt you/.test(await txt(p, '#hint-extra')), 'hint: ' + (await txt(p, '#hint-extra'))); await noOverflow(p); }
    await startInput(p);
    await until(p, () => window.__sim.step > 1);
    await p.evaluate(() => { window.__sim.phaseUntil = 1e6; });
    await until(p, () => window.__sim.step > (window.__sim.haunt ? 330 : 40), null, 9000);
    if (round === 5) await shot(p, 'time-loop');
    if (round === 8) break;
    await p.evaluate(() => { window.__sim.gems = 99; });
  }
  check((await save(p)).stages.loop === 3 && (await p.evaluate(() => PS.Save.stageBest('loop'))) === 7, 'seven rounds are gold, kept even if you quit, and it goes on');
  await p.evaluate(() => { const s = window.__sim, k = s.pack[0].track; s.phaseUntil = 0; s.haunt = null; s.warpUntil = 0; s.x = k.hx[s.step + 4]; s.y = k.hy[s.step + 4]; });
  await vis(p, '#over');
  check((await txt(p, '#over-title')) === '7 ROUNDS CLEARED' && /^Round 6 you got you in round 8\.$/.test(await txt(p, '#over-sub')), 'title: ' + (await txt(p, '#over-title')) + ' / ' + (await txt(p, '#over-sub')));
  await until(p, () => document.getElementById('over-score').textContent === '7', null, 3000);
  check(/New trail:\s+Ouroboros/.test(await txt(p, '#over-news')), 'the last trail: ' + (await txt(p, '#over-news')));
  const sv = await save(p);
  check((await p.evaluate(() => PS.Save.stageBest('loop'))) === 7 && sv.skins.includes('loop') && sv.best === 5000 && !sv.hall.length, 'best round saved, records untouched: ' + JSON.stringify([sv.stageBest, sv.skins, sv.best, sv.hall.length]));
  await sleep(700);
  await noOverflow(p);
  await fitsWindow(p, 'time loop over');
  await shot(p, 'time-loop-over');
  await p.click('#btn-again');
  await onStart(p);
  await until(p, () => document.getElementById('hud-mode').textContent === 'ROUND 1');
  seeds.push(await p.evaluate(() => [window.__sim.gem.x, window.__sim.gem.y].join()));
  check((await txt(p, '#hud-mode')) === 'ROUND 1' && seeds[0] !== seeds[1], 'a retry is a new loop from round 1');
  await p.goto(BASE + '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=trail]');
  await p.click('#shop-grid .skin:has-text("Ouroboros")');
  check((await save(p)).skin === 'loop', 'the trail equips');
  await shot(p, 'shop-loop');
  await p.goto(BASE + '?bot=1&seed=197&ff=12&mocklb=12&lat=20');
  await sleep(500);
  await shot(p, 'loop-trail');
  return p;
}, { timeout: 120000 });

test('journey: an old save gets the prizes it already earned', async (cfg) => {
  const p = await open(cfg, veteran({ era: 2, lifeSec: 1000, stages: Object.assign({ fossil5: 1, stone5: 2, bronze5: 1 }, BRONZES) }), '?mocklb=12&lat=20');
  await p.click('#btn-shop');
  await p.click('#shop-tabs [data-tab=ghost]');
  await p.click('#shop-grid .skin:has-text("Ash")');
  check((await save(p)).ghostSkin === 'ash', 'ghost colour');
  await p.click('#shop-grid .skin:has-text("Molten")');
  await p.locator('.toast', { hasText: 'Beat The machine, the Industrial boss' }).waitFor();
  check((await save(p)).ghostSkin === 'ash', 'the next one is still to win');
  await p.click('#shop-tabs [data-tab=rift]');
  await p.click('.shape[data-id=eclipse]');
  check((await save(p)).riftShape === 'eclipse', 'rift shape');
  await noOverflow(p);
  await shot(p, 'shop-prizes');
  await p.click('#btn-shop-back');
  await p.click('#btn-journey');
  check(await p.locator('.j-tab[data-era="3"]:not(.shut)').count() === 1, 'and the era behind the last boss is open');
  return p;
});

test('journey: a stage you nearly passed is one tap away after a run', async (cfg) => {
  const missions = [{ t: 0, target: 400, progress: 1, reward: 90 }, { t: 7, target: 90, progress: 1, reward: 40 }, { t: 3, target: 90000, progress: 0, reward: 40 }];
  const quiet = veteran({ era: 3, lifeSec: 2500, best: 1e6, coins: 0, log: Object.fromEntries(['gate', 'chapter5', 'shards', 'x10', 'crowd', 'minutes', 'thousand', 'skims', 'grudge', 'gold', 'regular', 'timelord', 'wormhole', 'spare'].map((k) => [k, true])), stageBest: { bronze2: 6 }, stages: { fossil1: 3, fossil2: 3, fossil3: 3, fossil4: 3 }, missions });
  const p = await open(cfg, quiet, '?bot=1&once=1&seed=197&ff=400&go=over&mocklb=12&lat=20');
  await vis(p, '#over-goal');
  const want = await p.evaluate(() => { const g = PS.Save.closest(); return [g.kind, g.id, g.text]; });
  check(want[0] === 'stage' && (await txt(p, '#goal-text')) === want[2], 'the goal is a stage: ' + JSON.stringify(want));
  check(await p.locator('#over-goal').isEnabled() && (await txt(p, '#goal-label')) === 'PLAY THIS STAGE ›', 'it can be tapped, and says so');
  await sleep(900);
  await tapTarget(p, '#over-goal');
  await shot(p, 'over-stage-goal');
  await p.click('#over-goal');
  await vis(p, '#hint');
  check(new RegExp('^STAGE \\d$').test(await txt(p, '#hud-mode')), 'and starts it');
  return p;
}, { timeout: 40000 });

test('journey: stages play their own song, bosses another, your choice wins', async (cfg) => {
  const p = await open(cfg, veteran({ era: 2, lifeSec: 1000 }), '?mocklb=12&lat=20');
  await p.click('#btn-journey');
  await flyStage(p, 'timelord1');
  await startInput(p);
  await playing(p, 'midnight');
  await p.click('#btn-pause');
  await p.click('#btn-pause-menu');
  await flyStage(p, 'stone5');
  await playing(p, 'boss');
  await p.keyboard.press('Escape');
  await p.click('#btn-pause-menu');
  await p.keyboard.press('Escape');
  await playing(p, 'synthwave');
  const q = await open(cfg, veteran({ tracks: ['prowler'], track: 'prowler' }), '?mocklb=12&lat=20');
  await q.click('#btn-journey');
  await flyStage(q, 'stone5');
  await startInput(q);
  await playing(q, 'prowler');
  if (q.errors.length) throw new Error(q.errors.join());
  return p;
}, { timeout: 60000 });

test('missions: the new kinds count in real runs, and stages give nothing away', async (cfg) => {
  const at = Object.fromEntries(require('../../src/storage.js').MISSIONS.map((m, i) => [m.stat, i]));
  const set = (list) => list.map((k) => ({ t: at[k], target: 9000, progress: 0, reward: 40, age: 0 }));
  const progress = async (p) => Object.fromEntries((await save(p)).missions.map((m) => [m.t, m.progress]));
  for (const [kinds, run] of [[['clean', 'early', 'powers'], 'seed=9'], [['burst', 'crowd', 'gems'], 'seed=9'], [['dailies', 'clean', 'early'], 'daily=1']]) {
    const p = await open(cfg, Object.assign({}, base, { v: 2, seen: ALL_SEEN, missions: set(kinds) }), `?bot=1&once=1&${run}&ff=400&go=over&mocklb=12&lat=20`);
    await vis(p, '#over', 15000);
    const got = await progress(p), s = await p.evaluate(() => document.getElementById('st-gems').textContent);
    for (const k of kinds) check(got[at[k]] > 0, `${k} counted in a run of ${s} gems: ` + JSON.stringify(got));
    if (p.errors.length) throw new Error(p.errors.join());
    await p.context().close();
  }
  const p = await open(cfg, veteran({ stages: Object.assign({}, ALL_BRONZE, { renaissance3: 0 }), missions: set(['wraps', 'medals', 'gems']) }), '?mocklb=12&lat=20');
  await tapDraw(p);
  await p.click('#btn-journey');
  await flyStage(p, 'renaissance3');
  await startInput(p);
  await until(p, () => window.__sim.step > 20);
  await p.evaluate(() => { const s = window.__sim; s.wraps = 6; s.gems = 7; });
  await until(p, () => JSON.parse(localStorage.getItem('pastself.v1')).stages.renaissance3 === 1);
  await p.evaluate(() => { const s = window.__sim; s.warpUntil = 0; s.voltAt = s.step; s.voltUntil = s.step + 9000; s.x = 12; s.h = PS.C.N_DIR / 2; });
  await vis(p, '#over');
  const got = await progress(p);
  check(got[at.wraps] === 0 && got[at.medals] === 1, 'open walls are free there, the medal counts: ' + JSON.stringify(got));
  return p;
}, { timeout: 60000 });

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

const peek = (p) => until(p, () => window.PS && window.PS.DriftPlay && window.PS.DriftPlay.peek());
const flying = (p) => until(p, () => window.PS && window.PS.DriftPlay && window.PS.DriftPlay.peek().sim && window.PS.DriftPlay.peek(), null, 15000);
const stick = (p, type, y) => p.evaluate(([t, v]) => document.getElementById('sky').dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: 90, clientY: v, bubbles: true, cancelable: true })), [type, y]);
const flownSave = Object.assign({}, base, { v: 2, lifeSec: 100, drift: { best: 900, flights: 4, era: 1, seen: {} } });

test('drift opens from the menu, fills the screen and steers up and down', async (cfg) => {
  const p = await open(cfg, base, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  check((await txt(p, '#drift-sub')) === 'Endless', 'a new player sees what it is');
  await rowFits(p, '#btn-play', '#menu .dock');
  await tapTarget(p, '#btn-drift');
  await noOverflow(p);
  await p.click('#btn-drift');
  await vis(p, '#sky');
  const a = await peek(p), box = await p.locator('#sky').boundingBox(), size = p.viewportSize();
  check(a.phase === 'fly' && a.sim.n === 1, 'flying at once');
  check(box.width === size.width && box.height === size.height, 'the sky fills the window');
  for (const id of ['#menu', '#hud', '#rail', '#side', '#topbar', '#game']) check(!(await p.locator(id).isVisible()), id + ' is out of the way');
  if (cfg === 'desktop') {
    await p.keyboard.down('ArrowUp'); await sleep(500); const b = await peek(p); await p.keyboard.up('ArrowUp');
    check(b.sim.y < a.sim.y - 60, 'arrow up climbs');
    await p.keyboard.down('KeyS');
    await until(p, (y) => window.PS.DriftPlay.peek().sim.y > y + 60, b.sim.y);
    await p.keyboard.up('KeyS');
  } else {
    await stick(p, 'pointerdown', 420); await stick(p, 'pointermove', 340); await sleep(1200);
    const b = await peek(p), want = (80 * 1.5) / b.scale;
    check(Math.abs(a.sim.y - b.sim.y - want) < 18, `a drag moves the ship with the finger (${Math.round(a.sim.y - b.sim.y)} of ${Math.round(want)})`);
    await stick(p, 'pointerup', 340);
  }
  check(await until(p, () => +document.getElementById('d-dist').textContent > 20), 'distance counts up');
  const map = await p.locator('#radar').boundingBox();
  check(map.x + map.width <= size.width - 8 && map.y + map.height <= size.height - 8 && map.x > size.width / 2 && map.width * map.height < size.width * size.height * 0.05, 'the radar is small and in the bottom right: ' + JSON.stringify(map));
  await shot(p, 'drift-start');
  const song = await until(p, () => { const m = window.PS.Music.peek(); return m.id && m; }, null, 15000);
  check(song.id === 'singularity', 'plays its own song: ' + song.id);
  return p;
});

test('drift pauses, shows its own field guide and resumes', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&seed=9');
  await vis(p, '#sky');
  await sleep(400);
  if (cfg === 'desktop') await p.keyboard.press('Escape'); else await p.click('#btn-d-pause');
  await vis(p, '#pause');
  const a = await peek(p); await sleep(400);
  check((await peek(p)).sim.x === a.sim.x, 'the world stops');
  await vis(p, '#pause-how');
  check((await p.locator('#pause-how .gi').count()) === 11 && !(await p.locator('#pause-guide-list').isVisible()), 'how it works comes first');
  await shot(p, 'drift-how');
  await p.click('#pause-tabs [data-tab=guide]');
  await vis(p, '#pause-guide-list');
  const names = await p.locator('#pause-guide-list .gi b').allInnerTexts();
  check(names.length === 20 && names.includes('GEM') && names.filter((n) => n === '???').length === 18, 'twenty things, two known: ' + names.join());
  check(await p.evaluate(() => { const s = document.getElementById('pause'); return s.scrollHeight <= s.clientHeight; }), 'the guide fits without scrolling');
  check((await txt(p, '#btn-pause-menu')) === 'END FLIGHT', 'ending is not quitting');
  await noOverflow(p);
  await shot(p, 'drift-pause');
  if (cfg === 'desktop') { await p.keyboard.press('ArrowUp'); await sleep(100); check(await p.locator('#pause').isVisible(), 'steering keys do not resume'); }
  await p.click('#btn-pause-settings');
  await vis(p, '#settings');
  const radar = p.locator('.set-row[data-key=radar]');
  await radar.click();
  check((await save(p)).radar === false, 'the radar can be turned off');
  await hidden(p, '#radar');
  await radar.click();
  check((await p.locator('.set-row[data-key=driftHold]').count()) === (cfg === 'phone' ? 1 : 0), 'the touch setting only shows on touch screens');
  await noOverflow(p);
  await p.click('#btn-settings-back');
  await p.click('#btn-resume');
  await sleep(300);
  check((await peek(p)).sim.x > a.sim.x, 'and flies on');
  return p;
});

test('menu groups: play leads, three even modes, clear space before the rest', async (cfg) => {
  const p = await open(cfg, flownSave, '?mocklb=12&lat=20');
  for (const [w, h] of cfg === 'phone' ? [[390, 844], [320, 568], [360, 640], [430, 932], [844, 390]] : [[1440, 900], [1280, 720], [1920, 1080], [3440, 1440]]) {
    await p.setViewportSize({ width: w, height: h });
    await vis(p, '#menu'); await sleep(250);
    const b = await p.evaluate(() => ['btn-play', 'btn-daily', 'btn-drift', 'btn-journey', 'btn-goals', 'btn-shop'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height, w: r.width }; }));
    const [play, daily, drift, journey, goals, shop] = b, at = ` at ${w}x${h}: ` + JSON.stringify(b.map((x) => [Math.round(x.t), Math.round(x.b), Math.round(x.w)]));
    check([drift, journey].every((x) => Math.abs(x.h - daily.h) < 1 && Math.abs(x.w - daily.w) < 1 && Math.abs(x.t - daily.t) < 1), 'the three modes match' + at);
    check(Math.abs(daily.l - play.l) < 1 && Math.abs(journey.r - play.r) < 1, 'and line up with play' + at);
    check(play.w > daily.w * 2.5 && play.w * play.h > daily.w * daily.h * 1.9, 'play is clearly the first' + at);
    const inner = daily.t - play.b, outer = (h < w && h < 600 ? shop.t : goals.t) - daily.b;
    check(inner > 11 && outer > inner + 3, `small gaps inside, bigger ones between (${Math.round(inner)}, ${Math.round(outer)})` + at);
    const art = await p.evaluate(() => [...document.querySelectorAll('.menu-go .art')].map((e) => { const a = e.getBoundingClientRect(), q = e.parentNode.getBoundingClientRect(); return a.width > 40 && a.height > 25 && a.left >= q.left - 1 && a.right <= q.right + 1 && a.top >= q.top - 1 && a.bottom <= q.bottom + 1; }));
    check(art.length === 4 && art.every(Boolean), 'each button carries its picture, inside the button' + at + art);
    const clear = await p.evaluate(() => { const s = document.getElementById('play-sub').getBoundingClientRect(), b = document.getElementById('btn-play').getBoundingClientRect(); return (s.left - b.left) / b.width > 0.27 && (b.right - s.right) / b.width > 0.24; });
    check(clear, 'and play keeps its words clear of it' + at);
  }
  await p.setViewportSize(CONFIGS[cfg].viewport); await sleep(200);
  await shot(p, 'menu-modes');
  return p;
});

test('a first flight explains everything, in order, in plain words', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2 }), '?drift=1&pilot=casual&seed=12');
  await vis(p, '#sky');
  const heard = [];
  const box = async (sel) => p.locator(sel).boundingBox();
  const next = async (want, sec) => {
    const t0 = Date.now();
    for (;;) {
      const now = await p.evaluate((w) => { const d = window.PS.DriftPlay; for (let i = 0; i < 12 && d.peek().coach !== w; i++) d.fast(0.1); return d.peek().coach; }, want);
      if (now && heard[heard.length - 1] !== now) heard.push(now);
      if (now === want) break;
      if (Date.now() - t0 > (sec || 12) * 1000) throw new Error(`never said ${want}, heard ${heard.join(', ')}`);
    }
    await sleep(260);
    const c = await box('#coach'), m = await box('#radar'), v = p.viewportSize();
    check(c.x >= 8 && c.x + c.width <= v.width - 8 && (c.x + c.width < m.x || c.y + c.height < m.y), `${want} is on screen and off the radar`);
  };
  for (const say of ['STEER UP AND DOWN', 'FLY THROUGH THE FRAME', '1 PAST YOU WILL COME BACK']) await next(say);
  const count = await p.evaluate(() => [document.getElementById('d-back-n').textContent, window.PS.DriftPlay.sim().line.gems.length]);
  check(+count[0] === count[1] && count[1] > 0, 'the counter shows how many will come back: ' + count);
  check(/^FOSSIL · \d+ MILLION YEARS AGO$/.test(await txt(p, '#d-where')) && (await p.locator('#d-pips .on').count()) === 3, 'where you are and your lights are always shown');
  for (const say of ['GATE', 'THIS IS THE PATH YOU JUST FLEW']) { await next(say); if (say === 'GATE') await shot(p, 'drift-coach'); }
  const told = await p.evaluate(() => { const s = window.PS.DriftPlay.sim(), near = s.ghosts.filter((g) => !g.gone && Math.hypot(g.x - s.x, g.y - s.y) < 60); return { t: s.time, n: s.n, near: near.length }; });
  check(told.n === 2 && !told.near && told.t < 40, 'the old path is named before a past you is close: ' + JSON.stringify(told));
  check(heard.filter((x) => x).length <= 6, 'and not more than needed was said so far: ' + heard);
  const perk = await p.evaluate(() => window.PS.DriftPlay.sim().perks.length);
  if (perk) { const said = await p.evaluate(() => { const d = window.PS.DriftPlay; for (let i = 0; i < 300; i++) { if (/YOURS FOR THIS FLIGHT$/.test(d.peek().coach)) return true; d.fast(0.1); } return false; }); check(said, 'the first perk is explained once it is quiet'); }
  await next('SHARD', 40);
  await p.evaluate(() => { const s = window.PS.DriftPlay.sim(); s.truceUntil = s.clock + 600; s.hasteUntil = s.clock + 300; });
  await until(p, () => document.querySelectorAll('.d-power').length === 2);
  check((await txt(p, '#d-powers')).replace(/\s+/g, ' ') === 'TRUCE HASTE', 'active powers are named: ' + (await txt(p, '#d-powers')));
  await p.evaluate(() => { const s = window.PS.DriftPlay.sim(); s.truceUntil = s.hasteUntil = 0; s.lights = 1; s.safeUntil = 0; s.hit('ghost', false, null); });
  await until(p, () => window.PS.DriftPlay.peek().coach === 'NO LIGHTS LEFT');
  check((await p.locator('#d-lights.low').count()) === 1 && (await p.locator('#d-pips .on').count()) === 0, 'running out of lights is said and shown');
  await shot(p, 'drift-no-lights');
  await p.click('#btn-d-pause'); await vis(p, '#pause-how');
  check((await p.locator('.gi-mine .gi').count()) === (await p.evaluate(() => window.PS.DriftPlay.sim().perks.length)), 'your perks are explained on pause');
  return p;
}, { timeout: 90000 });

test('every perk is explained, also the one picked right before space, and no message overstays', async (cfg) => {
  let picked = 0;
  for (const seed of [3, 12, 21, 333, 444]) {
    const p = await open(cfg, Object.assign({}, base, { v: 2, drift: { best: 100, flights: seed > 300 ? 3 : 0, era: 0, seen: seed > 300 ? { line: 2, steer: 2 } : {} } }), `?drift=1&pilot=casual&free=1&seed=${seed}`);
    await flying(p);
    const r = await p.evaluate(() => {
      const d = window.PS.DriftPlay, s = d.sim(), said = [], NAME = Object.fromEntries(window.PS.PERK_INFO.map((q) => [q.id, q.name])), got = []; let now = '', since = 0, longest = 0, late = '';
      for (let i = 0; i < 1000 && s.time < 95; i++) {
        d.fast(0.1);
        for (const id of s.perks) if (!got.some((g) => g[0] === id)) got.push([id, s.time, !!s.cross]);
        const c = d.peek().coach;
        if (c !== now) { if (c) said.push([c, s.time]); now = c; since = s.time; }
        if (c && s.time - since > longest) { longest = s.time - since; late = c; }
      }
      return { longest, late, missing: got.filter((g) => g[1] < 68 && !said.some((q) => q[0].startsWith(NAME[g[0]] + ':') && q[1] >= g[1] - 0.2)), space: got.filter((g) => g[1] < 68 && g[2]).length };
    });
    picked += r.space;
    check(!r.missing.length, `seed ${seed}: never explained: ${JSON.stringify(r.missing)}`);
    check(r.longest < 7.5, `seed ${seed}: "${r.late}" stayed for ${r.longest.toFixed(1)}s`);
    check(!p.errors.length, p.errors.join()); await close(p);
  }
  check(picked > 0, 'at least one was picked on the way into space');
  return null;
}, { timeout: 60000 });

test('a drift message is never out of date, comes back when it was cut off, and teaches the guide', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, drift: { best: 0, flights: 0, era: 0, seen: {} } }), '?drift=1&free=1&seed=12');
  await flying(p);
  const seen = await p.evaluate(() => {
    const d = window.PS.DriftPlay, of = () => window.PS.Save.data.drift.seen, r = {};
    for (let i = 0; i < 400 && d.peek().coach !== 'GATE'; i++) d.fast(0.1);
    r.shown = d.peek().coach; d.fast(0.3); r.early = of().record || 0; d.fast(1); r.record = of().record; r.gate = of().gate;
    return r;
  });
  check(seen.shown === 'GATE' && seen.early === 0, 'a message counts once it could be read: ' + JSON.stringify(seen));
  check(seen.record === 1 && seen.gate === 1, 'the gate is known in the guide as well: ' + JSON.stringify(seen));
  await p.click('#btn-d-pause'); await vis(p, '#pause'); await p.click('#pause-tabs [data-tab="guide"]');
  check(!/Can appear in stretch 2\b/.test(await txt(p, '#pause')), 'no ??? for the gate you just read about');
  await close(p);

  const q = await open(cfg, Object.assign({}, base, { v: 2, drift: { best: 100, flights: 9, era: 0, seen: { steer: 2, line: 2, record: 2, gate: 2, radar: 2 } } }), '?drift=1&free=1&seed=12');
  await flying(q);
  const r = await q.evaluate(() => {
    const d = window.PS.DriftPlay, s = d.sim(), out = {}, text = () => document.getElementById('coach-text').textContent;
    d.fast(9);
    for (let i = 0; i < 100 && d.peek().coach; i++) d.fast(0.1);
    const gate = { perk: 'truce', later: true, x: s.x, y: s.y };
    s.emit('gate', gate); d.fast(0.4); out.space = [d.peek().coach, text()];
    s.emit('gift', { power: 'truce' }); d.fast(0.1); out.back = [d.peek().coach, text()];
    return out;
  });
  check(/^TRUCE, TWICE/.test(r.space[0]) && /starts when you are back/.test(r.space[1]), 'in space it says when: ' + JSON.stringify(r));
  check(/^TRUCE, TWICE/.test(r.back[0]) && !/back from space/.test(r.back[1]) && r.back[1].length > 8, 'back from space it says what: ' + JSON.stringify(r));
  await close(q);

  const c = await open(cfg, Object.assign({}, base, { v: 2, drift: { best: 100, flights: 9, era: 0, seen: { steer: 2, line: 2, record: 2, gate: 2, radar: 2 } } }), '?drift=1&seed=12');
  await flying(c);
  const cut = await c.evaluate(() => {
    const d = window.PS.DriftPlay, s = d.sim(), said = [];
    s.free = true; d.fast(9);
    for (let i = 0; i < 100 && d.peek().coach; i++) d.fast(0.1);
    s.emit('gate', { perk: 'net', x: s.x, y: s.y }); d.fast(0.4); said.push(d.peek().coach);
    s.emit('hit', { x: s.x, y: s.y, lights: 2, by: 'ghost' }); d.fast(0.4); said.push(d.peek().coach);
    for (let i = 0; i < 120 && !/YOURS/.test(d.peek().coach); i++) d.fast(0.1);
    said.push(d.peek().coach); return said;
  });
  check(/YOURS/.test(cut[0]) && /^HIT/.test(cut[1]) && cut[2] === cut[0], 'a perk cut off by a hit is explained again: ' + JSON.stringify(cut));
  return c;
}, { timeout: 60000 });

test('ending a flight keeps the rewards and touches nothing else', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&pilot=good&seed=5&ff=75');
  await vis(p, '#sky');
  const before = await save(p), a = await peek(p);
  check(a.sim.coins > 20 && a.sim.n >= 2, 'earned something: ' + JSON.stringify(a.sim));
  await p.click('#btn-d-pause');
  await p.click('#btn-pause-menu');
  await vis(p, '#flight');
  await sleep(1900);
  const s = await save(p);
  check(s.drift.flights === 5 && s.drift.best > 900, 'best and flights saved');
  check(s.coins >= before.coins + a.sim.coins, 'coins paid');
  check(s.lifeSec > 150 && s.lifeSec < 200, 'time in the air counts towards eras: ' + s.lifeSec);
  before.daily.par = s.daily.par;
  for (const k of ['best', 'games', 'hall', 'form', 'daily', 'deaths', 'stages', 'dailyMedals']) check(JSON.stringify(s[k]) === JSON.stringify(before[k]), k + ' untouched');
  check(/^NEW BEST · [\d,]+ further than ever$/.test(await txt(p, '#fl-best')), 'says how much further: ' + (await txt(p, '#fl-best')));
  check((await txt(p, '#fl-title')) === 'STILL OUT THERE', 'nobody crashed');
  await noOverflow(p);
  check(await p.evaluate(() => { const c = document.getElementById('flight'); return c.scrollHeight <= c.clientHeight + 1; }), 'everything fits');
  await shot(p, 'drift-end');
  await tapTarget(p, '#btn-fl-menu');
  if (cfg === 'desktop') await p.keyboard.press('Space'); else await p.click('#btn-fl-again');
  await sleep(300);
  const b = await peek(p);
  check(b.phase === 'fly' && b.sim.x < 400, 'flies again at once');
  return p;
});

test('a hit rewinds, and running out of lights ends the flight', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&pilot=casual&seed=77&from=9');
  await vis(p, '#sky');
  await until(p, () => { const d = window.PS.DriftPlay; d.skip(4, (s) => s.rewinding); return d.peek().sim.rewinding; }, null, 60000);
  const a = await peek(p); await sleep(250); const b = await peek(p);
  check(b.sim.x < a.sim.x && b.sim.lights === 2 && b.sim.scar, 'time runs backwards and takes a light');
  await shot(p, 'drift-rewind');
  await until(p, () => { const d = window.PS.DriftPlay; d.skip(8); return d.peek().phase !== 'fly'; }, null, 60000);
  await vis(p, '#flight');
  check(/no lights left$/.test(await txt(p, '#fl-why')), 'and why it ended: ' + (await txt(p, '#fl-why')));
  check(['YOU FLEW INTO YOURSELF', 'YOU FORGOT THE WAY', 'OUT OF TIME', 'YOU MET HALFWAY', 'YOUR PAST CAUGHT UP', 'TOO CLOSE'].includes(await txt(p, '#fl-title')), 'says what got you');
  return p;
});

test('leaving drift puts the normal game back exactly as it was', async (cfg) => {
  const p = await open(cfg, flownSave, '?mocklb=12&lat=20');
  await vis(p, '#menu');
  const look = () => p.evaluate(() => ['#game', '#bg', '#menu', '#topbar', '#rail', '#btn-play', '#btn-goals'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [q, getComputedStyle(document.querySelector(q)).display, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }));
  await sleep(500);
  const a = await look();
  check((await txt(p, '#drift-sub')) === 'Best 900', 'the button shows your best');
  await p.click('#btn-drift'); await sleep(500);
  await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#flight');
  await p.click('#btn-fl-menu'); await vis(p, '#menu'); await sleep(500);
  const b = await look();
  check(JSON.stringify(a) === JSON.stringify(b), 'same layout\n' + JSON.stringify(a) + '\n' + JSON.stringify(b));
  check(!(await peek(p)).on && (await p.evaluate(() => document.getElementById('sky').width)) === 1, 'the big canvas is released');
  await p.click('#btn-play'); await startInput(p); await sleep(900);
  check(!(await p.locator('#sky').isVisible()) && parseFloat(await txt(p, '#hud-time')) > 0.3, 'a normal run plays');
  if (cfg === 'phone') { await p.click('#btn-pause'); await vis(p, '#pause'); }
  const guide = await p.locator(cfg === 'phone' ? '#pause-guide-list .gi' : '#guide-list .gi').count();
  check(guide === 14, 'and its field guide has no drift items: ' + guide);
  return p;
});

test('drift late game: dark, warp, truce and three old lines draw cleanly', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&pilot=good&seed=21&from=14&free=1&ff=10');
  await vis(p, '#sky');
  for (const [name, want] of [['dark', (s) => s.dark], ['truce', (s) => s.allies > 2]]) {
    await p.evaluate((k) => {
      const d = window.PS.DriftPlay, s = d.sim();
      if (k === 'dark') s.spring({ type: 'blackout', x: s.x, y: s.y });
      else { s.darkUntil = 0; d.skip(20, (q) => q.ghosts.filter((g) => !g.gone && g.x > q.x && g.x < q.x + 900).length > 3); s.truceUntil = s.clock + 700; d.skip(3, (q) => q.allies.length > 2); }
    }, name);
    check(want((await peek(p)).sim), name);
    await sleep(350);
    await shot(p, 'drift-' + name);
  }
  await until(p, () => { const d = window.PS.DriftPlay; d.skip(5); return d.peek().sim.era === 7; }, null, 60000);
  await sleep(500);
  check(await p.locator('#radar').isVisible(), 'radar on');
  await shot(p, 'drift-late');
  return p;
});

test('drift works offline from the leaderboard: it never calls the server', async (cfg) => {
  const p = await open(cfg, Object.assign({}, flownSave, { name: 'Me' }), '?drift=1&pilot=casual&seed=3&ff=30');
  await sleep(1800);
  const calls = [];
  p.on('request', (r) => { if (/supabase/.test(r.url())) calls.push(r.url()); });
  await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#flight'); await sleep(600);
  check(!calls.length, 'no requests: ' + calls.join());
  return p;
}, { only: 'phone' });

const longestGoal = (p) => p.evaluate(() => { window.PS.Save.nextFlight = () => 'Grab 25 shards in a row in Drift: +100 coins'; });

test('drift fits every window size, with the guide full and three unlocks at once', async (cfg) => {
  const seen = Object.fromEntries(require('../../src/storage.js').DRIFT_ITEMS.map((i) => [i.id, true]));
  const sizes = cfg === 'phone' ? [[320, 568], [360, 640], [390, 844], [430, 932], [568, 320], [740, 360], [844, 390], [768, 1024]] : [[800, 450], [907, 510], [1080, 607], [1366, 768], [1920, 1080], [3440, 1440]];
  const p = await open(cfg, Object.assign({}, flownSave, { drift: { best: 900, flights: 4, era: 1, seen } }), '?mocklb=12&lat=20');
  const bad = [];
  const fits = async (id, where) => {
    await sleep(150);
    const r = await p.evaluate((q) => {
      const el = document.getElementById(q), out = [];
      if (el.scrollHeight > el.clientHeight + (innerHeight < 360 ? 24 : 1)) out.push(`scrolls by ${el.scrollHeight - el.clientHeight}`);
      for (const b of el.querySelectorAll('button, .gi, .fl-stats, h2')) { const x = b.getBoundingClientRect(); if (x.width && (x.left < 0 || x.right > innerWidth + 1 || x.top < 0 || x.bottom > innerHeight + (innerHeight < 360 ? 24 : 1))) out.push((b.id || b.textContent.slice(0, 20)) + ' cut'); }
      for (const b of el.querySelectorAll('.gi small')) if (b.scrollWidth > b.clientWidth + 1) out.push(b.textContent + ' clipped');
      return out.slice(0, 3);
    }, id);
    if (r.length) bad.push(`${where} ${id}: ${r.join(', ')}`);
  };
  await longestGoal(p);
  for (const [w, h] of sizes) {
    const at = `${w}x${h}`;
    await p.setViewportSize({ width: w, height: h });
    await vis(p, '#menu'); await fits('menu', at);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `drift-${at}-menu.png`) });
    await p.click('#btn-drift'); await vis(p, '#sky'); await sleep(250);
    await p.evaluate(() => { const s = window.PS.DriftPlay.sim(); s.perks.push('magnet', 'net', 'short', 'dare', 'long'); });
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `drift-${at}-fly.png`) });
    await p.click('#btn-d-pause'); await vis(p, '#pause'); await fits('pause', at + ' how');
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `drift-${at}-how.png`) });
    await p.click('#pause-tabs [data-tab=guide]'); await fits('pause', at);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `drift-${at}-pause.png`) });
    await p.click('#btn-pause-settings'); await vis(p, '#settings'); await fits('settings', at); await p.click('#btn-settings-back');
    await p.evaluate(() => { const S = window.PS.Save, real = S.applyDrift; S.applyDrift = function (f) { this.data.log = {}; return real.call(this, Object.assign(f, { allies: 6, steady: 3, era: 7, coins: 1234 })); }; window.__undo = () => { S.applyDrift = real; }; });
    await p.click('#btn-pause-menu'); await vis(p, '#flight'); await fits('flight', at);
    await sleep(700);
    if (SHOOT) await p.screenshot({ path: path.join(SHOTS, `drift-${at}-end.png`) });
    await p.evaluate(() => window.__undo());
    await p.click('#btn-fl-menu');
  }
  check(!bad.length, bad.join(' | '));
  return p;
}, { timeout: 90000 });

const museumSave = (found, been, more) => Object.assign({}, base, { v: 2, lifeSec: 100, drift: Object.assign({ best: 7200, flights: 60, era: 7, open: 7, seen: { steer: 2, frame: 2 }, found, been }, more) });
const steerTo = (p, sec) => p.evaluate((n) => {
  const d = window.PS.DriftPlay, s = d.sim(), t0 = s.time; let guard = 0;
  while (s.time - t0 < n && guard++ < 4000 && d.peek().phase === 'fly') {
    const f = s.frames.find((q) => !q.waiting && !q.taken && q.x > s.x);
    if (f && f.x - s.x < 1500) { s.vy = Math.max(-330, Math.min(330, (f.y - s.y) * 4)); if (Math.abs(f.y - s.y) < 6) s.y = f.y; }
    if (d.peek().got) return true; d.skip(1 / 30);
  }
  return d.peek().got > 0;
}, sec);
const cleanMuseum = async (p, where) => {
  await noOverflow(p);
  const cut = await p.evaluate(() => [...document.querySelectorAll('#museum button, #museum p, #museum b, #museum small, #museum h3, #museum span')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3) && getComputedStyle(e).display !== 'inline').map((e) => (e.id || e.textContent).slice(0, 30)));
  check(!cut.length, where + ': text cut off: ' + cut.join(', '));
  const small = await p.evaluate(() => [...document.querySelectorAll('#museum button')].filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').map((e) => [e.id || e.dataset.id || e.textContent.slice(0, 12), e.getBoundingClientRect()]).filter(([, q]) => q.height < 40 || q.width < 28).map(([n, q]) => `${n} ${Math.round(q.width)}x${Math.round(q.height)}`));
  check(!small.length, where + ': too small to touch: ' + small.join(', '));
};

test('a quest from start to museum: seen, photographed, kept, read', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2 }), '?drift=1&seed=12');
  const a = await flying(p);
  check(a.quest && a.quest.id === 'trex' && (await txt(p, '#d-quest-tag')) === 'FIND' && (await txt(p, '#d-quest-name')) === 'T. REX', 'the first quest is on screen: ' + JSON.stringify(a.quest));
  check((await txt(p, '#d-where')) === 'FOSSIL · 66 MILLION YEARS AGO', await txt(p, '#d-where'));
  await until(p, () => { const d = window.PS.DriftPlay; d.skip(1); return d.sim().frames.some((f) => !f.waiting && f.x - d.sim().x < 700); });
  await sleep(300); await shot(p, 'quest-frame');
  check(await steerTo(p, 20), 'the picture is taken');
  await sleep(150); await shot(p, 'quest-snap');
  check((await txt(p, '#d-quest-tag')) === 'IN YOUR MUSEUM', 'and says where it went');
  check((await save(p)).drift.found.trex === 1, 'it is saved at once, not at the end');
  await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#fl-finds');
  check((await txt(p, '#fl-finds-head')) === 'NEW IN THE MUSEUM' && /T\. rex FACT/.test((await txt(p, '#fl-find-name')).replace(/\s+/g, ' ')) && /Stegosaurus/.test(await txt(p, '#fl-find-fact')), 'the end screen tells the fact');
  await noOverflow(p); await sleep(1600); await shot(p, 'quest-end');
  await p.click('#btn-fl-museum'); await vis(p, '#museum');
  check((await txt(p, '#mu-count')) === '1/48' && (await p.locator('.mu-card:not(.no):not(.mu-cross)').count()) === 1, 'one picture hangs there');
  await p.click('[data-id=trex]'); await sleep(300);
  check(await p.locator('#mu-fact').isVisible() && /Natural History Museum/.test(await txt(p, '#mu-src')), 'with how we know it');
  await cleanMuseum(p, 'one find'); await shot(p, 'quest-museum');
  if (cfg === 'phone') { await p.click('#btn-mu-close'); await sleep(250); }
  await p.click('#btn-museum-back'); await vis(p, '#flight');
  return p;
});

test('a missed quest comes once more, an ignored one ends in silence', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&seed=12&free=1');
  await flying(p);
  const r = await p.evaluate(() => {
    const d = window.PS.DriftPlay, s = d.sim(), said = new Set(), seen = new Set(); let guard = 0;
    while (s.era === 0 && !s.cross && guard++ < 4000) { const f = s.frames.find((q) => !q.waiting && !q.taken); if (f) { seen.add(f); s.y = f.y > 750 ? 200 : 1300; s.vy = 0; } d.skip(1 / 20); said.add(d.peek().coach); }
    return { frames: seen.size, said: [...said].join(), got: d.peek().got, quest: d.peek().quest, coins: s.coins };
  });
  check(r.frames === 2 && r.got === 0, 'two chances: ' + JSON.stringify(r));
  check(!r.quest && !/MISS|FAIL|LOST/i.test(r.said), 'then the line goes, and nobody mentions it');
  check((await p.locator('#d-quest.on').count()) === 0, 'nothing is left on screen');
  await until(p, () => { const d = window.PS.DriftPlay; d.skip(2); return d.peek().quest; }, null, 20000);
  check(require('../../src/storage.js').DRIFT_FINDS[1].includes((await peek(p)).quest.id), 'the next era asks for something new');
  return p;
});

test('a hit just after a crossing gives the quest back, a closed tab keeps the picture', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&seed=12&quick=1');
  await flying(p);
  const r = await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(); s.free = true; d.skip(120, (q) => q.era === 1 && q.x > q.line.x0 + 60); const a = d.peek().quest; s.free = false; s.lights = 3; s.safeUntil = 0; s.hit('ghost', false, null); d.skip(1, (q) => !q.rewinding); const mid = d.peek().leg; d.skip(4, (q) => !q.cross && q.x > q.line.x0 + 200); s.free = true; return { a, mid, b: d.peek().quest }; });
  check(r.a && r.b && r.a.id === r.b.id, 'the same quest is back: ' + JSON.stringify(r));
  check(await steerTo(p, 60), 'and it can still be taken');
  await p.reload(); await flying(p);
  check(Object.keys((await p.evaluate(() => window.PS.Save.data.drift.found))).length === 1, 'the picture outlives a closed tab');
  return p;
});

test('a hit rolls the year back, and past you can get in the picture', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&seed=5&era=2&quick=1');
  await flying(p);
  const years = await p.evaluate(() => {
    const d = window.PS.DriftPlay, s = d.sim(), part = s.spotX(2, 1), out = [];
    d.skip(60, (q) => q.x > part[0] + 60); out.push(d.peek().year); s.safeUntil = 0; s.hit('ghost', false, null);
    while (s.rewinding) { d.skip(1 / 60); out.push(d.peek().year); }
    return out.map((y) => (/ BC/.test(y) ? -parseInt(y.replace(/,/g, ''), 10) : +y));
  });
  check(years[years.length - 1] < years[0] - 40, 'the year ran backwards: ' + years[0] + ' to ' + years[years.length - 1]);
  check(years.every((y, i) => !i || y <= years[i - 1]), 'without a jump forward');
  await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(); d.keep(true); s.free = true; const f = { x: s.x + 90, y: s.y, era: 2, id: 'mammoth', fresh: true, last: true, taken: false }; s.frames = [f]; s.ghosts.push({ x: f.x + 60, y: s.y - 20, line: s.line, x0: s.line.x0, from: 1e9, near: false }); const l = s.line; for (let i = 0; i < l.y.length; i++) if (i * 10 > s.x - l.x0) l.y[i] = s.y - 30; });
  await until(p, () => window.PS.DriftPlay.peek().got > 0);
  await sleep(120); await shot(p, 'photobomb');
  check((await txt(p, '#d-quest-tag')) === 'PAST YOU IS IN IT TOO', await txt(p, '#d-quest-tag'));
  check((await save(p)).drift.found.mammoth === 3, 'and it stays in the picture');
  return p;
});

test('all eight crossings: named, clean, and the way through is open', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&quick=1&seed=5&cross=dust');
  await flying(p); await p.close();
  for (const [kind, name] of [['dust', 'STAR DUST'], ['hole', 'BLACK HOLE'], ['pulsar', 'PULSAR'], ['rings', 'SATURN\'S RINGS'], ['eclipse', 'THE ECLIPSE OF 1919'], ['sling', 'SLINGSHOT AT JUPITER'], ['dark', 'THE LIGHTS GO OUT'], ['worm', 'WORMHOLE']]) {
    const q = await open(cfg, museumSave({}, []), `?drift=1&quick=1&seed=5&cross=${kind}`);
    await flying(q); await sleep(700);
    const a = await peek(q);
    check(a.from[0] === 'x' && a.coach === name, `${kind} is told by name: ${a.coach}, ${a.from}`);
    check(/^SPACE · /.test(await txt(q, '#d-where')), await txt(q, '#d-where'));
    check(/^\d+\/\d+ (TAKE ALL: 3 COINS|SHARDS)$/.test((await txt(q, '#d-sweep')).replace(/\s+/g, ' ')) && !(await q.locator('#d-back').isVisible()), `${kind} counts its shards: ${await txt(q, '#d-sweep')}`);
    await noOverflow(q); await shot(q, 'cross-' + kind);
    const out = await q.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(), h = s.stats.hits; while (s.cross) { const c = s.cross; s.vy = c.kind === 'hole' ? (s.y < c.cy ? -330 : 330) : s.vy; d.skip(1 / 30); } return { hits: s.stats.hits - h, era: s.era, been: !!s }; });
    check(out.hits === 0, `${kind} can be passed unhurt`);
    await sleep(200); check(!q.errors.length, kind + ' console: ' + q.errors.join()); await close(q);
  }
  return null;
}, { timeout: 120000 });

test('all forty places draw cleanly and say where they are', async (cfg) => {
  const { DriftEras: E } = require('../../src/drift-eras.js'), bad = [];
  const p = await open(cfg, museumSave({}, []), '?drift=1&quick=1&seed=5&free=1');
  await flying(p);
  for (const era of E.PLACES) for (const pick of [[0, 1, 2], [3, 4, 0]]) {
    await p.evaluate(([e, spots]) => { const E = window.PS.DriftEras, real = E.plan; E.plan = (...a) => real(...a).map((q) => (q.era === e ? Object.assign(q, { spots: spots.slice().sort(), places: spots.slice().sort().map((i) => E.PLACES[e][i]), quest: { slot: 0, id: q.find.id, fresh: true } }) : q)); window.PS.DriftPlay.begin({ era: e, quick: true, free: true, seed: 5 }); E.plan = real; }, [era[0].era, pick]);
    for (const i of pick.slice().sort()) {
      const place = era[i], r = await p.evaluate((id) => { const d = window.PS.DriftPlay; d.skip(90, (s) => { const at = s.where(s.x), q = d.plan()[at.era].places[at.spot]; return !!q && q.id === id && at.f === 0 && s.x > at.from + (at.spot + 0.15) * at.part; }); return d.peek(); }, place.id);
      await sleep(90);
      const now = await peek(p), where = await txt(p, '#d-where');
      if (now.from !== place.id) bad.push(`${place.id} shows ${now.from}`);
      if (!where.endsWith(E.yearText(place).toUpperCase())) bad.push(`${place.id} says ${where}`);
      const colours = () => p.evaluate(() => { const c = document.getElementById('sky'), t = document.createElement('canvas'); t.width = 32; t.height = 20; const g = t.getContext('2d'); g.drawImage(c, 0, 0, 32, 20); const d = g.getImageData(0, 0, 32, 20).data, seen = new Set(); for (let k = 0; k < d.length; k += 4) seen.add((d[k] >> 3) + '.' + (d[k + 1] >> 3) + '.' + (d[k + 2] >> 3)); return seen.size; });
      const enough = place.id === 'nothing' ? 4 : 12; let flat = await colours();
      for (let k = 0; k < 40 && flat < enough; k++) { await sleep(80); flat = await colours(); }
      if (flat < enough) bad.push(`${place.id} looks empty (${flat})`);
      if (r.sets > 5) bad.push(`${place.id} keeps ${r.sets} pictures`);
    }
  }
  check(!bad.length, bad.join(' | '));
  return p;
}, { timeout: 120000 });

test('after the end of time the wormhole starts lap two, with other places and its own pictures', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&quick=1&seed=5&era=7&pilot=good&free=1');
  await flying(p);
  const mid = await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(); d.skip(200, (q) => q.cross && q.x > q.cross.x - 420); return { kind: s.cross.kind, year: d.peek().year, off: Math.abs(s.y - s.cross.cy) }; });
  check(mid.kind === 'worm', JSON.stringify(mid));
  await sleep(250); await shot(p, 'wormhole-ahead');
  await until(p, () => window.PS.DriftView.door > 0.5, null, 20000); await shot(p, 'wormhole-through');
  await until(p, () => window.PS.DriftPlay.peek().coach === 'LAP 2: TIME STARTS OVER');
  await until(p, () => !window.PS.DriftView.door, null, 20000);
  const r = await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(); d.skip(60, (q) => !q.cross && q.x > q.line.x0 + 1500); const plan = d.plan(); return { era: s.era, lap: s.lap, lines: s.lines.length, leg: d.peek().leg, plan: plan.length, same: plan[7].quest.id === plan[15].quest.id }; });
  check(r.era === 0 && r.lap === 1 && r.lines > 1 && !r.same, 'the beginning again, and your paths came along: ' + JSON.stringify(r));
  await sleep(400);
  check(/^FOSSIL · [\d.]+ MILLION YEARS AGO$/.test(await txt(p, '#d-where')) && (await peek(p)).from === r.leg, await txt(p, '#d-where'));
  await shot(p, 'lap-two');
  await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#flight'); await sleep(300);
  const sv = (await save(p)).drift;
  check(sv.open === 7 && sv.best === 7200 && sv.been.includes('xworm') && sv.been.includes('hell'), 'the save knows how far you got: ' + JSON.stringify([sv.open, sv.best, sv.been]));
  await noOverflow(p); await p.click('#btn-fl-museum'); await vis(p, '#museum'); await p.click('#mu-eras [data-era="7"]'); await sleep(200);
  check((await txt(p, '#mu-cross b')) === 'Wormhole', 'and it hangs in the museum'); await p.click('#mu-cross'); await sleep(200);
  check((await txt(p, '#mu-tag')) === 'THEORY' && /Nobody has ever found one/.test(await txt(p, '#mu-fact')), 'marked as a theory'); await cleanMuseum(p, 'wormhole');
  return p;
}, { timeout: 60000 });

test('once around time: one clear moment, one mark in the museum, whichever era you start from', async (cfg) => {
  for (const [era, base0] of [[0, 'the beginning'], [5, 'a later era']]) {
    const p = await open(cfg, museumSave({ trex: 1 }, [], { best: 200000 }), `?drift=1&quick=1&seed=5&era=${era}&pilot=ace&free=1`);
    await flying(p); await p.evaluate(() => window.PS.DriftPlay.keep(true));
    const before = await save(p);
    check(before.drift.round === false, 'no mark yet');
    const turned = await p.evaluate((e) => { const d = window.PS.DriftPlay; for (let i = 0; i < 40 && d.sim().age < e + 7; i++) d.skip(40, (s) => s.age >= e + 7); return [d.sim().age, JSON.parse(localStorage.getItem('pastself.v1')).drift.round]; }, era);
    check(turned[0] === era + 7 && turned[1] === false, `seven eras are not a full turn, not even through the wormhole: ${turned}`);
    await p.evaluate((e) => { const d = window.PS.DriftPlay; for (let i = 0; i < 40 && !JSON.parse(localStorage.getItem('pastself.v1')).drift.round; i++) d.skip(5, () => window.PS.Save.data.drift.round); }, era);
    await until(p, () => document.getElementById('coach-name').textContent === 'ONCE AROUND TIME', null, 6000);
    check(/All eight eras in one flight\. The mark is in your museum/.test(await txt(p, '#coach-text')), 'and it says why');
    const now = await peek(p); check(now.sim.era === era || now.sim.era === (era + 7) % 8, `it comes on the way back into ${base0}: ${now.sim.era}`);
    await shot(p, 'round-' + era);
    await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#flight');
    check(/Once around time:\s+a mark in your museum/.test(await txt(p, '#fl-news')), 'the end screen says it too: ' + (await txt(p, '#fl-news')));
    await p.click('#btn-fl-museum'); await vis(p, '#museum');
    check(await p.locator('#mu-count .mu-round').isVisible() && (await p.locator('#mu-count circle').count()) === 8 && /^\d+\/48$/.test((await txt(p, '#mu-count')).trim()), 'eight dots beside the count');
    await p.click('#mu-eras [data-era="7"]'); check((await txt(p, '#mu-cross small')) === 'You flew once around time', 'and the wormhole card remembers');
    await noOverflow(p); await shot(p, 'round-museum-' + era);
    const s = await save(p); check(s.drift.round === true && s.drift.best === before.drift.best, 'saved, and no best is touched');
    check(!p.errors.length, p.errors.join()); await close(p);
  }
  return null;
}, { timeout: 120000 });

test('a gate says what comes next, and every shard of a crossing gives a light back', async (cfg) => {
  const p = await open(cfg, flownSave, '?drift=1&quick=1&seed=5&pilot=ace&free=1');
  await flying(p);
  const g = await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(), out = []; for (let i = 0; i < 9; i++) { const n = s.n; d.skip(90, (q) => q.gates.some((k) => !k.done && k.x - q.x < 260)); const gate = s.gates.find((k) => !k.done); const from = n; d.skip(60, (q) => q.n > from); out.push([gate.next, s.leadOf(s.n), gate.p1, gate.p2]); } return out; });
  check(g.every((q) => q[0] === q[1]) && new Set(g.map((q) => q[0])).size > 6, 'what the gate says is what comes: ' + g.map((q) => q[0]).join());
  check(g.slice(6).every((q) => q[2] !== q[3]), 'and there is always something to choose: ' + JSON.stringify(g));
  const r = await p.evaluate(() => { const d = window.PS.DriftPlay, s = d.sim(); d.skip(200, (q) => q.cross); s.lights = 1; const mine = s.shards.filter((q) => q.of === s.cross); for (const q of mine.slice(1)) if (!q.taken) { q.taken = true; s.cross.got++; } const one = mine[0]; if (one.taken) { one.taken = false; s.cross.got--; } one.x = s.x + 20; one.y = s.y; d.skip(0.2); return { lights: s.lights, sweeps: s.stats.sweeps }; });
  check(r.lights === 2 && r.sweeps >= 1, 'a light comes back: ' + JSON.stringify(r));
  await until(p, () => /ALL OF THEM/.test(document.getElementById('d-sweep-say').textContent)); await shot(p, 'sweep');
  return p;
}, { timeout: 60000 });

test('the ship never hides behind the status text on an upright phone', async (cfg) => {
  if (cfg !== 'phone') return null;
  const p = await open(cfg, museumSave({}, []), '?drift=1&quick=1&seed=5&free=1');
  await flying(p);
  for (const [w, h] of [[390, 844], [360, 640], [320, 568], [768, 1024]]) {
    await p.setViewportSize({ width: w, height: h }); await sleep(300);
    for (const side of [-1, 1]) {
      const at = await p.evaluate((u) => { const d = window.PS.DriftPlay, V = window.PS.DriftView, s = d.sim(); for (let i = 0; i < 150; i++) { s.y = u < 0 ? 34 : 1466; s.vy = 0; d.skip(1 / 60); } const box = (id) => document.getElementById(id).getBoundingClientRect(); return { y: V.Y(s.y), low: box('d-back').bottom || box('d-lights').bottom, map: box('radar').top }; }, side);
      check(side < 0 ? at.y > at.low + 8 : at.y < at.map - 8, `${w}x${h}: the ship stays clear of the text (${JSON.stringify(at)})`);
    }
  }
  return p;
});

test('the end screen and the menu give a reason to fly again', async (cfg) => {
  const { DRIFT_FINDS } = require('../../src/storage.js'), all = DRIFT_FINDS.flat();
  const p = await open(cfg, museumSave(Object.fromEntries(all.slice(0, 11).map((id) => [id, 1])), []), '');
  await vis(p, '#menu'); check((await txt(p, '#drift-sub')) === '11 of 48 found', await txt(p, '#drift-sub')); await noOverflow(p);
  await p.click('#btn-drift'); await flying(p); await sleep(300); await p.click('#btn-d-pause'); await p.click('#btn-pause-menu'); await vis(p, '#flight'); await sleep(300);
  check((await txt(p, '#fl-next')) === '1 more find for the Starlight trail', await txt(p, '#fl-next')); await noOverflow(p); await shot(p, 'fly-again');
  return p;
});

test('fly from any era: through the wormhole, gently, without touching your best', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&quick=1&seed=5');
  await flying(p); await p.click('#btn-d-pause'); await p.click('#btn-pause-museum'); await vis(p, '#museum');
  await p.evaluate(() => { const s = window.PS.DriftPlay.sim(); s.stats.coins = 76; }); const rich = (await save(p)), ended = rich.drift.flights;
  for (let era = 7; era >= 0; era--) {
    await p.click(`#mu-eras [data-era="${era}"]`); await sleep(120);
    check(/^FLY FROM /.test(await txt(p, '#btn-mu-fly')), await txt(p, '#btn-mu-fly'));
    await p.locator('#btn-mu-fly').click(); await sleep(350);
    const a = await flying(p);
    if (era === 7) { const s = await save(p); check(s.coins === rich.coins + 76 && s.drift.flights === ended + 1, `the paused flight is kept: ${s.coins} coins, ${s.drift.flights} flights`); }
    check(a.phase === 'fly' && a.sim.era === era && a.sim.n === 1 && a.sim.lights === 3, `starts in era ${era}: ${JSON.stringify(a.sim)}`);
    if (era) { check(a.coach === 'WORMHOLE · THEORY', 'the wormhole says it is a theory: ' + a.coach); if (era === 2) await shot(p, 'wormhole'); }
    await p.click('#btn-d-pause');
    if (era === 5) { await p.click('#btn-pause-menu'); await vis(p, '#flight'); check((await save(p)).drift.best === 7200 && /Best distance counts from the beginning/.test(await txt(p, '#fl-best')), 'no best from a later start'); await noOverflow(p); await p.click('#btn-fl-museum'); }
    else await p.click('#btn-pause-museum');
    await vis(p, '#museum');
  }
  return p;
}, { timeout: 90000 });

test('the museum empty, half full and complete, down to 320 pixels, by touch and by keys', async (cfg) => {
  const { DRIFT_FINDS, DRIFT_PLACES, DRIFT_CROSSINGS } = require('../../src/storage.js'), all = Object.fromEntries(DRIFT_FINDS.flat().map((id, i) => [id, i % 3 ? 1 : 3])), half = Object.fromEntries(Object.entries(all).filter((_, i) => i % 2)), been = DRIFT_PLACES.flat().concat(DRIFT_CROSSINGS.map((k) => 'x' + k));
  const sizes = cfg === 'phone' ? [[320, 568], [390, 844], [740, 360], [768, 1024]] : [[900, 600], [1440, 900], [3440, 1440]];
  for (const [name, found, seen, more] of [['empty', {}, [], { era: 0, open: 0, flights: 1 }], ['half', half, been.slice(0, 20), {}], ['full', all, been, {}]]) {
    const p = await open(cfg, museumSave(found, seen, more), '?mocklb=12&lat=20');
    await vis(p, '#menu'); await p.click('#btn-records'); await vis(p, '#records'); await tapTarget(p, '#btn-museum'); await p.click('#btn-museum'); await vis(p, '#museum');
    check((await txt(p, '#mu-count')) === `${Object.keys(found).length}/48`, name + ' count');
    check((await txt(p, '#mu-head')) === 'RECORDS' && await p.locator('#mu-tabs').isVisible(), 'as one of the record tabs'); await p.click('#mu-tabs [data-tab=runs]'); await vis(p, '#records'); await p.click('#btn-museum'); await sleep(150); check(await p.locator('#museum').isVisible(), 'and it opens a second time');
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h }); await sleep(200);
      for (let era = 0; era < 8; era++) {
        await p.click(`#mu-eras [data-era="${era}"]`); await sleep(30); await cleanMuseum(p, `${name} ${w}x${h} era ${era}`);
        check((await p.locator('#btn-mu-fly').isDisabled()) === (name === 'empty' && era > 0), `${name}: only eras you reached can be started from`);
      }
      for (const id of ['camel', 'giraffe']) { await p.click(`#mu-eras [data-era="${id === 'camel' ? 0 : 3}"]`); await p.locator(`[data-id=${id}]`).click(); await sleep(230); await cleanMuseum(p, `${name} ${w}x${h} ${id}`); check(await p.locator('#mu-fact').isVisible(), 'the card opens'); if (w === 320 || w === 1440) await shot(p, `museum-${name}-${id}`); if (w < 900) { await tapTarget(p, '#btn-mu-close'); await p.click('#btn-mu-close'); await sleep(230); } }
      for (const id of ['hell', 'nothing']) { await p.click(`#mu-eras [data-era="${id === 'hell' ? 0 : 7}"]`); await p.locator(`[data-id=${id}]`).click(); await sleep(230); await cleanMuseum(p, `${name} ${w}x${h} ${id}`); if (w < 900) { await p.mouse.click(4, 4); await sleep(230); check(!(await p.locator('#mu-big.up').count()), 'a tap outside closes it'); } }
    }
    if (cfg === 'desktop') {
      await p.setViewportSize({ width: 1440, height: 900 }); await p.focus('#mu-eras [data-era="3"]'); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowRight'); check(await p.evaluate(() => window.PS.DriftMuseum.peek().era === 4), 'arrows turn the shelves'); check(await p.evaluate(() => document.activeElement.dataset.era === '4'), 'and the keyboard stays on the open shelf');
      if (BROWSER !== 'webkit') { await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); } check(await p.evaluate(() => !!document.activeElement.closest('#museum')), 'focus stays inside');
      await p.keyboard.press('Escape'); await vis(p, '#menu');
    } else { await p.setViewportSize({ width: 390, height: 844 }); await p.click('#btn-museum-back'); await vis(p, '#menu'); }
    if (name === 'full') { const s = await save(p); check(s.skins.includes('starlight'), 'a full museum has given its trail'); }
    check(!p.errors.length, p.errors.join()); await close(p);
  }
  return null;
}, { timeout: 180000 });

test('old and broken saves: drift and the museum still open, and give nothing away', async (cfg) => {
  const p = await open(cfg, Object.assign({}, base, { v: 2, drift: { best: 5000, flights: 12, era: 4, seen: { gem: 2 } } }), '?drift=1&seed=3');
  await flying(p); check((await txt(p, '#d-best')) === 'BEST 5,000', 'an old save keeps its best');
  await p.click('#btn-d-pause'); await p.click('#btn-pause-museum'); await vis(p, '#museum'); await p.click('#mu-eras [data-era="4"]'); check(!(await p.locator('#btn-mu-fly').isDisabled()), 'and can start from the eras it had reached'); await p.click('#mu-eras [data-era="5"]'); check(await p.locator('#btn-mu-fly').isDisabled(), 'but no further');
  await close(p);
  for (const drift of [{ found: 'x', been: 7, open: -4 }, { found: { mammoth: 9, evil: 1, trex: [1] }, been: [null, {}, 'evil', 'giza'], open: 1e9, era: 'z' }, [], 'nope', { found: Object.fromEntries(Array.from({ length: 300 }, (_, i) => ['f' + i, 1])) }]) {
    const q = await open(cfg, Object.assign({}, base, { v: 2, drift, ship: 'voyager', skin: 'starlight', skins: ['starlight'], riftShape: 'lens' }), '?drift=1&seed=3');
    await flying(q); await q.click('#btn-d-pause'); await q.click('#btn-pause-museum'); await vis(q, '#museum');
    check((await txt(q, '#mu-count')) === '0/48', 'nothing is granted: ' + (await txt(q, '#mu-count')));
    const s = await q.evaluate(() => ({ skin: window.PS.Save.data.skin, ship: window.PS.Save.ship().id, shape: window.PS.Save.riftShape().id })); check(s.skin === 'comet' && s.ship === 'orb' && s.shape === 'ring', JSON.stringify(s));
    check(!q.errors.length, q.errors.join()); await close(q);
  }
  return null;
}, { timeout: 60000 });

test('turning the phone, resizing and losing focus never lose the flight or the picture', async (cfg) => {
  const p = await open(cfg, museumSave({ mammoth: 1 }, ['giza']), '?drift=1&seed=5&place=giza&free=1&quick=1');
  await flying(p); const [w, h] = [p.viewportSize().width, p.viewportSize().height], a = await peek(p);
  for (const [x, y] of [[h, w], [w, h], [700, 700], [w, h]]) {
    await p.setViewportSize({ width: x, height: y });
    await sleep(900);
    const b = await peek(p), box = await p.evaluate(() => { const c = document.getElementById('sky').getBoundingClientRect(); return [c.width, c.height]; });
    check(b.phase === 'fly' && b.from === 'giza' && b.jobs < 3 && box[0] === x && box[1] === y, `at ${x}x${y}: ${JSON.stringify([b.phase, b.from, b.jobs, box])}`);
    await noOverflow(p);
  }
  check((await peek(p)).sim.x > a.sim.x, 'it flew on all the time');
  await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await vis(p, '#pause');
  const x = (await peek(p)).sim.x; await sleep(300); check((await peek(p)).sim.x === x, 'losing focus pauses');
  await p.click('#btn-pause-museum'); await vis(p, '#museum'); await p.setViewportSize({ width: h, height: w }); await sleep(300); await noOverflow(p); await sleep(200); check((await peek(p)).sim.x === x, 'and the museum keeps it paused');
  await p.setViewportSize({ width: w, height: h }); await sleep(200); await p.click('#btn-museum-back'); await vis(p, '#pause'); await p.click('#btn-resume'); await sleep(300); check((await peek(p)).sim.x > x, 'then on');
  return p;
}, { timeout: 60000 });

test('the end screen holds a whole museum haul on every window size', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&seed=5&quick=1');
  await flying(p); const bad = [];
  await longestGoal(p);
  for (const [w, h] of cfg === 'phone' ? [[320, 568], [360, 640], [390, 844], [844, 390], [740, 360], [568, 320]] : [[907, 510], [1366, 768], [1440, 900], [3440, 1440]]) {
    await p.setViewportSize({ width: w, height: h }); await sleep(120);
    await p.evaluate(() => { const d = window.PS.DriftPlay; d.begin({ quick: true, seed: 5 }); d.pretend(['trex', 'hippo', 'mammoth', 'giraffe', 'flyer', 'record', 'falls', 'evaporate']); d.finish(); });
    await vis(p, '#flight'); await sleep(250);
    const r = await p.evaluate(() => { const el = document.getElementById('flight'), out = []; if (el.scrollHeight > el.clientHeight + 1) out.push('scrolls ' + (el.scrollHeight - el.clientHeight)); const g = document.getElementById('fl-next'); if (g.scrollWidth > g.clientWidth + 1 || g.getBoundingClientRect().right > g.parentNode.getBoundingClientRect().right) out.push('goal cut'); for (const b of el.querySelectorAll('button, p, h2')) { const x = b.getBoundingClientRect(); if (x.width && (x.left < 0 || x.right > innerWidth + 1 || x.top < 0 || x.bottom > innerHeight + 1)) out.push((b.id || b.className || b.tagName) + ' cut'); } return out.slice(0, 3); });
    if (r.length) bad.push(`${w}x${h}: ${r.join(', ')}`);
    await shot(p, `haul-${w}`);
    await p.locator('#fl-finds-row button').first().click(); check(/T\. rex/.test(await txt(p, '#fl-find-name')), 'a tap shows its fact');
  }
  check(!bad.length, bad.join(' | '));
  return p;
}, { timeout: 60000 });

test('the fullest end screen fits every window: finds, three unlocks, a mission and the longest goal', async (cfg) => {
  const p = await open(cfg, museumSave({}, []), '?drift=1&seed=5&quick=1');
  await flying(p); await longestGoal(p); const bad = [];
  await p.evaluate(() => {
    const S = window.PS.Save, real = S.applyDrift;
    S.applyDrift = function (f) { this.data.log = {}; const r = real.call(this, Object.assign(f, { allies: 6, steady: 3, era: 7, coins: 1234 })); r.completed = [{ text: 'Grab 25 shards in a row in Drift', reward: 100 }]; return r; };
  });
  for (const [w, h] of cfg === 'phone' ? [[320, 568], [360, 640], [390, 664], [390, 844], [430, 932], [568, 320], [667, 375], [740, 360], [844, 390], [932, 430], [768, 1024]] : [[800, 450], [907, 510], [1080, 607], [1280, 700], [1366, 768], [1440, 898], [1440, 900], [1440, 920], [1440, 980], [1920, 1080], [3440, 1440]]) {
    await p.setViewportSize({ width: w, height: h });
    for (const finds of [['trex'], ['trex', 'hippo', 'mammoth', 'giraffe', 'flyer', 'record', 'falls', 'evaporate']]) {
      await p.evaluate((ids) => { const d = window.PS.DriftPlay; d.begin({ quick: true, seed: 5 }); d.pretend(ids); d.finish(); }, finds);
      await vis(p, '#fl-news'); await vis(p, '#fl-finds'); await sleep(120);
      const over = await p.evaluate(() => { const e = document.getElementById('flight'); return Math.max(e.scrollHeight - e.clientHeight, document.getElementById('btn-fl-menu').getBoundingClientRect().bottom - innerHeight); });
      if (over > 1) bad.push(`${w}x${h} with ${finds.length}: ${Math.round(over)} too tall`);
    }
    await sleep(700); await shot(p, `full-${w}x${h}`);
  }
  check(!bad.length, bad.join(' | '));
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
      for (const c of browser.contexts()) await c.close().catch(() => {});
      results.push({ name: t.name, cfg, ok: !err, ms: Date.now() - t0, err: err && err.message.split('\n')[0] });
      console.log(`${err ? 'FAIL' : 'pass'}  [${BROWSER}/${cfg}] ${t.name} (${Date.now() - t0}ms)${err ? '\n      ' + err.message.split('\n')[0] : ''}`);
    }
  }
  await browser.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed on ${BROWSER}`);
  process.exit(failed ? 1 : 0);
})();
