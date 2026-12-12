const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const CODE = fs.readFileSync(path.join(__dirname, '../src/platform.js'), 'utf8');
const CG_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const POKI_URL = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js';
const same = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m);
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

function crazySdk(o) {
  o = o || {};
  const log = [];
  const data = new Map(Object.entries(o.cloud || {}));
  const SDK = {
    environment: 'uninitialized',
    init() { log.push('init'); if (o.initHang) return new Promise(() => {}); SDK.environment = o.env || 'crazygames'; return Promise.resolve(); },
    game: {
      settings: { muteAudio: !!o.muteAudio },
      addSettingsChangeListener(fn) { SDK.settingsFn = fn; },
      gameplayStart() { log.push('start'); }, gameplayStop() { log.push('stop'); },
      happytime() { log.push('happy'); },
      getInviteParam(k) { return (o.invite || {})[k] || null; },
      inviteLink(p) { log.push('invite:' + Object.keys(p).join(',')); return 'https://www.crazygames.com/game/past-self?' + Object.keys(p)[0] + '=x'; },
    },
    user: {
      isUserAccountAvailable: o.accounts !== false,
      getUser() { return Promise.resolve(o.user ? { username: o.user } : null); },
    },
    ad: {
      hasAdblock() { return Promise.resolve(!!o.adblock); },
      requestAd(kind, cb) { log.push('ad:' + kind); SDK.cb = cb; if (o.onAd) o.onAd(kind, cb); },
    },
    data: {
      getItem(k) { if (o.dataBroken) throw Object.assign(new Error('x'), { code: 'dataModuleDisabled' }); return data.has(k) ? data.get(k) : null; },
      setItem(k, v) { if (o.dataBroken) throw Object.assign(new Error('x'), { code: 'dataModuleDisabled' }); data.set(k, v); },
    },
  };
  return { SDK, log, data };
}
function pokiSdk(o) {
  o = o || {};
  const log = [];
  const SDK = {
    init() { log.push('init'); return o.initReject ? Promise.reject(new Error('adblock')) : Promise.resolve(); },
    gameLoadingFinished() { log.push('loaded'); },
    gameplayStart() { log.push('start'); }, gameplayStop() { log.push('stop'); },
    commercialBreak(onStart) { log.push('commercial'); if (o.showAd) onStart(); return Promise.resolve(); },
    rewardedBreak(onStart) { log.push('rewarded'); onStart(); return Promise.resolve(o.reward !== false); },
    getURLParam(k) { return (o.params || {})[k] || ''; },
    shareableURL(p) { return Promise.resolve('https://poki.com/en/g/past-self?gd' + Object.keys(p)[0] + '=x'); },
  };
  return { SDK, log };
}

function load(opts) {
  opts = opts || {};
  const scripts = [], duck = [], forced = [];
  const local = new Map(Object.entries(opts.local || {}));
  const elements = new Map();
  const mkEl = (tag) => ({
    tag, id: '', className: '', style: {}, attrs: {}, listeners: {},
    classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } },
    setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, fn) { this.listeners[t] = fn; },
  });
  const document = {
    createElement: mkEl,
    getElementById: (id) => elements.get(id) || null,
    head: {
      appendChild(el) {
        scripts.push(el.src);
        setTimeout(() => {
          if (el.src === CG_URL && opts.crazy && !opts.blockSdk) { ctx.CrazyGames = { SDK: opts.crazy.SDK }; el.onload(); }
          else if (el.src === POKI_URL && opts.poki && !opts.blockSdk) { ctx.PokiSDK = opts.poki.SDK; el.onload(); }
          else if (el.src === 'src/dev.js' && opts.dev) { ctx.PS.Dev = opts.dev; el.onload(); }
          else if (!opts.hangLoad) el.onerror(new Error('blocked'));
        }, 1);
      },
    },
    body: { appendChild(el) { if (el.id) elements.set(el.id, el); } },
  };
  const ctx = {
    console: { log() {}, warn() {}, error: console.error },
    setTimeout, clearTimeout, Promise, JSON, Error, Object, Array, Number, String, Set, Map, RegExp,
    document,
    location: { hostname: opts.host || 'html5.gamedistribution.example', search: opts.search || '', origin: 'https://example.com', pathname: '/past-self/' },
    localStorage: { getItem: (k) => (local.has(k) ? local.get(k) : null), setItem: (k, v) => local.set(k, String(v)) },
    PS_CONFIG: Object.assign({ adTimeouts: { load: 200, init: 200, start: 150, cap: 400 }, shareUrl: 'https://mr-grj.github.io/past-self/' }, opts.config),
  };
  ctx.window = ctx;
  ctx.PS = { Sfx: { duck: (on) => duck.push(on), setForced: (on) => forced.push(on) } };
  vm.runInNewContext(CODE, ctx);
  return { P: ctx.PS.Platform, scripts, duck, forced, local, veil: () => elements.get('ad-veil'), ctx };
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('standalone web never loads an SDK and never grants rewards', async () => {
  const { P, scripts } = load({ config: { platform: 'web', ads: true } });
  await P.init('pastself.v1');
  same(scripts, []);
  assert.strictEqual(P.provider, null);
  assert.strictEqual(P.canRewarded, false);
  assert.strictEqual(P.canInterstitial, false);
  same(await P.rewarded(), { ok: false, code: 'unavailable' });
  assert.strictEqual(P.usesServiceWorker, true);
  assert.strictEqual(await P.shareLink('w', 'abc'), 'https://mr-grj.github.io/past-self/#w=abc');
});

