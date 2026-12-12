(function () {
  'use strict';
  const cfg = window.PS_CONFIG || {};
  const SDK_URLS = {
    crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
    poki: 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js',
  };
  let provider = 'none', ready = false;
  const onPause = () => window.PS.Sfx && window.PS.Sfx.duck(true);
  const onResume = () => window.PS.Sfx && window.PS.Sfx.duck(false);

  function detect() {
    if (cfg.adProvider && cfg.adProvider !== 'auto') return cfg.adProvider;
    let ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
    const on = (re) => re.test(location.hostname) || re.test(ref);
    if (on(/(^|\.)crazygames\.[a-z.]+$/i)) return 'crazygames';
    if (on(/(^|\.)(poki\.[a-z.]+|poki-gdn\.com)$/i)) return 'poki';
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) && /[?&]ads=mock/.test(location.search)) return 'mock';
    return 'none';
  }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

  function mockAd(label, secs) {
    return new Promise((resolve) => {
      onPause();
      const el = document.createElement('div');
      el.className = 'mock-ad';
      let n = secs;
      el.innerHTML = `<div><b>MOCK ${label} AD</b><span>${n}</span><button>skip (no reward)</button></div>`;
      document.body.appendChild(el);
      const span = el.querySelector('span');
      const done = (ok) => { clearInterval(iv); el.remove(); onResume(); resolve(ok); };
      const iv = setInterval(() => { n--; span.textContent = n; if (n <= 0) done(true); }, 1000);
      el.querySelector('button').onclick = () => done(false);
    });
  }

  const Ads = {
    get provider() { return provider; },
    get hasAds() { return provider !== 'none'; },

    async init() {
      provider = detect();
      try {
        if (provider === 'crazygames') {
          await loadScript(SDK_URLS.crazygames);
          await withTimeout(window.CrazyGames.SDK.init(), 4000);
        } else if (provider === 'poki') {
          await loadScript(SDK_URLS.poki);
          await withTimeout(window.PokiSDK.init(), 4000);
        }
        ready = true;
      } catch (e) {
        console.warn('[ads] init failed, running ad-free', e);
        provider = 'none';
      }
    },
    loadingDone() {
      try {
        if (provider === 'crazygames') window.CrazyGames.SDK.game.loadingStop && window.CrazyGames.SDK.game.loadingStop();
        if (provider === 'poki') window.PokiSDK.gameLoadingFinished();
      } catch (e) {}
    },
    gameplayStart() {
      try {
        if (provider === 'crazygames') window.CrazyGames.SDK.game.gameplayStart();
        if (provider === 'poki') window.PokiSDK.gameplayStart();
      } catch (e) {}
    },
    gameplayStop() {
      try {
        if (provider === 'crazygames') window.CrazyGames.SDK.game.gameplayStop();
        if (provider === 'poki') window.PokiSDK.gameplayStop();
      } catch (e) {}
    },
    happy() {
      try { if (provider === 'crazygames') window.CrazyGames.SDK.game.happytime(); } catch (e) {}
    },

    interstitial() {
      if (!ready) return Promise.resolve();
      try {
        if (provider === 'mock') return mockAd('INTERSTITIAL', 2).then(() => {});
        if (provider === 'poki') return window.PokiSDK.commercialBreak(onPause).then(onResume, onResume);
        if (provider === 'crazygames') {
          return new Promise((res) => {
            window.CrazyGames.SDK.ad.requestAd('midgame', {
              adStarted: onPause,
              adFinished: () => { onResume(); res(); },
              adError: () => { onResume(); res(); },
            });
          });
        }
      } catch (e) { onResume(); }
      return Promise.resolve();
    },

    rewarded() {
      if (!ready || provider === 'none') return Promise.resolve(true);
      try {
        if (provider === 'mock') return mockAd('REWARDED', 3);
        if (provider === 'poki') {
          return window.PokiSDK.rewardedBreak(onPause).then((ok) => { onResume(); return !!ok; }, () => { onResume(); return false; });
        }
        if (provider === 'crazygames') {
          return new Promise((res) => {
            window.CrazyGames.SDK.ad.requestAd('rewarded', {
              adStarted: onPause,
              adFinished: () => { onResume(); res(true); },
              adError: () => { onResume(); res(false); },
            });
          });
        }
      } catch (e) { onResume(); }
      return Promise.resolve(false);
    },
  };
  window.PS = Object.assign(window.PS || {}, { Ads });
})();
