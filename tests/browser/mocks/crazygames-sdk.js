(function () {
  const o = window.__cg || {};
  const log = window.__cgLog = [];
  const key = '__cgdata_' + (o.user || 'guest');
  let m = {};
  try { m = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) {}
  if (o.user && o.copyGuest && !Object.keys(m).length) {
    try { m = JSON.parse(localStorage.getItem('__cgdata_guest') || '{}'); localStorage.setItem(key, JSON.stringify(m)); } catch (e) {}
  }
  const off = () => { if (o.dataBroken) { const e = new Error('Data module disabled'); e.code = 'dataModuleDisabled'; throw e; } };
  const persist = () => { try { localStorage.setItem(key, JSON.stringify(m)); } catch (e) {} };
  let calls = 0;
  function play(kind, cb) {
    const seq = o.adSeq || [];
    const mode = seq.length ? seq[Math.min(calls, seq.length - 1)] : (o.adMode || 'ok');
    calls++;
    log.push('ad:' + kind + ':' + mode);
    const T = (f, ms) => setTimeout(f, ms);
    if (mode === 'ok') T(() => { cb.adStarted(); T(cb.adFinished, o.adMs || 600); }, 120);
    else if (mode === 'hang') {}
    else if (mode === 'late') T(() => { cb.adStarted(); window.__cgLateStarted = true; T(cb.adFinished, 1500); }, o.lateMs || 12000);
    else if (mode === 'dup') T(() => { cb.adStarted(); cb.adStarted(); T(() => { cb.adFinished(); cb.adFinished(); cb.adError({ code: 'other' }); }, 300); }, 120);
    else if (mode === 'nostart') T(cb.adFinished, 200);
    else T(() => cb.adError({ code: mode, message: mode }), 150);
  }
  window.CrazyGames = { SDK: {
    environment: 'uninitialized',
    init() { log.push('init'); const S = this; return new Promise((r) => setTimeout(() => { S.environment = o.env || 'crazygames'; r(); }, o.initMs || 40)); },
    game: {
      settings: { muteAudio: !!o.muteAudio, disableChat: false },
      addSettingsChangeListener(fn) { window.__cgSettings = fn; },
      removeSettingsChangeListener() {},
      gameplayStart() { log.push('start'); }, gameplayStop() { log.push('stop'); },
      happytime() { log.push('happy'); }, loadingStart() {}, loadingStop() {},
      getInviteParam(k) { return (o.invite || {})[k] || null; },
      inviteLink(p) { log.push('invite:' + Object.keys(p).join(',')); return 'https://www.crazygames.com/game/past-self?' + Object.keys(p).map((k) => k + '=' + p[k]).join('&'); },
    },
    user: {
      isUserAccountAvailable: true,
      getUser() { log.push('getUser'); return Promise.resolve(o.user ? { username: o.user, profilePictureUrl: '' } : null); },
      addAuthListener() {}, showAuthPrompt() { return Promise.reject({ code: 'userCancelled' }); },
    },
    ad: { hasAdblock() { return Promise.resolve(!!o.adblock); }, requestAd: play },
    data: {
      getItem(k) { off(); return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem(k, v) { off(); m[k] = String(v); persist(); log.push('data:set'); },
      removeItem(k) { delete m[k]; persist(); }, clear() { m = {}; persist(); },
    },
  } };
})();