test('hostname or referrer alone never turns on a provider', async () => {
  const { P, scripts } = load({ host: 'www.crazygames.com', config: { platform: 'web' } });
  await P.init();
  same(scripts, []);
  assert.strictEqual(P.name, 'web');
});

test('dev flags are ignored off localhost', async () => {
  const { P } = load({ search: '?ads=mock', config: { platform: 'web' } });
  assert.strictEqual(P.name, 'web');
  assert.strictEqual(P.provider, null);
});

test('mock ads only on localhost with ?ads=mock, through the same request path', async () => {
  const dev = { ad(kind, h) { setTimeout(() => { h.started(); setTimeout(() => h.done(true), 10); }, 10); } };
  const { P, scripts } = load({ host: 'localhost', search: '?ads=mock', dev, config: { platform: 'web' } });
  await P.init();
  assert.deepStrictEqual(scripts, ['src/dev.js']);
  assert.strictEqual(P.provider, 'mock');
  assert.strictEqual(P.usesServiceWorker, false);
  same(await P.rewarded(), { ok: true, code: '' });
  const plain = load({ host: 'localhost', config: { platform: 'web' } });
  await plain.P.init();
  assert.deepStrictEqual(plain.scripts, [], 'no dev script without a flag');
});

test('CrazyGames Basic: SDK lifecycle works, ads stay off', async () => {
  const cg = crazySdk();
  const { P, scripts } = load({ crazy: cg, config: { platform: 'crazygames', ads: false } });
  await P.init('pastself.v1');
  same(scripts, [CG_URL]);
  assert.strictEqual(P.ready, true);
  assert.strictEqual(P.canRewarded, false);
  assert.strictEqual(P.canInterstitial, false);
  assert.strictEqual(P.rewardedBlocked, false);
  same(await P.interstitial(), { ok: false, code: 'unavailable' });
  P.gameplayStart(); P.gameplayStart(); P.gameplayStop('focus'); P.gameplayStart(); P.gameplayStop(); P.gameplayStop();
  same(cg.log.filter((x) => !x.startsWith('init')), ['start', 'stop']);
  assert(!cg.log.some((x) => x.startsWith('ad:')));
  assert.strictEqual(P.usesServiceWorker, false);
  assert.strictEqual(P.allowsExternalLinks, false);
});

test('CrazyGames Full: rewarded succeeds only after adStarted then adFinished', async () => {
  const cg = crazySdk({ onAd: (k, cb) => setTimeout(() => { cb.adStarted(); setTimeout(cb.adFinished, 20); }, 20) });
  const { P, duck, veil } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  assert.strictEqual(P.canRewarded, true);
  const p = P.rewarded();
  assert.strictEqual(P.busy, true);
  assert.strictEqual(veil().classList.contains('on'), true);
  same(await p, { ok: true, code: '' });
  assert.strictEqual(P.busy, false);
  assert.strictEqual(veil().classList.contains('on'), false);
  same(duck, [true, false]);
  assert(cg.log.includes('ad:rewarded'));
});

test('CrazyGames Full: adError never rewards and records adblock / adsDisabled', async () => {
  for (const code of ['unfilled', 'adCooldown', 'other', 'adblock', 'adsDisabled']) {
    const cg = crazySdk({ onAd: (k, cb) => setTimeout(() => cb.adError({ code, message: 'x' }), 10) });
    const { P, duck } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
    await P.init();
    const r = await P.rewarded();
    same(r, { ok: false, code }, code);
    same(duck, [], 'no audio change when the ad never started');
    assert.strictEqual(P.canRewarded, !['adblock', 'adsDisabled'].includes(code), code);
    assert.strictEqual(P.busy, false);
  }
});

