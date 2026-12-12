/* PAST SELF — game flow, input, UI. */
(function () {
  'use strict';
  const PS = window.PS;
  const { Sim, C, dailySeed, dailyNumber, Save, SKINS, Sfx, Ads, Render, GHOST, GEM_COL } = PS;
  const cfg = window.PS_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const vibrate = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  const DEATH_LINES = [
    'YOUR PAST CAUGHT UP', 'HAUNTED BY YOURSELF', 'PAST YOU 1 · YOU 0', 'YOU WERE IN YOUR OWN WAY',
    'SHOULD\'VE SEEN THAT COMING', 'DÉJÀ VU, BUT FATAL', 'HISTORY REPEATED ITSELF',
  ];

  const G = {
    state: 'boot', // menu | shop | ready | play | dying | continue | over | pause
    sim: null, demo: null, demoWait: 0, daily: false, slow: 0, acc: 0, last: 0,
    keys: { left: false, right: false }, pointers: new Map(),
    run: null, doubled: false, adBusy: false, maxGhosts: 0, contTimer: 0, overAt: 0,
    hud: {},
    bot: /[?&]bot=1/.test(location.search), // debug: autopilot plays real runs
  };

  // ---------------- screens ----------------
  const SCREENS = ['menu', 'over', 'shop', 'pause', 'continue'];
  function show(id) {
    if (id) $('hint').classList.add('hidden');
    SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== id));
    const inGame = !id || id === 'pause' || id === 'continue';
    $('hud').classList.toggle('hidden', !(G.sim && (inGame || id === 'over')));
  }
  function toast(html, ms) {
    const el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = html;
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), ms || 2600);
    setTimeout(() => el.remove(), (ms || 2600) + 500);
  }
  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }

  // ---------------- menu ----------------
  function renderMenu() {
    const d = Save.data;
    $('coins').textContent = d.coins.toLocaleString();
    $('menu-best').textContent = d.best.toLocaleString();
    $('daily-label').textContent = `DAILY #${dailyNumber()}`;
    $('daily-best').textContent = d.daily.best ? `today's best ${d.daily.best}` : 'same run for everyone today';
    $('btn-mute').textContent = d.muted ? '🔇' : '🔊';
    $('btn-tip').classList.toggle('hidden', !cfg.tipUrl);
    const ul = $('missions-list'); ul.innerHTML = '';
    for (const m of d.missions) {
      const li = document.createElement('li');
      const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
      li.innerHTML = `<span class="m-text">${Save.missionText(m)}</span><span class="m-reward">+${m.reward}🪙</span><div class="bar"><i style="width:${pct}%"></i></div>`;
      ul.appendChild(li);
    }
  }
  function goMenu() {
    G.state = 'menu'; G.sim = null;
    Ads.gameplayStop();
    renderMenu(); show('menu');
  }

  // ---------------- shop ----------------
  function renderShop() {
    const d = Save.data;
    $('shop-coins').textContent = d.coins.toLocaleString();
    const grid = $('shop-grid'); grid.innerHTML = '';
    for (const s of SKINS) {
      const owned = d.skins.includes(s.id), eq = d.skin === s.id;
      const card = document.createElement('button');
      card.className = 'skin' + (eq ? ' eq' : '') + (!owned && d.coins < s.price ? ' poor' : '');
      const sw = s.color === 'rainbow' ? 'conic-gradient(#f55,#fd5,#5f8,#5cf,#a7f,#f55)' : s.color;
      card.innerHTML = `<i style="background:${sw};box-shadow:0 0 18px ${s.color === 'rainbow' ? '#fff' : s.color}"></i><b>${s.name}</b><small>${eq ? 'EQUIPPED' : owned ? 'EQUIP' : '🪙 ' + s.price.toLocaleString()}</small>`;
      card.onclick = () => {
        Sfx.click();
        if (owned) { d.skin = s.id; }
        else if (d.coins >= s.price) { d.coins -= s.price; d.skins.push(s.id); d.skin = s.id; Sfx.coin(); toast(`Unlocked <b>${s.name}</b>!`); }
        else { toast(`Need ${(s.price - d.coins).toLocaleString()} more 🪙`); return; }
        Save.save(); renderShop();
      };
      grid.appendChild(card);
    }
    const free = $('btn-free-coins');
    const left = 5 - (d.freeCoinsDay === PS.today() ? d.freeCoinsUsed || 0 : 0);
    free.classList.toggle('hidden', !Ads.hasAds || left <= 0);
    free.textContent = `📺 +60 🪙 (${left} left today)`;
  }

  // ---------------- run lifecycle ----------------
  function startRun(daily) {
    G.daily = !!daily;
    const seed = daily ? dailySeed() : (Math.random() * 2 ** 32) >>> 0;
    G.sim = new Sim(seed);
    G.acc = 0; G.maxGhosts = 0; G.doubled = false;
    G.keys.left = G.keys.right = false; G.pointers.clear();
    Render.particles = []; Render.floaters = []; Render.rings = [];
    $('hud-mode').textContent = daily ? `DAILY #${dailyNumber()}` : '';
    toReady();
    if (G.bot) {
      beginPlay();
      const ff = +(location.search.match(/[?&]ff=(\d+)/) || [])[1] || 0; // debug fast-forward
      for (let i = 0; i < ff * C.HZ && G.sim.alive; i++) { G.sim.update(G.sim.botTurn()); handleEvents(G.sim, true); }
      if (!G.sim.alive) {
        onDeath();
        const go = (location.search.match(/[?&]go=(\w+)/) || [])[1]; // debug: jump to end screens
        if (go === 'continue') afterDeath(); else if (go === 'over') finishRun();
      }
    }
  }
  function toReady() {
    G.state = 'ready'; show(null);
    $('hint').classList.remove('hidden');
    $('hint').classList.toggle('first', !Save.data.tutorialDone);
  }
  function beginPlay() {
    G.state = 'play'; G.acc = 0;
    $('hint').classList.add('hidden');
    if (!Save.data.tutorialDone) { Save.data.tutorialDone = true; Save.save(); }
    Ads.gameplayStart();
  }
  function onDeath() {
    G.state = 'dying'; G.slow = 1.0;
    Ads.gameplayStop();
  }
  function afterDeath() {
    const s = G.sim;
    if (!s.revived && s.gems >= 3) {
      G.state = 'continue'; G.contTimer = 5;
      $('cont-score').textContent = s.score.toLocaleString();
      $('cont-best').textContent = s.score > Save.data.best ? 'you\'re on a NEW BEST run!' : `${(Save.data.best - s.score + 1).toLocaleString()} away from your best`;
      show('continue');
    } else finishRun();
  }
  async function revive() {
    if (G.adBusy) return;
    G.adBusy = true;
    const ok = await Ads.rewarded();
    G.adBusy = false;
    if (G.state !== 'continue') return;
    if (ok && G.sim.revive()) { handleEvents(G.sim, false); toReady(); }
    else finishRun();
  }
  function finishRun() {
    const s = G.sim;
    G.run = {
      score: s.score, gems: s.gems, grazes: s.grazes, time: Math.round(s.time), exactTime: s.time,
      bestChain: s.bestChain, ghosts: G.maxGhosts, rewinds: s.rewinds,
    };
    const res = Save.applyRun(G.run, G.daily);
    Save.data.deathsSinceAd++; Save.save();
    G.state = 'over'; G.overAt = performance.now();
    $('over-title').textContent = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
    $('over-mode').textContent = G.daily ? `DAILY #${dailyNumber()}` : '';
    $('over-score').textContent = '0';
    countUp($('over-score'), s.score, 700);
    $('over-newbest').classList.toggle('hidden', !(res.newBest || res.dailyBest));
    $('over-newbest').textContent = res.newBest ? 'NEW BEST!' : 'DAILY BEST!';
    $('over-best').textContent = Save.data.best.toLocaleString();
    $('st-gems').textContent = s.gems; $('st-graze').textContent = s.grazes;
    $('st-time').textContent = s.time.toFixed(1) + 's'; $('st-chain').textContent = '×' + (s.bestChain + 1);
    $('st-ghosts').textContent = G.maxGhosts;
    $('over-coins').textContent = '+' + res.coins;
    G.runCoins = res.coins;
    $('btn-double').classList.toggle('hidden', res.coins <= 0);
    $('btn-double').disabled = false;
    $('btn-double').textContent = `${Ads.hasAds ? '📺 ' : ''}DOUBLE COINS`;
    const ml = $('over-missions'); ml.innerHTML = '';
    res.completed.forEach((m, i) => {
      const li = document.createElement('li');
      li.innerHTML = `✅ ${m.text} <b>+${m.reward}🪙</b>`;
      li.style.animationDelay = 0.5 + i * 0.25 + 's';
      ml.appendChild(li);
      setTimeout(() => Sfx.coin(), 500 + i * 250);
    });
    if (res.newBest) { setTimeout(() => Sfx.best(), 300); Ads.happy(); }
    $('over').classList.add('locked');
    setTimeout(() => $('over').classList.remove('locked'), 550);
    show('over');
  }
  async function playAgain() {
    if (G.adBusy) return;
    const d = Save.data, now = Date.now();
    if (Ads.hasAds && d.deathsSinceAd >= (cfg.interstitialEvery || 3) && now - d.lastAdAt > (cfg.interstitialMinGapSec || 90) * 1000) {
      G.adBusy = true;
      await Ads.interstitial();
      G.adBusy = false;
      d.deathsSinceAd = 0; d.lastAdAt = Date.now(); Save.save();
    }
    startRun(G.daily);
  }
  async function doubleCoins() {
    if (G.adBusy || G.doubled) return;
    G.adBusy = true;
    const ok = await Ads.rewarded();
    G.adBusy = false;
    if (!ok) return;
    G.doubled = true;
    Save.data.coins += G.runCoins; Save.save();
    $('over-coins').textContent = '+' + G.runCoins * 2;
    bump($('over-coins'));
    $('btn-double').disabled = true;
    Sfx.coin();
  }
  function pause() {
    if (G.state !== 'play' && G.state !== 'ready') return;
    G.pausedFrom = G.state; G.state = 'pause';
    Ads.gameplayStop();
    show('pause');
  }
  function resume() {
    if (G.state !== 'pause') return;
    show(null); toReady();
  }

  async function share() {
    const r = G.run; if (!r) return;
    const url = cfg.shareUrl || location.origin + location.pathname;
    const head = G.daily ? `PAST SELF · Daily #${dailyNumber()}` : 'PAST SELF';
    const text = `${head}\n🏆 ${r.score} pts · 💎 ${r.gems} · ⚡×${r.bestChain + 1} · ⏱ ${r.exactTime.toFixed(1)}s\nOutran ${r.ghosts} of my past selves ${'👻'.repeat(Math.min(r.ghosts, 12))}\nCan you outrun yours? ${url}`;
    if (navigator.share) {
      try { await navigator.share({ text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast('Copied — paste it anywhere!'); }
    catch (e) { window.prompt('Copy your result:', text); }
  }

  function countUp(el, to, ms) {
    const t0 = performance.now();
    const step = (now) => {
      const f = Math.min(1, (now - t0) / ms);
      el.textContent = Math.round(to * (1 - Math.pow(1 - f, 3))).toLocaleString();
      if (f < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ---------------- events -> juice ----------------
  function handleEvents(sim, silent) {
    const sfx = silent ? null : Sfx;
    const skin = Save.skin();
    for (const e of sim.drainEvents()) {
      switch (e.type) {
        case 'gem': {
          const col = GEM_COL[e.gemType];
          Render.burst(e.x, e.y, col, 22, 260, 0.6, 5);
          Render.ring(e.x, e.y, col, 10, 60, 0.4, 3);
          Render.float(e.x, e.y - 24, '+' + e.pts, col, 20 + Math.min(e.mult, 10) * 2);
          if (e.chain >= 2 && e.fast) Render.float(e.x, e.y - 52, `×${e.mult} CHAIN`, '#fff', 16, 0.8);
          if (!e.fast && sim.gems > 1) Render.float(e.x, e.y + 24, 'chain lost', '#9a92c8', 13, 0.7);
          Render.kick(5);
          if (sfx) { sfx.gem(e.chain); vibrate(8); }
          if (!silent && e.chain === 5) Ads.happy();
          break;
        }
        case 'ghost':
          G.maxGhosts = Math.max(G.maxGhosts, e.count);
          Render.ring(e.x, e.y, GHOST, 6, 90, 0.7, 4);
          Render.burst(e.x, e.y, GHOST, 14, 160, 0.6, 4);
          if (!silent) Render.float(e.x, e.y - 40, e.cause === 'expire' ? 'TOO SLOW!' : `PAST SELF #${e.count}`, GHOST, 15, 1.1);
          if (sfx) e.cause === 'expire' ? sfx.expire() : sfx.ghost();
          break;
        case 'expire':
          Render.burst(e.x, e.y, '#ffe45c', 10, 120, 0.5, 3);
          break;
        case 'graze':
          Render.float(e.x, e.y - 26, `CLOSE! +${e.pts}`, '#ffffff', 16, 0.8);
          Render.burst(e.x, e.y, '#ffffff', 8, 180, 0.35, 3);
          Render.kick(3);
          if (sfx) { sfx.graze(); vibrate(5); }
          break;
        case 'rewind':
          Render.burst(e.x, e.y, '#c77dff', 30, 300, 0.8, 5);
          Render.ring(e.x, e.y, '#c77dff', 5, 70, 0.5, 4);
          Render.float(e.x, e.y - 30, 'ERASED', '#c77dff', 18, 1);
          if (sfx) sfx.rewind();
          break;
        case 'phase':
          Render.flashScreen('#5cffb0', 0.15);
          Render.float(e.x, e.y - 30, 'PHASE', '#5cffb0', 18, 1);
          if (sfx) sfx.phase();
          break;
        case 'bounce':
          Render.burst(e.x, e.y, Render.skinColor(skin, 0), 5, 120, 0.3, 3);
          if (sfx) sfx.bounce();
          break;
        case 'death':
          Render.burst(e.x, e.y, Render.skinColor(skin, 0), 50, 420, 1.1, 6);
          Render.burst(e.x, e.y, GHOST, 30, 300, 0.9, 5);
          Render.ring(e.x, e.y, '#ffffff', 5, 140, 0.6, 5);
          if (!silent) { Render.kick(22); Render.flashScreen(GHOST, 0.35); }
          if (sfx) { sfx.death(); vibrate(70); }
          break;
        case 'revive':
          e.removed.forEach((p) => { Render.burst(p.x, p.y, '#c77dff', 16, 220, 0.7, 4); });
          Render.ring(e.x, e.y, '#5cffb0', 10, C.REVIVE_CLEAR, 0.7, 5);
          Render.flashScreen('#ffffff', 0.4);
          if (sfx) sfx.revive();
          break;
        case 'gemSpawn':
          Render.ring(e.x, e.y, GEM_COL[e.gemType], 40, 12, 0.35, 2);
          break;
      }
    }
  }

  // ---------------- input ----------------
  function turnInput() {
    let l = G.keys.left, r = G.keys.right;
    for (const side of G.pointers.values()) { if (side < 0) l = true; else r = true; }
    return (r ? 1 : 0) - (l ? 1 : 0);
  }
  function anyInput() { Sfx.init(); if (G.state === 'ready') beginPlay(); }

  function bindInput() {
    const KEYL = ['ArrowLeft', 'KeyA'], KEYR = ['ArrowRight', 'KeyD'];
    window.addEventListener('keydown', (e) => {
      if (KEYL.includes(e.code)) { G.keys.left = true; anyInput(); e.preventDefault(); }
      else if (KEYR.includes(e.code)) { G.keys.right = true; anyInput(); e.preventDefault(); }
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) return;
        Sfx.init();
        if (G.state === 'menu') startRun(false);
        else if (G.state === 'over' && performance.now() - G.overAt > 550) playAgain();
        else if (G.state === 'ready') beginPlay();
        else if (G.state === 'pause') resume();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (G.state === 'pause') resume(); else pause();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (KEYL.includes(e.code)) G.keys.left = false;
      if (KEYR.includes(e.code)) G.keys.right = false;
    });
    const cv = Render.canvas;
    const side = (e) => (e.clientX < window.innerWidth / 2 ? -1 : 1);
    cv.addEventListener('pointerdown', (e) => {
      if (G.state !== 'ready' && G.state !== 'play') return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      G.pointers.set(e.pointerId, side(e));
      anyInput();
    });
    cv.addEventListener('pointermove', (e) => { if (G.pointers.has(e.pointerId)) G.pointers.set(e.pointerId, side(e)); });
    const up = (e) => G.pointers.delete(e.pointerId);
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { G.keys.left = G.keys.right = false; G.pointers.clear(); pause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('resize', () => Render.resize());
  }

  function bindButtons() {
    const on = (id, fn) => $(id).addEventListener('click', (e) => { e.stopPropagation(); Sfx.init(); Sfx.click(); fn(e); });
    on('btn-play', () => startRun(false));
    on('btn-daily', () => startRun(true));
    on('btn-shop', () => { G.state = 'shop'; renderShop(); show('shop'); });
    on('btn-shop-back', goMenu);
    on('btn-mute', () => { Save.data.muted = !Save.data.muted; Sfx.setMuted(Save.data.muted); Save.save(); renderMenu(); });
    on('btn-tip', () => window.open(cfg.tipUrl, '_blank', 'noopener'));
    on('btn-again', () => { if (!$('over').classList.contains('locked')) playAgain(); });
    on('btn-over-menu', goMenu);
    on('btn-share', share);
    on('btn-double', doubleCoins);
    on('btn-revive', revive);
    on('btn-skip', () => { if (G.state === 'continue') finishRun(); });
    on('btn-pause', pause);
    on('btn-resume', resume);
    on('btn-pause-menu', goMenu);
    on('btn-free-coins', async () => {
      if (G.adBusy) return;
      G.adBusy = true; const ok = await Ads.rewarded(); G.adBusy = false;
      if (!ok) return;
      const d = Save.data;
      if (d.freeCoinsDay !== PS.today()) { d.freeCoinsDay = PS.today(); d.freeCoinsUsed = 0; }
      d.freeCoinsUsed++; d.coins += 60; Save.save(); Sfx.coin(); renderShop();
    });
    $('revive-label').textContent = Ads.hasAds ? '📺 REVIVE' : 'REVIVE';
  }

  // ---------------- HUD ----------------
  function setText(key, el, v) { if (G.hud[key] !== v) { G.hud[key] = v; el.textContent = v; return true; } return false; }
  function updateHud() {
    const s = G.sim; if (!s) return;
    if (setText('score', $('hud-score'), s.score.toLocaleString())) bump($('hud-score'));
    if (setText('mult', $('hud-mult'), '×' + s.mult)) bump($('hud-mult'));
    $('hud-mult').classList.toggle('hot', s.mult >= 4);
    setText('ghosts', $('hud-ghosts'), String(s.ghosts.length));
    setText('time', $('hud-time'), s.time.toFixed(1));
  }

  // ---------------- main loop ----------------
  function demoTick(dt) {
    if (!G.demo || (!G.demo.alive && (G.demoWait -= dt) <= 0)) {
      G.demo = new Sim((Math.random() * 2 ** 32) >>> 0);
      // fast-forward a little so the menu shows ghosts immediately
      for (let i = 0; i < 1200 && G.demo.alive; i++) G.demo.update(G.demo.botTurn());
      if (!G.demo.alive) G.demo = new Sim(1);
      G.demo.drainEvents();
    }
    if (!G.demo.alive) return;
    G.acc += dt;
    while (G.acc >= C.DT) {
      G.demo.update(G.demo.botTurn());
      G.acc -= C.DT;
      handleEvents(G.demo, true);
      if (!G.demo.alive) { G.demoWait = 1.2; break; }
    }
  }

  function frame(now) {
    const dt = Math.min(0.1, (now - (G.last || now)) / 1000);
    G.last = now;
    const st = G.state;
    if (st === 'play') {
      G.acc += dt;
      const turn = turnInput();
      while (G.acc >= C.DT) {
        G.sim.update(G.bot ? G.sim.botTurn() : turn);
        G.acc -= C.DT;
        handleEvents(G.sim, false);
        if (!G.sim.alive) { onDeath(); break; }
      }
    } else if (st === 'dying') {
      G.slow -= dt;
      if (G.slow <= 0) afterDeath();
    } else if (st === 'continue') {
      if (!G.adBusy) {
        G.contTimer -= dt;
        const f = Math.max(0, G.contTimer / 5);
        $('cont-ring').style.setProperty('--p', f);
        $('cont-num').textContent = Math.ceil(Math.max(0, G.contTimer));
        if (G.contTimer <= 0) finishRun();
      }
    } else if (st === 'menu' || st === 'shop') {
      demoTick(dt);
    }
    Render.tick(dt);
    const showSim = st === 'menu' || st === 'shop' ? G.demo : G.sim;
    Render.draw(showSim, st === 'menu' || st === 'shop' ? SKINS[0] : Save.skin(), {});
    if (G.sim && st !== 'menu' && st !== 'shop') updateHud();
    requestAnimationFrame(frame);
  }

  // ---------------- boot ----------------
  async function boot() {
    Save.load();
    Sfx.setMuted(Save.data.muted);
    Render.init($('game'));
    bindInput();
    await Ads.init();
    bindButtons();
    goMenu();
    Ads.loadingDone();
    if (G.bot) startRun(/[?&]daily=1/.test(location.search));
    const streak = Save.claimStreak();
    if (streak) setTimeout(() => toast(`🔥 Day ${Save.data.streak.count} streak! <b>+${streak} 🪙</b>`, 3200), 600);
    renderMenu();
    requestAnimationFrame(frame);
    if ('serviceWorker' in navigator && location.protocol === 'https:' && Ads.provider === 'none') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  boot();
})();
