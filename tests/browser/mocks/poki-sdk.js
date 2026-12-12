(function () {
  const o = window.__poki || {};
  const log = window.__pokiLog = [];
  window.PokiSDK = {
    init() { log.push('init'); return o.initReject ? Promise.reject(new Error('adblock')) : new Promise((r) => setTimeout(r, 30)); },
    gameLoadingFinished() { log.push('loaded'); },
    gameplayStart() { log.push('start'); }, gameplayStop() { log.push('stop'); },
    commercialBreak(onStart) { log.push('commercial'); return new Promise((r) => setTimeout(() => { if (o.showAds) { onStart && onStart(); setTimeout(r, 500); } else r(); }, 80)); },
    rewardedBreak(onStart) { log.push('rewarded'); return new Promise((r) => setTimeout(() => { if (o.reward === false) { r(false); return; } onStart && onStart(); setTimeout(() => r(true), 500); }, 80)); },
    getURLParam(k) { return (o.params || {})[k] || ''; },
    shareableURL(p) { log.push('share'); return Promise.resolve('https://poki.com/en/g/past-self?' + Object.keys(p).map((k) => 'gd' + k + '=' + p[k]).join('&')); },
    openExternalLink() { log.push('external'); }, setDebug() {},
  };
})();