test('CrazyGames Full: adFinished without adStarted is not a reward', async () => {
  const cg = crazySdk({ onAd: (k, cb) => setTimeout(cb.adFinished, 10) });
  const { P } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  assert.strictEqual((await P.rewarded()).ok, false);
  assert.strictEqual((await P.interstitial()).ok, true);
});

test('missing callbacks time out and release the game', async () => {
  const cg = crazySdk();
  const { P, duck } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  same(await P.rewarded(), { ok: false, code: 'timeout' });
  assert.strictEqual(P.busy, false);
  same(duck, []);
});

test('an ad that starts but never finishes is capped', async () => {
  const cg = crazySdk({ onAd: (k, cb) => setTimeout(cb.adStarted, 10) });
  const { P, duck } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  const t0 = Date.now();
  same(await P.rewarded(), { ok: false, code: 'lost' });
  assert(Date.now() - t0 >= 380);
  same(duck, [true, false]);
  assert.strictEqual(P.busy, false);
});

test('an ad that starts after the timeout blocks input until it ends and never rewards', async () => {
  let cbs;
  const cg = crazySdk({ onAd: (k, cb) => { cbs = cb; } });
  const { P, duck, veil } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  const seen = [];
  P.onBusy((b) => seen.push(b));
  assert.strictEqual((await P.rewarded()).code, 'timeout');
  assert.strictEqual(P.busy, false);
  cbs.adStarted();
  assert.strictEqual(P.busy, true, 'late ad blocks the game');
  assert.strictEqual(veil().classList.contains('on'), true);
  P.gameplayStart();
  assert(!cg.log.includes('start'), 'no gameplay events while an ad is showing');
  same((await P.interstitial()).code, 'busy');
  cbs.adFinished(); cbs.adFinished();
  assert.strictEqual(P.busy, false);
  same(duck, [true, false]);
  same(seen, [true, false, true, false]);
});

test('duplicate and contradictory callbacks settle once', async () => {
  const cg = crazySdk({ onAd: (k, cb) => setTimeout(() => { cb.adStarted(); cb.adStarted(); cb.adFinished(); cb.adFinished(); cb.adError({ code: 'other' }); }, 10) });
  const { P, duck } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  same(await P.rewarded(), { ok: true, code: '' });
  await tick(20);
  same(duck, [true, false]);
  assert.strictEqual(P.busy, false);
});

test('concurrent requests are refused while one is active', async () => {
  const cg = crazySdk({ onAd: (k, cb) => setTimeout(() => { cb.adStarted(); setTimeout(cb.adFinished, 30); }, 10) });
  const { P } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  const a = P.rewarded(), b = P.rewarded(), c = P.interstitial();
  same(await b, { ok: false, code: 'busy' });
  same(await c, { ok: false, code: 'busy' });
  assert.strictEqual((await a).ok, true);
  assert.strictEqual(cg.log.filter((x) => x.startsWith('ad:')).length, 1);
});

test('requestAd throwing settles as an error', async () => {
  const cg = crazySdk({ onAd: () => { throw new Error('boom'); } });
  const { P } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  same(await P.rewarded(), { ok: false, code: 'other' });
  assert.strictEqual(P.busy, false);
});

test('a blocked, hanging or foreign-domain SDK leaves the game playable with no rewards', async () => {
  for (const o of [{ blockSdk: true }, { hangLoad: true, blockSdk: true }, { crazy: crazySdk({ initHang: true }) }, { crazy: crazySdk({ env: 'disabled' }) }]) {
    const { P } = load(Object.assign({ config: { platform: 'crazygames', ads: true } }, o));
    await P.init('pastself.v1');
    assert.strictEqual(P.ready, false);
    assert.strictEqual(P.canRewarded, false);
    same(await P.rewarded(), { ok: false, code: 'unavailable' });
    P.gameplayStart(); P.gameplayStop(); P.happy(); P.loadingDone();
    assert.strictEqual(P.store.kind, 'local');
    assert.strictEqual(await P.shareLink('w', 'abc'), '');
  }
});

test('adblock detected at init hides rewarded ads and flags the notice on CrazyGames', async () => {
  const cg = crazySdk({ adblock: true });
  const { P } = load({ crazy: cg, config: { platform: 'crazygames', ads: true } });
  await P.init();
  assert.strictEqual(P.canRewarded, false);
  assert.strictEqual(P.rewardedBlocked, true);
});

