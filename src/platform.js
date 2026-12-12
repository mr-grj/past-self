(function () {
  'use strict';
  const cfg = window.PS_CONFIG || {};
  const DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const devArg = (name) => (DEV ? (location.search.match(new RegExp('[?&]' + name + '=([\\w-]+)')) || [])[1] : undefined);
  const SDK_URL = {
    crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
    poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
  };
  const PLATFORMS = ['web', 'crazygames', 'poki'];
  const name = PLATFORMS.includes(cfg.platform) ? cfg.platform : 'web';
  const mock = devArg('ads') === 'mock';
  const provider = mock ? 'mock' : name === 'web' ? null : name;
  const monetized = mock || (provider !== null && cfg.ads === true);
  const T = Object.assign({ load: 8000, init: 8000, start: 10000, cap: 150000 }, cfg.adTimeouts);
  const LINK_MAX = cfg.shareLinkMax || 4000;

  let sdk = null, state = provider ? 'idle' : 'off', adblock = false, adsOff = false, playing = false;
  let active = null, zombies = 0, username = '', forcedMute = false;
  const listeners = new Set();

  const sfx = () => window.PS.Sfx;
  function withTimeout(p, ms, what) {
    let t;
    return Promise.race([Promise.resolve(p).finally(() => clearTimeout(t)), new Promise((_, rej) => { t = setTimeout(() => rej(new Error(what + ' timed out')), ms); })]);
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = res; s.onerror = () => rej(new Error('failed to load ' + src));
      document.head.appendChild(s);
    });
  }
  const safe = (fn) => { try { return fn(); } catch (e) { return undefined; } };

  function veil(on) {
    let el = document.getElementById('ad-veil');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ad-veil'; el.className = 'ad-veil';
      el.setAttribute('aria-hidden', 'true');
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); });
      document.body.appendChild(el);
    }
    el.classList.toggle('on', on);
  }
  function syncBlock() {
    const busy = !!active || zombies > 0;
    veil(busy);
    listeners.forEach((fn) => safe(() => fn(busy)));
  }
  function duck(on) { const s = sfx(); if (s) s.duck(on); }

  function localStore() {
    return {
      kind: 'local',
      get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    };
  }
  function cgStore(data, fallback) {
    let broken = false;
    return {
      kind: 'crazygames',
      get(k) {
        if (broken) return fallback.get(k);
        try { return data.getItem(k); } catch (e) { broken = true; return fallback.get(k); }
      },
      set(k, v) {
        if (!broken) {
          try { data.setItem(k, v); return; } catch (e) { console.warn('[platform] data module write failed, using local save', e); broken = true; }
        }
        fallback.set(k, v);
      },
    };
  }
  const gamesIn = (raw) => { try { const d = JSON.parse(raw); return d && Number.isFinite(d.games) ? d.games : 0; } catch (e) { return -1; } };

  async function initCrazy() {
    await withTimeout(loadScript(SDK_URL.crazygames), T.load, 'sdk load');
    const S = window.CrazyGames && window.CrazyGames.SDK;
    if (!S) throw new Error('sdk missing');
    await withTimeout(S.init(), T.init, 'sdk init');
    if (S.environment !== 'crazygames' && S.environment !== 'local') throw new Error('sdk environment ' + S.environment);
    sdk = S;
    const settings = safe(() => S.game.settings) || {};
    forcedMute = !!settings.muteAudio;
    safe(() => S.game.addSettingsChangeListener((s) => { forcedMute = !!(s && s.muteAudio); const x = sfx(); if (x) x.setForced(forcedMute); }));
    if (safe(() => S.user.isUserAccountAvailable)) {
      const u = await withTimeout(S.user.getUser(), 3000, 'getUser').catch(() => null);
      username = (u && typeof u.username === 'string') ? u.username : '';
    }
    if (monetized) adblock = await withTimeout(S.ad.hasAdblock(), 3000, 'hasAdblock').then((b) => b === true, () => false);
    if (safe(() => typeof S.data.getItem === 'function')) Platform.store = cgStore(S.data, localStore());
  }
  async function initPoki() {
    await withTimeout(loadScript(SDK_URL.poki), T.load, 'sdk load');
    const S = window.PokiSDK;
    if (!S) throw new Error('sdk missing');
    await withTimeout(S.init(), T.init, 'sdk init');
    sdk = S;
  }

  function migrateSave(key) {
    const st = Platform.store;
    if (st.kind !== 'crazygames' || username) return;
    const local = localStore().get(key);
    if (!local) return;
    const cloud = st.get(key);
    if (gamesIn(local) > (cloud ? gamesIn(cloud) : -1)) st.set(key, local);
  }

  function callAd(kind, h) {
    if (provider === 'mock') return window.PS.Dev.ad(kind, h);
    if (provider === 'crazygames') {
      sdk.ad.requestAd(kind === 'rewarded' ? 'rewarded' : 'midgame', {
        adStarted: h.started,
        adFinished: () => h.done(true),
        adError: (err) => h.done(false, (err && err.code) || 'other'),
      });
      return;
    }
    if (provider === 'poki') {
      const p = kind === 'rewarded' ? sdk.rewardedBreak(h.started) : sdk.commercialBreak(h.started);
      Promise.resolve(p).then((ok) => h.done(kind === 'rewarded' ? ok === true : true, kind === 'rewarded' && ok !== true ? 'declined' : ''), () => h.done(false, 'other'));
    }
  }

  function request(kind) {
    const can = kind === 'rewarded' ? Platform.canRewarded : Platform.canInterstitial;
    if (active || zombies || !can) return Promise.resolve({ ok: false, code: active || zombies ? 'busy' : 'unavailable' });
    return new Promise((resolve) => {
      const req = { kind, started: false, settled: false, late: false, closed: false };
      active = req;
      syncBlock();
      let timer = setTimeout(() => settle(false, 'timeout'), T.start);
      function settle(ok, code) {
        if (req.settled) return;
        req.settled = true;
        clearTimeout(timer);
        if (req.started) duck(false);
        if (active === req) active = null;
        syncBlock();
        if (code === 'adblock') adblock = true;
        if (code === 'adsDisabled') adsOff = true;
        resolve({ ok: ok && (kind !== 'rewarded' || req.started || provider === 'poki'), code: code || '' });
      }
      const started = () => {
        if (req.closed) return;
        if (req.settled) {
          if (req.late) return;
          req.late = true; zombies++; duck(true); syncBlock();
          timer = setTimeout(endLate, T.cap);
          return;
        }
        if (req.started) return;
        req.started = true;
        duck(true);
        clearTimeout(timer);
        timer = setTimeout(() => settle(false, 'lost'), T.cap);
      };
      function endLate() {
        if (!req.late || req.closed) return;
        req.closed = true; clearTimeout(timer); zombies--; duck(false); syncBlock();
      }
      const done = (ok, code) => {
        if (req.late) { endLate(); return; }
        if (req.closed) return;
        if (req.settled) { req.closed = true; return; }
        req.closed = true;
        settle(ok, ok ? '' : code || 'other');
      };
      try { callAd(kind, { started, done }); } catch (e) { console.warn('[platform] ad request failed', e); settle(false, 'other'); }
    });
  }

  const Platform = {
    name, provider, monetized, dev: DEV,
    store: localStore(),
    get ready() { return state === 'ready'; },
    get adblock() { return adblock; },
    get username() { return username; },
    get busy() { return !!active || zombies > 0; },
    get canInterstitial() { return monetized && state === 'ready' && !adblock && !adsOff; },
    get canRewarded() { return monetized && state === 'ready' && !adblock && !adsOff; },
    get rewardedBlocked() { return monetized && name === 'crazygames' && state === 'ready' && adblock; },
    get forcedMute() { return forcedMute; },
    get allowsExternalLinks() { return name === 'web'; },
    get usesServiceWorker() { return name === 'web' && !mock; },
    onBusy(fn) { listeners.add(fn); },

    async init(saveKey) {
      if (DEV && /[?&](mocklb|ads)=/.test(location.search)) await loadScript('src/dev.js').catch((e) => console.warn(e));
      if (!provider) return;
      if (provider === 'mock') { state = window.PS.Dev ? 'ready' : 'failed'; return; }
      state = 'loading';
      try {
        if (provider === 'crazygames') await initCrazy(); else await initPoki();
        state = 'ready';
        if (saveKey) migrateSave(saveKey);
      } catch (e) {
        console.warn('[platform] SDK unavailable, running without it', e && e.message);
        state = 'failed'; sdk = null;
      }
    },
    loadingDone() {
      if (state !== 'ready') return;
      if (provider === 'poki') safe(() => sdk.gameLoadingFinished());
    },
    gameplayStart() {
      if (playing || this.busy) return;
      playing = true;
      if (state !== 'ready') return;
      if (provider === 'crazygames') safe(() => sdk.game.gameplayStart());
      if (provider === 'poki') safe(() => sdk.gameplayStart());
    },
    gameplayStop(reason) {
      if (!playing || this.busy) return;
      if (reason === 'focus' && provider === 'crazygames') return;
      playing = false;
      if (state !== 'ready') return;
      if (provider === 'crazygames') safe(() => sdk.game.gameplayStop());
      if (provider === 'poki') safe(() => sdk.gameplayStop());
    },
    happy() {
      if (state === 'ready' && provider === 'crazygames') safe(() => sdk.game.happytime());
    },
    interstitial() { return request('interstitial'); },
    rewarded() { return request('rewarded'); },

    linkParam(key) {
      if (state === 'ready' && provider === 'crazygames') return safe(() => sdk.game.getInviteParam(key)) || null;
      if (state === 'ready' && provider === 'poki') return safe(() => sdk.getURLParam(key)) || null;
      return null;
    },
    get canShareLinks() { return name === 'web' || (state === 'ready' && (provider === 'crazygames' || provider === 'poki')); },
    async shareLink(key, value) {
      if (name === 'web') return (cfg.shareUrl || location.origin + location.pathname) + '#' + key + '=' + value;
      if (state !== 'ready' || value.length > LINK_MAX) return '';
      const params = { [key]: value };
      try {
        if (provider === 'crazygames') return String(await withTimeout(Promise.resolve(sdk.game.inviteLink(params)), 3000, 'inviteLink') || '');
        if (provider === 'poki') return String(await withTimeout(sdk.shareableURL(params), 3000, 'shareableURL') || '');
      } catch (e) { console.warn('[platform] share link unavailable', e && e.message); }
      return '';
    },
  };

  window.PS = Object.assign(window.PS || {}, { Platform });
})();