test('CrazyGames muteAudio wins over the game and follows the settings listener', async () => {
  const cg = crazySdk({ muteAudio: true });
  const { P, forced } = load({ crazy: cg, config: { platform: 'crazygames', ads: false } });
  await P.init();
  assert.strictEqual(P.forcedMute, true);
  cg.SDK.settingsFn({ muteAudio: false });
  assert.strictEqual(P.forcedMute, false);
  same(forced, [false]);
});

test('CrazyGames Data module stores progress and migrates a local save only for guests', async () => {
  const KEY = 'pastself.v1';
  const local = { [KEY]: JSON.stringify({ games: 7, coins: 90 }) };
  let cg = crazySdk();
  let env = load({ crazy: cg, local, config: { platform: 'crazygames' } });
  await env.P.init(KEY);
  assert.strictEqual(env.P.store.kind, 'crazygames');
  assert.strictEqual(JSON.parse(cg.data.get(KEY)).games, 7, 'guest with empty cloud save gets the local save');
  env.P.store.set(KEY, '{"games":8}');
  assert.strictEqual(cg.data.get(KEY), '{"games":8}');
  assert.strictEqual(env.local.get(KEY), local[KEY], 'data module writes do not touch the legacy local key');

  cg = crazySdk({ user: 'Signed_In', cloud: { [KEY]: JSON.stringify({ games: 2 }) } });
  env = load({ crazy: cg, local, config: { platform: 'crazygames' } });
  await env.P.init(KEY);
  assert.strictEqual(JSON.parse(cg.data.get(KEY)).games, 2, 'a signed-in account is never overwritten from this device');
  assert.strictEqual(env.P.username, 'Signed_In');

  cg = crazySdk({ cloud: { [KEY]: JSON.stringify({ games: 40 }) } });
  env = load({ crazy: cg, local, config: { platform: 'crazygames' } });
  await env.P.init(KEY);
  assert.strictEqual(JSON.parse(cg.data.get(KEY)).games, 40, 'a guest save with more progress is kept');

  cg = crazySdk({ dataBroken: true });
  env = load({ crazy: cg, local: {}, config: { platform: 'crazygames' } });
  await env.P.init(KEY);
  env.P.store.set(KEY, '{"games":1}');
  assert.strictEqual(env.local.get(KEY), '{"games":1}', 'falls back to local storage when the data module is off');
  assert.strictEqual(env.P.store.get(KEY), '{"games":1}');
});

test('CrazyGames invite links carry replays, long ones are refused', async () => {
  const cg = crazySdk({ invite: { w: 'CODE' } });
  const { P } = load({ crazy: cg, config: { platform: 'crazygames', shareLinkMax: 10 } });
  await P.init();
  assert.strictEqual(P.linkParam('w'), 'CODE');
  assert.strictEqual(P.linkParam('h'), null);
  assert(/^https:\/\/www\.crazygames\.com\//.test(await P.shareLink('w', 'short')));
  assert.strictEqual(await P.shareLink('w', 'x'.repeat(11)), '');
});

test('Poki: lifecycle, rewarded success and refusal, commercial breaks', async () => {
  let pk = pokiSdk({ showAd: true });
  let env = load({ poki: pk, config: { platform: 'poki', ads: true } });
  await env.P.init();
  env.P.loadingDone();
  env.P.gameplayStart(); env.P.gameplayStart(); env.P.gameplayStop('focus'); env.P.gameplayStop();
  same(pk.log, ['init', 'loaded', 'start', 'stop'], 'focus pauses count as a stop on Poki');
  same(await env.P.interstitial(), { ok: true, code: '' });
  same(await env.P.rewarded(), { ok: true, code: '' });
  same(env.duck, [true, false, true, false]);
  pk = pokiSdk({ reward: false });
  env = load({ poki: pk, config: { platform: 'poki', ads: true } });
  await env.P.init();
  same(await env.P.rewarded(), { ok: false, code: 'declined' });
  assert.strictEqual(env.P.linkParam('w'), null);
});

test('Poki: init rejected by an ad blocker keeps the game running ad-free', async () => {
  const pk = pokiSdk({ initReject: true });
  const { P } = load({ poki: pk, config: { platform: 'poki', ads: true } });
  await P.init();
  assert.strictEqual(P.ready, false);
  assert.strictEqual(P.canInterstitial, false);
  P.gameplayStart();
  same(pk.log, ['init']);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok  ' + name); }
    catch (e) { console.error('FAIL ' + name); console.error(e); process.exit(1); }
  }
  console.log(`PLATFORM TESTS PASSED (${tests.length})`);
})();
