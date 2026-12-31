(function () {
  'use strict';
  const PS = window.PS;
  const { Sim, C, RULES, rulesFor, twistFor, dayKey, dailySeed, dailyNumber, Replay, Save, SKINS, GHOSTS, RIFTS, SHAPES, SHIPS, TRACKS, ITEMS, LOG, MEDALS, TWISTS, Sfx, Music, LB, Render, GHOST, GEM_COL, TRAP_COL, FRIEND, SHARD, WARP, VOLT, HUNT, chapterCol, STAGES, GOALS, FOREVER, stageMedal, stageMods, stageRounds, roundTarget, roundGoal, stageTags, stageOver, stageSim, roundTrack, icon, PERK_INFO, ERAS, ERA_GIFT, NEMESIS_BONUS, NEMESIS_SEC, NAME_RE, DRIFT_ITEMS } = PS;
  const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const PERK = Object.fromEntries(PERK_INFO.map((p) => [p.id, p]));
  const cfg = window.PS_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const COIN = '<i class="coin"></i>';
  const TYPED_NAME_RE = /^[A-Za-z0-9 _.-]{2,14}$/;
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const NAME_HINT = 'Use 2 to 14 letters, numbers, space . _ -';
  const canVibrate = typeof navigator.vibrate === 'function';
  const vibrate = (ms) => { if (!canVibrate || !Save.data.haptics || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate(ms); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = (list, id) => list.find((x) => x.id === id) || list[0];
  const DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const flag = (name) => (DEV ? (location.search.match(new RegExp('[?&]' + name + '=(\\w+)')) || [])[1] : undefined);
  const loadScript = (src) => new Promise((res, rej) => {
    const el = document.createElement('script');
    el.src = src; el.onload = res; el.onerror = () => rej(new Error('failed to load ' + src));
    document.head.appendChild(el);
  });

  const DRIFT_FILES = ['drift', 'drift-sky', 'drift-eras', 'drift-pen', 'drift-lands', 'drift-lands2', 'drift-finds', 'drift-space', 'drift-world', 'drift-view', 'drift-sound', 'drift-play', 'drift-museum'];
  let DriftPlay = null, driftLoad = null, driftAsk = 0;
  function loadDrift() {
    if (driftLoad) return driftLoad;
    driftLoad = Promise.all(DRIFT_FILES.map((f) => new Promise((res, rej) => {
      const el = document.createElement('script');
      el.async = false; el.src = `src/${f}.js`; el.onload = res; el.onerror = () => { el.remove(); rej(new Error('failed to load ' + f)); };
      document.head.appendChild(el);
    }))).then(() => {
      DriftPlay = PS.DriftPlay;
      DriftPlay.bind({ show, vibrate, itemIcon, settle: settleDrift });
      PS.DriftMuseum.bind({ click: () => { Sfx.init(); Sfx.click(); }, back: closeMuseum, fly: flyFrom, paused: () => G.museumFrom === 'pause' });
    });
    driftLoad.catch(() => { driftLoad = null; });
    return driftLoad;
  }
  function withDrift(fn) {
    if (DriftPlay) { fn(); return; }
    const veil = $('drift-veil'), ask = ++driftAsk, home = G.state;
    veil.classList.add('on');
    loadDrift().then(() => { if (ask === driftAsk && G.state === home) fn(); }, (e) => { console.warn(e); toast('Drift could not load. Check your connection and try again'); })
      .finally(() => requestAnimationFrame(() => requestAnimationFrame(() => veil.classList.remove('on'))));
  }

  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const FIRST_KILL = ['First time for everything.', 'Déjà vu, but fatal.', 'History repeated itself.', 'You were in your own way.', 'Should\'ve seen that coming.'];
  const REPEAT_KILL = [(k) => `Again. That's ${k} times.`, (k) => `It knows your moves. ${k} kills now.`, (k) => `${k} times now. It's getting personal.`, (k) => `Old habits. That's ${k} times.`];
  const NEMESIS_KILL = [(k) => `Your nemesis strikes again. That's ${k} times.`, (k) => `Of course it was. ${k} kills and counting.`, (k) => `Your nemesis, again. ${k} times now.`];
  const HAUNT_KILL = ['Their past, your problem.', 'Revenge is one tap away.', 'Haunted by someone else\'s past.'];
  const WALL_KILL = ['After a volt, the walls bite. Stay in the middle.', 'Red walls mean hands off.', 'The wall had the last word.', 'Shocking, really.'];
  const BOSS_KILL = ['You trained them well.', 'They knew the plan. It was yours.', 'You knew that move. So did they.'];
  const TIME_OUT = ['The clock had the last word.', 'So close, so late.', 'Same time tomorrow?'];
  const MISSED = ['One gem burnt out. That was the rule.', 'It only takes one.', 'Procrastination has consequences.'];
  const FIRST_EXPLAIN = 'That was you, replaying your own path from the start. Every gem adds another.';
  const fmtDur = (sec) => {
    sec = Math.max(0, Math.round(sec));
    if (sec < 60) return `${sec}s`;
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), r = sec % 60;
    return h ? `${h}h ${m}m` : r ? `${m}m ${r}s` : `${m}m`;
  };

  const G = {
    state: 'boot',
    sim: null, demo: null, demoWait: 0, daily: false, runDay: '', slow: 0, acc: 0, last: 0,
    keys: { left: false, right: false }, pointers: new Map(), stick: null, setFrom: 'menu',
    run: null, rec: null, replayCode: '', contTimer: 0, overAt: 0,
    haunt: null, stage: null, tally: null, goal: null, pick: '', mapEra: 0, race: null, nem: null, killers: [], lastKill: null, kill: null, nemSpawn: -1, scoreLog: null, paceKey: null, eraFlash: false,
    drawOpts: { ghost: GHOST, best: null, friend: null, pack: null, rift: null, shape: null, ship: null, dark: false, kill: null },
    watch: null, drift: false, shopTab: 'trail', boardDay: 'today',
    ghostCol: GHOST, skin: SKINS[0],
    hud: {},
    bot: flag('bot') === '1',
    force: flag('force'),
  };

  const NEW_RUNS = 3, GUIDE_RUNS = 10, LATE_MINS = 180;
  const DYING = 1.4, CLEAR = 1.1, SKIP_AFTER = 0.35;
  const attractState = () => ['menu', 'goals', 'fieldguide', 'shop', 'board', 'settings', 'records', 'journey', 'museum'].includes(G.state);
  const SCREENS = ['menu', 'goals', 'fieldguide', 'over', 'shop', 'pause', 'continue', 'board', 'watchend', 'settings', 'records', 'journey', 'flight', 'museum'];
  const FIT = ['fit1', 'fit2', 'fit3', 'fit4', 'fit5'];
  const tight = (box) => box.scrollHeight > box.clientHeight + 1;
  function fit(reset) {
    const el = SCREENS.map($).find((s) => !s.classList.contains('hidden'));
    if (!el) return;
    if (reset) el.classList.remove(...FIT);
    for (const e of el.querySelectorAll('.sbar.on, .smore.on')) e.classList.remove('on');
    squeeze(el);
    Scroll.sync();
  }
  function squeeze(el) {
    if (el.id === 'records' || el.id === 'museum') return;
    for (const c of FIT) {
      if (el.scrollHeight <= el.clientHeight && (el.id !== 'journey' || !tight(el.querySelector('.j-body')))) break;
      el.classList.add(c);
    }
  }
  const showsDemo = () => Side.wide;
  function bareArena() { document.body.classList.toggle('bare', attractState() && !showsDemo()); }
  function show(id) {
    Tip.hide();
    if (id) $('hint').classList.add('hidden');
    if (G.preview && id !== 'shop') syncMusic();
    SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== id));
    const inGame = !id || ['pause', 'continue', 'over', 'watchend'].includes(id);
    $('hud').classList.toggle('hidden', !(G.sim && inGame));
    $('topbar').classList.toggle('hidden', id !== 'menu');
    $('dhud').classList.toggle('off', !!id);
    $('watchbar').classList.toggle('hidden', G.state !== 'watch');
    document.body.classList.toggle('watching', G.state === 'watch');
    $('btn-pause').classList.toggle('hidden', G.state === 'watch' || G.state === 'watchend');
    $('pace').classList.toggle('hidden', !(G.sim && !G.watch && (G.race || G.haunt || G.stage) && (!id || id === 'pause' || id === 'continue')));
    $('perks').classList.toggle('hidden', !(G.sim && (!id || id === 'pause' || id === 'continue')));
    Side.sync();
    fit(true);
    bareArena();
    Scroll.sync();
  }
  function toast(html, ms) {
    const el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = html;
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), ms || 2600);
    setTimeout(() => el.remove(), (ms || 2600) + 500);
  }
  const Tip = {
    host: null, on: null, seen: null, timer: 0, hidAt: -1e9,
    aim(host) {
      if (host === this.host) return;
      this.hide();
      this.host = host;
      if (host && !host.disabled) this.timer = setTimeout(() => this.show(host), performance.now() - this.hidAt < 500 ? 80 : 380);
    },
    show(host) {
      const box = host.getBoundingClientRect(), el = $('tip'), text = host.dataset.tip;
      if (!text || !host.isConnected || !box.width) return;
      el.textContent = text;
      const w = el.offsetWidth, h = el.offsetHeight, mid = box.left + box.width / 2;
      const left = Math.max(8, Math.min(innerWidth - w - 8, mid - w / 2)), under = box.top - h - 9 < 6;
      el.style.left = left + 'px';
      el.style.top = (under ? box.bottom + 9 : box.top - h - 9) + 'px';
      el.style.setProperty('--at', Math.max(12, Math.min(w - 12, mid - left)) + 'px');
      el.classList.toggle('under', under);
      el.classList.add('on');
      host.setAttribute('aria-describedby', 'tip');
      this.on = host;
    },
    hide() {
      clearTimeout(this.timer);
      if (!this.on) return;
      this.on.removeAttribute('aria-describedby');
      this.on = null; this.hidAt = performance.now();
      $('tip').classList.remove('on');
    },
    bind() {
      const off = () => this.hide(), gone = () => { this.seen = null; this.aim(null); }, of = (t) => (t && t.closest ? t.closest('[data-tip]') : null);
      document.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse' || e.buttons || e.target === this.seen) return;
        this.seen = e.target;
        this.aim(of(e.target));
      }, { passive: true });
      document.documentElement.addEventListener('pointerleave', gone);
      document.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) this.aim(of(e.target)); });
      document.addEventListener('focusout', (e) => { if (of(e.target) === this.host) this.aim(null); });
      for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, off, { capture: true, passive: true });
      for (const type of ['scroll', 'resize']) window.addEventListener(type, gone, { capture: true, passive: true });
    },
  };
  const Scroll = {
    ends: new Map(), at: 0, drag: null,
    make(box) {
      const panel = box.closest('.panel'), bar = document.createElement('span'), more = document.createElement('button');
      bar.className = 'sbar'; bar.setAttribute('aria-hidden', 'true'); bar.innerHTML = '<i></i>';
      more.className = 'smore'; more.tabIndex = -1; more.dataset.tip = 'More below'; more.setAttribute('aria-label', 'More below');
      more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8.5 6.5 5 12 10.5 17.5 5 21 8.5 12 17.500z"/><path d="M12 19.200l1.8 1.900L12 23l-1.8-1.900z"/></svg>';
      panel.append(bar, more);
      more.addEventListener('click', (e) => { e.stopPropagation(); Sfx.init(); Sfx.click(); box.scrollBy({ top: Math.max(60, box.clientHeight * 0.75), behavior: 'smooth' }); });
      more.addEventListener('pointerdown', (e) => e.stopPropagation());
      bar.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); bar.setPointerCapture(e.pointerId); this.drag = { box, y: e.clientY, top: box.scrollTop }; });
      bar.addEventListener('pointermove', (e) => { const d = this.drag; if (d && d.box === box) box.scrollTop = d.top + ((e.clientY - d.y) * box.scrollHeight) / box.clientHeight; });
      for (const type of ['pointerup', 'pointercancel']) bar.addEventListener(type, () => { this.drag = null; });
      const end = { panel, bar, more, key: '' };
      this.ends.set(box, end);
      return end;
    },
    draw(box) {
      const shown = box.getClientRects().length > 0 && !box.querySelector('.mu-big.up') && getComputedStyle(box).visibility !== 'hidden' && box.clientHeight > 0, room = shown ? box.scrollHeight - box.clientHeight : 0, long = room > 3 && getComputedStyle(box).overflowY !== 'visible' && getComputedStyle(box).overflowY !== 'hidden';
      const end = this.ends.get(box) || (long && this.make(box));
      if (!end) return;
      const below = long && box.scrollTop < room - 6;
      end.bar.classList.toggle('on', long); end.more.classList.toggle('on', below); box.classList.toggle('fades', below);
      if (!long) return;
      const a = box.getBoundingClientRect(), b = end.panel.getBoundingClientRect(), k = b.width / end.panel.offsetWidth || 1, x = (a.right - b.left) / k, y = (a.top - b.top) / k, h = a.height / k, size = Math.max(26, (h * box.clientHeight) / box.scrollHeight);
      const key = [x, y, h, size, box.scrollTop, a.width].map(Math.round).join();
      if (key === end.key) return;
      end.key = key;
      const over = getComputedStyle(box).position === 'fixed' ? 5 : 3;
      end.bar.style.cssText = `z-index:${over};left:${Math.min(x + 1, end.panel.offsetWidth - 13)}px;top:${y}px;height:${h}px`;
      end.bar.firstChild.style.cssText = `height:${size}px;transform:translateY(${((h - size) * box.scrollTop) / room}px)`;
      end.more.style.cssText = `z-index:${over};left:${x - a.width / k / 2}px;top:${Math.min(y + h - 31, end.panel.offsetHeight - 45)}px`;
    },
    key(e) {
      const step = { ArrowDown: 60, ArrowUp: -60, PageDown: 0.85, PageUp: -0.85, Home: -1e6, End: 1e6 }[e.code], box = step && [...document.querySelectorAll('.screen:not(.hidden) [data-scroll]')].find((b) => { const q = this.ends.get(b); return q && q.bar.classList.contains('on'); });
      if (!box) return false;
      e.preventDefault();
      box.scrollBy({ top: Math.abs(step) < 1 ? step * box.clientHeight : step, behavior: Math.abs(step) < 1 ? 'smooth' : 'auto' });
      return true;
    },
    sync() { document.querySelectorAll('.screen:not(.hidden) [data-scroll]').forEach((box) => this.draw(box)); },
    bind() { document.addEventListener('scroll', (e) => { if (e.target.dataset && 'scroll' in e.target.dataset) this.draw(e.target); }, { capture: true, passive: true }); },
    tick(now) { if (now - this.at < 90) return; this.at = now; this.sync(); },
  };
  const BUMP = [{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], BUMP_T = { duration: 220, easing: 'ease-out' };
  function bump(el) { if (el.animate) el.animate(BUMP, BUMP_T); }
  function setLook(skin, ghostColor) {
    G.skin = skin; G.ghostCol = ghostColor;
    document.documentElement.style.setProperty('--ghost', ghostColor);
  }
  function resetFx() { Render.particles = []; Render.floaters = []; Render.rings = []; Render.shake = 0; Render.flash = 0; Render.callout = null; }

  const missionFrac = (m) => Math.min(1, m.progress / m.target);
  function renderMenu() {
    const d = Save.data, fresh = d.games < NEW_RUNS, medals = Save.stageCount(), found = Save.findCount(), all = STAGES.length * 3;
    $('coins').textContent = d.coins.toLocaleString();
    $('menu-tag').classList.toggle('hidden', !fresh);
    $('play-sub').textContent = fresh || !d.best ? 'New level every run' : `Best ${d.best.toLocaleString()}`;
    updateDailyMeta();
    $('drift-sub').textContent = found && found < 48 ? `${found} of 48 found` : d.drift.best ? `Best ${d.drift.best.toLocaleString()}` : 'Endless';
    $('journey-sub').innerHTML = medals === all ? 'All gold' : medals ? `${icon('medal')}${medals} of ${all}` : `${STAGES.length} stages`;
    $('btn-mute').classList.toggle('muted', d.muted);
    $('btn-mute').dataset.tip = d.muted ? 'Bring the noise back' : 'Shh. Sound off.';
    $('btn-tip').classList.toggle('hidden', !cfg.tipUrl);
    $('btn-board').classList.toggle('hidden', !LB.enabled);
    $('btn-guide').classList.toggle('fresh', !d.seen.guide && d.games < GUIDE_RUNS);
    renderAim();
  }
  function renderAim() {
    const next = Save.data.missions.reduce((a, m) => (missionFrac(m) > missionFrac(a) ? m : a)), frac = missionFrac(next), news = G.eraFlash;
    $('btn-goals').classList.toggle('up', news);
    $('aim-text').textContent = news ? `New era: ${Save.era().name}` : Save.missionText(next);
    $('aim-pay').innerHTML = news ? '' : `+${next.reward.toLocaleString()}${COIN}`;
    $('aim-bar').classList.toggle('hidden', news || !frac);
    $('aim-bar').firstElementChild.style.width = Math.round(frac * 100) + '%';
    G.eraFlash = false;
  }
  function renderGoals() {
    $('missions-list').innerHTML = Save.data.missions.map((m) => `<li><span class="m-text">${Save.missionText(m)}</span><span class="m-reward">+${m.reward.toLocaleString()}${COIN}</span>` +
      `${m.progress ? `<span class="bar-p"><i style="width:${Math.round(missionFrac(m) * 100)}%"></i></span>` : ''}</li>`).join('');
    const nem = Save.nemesis();
    $('nemesis').classList.toggle('hidden', !nem);
    if (nem) {
      $('nem-text').textContent = `Survive ${NEMESIS_SEC}s after Past You #${nem.n} appears. It got you ${nem.kills} times.`;
      $('nem-pay').innerHTML = `+${NEMESIS_BONUS}${COIN}`;
    }
    const p = Save.eraProgress();
    $('era-name').textContent = p.era.name;
    $('era-bar').parentNode.classList.toggle('hidden', !p.next);
    $('era-bar').style.width = Math.round(p.frac * 100) + '%';
    $('era-sub').textContent = p.next ? `${fmtDur(p.left)} to ${p.next.name} and ${ERA_GIFT[Save.data.era + 1]}` : `${fmtDur(Save.data.lifeSec)} survived in all runs. You've seen it all.`;
  }
  const ABOUT = { run: 'Every gem sends a past you along the path you flew. Grab gems, dodge yourself.', drift: 'The path you flew comes back, with past yous on it. Fly up and down and keep clear.' };
  function openGuide(tab) {
    const drift = tab === 'drift';
    G.state = 'fieldguide';
    if (!Save.data.seen.guide) { Save.data.seen.guide = true; Save.save(); }
    document.querySelectorAll('#fg-tabs button').forEach((b) => b.classList.toggle('on', (b.dataset.tab === 'drift') === drift));
    $('fg-say').textContent = ABOUT[drift ? 'drift' : 'run'];
    $('fg-run').innerHTML = Guide.html(false);
    $('fg-drift').innerHTML = Guide.html(true);
    $('fg-drift').hidden = !drift;
    $('fg-run').classList.toggle('away', drift);
    $('fg-run').scrollTop = $('fg-drift').scrollTop = 0;
    if ($('fieldguide').classList.contains('hidden')) show('fieldguide'); else fit(true);
  }
  function openGoals() {
    G.state = 'goals';
    renderGoals();
    show('goals');
  }
  const goalLine = (goal, n) => { const t = goal.text(n); return t[0].toLowerCase() + t.slice(1); };
  function applyLook() {
    const era = G.stage ? ERAS[G.stage.def.era] : Save.era();
    Render.setEra(era);
    document.documentElement.style.setProperty('--era-sky', era.bg[0]);
    Sfx.setKey(era.key);
    syncMusic();
  }
  function syncMusic(preview) {
    const d = Save.data;
    G.preview = preview || null;
    Music.use(preview || Save.track(G.stage && G.stage.def), !d.muted && (d.music || !!preview));
    if (preview) Music.arm(true);
  }
  function updateDailyMeta() {
    const now = new Date(), next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const mins = Math.max(1, Math.ceil((next - now) / 60000)), left = mins >= 60 ? `${Math.floor(mins / 60)}h left` : `${mins}m left`;
    const tw = TWISTS[twistFor(dayKey())], par = medalPar(), { medal, best } = Save.data.daily, today = Save.data.daily.day === dayKey();
    const known = best || Save.data.games >= NEW_RUNS, won = today ? medal : 0;
    $('daily-day').textContent = now.getUTCDate();
    $('daily-sub').textContent = won === 3 ? 'Gold won' : !best && mins < LATE_MINS ? left : par && known ? `${par[won].toLocaleString()} for ${MEDALS[won + 1].toLowerCase()}` : tw && known ? tw.name : 'Same for all';
    $('btn-daily').setAttribute('aria-label', `Daily ${dailyNumber()}, ${$('daily-sub').textContent}, ${left}`);
    $('daily-medal').setAttribute('class', won ? `m${won}` : 'hidden');
  }
  function medalPar() { const d = Save.data.daily; return d.day === dayKey() && d.par.length === 3 ? d.par : null; }
  const medalTip = (i, v, got) => `${MEDALS[i + 1]}: ${got > i ? 'yours' : `reach ${v.toLocaleString()}`}`;
  let parBusy = false;
  let parSlice = 0;
  const busy = () => G.state === 'play' || G.state === 'clear' || G.state === 'dying' || G.state === 'watch';
  function parPause() {
    if (!busy() && performance.now() - parSlice < 6) return null;
    return new Promise((done) => {
      const go = () => { if (busy()) setTimeout(go, 300); else { parSlice = performance.now(); done(); } };
      setTimeout(go, 0);
    });
  }
  async function warmPar() {
    const day = dayKey(), cur = Save.data.daily;
    if (parBusy || (cur.day === day && cur.par.length === 3)) return;
    parBusy = true;
    try {
      const par = await Replay.par(day, parPause), res = Save.judgeDaily(day, par);
      const over = G.state === 'over' && G.daily && G.run && G.runDay === day;
      if (G.state === 'menu') { $('coins').textContent = Save.data.coins.toLocaleString(); updateDailyMeta(); }
      if (over) renderOverMedal({ medal: PS.medalFor(G.run.score, par), medalUp: res.medalUp });
      if (over && res.logged.length) {
        G.earned += res.logged.reduce((a, e) => a + e.reward, 0);
        G.news = res.logged.map(logNews).concat(G.news);
        renderEarned(); renderGoal(G.news); fit(true); Sfx.coin();
      } else for (const e of res.logged) toast(logNews(e), 4000);
    } catch (e) { console.warn(e); } finally { parBusy = false; }
  }
  setInterval(() => { if (G.state === 'menu') updateDailyMeta(); }, 20000);

  function leaveDrift() {
    if (!G.drift) return;
    G.drift = false;
    document.body.classList.remove('drift');
    DriftPlay.leave();
    Guide.render();
  }
  function goMenu() {
    leaveDrift();
    G.state = 'menu'; G.sim = null; G.watch = null; G.haunt = null; G.stage = null; G.race = null; G.kill = null;
    applyLook();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    renderMenu(); show('menu');
    warmPar();
  }

  function trackSwatch(color) { return `background:repeating-radial-gradient(circle,#0b0818 0 1px,transparent 1px 3px),radial-gradient(circle,#0b0818 0 12%,${color} 14% 40%,#1d1838 42%);box-shadow:0 0 12px ${color}66`; }
  function swatchStyle(s, ghost, rift) {
    if (rift) {
      const c = s.color === 'ghost' ? Save.ghost().color : s.color;
      return c === 'rainbow' ? 'background:transparent;border:3px dashed #fff;box-shadow:0 0 12px #f5f,inset 0 0 10px #5cf' : `background:transparent;border:3px dashed ${c};box-shadow:0 0 12px ${c}`;
    }
    if (s.color === 'rainbow') return 'background:conic-gradient(#f55,#fd5,#5f8,#5cf,#a7f,#f55);box-shadow:0 0 14px rgba(255,255,255,.5)';
    if (s.color === 'lord') return 'background:linear-gradient(135deg,#ffd23f,#ff4fd8);box-shadow:0 0 14px #ff9a7a';
    if (s.color === 'loop') return 'background:linear-gradient(135deg,#5cf2ff,#b48cff 50%,#ff4f8b);box-shadow:0 0 14px #b48cff';
    if (s.color === 'candy') return 'background:repeating-linear-gradient(45deg,#ff2b4a 0 5px,#fff 5px 10px);box-shadow:0 0 14px #ff2b4a';
    if (ghost) return `background:radial-gradient(circle,#fff 0 28%,${s.color} 42%,transparent 72%);box-shadow:0 0 16px ${s.color}`;
    return `background:${s.color};box-shadow:0 0 14px ${s.color}`;
  }
  function nextUnlock() {
    const d = Save.data, now = new Date();
    return SKINS.map((s) => Object.assign({ tab: 'trail', owned: d.skins.includes(s.id) }, s))
      .concat(GHOSTS.map((s) => Object.assign({ tab: 'ghost', owned: d.ghostSkins.includes(s.id) }, s)))
      .concat(RIFTS.map((s) => Object.assign({ tab: 'rift', owned: d.rifts.includes(s.id) }, s)))
      .concat(TRACKS.map((s) => Object.assign({ tab: 'sound', owned: Save.hasTrack(s) }, s)))
      .filter((s) => !s.owned && s.price > 0 && PS.inSeason(s, now))
      .sort((a, b) => a.price - b.price)[0] || null;
  }
  function openShop(tab) { G.shopTab = tab || G.shopTab; G.state = 'shop'; renderShop(); show('shop'); }
  function pickShopTab(tab) {
    G.shopTab = tab;
    if (G.preview) syncMusic();
    renderShop();
    $('shop-grid').scrollTop = 0;
  }
  function shopHead(grid, text) {
    const h = document.createElement('h3');
    h.className = 'shop-head'; h.textContent = text;
    grid.appendChild(h);
  }
  function formSwatch(form, color) {
    const paint = color === 'rainbow' ? 'conic-gradient(#f55,#fd5,#5f8,#5cf,#a7f,#f55)' : color === 'lord' ? 'linear-gradient(#ffd23f,#ff4fd8)' : color === 'loop' ? 'linear-gradient(#5cf2ff,#b48cff,#ff4f8b)' : color === 'candy' ? 'repeating-linear-gradient(#ff2b4a 0 4px,#fff 4px 8px)' : `linear-gradient(${color} 0 0)`;
    return `<i class="sw figure figure-${form.id}" style="--paint:${paint};--halo:${color[0] === '#' ? color : '#ffffff'}66"></i>`;
  }
  const eraWord = (i) => `${ERAS[i].name}${/(Age|Time)$/.test(ERAS[i].name) ? '' : ' era'}`;
  const wonTag = (x) => (x.won[1] > 1 ? 'LOOP GOLD' : 'BOSS');
  function wonHint(x) {
    const st = byId(STAGES, x.won[0]);
    return x.won[1] > 1 ? `Win gold in the <b>${st.name}</b>` : `Beat <b>${st.name}</b>, the ${ERAS[st.era].name} boss`;
  }
  const short = (price) => `${(price - Save.data.coins).toLocaleString()} coins short`;
  const featOf = (x) => LOG.find((e) => e.id === x.log);
  const findTag = (s) => `${s.finds} FINDS`;
  const findHint = (s) => `Take ${s.finds} pictures in Drift. You have ${Save.findCount()}`;
  const lockTag = (s) => (s.finds ? findTag(s) : s.won ? wonTag(s) : s.era ? ERAS[s.era].name.toUpperCase() : s.log ? 'LOGBOOK' : COIN + s.price.toLocaleString());
  function lookTip(x, has, eq, feat) {
    if (eq) return G.shopTab === 'ghost' ? 'Your ghosts wear this' : G.shopTab === 'rift' ? 'Your rift wears this' : "You're wearing it";
    if (has) return 'Try it on';
    if (x.finds) return findHint(x);
    if (x.won) return wonHint(x).replace(/<[^>]+>/g, '');
    if (x.era) return `Reach the ${eraWord(x.era)}`;
    if (feat) return feat.text;
    return Save.data.coins < x.price ? short(x.price) : 'Treat yourself';
  }
  function renderForms(grid, riftTab) {
    const d = Save.data, key = riftTab ? 'riftShape' : 'ship', rift = Save.rift();
    const look = riftTab ? rift : Save.skin(), color = riftTab && rift.color === 'ghost' ? Save.ghost().color : look.color;
    shopHead(grid, riftTab ? 'SHAPE' : 'SHIP');
    const picks = document.createElement('div');
    picks.className = 'picks';
    for (const s of riftTab ? SHAPES : SHIPS) {
      const has = Save.hasShape(s), eq = d[key] === s.id, feat = !has && featOf(s);
      const card = document.createElement('button');
      card.className = 'skin shape' + (eq ? ' eq' : '') + (has ? '' : ' locked');
      card.dataset.id = s.id;
      card.dataset.tip = lookTip(s, has, eq, feat);
      card.innerHTML = `${s.file ? formSwatch(s, color) : `<i class="sw" style="${swatchStyle(look, false, riftTab)}"></i>`}<b>${s.name}</b><small>${eq ? 'EQUIPPED' : has ? 'EQUIP' : s.finds ? findTag(s) : s.won ? wonTag(s) : s.era ? ERAS[s.era].name.toUpperCase() : 'LOGBOOK'}</small>`;
      card.onclick = () => {
        Sfx.click();
        if (!has && s.finds) { toast(findHint(s)); return; }
        if (!has && s.won) { toast(wonHint(s)); return; }
        if (!has && s.era) { toast(`Reach the <b>${eraWord(s.era)}</b> to unlock`); return; }
        if (!has) { toast(`Logbook: <b>${feat.name}</b>. ${feat.text}`); return; }
        d[key] = s.id; Save.save(); renderShop();
      };
      picks.appendChild(card);
    }
    grid.appendChild(picks);
    shopHead(grid, 'COLOUR');
  }
  function buyTrack(t) {
    const d = Save.data;
    if (d.coins < t.price) { toast(`Need ${(t.price - d.coins).toLocaleString()} more ${COIN}`); return; }
    d.coins -= t.price; d.tracks.push(t.id);
    Sfx.coin(); toast(`Unlocked <b>${t.name}</b>!`);
    equipTrack(t.id);
  }
  function equipTrack(id) {
    const d = Save.data;
    d.track = id; d.music = true;
    Save.save(); syncMusic(); Music.arm(true); renderShop();
  }
  function renderTracks(grid) {
    const d = Save.data, auto = Save.eraTrack();
    const row = (id, sw, name, sub, state, label, on, act, buy) => {
      const li = document.createElement('div');
      li.className = 'track' + (on ? ' eq' : '');
      li.dataset.id = id;
      li.innerHTML = `<button class="track-main" aria-label="${label}"${on ? ' aria-current="true"' : ''}><i class="sw" style="${sw}"></i><span class="log-t"><b>${name}</b><small>${sub}</small></span><span class="track-st">${state}</span></button>` + (buy ? `<button class="chip track-buy${d.coins < buy.price ? ' poor' : ''}" aria-label="Buy ${name}">${COIN}${buy.price.toLocaleString()}</button>` : '');
      li.firstChild.onclick = () => { Sfx.click(); act(); };
      li.firstChild.dataset.tip = state === 'ON' ? 'Your song' : state === 'USE' ? 'Fly to this one' : G.preview && G.preview.id === id ? 'Stop listening' : 'Have a listen';
      if (buy) li.lastChild.dataset.tip = d.coins < buy.price ? short(buy.price) : 'Make it yours';
      if (buy) li.lastChild.onclick = () => { Sfx.click(); buyTrack(buy); };
      grid.appendChild(li);
    };
    row('auto', trackSwatch(auto.color), 'Match my era', `Now: ${auto.name}`, d.track === 'auto' ? 'ON' : 'USE', `Match my era, now ${auto.name}`, d.track === 'auto' && !G.preview, () => equipTrack('auto'));
    for (const t of TRACKS) {
      const has = Save.hasTrack(t), eq = d.track === t.id, hearing = G.preview === t;
      const lock = has || t.price ? '' : t.won ? 'Unlocks with your first boss' : `Unlocks in the ${eraWord(t.era)}`;
      const state = has ? (eq ? 'ON' : 'USE') : icon(hearing ? 'pause' : 'play');
      row(t.id, trackSwatch(t.color), t.name, lock || `by ${t.by}`, state, `${has ? 'Use' : hearing ? 'Stop' : 'Listen to'} ${t.name} by ${t.by}`, hearing || (eq && !G.preview), () => {
        if (has) { equipTrack(t.id); return; }
        if (d.muted) { toast('Sound is off. Turn it on from the menu'); return; }
        syncMusic(hearing ? null : t); renderShop();
      }, !has && t.price ? t : null);
    }
  }
  function renderShop() {
    const d = Save.data, now = new Date();
    const ghostTab = G.shopTab === 'ghost', riftTab = G.shopTab === 'rift', soundTab = G.shopTab === 'sound';
    const list = riftTab ? RIFTS : ghostTab ? GHOSTS : SKINS;
    const owned = riftTab ? d.rifts : ghostTab ? d.ghostSkins : d.skins;
    const current = riftTab ? d.rift : ghostTab ? d.ghostSkin : d.skin;
    $('shop-note').classList.toggle('hidden', !riftTab && !soundTab && !ghostTab);
    $('shop-note').textContent = ghostTab ? 'Your past flies whatever you fly' : riftTab ? 'The rift is where your past selves step out' : d.muted ? 'Sound is off. Turn it on from the menu' : !d.music ? 'Music is off. Use a song to turn it on' : 'Songs open up as your multiplier climbs';
    $('shop-coins').textContent = d.coins.toLocaleString();
    document.querySelectorAll('#shop-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === G.shopTab));

    const seasonal = soundTab ? [] : list.filter((s) => s.months && PS.inSeason(s, now));
    const banner = $('shop-season');
    banner.classList.toggle('hidden', !seasonal.length);
    if (seasonal.length) {
      const days = Math.min(...seasonal.map((s) => PS.seasonDaysLeft(s, now)));
      banner.innerHTML = `<i class="dot"></i>Limited drop · ${days} day${days === 1 ? "" : "s"} left`;
    }

    const grid = $('shop-grid'), top = grid.scrollTop; grid.innerHTML = '';
    grid.classList.toggle('songs', soundTab);
    if (soundTab) { renderTracks(grid); grid.scrollTop = top; return; }
    if (!ghostTab) renderForms(grid, riftTab);
    const form = riftTab ? Save.riftShape() : Save.ship();
    for (const s of list) {
      const has = owned.includes(s.id), eq = current === s.id;
      if (s.months && !has && !PS.inSeason(s, now)) continue;
      const card = document.createElement('button');
      card.className = 'skin' + (eq ? ' eq' : '') + (!has && !s.price ? ' locked' : !has && d.coins < s.price ? ' poor' : '');
      card.dataset.tip = lookTip(s, has, eq, featOf(s));
      const paint = riftTab && s.color === 'ghost' ? Save.ghost().color : s.color;
      const sw = form.file ? formSwatch(form, paint) : `<i class="sw" style="${swatchStyle(s, ghostTab, riftTab)}"></i>`;
      const ltd = s.months && !has ? '<span class="ltd">LIMITED</span>' : '';
      card.innerHTML = `${ltd}${sw}<b>${s.name}</b><small>${eq ? 'EQUIPPED' : has ? 'EQUIP' : lockTag(s)}</small>`;
      card.onclick = () => {
        Sfx.click();
        if (!has && s.finds) { toast(findHint(s)); return; }
        if (!has && s.won) { toast(wonHint(s)); return; }
        if (!has && s.era) { toast(`Reach the <b>${eraWord(s.era)}</b> to unlock`); return; }
        if (!has && s.log) { toast(`Logbook: <b>${featOf(s).name}</b>. ${featOf(s).text}`); return; }
        if (!has) {
          if (d.coins < s.price) { toast(`Need ${(s.price - d.coins).toLocaleString()} more ${COIN}`); return; }
          d.coins -= s.price; owned.push(s.id); Sfx.coin(); toast(`Unlocked <b>${s.name}</b>!`);
        }
        if (riftTab) d.rift = s.id; else if (ghostTab) d.ghostSkin = s.id; else d.skin = s.id;
        Save.save(); renderShop();
      };
      grid.appendChild(card);
    }
    grid.scrollTop = top;
  }

  const fmtDay = (ms) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  function openRecords(tab, still) {
    G.recTab = tab || G.recTab || 'runs';
    G.state = 'records';
    renderRecords();
    $('records').classList.toggle('still', !!still);
    show('records');
    loadDrift().catch(() => {});
  }
  function renderRecords() {
    const d = Save.data, runs = G.recTab === 'runs';
    document.querySelectorAll('#records-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === G.recTab));
    const done = LOG.filter((e) => d.log[e.id]).length;
    $('records-count').textContent = runs ? `${d.hall.length}/5` : `${done}/${LOG.length}`;
    const list = $('records-list');
    list.innerHTML = '';
    $('records-empty').classList.toggle('hidden', !runs || d.hall.length > 0);
    renderForm(runs);
    $('rec-top').classList.toggle('hidden', !runs);
    $('rec-body').classList.toggle('log-body', !runs);
    $('rec-medals-list').innerHTML = d.dailyMedals.map((n, i) => `<span class="md m${i + 1}${n ? ' got' : ''}" role="img" aria-label="${n} ${MEDALS[i + 1].toLowerCase()}">${icon('medal')}${n.toLocaleString()}</span>`).join('');
    if (runs) {
      d.hall.forEach((r, i) => {
        const li = document.createElement('li');
        li.className = 'hall';
        li.innerHTML = `<button class="lb-row hall-row${i < 3 ? ` r${i + 1}` : ''}" data-tip="Watch it again" aria-label="Watch your ${r.score} point run"><span class="rk">${i + 1}</span>` +
          `<span class="hall-main"><b>${r.score.toLocaleString()}</b><small>${r.gems} gems · ${r.time.toFixed(1)}s${r.chapter > 1 ? ` · ch ${r.chapter}` : ''} · ${r.daily ? `daily #${r.daily}` : fmtDay(r.at)}</small></span><span class="hall-play">${icon('play')}</span></button>` +
          `<button class="btn sec ico hall-share" data-tip="Show off this run" aria-label="Share this run">${icon('share')}</button>`;
        li.firstChild.onclick = () => {
          Sfx.init(); Sfx.click();
          try { startWatch(Replay.decode(r.code), 'records', { code: r.code }); } catch (e) { toast('Replay unavailable'); }
        };
        li.lastChild.onclick = () => { Sfx.init(); Sfx.click(); sendShare(`PAST SELF · one of my best runs\n🏆 ${r.score} pts · 💎 ${r.gems} · ⏱ ${r.time.toFixed(1)}s\nWatch it & try to beat it:`, shareBase() + '#w=' + r.code); };
        list.appendChild(li);
      });
      return;
    }
    for (const e of LOG) {
      const got = !!d.log[e.id];
      const li = document.createElement('li');
      li.className = 'log' + (got ? ' got' : '');
      li.innerHTML = `<i class="log-ic" aria-hidden="true">${got ? icon('check') : ''}</i><span class="log-t"><b>${e.name}</b><small>${e.text}</small></span><span class="m-reward">${got ? 'done' : `+${e.reward}${COIN}`}</span>`;
      list.appendChild(li);
    }
  }

  const eraStages = (i) => STAGES.filter((s) => s.era === i);
  const eraMedals = (i) => eraStages(i).reduce((n, s) => n + Save.stageMedal(s.id), 0);
  const stageNo = (s) => eraStages(s.era).indexOf(s) + 1;
  const ERA_ICON = ['ammonite', 'axe', 'wheel', 'vitruvian', 'factory', 'radiation', 'hourglass', 'loop'];
  const GOAL_ICON = { gems: 'gem', time: 'stopwatch', score: 'star', mult: 'rings', grazes: 'dodge', caught: 'net', combo: 'arrows', skims: 'mine', shards: 'crystal', wraps: 'portal', perks: 'upgrade', chapter: 'gate', crowd: 'shadow', rounds: 'loop' };

  function openJourney(id) {
    const d = Save.data;
    if (!d.seen.journey) { d.seen.journey = true; Save.save(); }
    G.sim = null; G.stage = null;
    pickStage(byId(STAGES, id || (Save.nextStage() || STAGES[0]).id));
    G.state = 'journey';
    show('journey'); renderJourney();
  }
  function pickStage(s) { G.pick = s.id; G.mapEra = s.era; }
  function tapStage(s) {
    if (!s || s.id === G.pick) return;
    Sfx.init(); Sfx.click();
    pickStage(s); renderJourney();
  }
  function turnMap(by) {
    const list = eraStages(Math.max(0, Math.min(ERAS.length - 1, G.mapEra + by)));
    if (list[0].era === G.mapEra) return;
    tapStage(list.find((s) => Save.stageOpen(s) && !Save.stageMedal(s.id)) || list[0]);
  }
  function stepMap(by) { tapStage(STAGES[STAGES.findIndex((s) => s.id === G.pick) + by]); }
  function eraKey(i) {
    const boss = eraStages(i - 1).find((s) => s.boss);
    return `Beat <b>${boss.name}</b>, the ${ERAS[i - 1].name} boss, or survive ${fmtDur(Math.max(1, ERAS[i].at - Save.data.lifeSec))} more.`;
  }
  function renderJourney() {
    const tabs = $('j-eras'), era = ERAS[G.mapEra], list = eraStages(G.mapEra), open = Save.eraOpen(G.mapEra);
    $('journey-count').textContent = `${Save.stageCount()}/${STAGES.length * 3}`;
    tabs.innerHTML = '';
    ERAS.forEach((e, i) => {
      const b = document.createElement('button'), can = Save.eraOpen(i), got = eraMedals(i), max = eraStages(i).length * 3;
      const fresh = eraStages(i).some((s) => Save.stageOpen(s) && !Save.stageMedal(s.id));
      b.className = `j-tab${i === G.mapEra ? ' on' : ''}${can ? '' : ' shut'}${got === max ? ' full' : ''}${fresh ? ' fresh' : ''}`;
      b.dataset.era = i;
      b.dataset.tip = `${e.name}: ${can ? `${got} of ${max} medals` : 'locked'}`;
      b.setAttribute('aria-label', `${e.name}, ${can ? `${got} of ${max} medals` : 'locked'}`);
      b.setAttribute('aria-pressed', String(i === G.mapEra));
      b.innerHTML = `${icon(ERA_ICON[i])}<i><i style="width:${Math.round((got / max) * 100)}%"></i></i>`;
      b.onclick = () => { if (i !== G.mapEra) turnMap(i - G.mapEra); };
      tabs.appendChild(b);
    });
    $('j-map').classList.toggle('shut', !open);
    $('j-era').textContent = era.name;
    $('j-note').textContent = open ? `${eraMedals(G.mapEra)}/${list.length * 3} medals` : 'Locked';
    const path = $('j-path');
    path.innerHTML = list.length > 1 ? '<svg class="j-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="0,28 25,72 50,28 75,72 100,28"/></svg>' : '';
    path.classList.toggle('solo', list.length < 2);
    for (const s of list) {
      const m = Save.stageMedal(s.id), can = Save.stageOpen(s), b = document.createElement('button');
      b.className = `node${m ? ` m${m}` : ''}${can ? '' : ' shut'}${s.boss ? ' boss' : ''}${s.id === G.pick ? ' on' : ''}`;
      b.dataset.id = s.id;
      b.dataset.tip = `${s.name}: ${can ? m ? MEDALS[m].toLowerCase() : 'not won yet' : 'locked'}`;
      b.setAttribute('aria-label', `${s.name}, ${can ? m ? MEDALS[m] : 'not won yet' : 'locked'}`);
      b.setAttribute('aria-pressed', String(s.id === G.pick));
      b.innerHTML = icon(s.boss && !s.loop ? 'ghost' : GOAL_ICON[s.goal]);
      b.onclick = () => tapStage(s);
      path.appendChild(b);
    }
    const s = byId(STAGES, G.pick), can = Save.stageOpen(s), m = Save.stageMedal(s.id), best = Save.stageBest(s.id), goal = GOALS[s.goal], top = Math.min(m, 2);
    $('stage-name').textContent = s.name;
    $('stage-best').textContent = best ? `BEST ${best.toLocaleString()}` : '';
    $('stage-tags').innerHTML = stageTags(s).map((t) => `<span>${t}</span>`).join('');
    $('stage-goal').textContent = m === 3 ? s.loop ? 'Gold won. How far can you go?' : 'Gold won. Nothing left to prove.' : `${goal.text(s.at[top])} for ${MEDALS[top + 1].toLowerCase()}`;
    $('stage-medals').innerHTML = s.at.map((v, i) => `<span class="md m${i + 1}${m > i ? ' got' : ''}" data-tip="${medalTip(i, v, m)}">${icon('medal')}${v.toLocaleString()}</span>`).join('');
    $('stage-tip').innerHTML = can ? stageTip(s) : open ? 'Win a bronze on the other four stages first.' : eraKey(s.era);
    const play = $('btn-stage-play');
    play.disabled = !can;
    play.textContent = can ? 'PLAY' : 'LOCKED';
    fit(true);
    if (!$('journey').classList.contains('hidden')) Render.emblem($('j-art'), era);
  }
  function stageTip(s) {
    if (s.loop) return `Grab ${s.boss} gems to close the loop. Then again, with that round hunting you. And again.`;
    if (!s.boss) return s.tip;
    const first = `Round 1: ${goalLine(GOALS[s.goal], s.boss)}.`;
    if (s.rounds > 2) return `${first} Every round you clear joins the hunt.`;
    return `${first} Round 2: the same again, ${s.last ? 'live walls, ' : ''}and round 1 hunts you.`;
  }
  function startStage(s, from) {
    if (!Save.stageOpen(s)) { openJourney(s.id); return; }
    const seed = s.loop ? (Math.random() * 2 ** 32) >>> 0 : s.seed;
    startRun(false, null, Object.assign({ def: s, round: 1, tracks: [], seed, medal: 0, had: Save.stageMedal(s.id), best: Save.stageBest(s.id), fresh: 0, coins: 0, opened: 0, gifts: [], sec: 0, score: 0, gems: 0 }, from, { value: 0, end: '', foe: null, pack: null }));
  }
  const aim = (st, m) => Math.min(2, st.had < 3 ? Math.max(m, st.had) : m);
  const lastRound = (st) => st.round >= stageRounds(st.def);
  function stageStep() {
    const st = G.stage, s = G.sim, d = st.def;
    if (st.end) return;
    const v = roundGoal(d).get(s);
    if (v > st.value) st.value = v;
    if (lastRound(st)) awardStage(st.value);
    else if (s.alive && st.value >= roundTarget(d, st.round)) {
      if (d.loop) { awardStage(st.round); if (Save.noteStage(d.id, st.round)) Save.save(); }
      st.end = 'boss';
      Render.float(s.x, s.y - 72, `ROUND ${st.round} DONE`, '#ffffff', 22, 1.4);
      Render.flashScreen(FRIEND, 0.25);
      if (d.loop) Sfx.round(st.round); else Sfx.boss();
      return;
    }
    if (st.end || !s.alive) return;
    st.end = stageOver(d, s, st.round);
    if (!st.end) return;
    Render.float(s.x, s.y - 46, st.end === 'time' ? 'TIME' : 'MISSED ONE', '#ffffff', 24, 1.4);
    Render.flashScreen('#ffffff', 0.2); Sfx.timeUp(); vibrate(40);
  }
  function awardStage(v) {
    const st = G.stage, s = G.sim, m = stageMedal(st.def, v);
    if (m <= st.medal) return;
    st.medal = m;
    const won = Save.winStage(st.def.id, m);
    st.fresh += won.fresh; st.coins += won.coins; st.opened = won.opened || st.opened; st.gifts = st.gifts.concat(won.gifts);
    if (m === 3 && !st.def.loop) { st.end = 'win'; Render.flashScreen('#ffd23f', 0.3); Sfx.win(); } else Sfx.medal(m);
    Render.float(s.x, s.y - 46, `${MEDALS[m].toUpperCase()}${won.fresh ? '' : ' AGAIN'}`, ['', '#ffb27a', '#e6ecff', '#ffe07a'][m], 24, 1.5);
    Render.ring(s.x, s.y, '#ffffff', 10, 130, 0.7, 4);
    vibrate(30);
  }
  function afterClear() {
    const st = G.stage, s = G.sim;
    if (st.end !== 'boss') { finishRun(); return; }
    const { seed, medal, had, best, fresh, coins, opened, gifts } = st;
    startStage(st.def, { round: st.round + 1, tracks: st.tracks.concat(roundTrack(s, st.round)).slice(-3), seed, medal, had, best, fresh, coins, opened, gifts, sec: st.sec + s.time, score: st.score + s.score, gems: st.gems + s.gems });
  }
  function retryStage() {
    const st = G.stage;
    startStage(st.def, st.def.loop ? {} : { round: st.round, tracks: st.tracks });
  }

  let loaderSeq = 0;
  function ghostLoader(label, small) {
    const id = 'glp' + (++loaderSeq);
    const dot = (cls, r, begin, op) => `<circle class="${cls}" r="${r}" opacity="${op}"><animateMotion dur="1.9s" begin="${begin}s" repeatCount="indefinite"><mpath href="#${id}"/></animateMotion></circle>`;
    return `<div class="gload${small ? ' sm' : ''}" role="status" aria-live="polite">` +
      `<svg viewBox="0 0 64 32" aria-hidden="true"><path id="${id}" d="M32 16C38 5 56 5 56 16S38 27 32 16 8 5 8 16 26 27 32 16" fill="none" stroke="rgba(255,255,255,0.07)" stroke-width="1.5"/>` +
      dot('gl-g', 1.8, -0.18, 0.25) + dot('gl-g', 2.2, -0.24, 0.5) + dot('gl-g gl-head', 2.8, -0.3, 1) + dot('gl-p', 3, -0.8, 1) +
      `</svg>${label ? `<span>${label}</span>` : ''}</div>`;
  }

  function boardDayKey() {
    return G.boardDay === 'today' ? dayKey() : dayKey(new Date(Date.now() - 86400000));
  }
  async function watchRow(r, from, day) {
    Sfx.init(); Sfx.click();
    const st = G.state;
    try {
      const code = await LB.replay(day || dayKey(), r);
      if (G.state !== st) return;
      startWatch(Object.assign(Replay.decode(code), { name: r.name }), from, { code });
    } catch (e) { if (G.state === st) toast('Replay unavailable'); }
  }
  async function openBoard(dayTab, join) {
    if (!LB.enabled) return;
    G.state = 'board'; G.boardDay = dayTab || G.boardDay || 'today';
    show('board');
    document.querySelectorAll('#board-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.day === G.boardDay));
    const day = boardDayKey();
    const stale = () => G.state !== 'board' || boardDayKey() !== day;
    $('board-title').textContent = `DAILY CHALLENGE #${dailyNumber(day)}`;
    const list = $('board-list'); list.innerHTML = '';
    const pinned = $('board-me'); pinned.innerHTML = ''; pinned.classList.add('hidden');
    const status = $('board-status');
    status.innerHTML = ghostLoader('Summoning players');
    status.classList.add('loading', 'fill');
    status.classList.remove('hidden');
    $('rename-form').classList.add('hidden');
    const rowEl = (r) => {
      const el = document.createElement('button');
      el.className = 'lb-row' + (r.is_me ? ' me' : '') + (r.rank <= 3 ? ` r${r.rank}` : '');
      el.innerHTML = `<span class="rk">${Number(r.rank) || ''}</span><span class="nm">${esc(r.name)}</span><span class="sc">${r.score.toLocaleString()}</span><span class="pl">${icon('play')}</span>`;
      el.dataset.tip = r.is_me ? 'Watch yourself' : `Watch ${r.name}`;
      el.onclick = () => watchRow(r, 'board', day);
      return el;
    };
    try {
      if (G.boardDay === 'today') await resendDaily();
      if (stale()) return;
      const rows = await LB.board(day, Save.data.player, 50);
      const mine = rows.some((r) => r.is_me) ? null : await LB.mine(day, Save.data.player);
      if (stale()) return;
      status.classList.remove('loading');
      status.classList.toggle('fill', !rows.length);
      rows.forEach((r, i) => {
        const li = document.createElement('li');
        li.style.animationDelay = Math.min(i, 12) * 22 + 'ms';
        li.appendChild(rowEl(r)); list.appendChild(li);
      });
      if (mine) { pinned.appendChild(rowEl(Object.assign(mine, { is_me: true }))); pinned.classList.remove('hidden'); }
      const played = rows.some((r) => r.is_me) || !!mine;
      const best = G.boardDay === 'today' && !played ? todayBest() : 0;
      if (best && !Save.data.name) status.innerHTML = `<button class="link" id="btn-join" data-tip="Get on the board">Add your name to join with ${best.toLocaleString()}</button>`;
      else if (best) status.innerHTML = `<span>Your ${best.toLocaleString()} isn't on the board yet</span><button class="link" id="btn-resend" data-tip="Send it again">Retry</button>`;
      else if (!rows.length) status.innerHTML = `<span>${G.boardDay === 'today' ? 'No runs yet. Be the first!' : 'No runs that day.'}</span>`;
      else if (!played && G.boardDay === 'today') status.innerHTML = '<span>Play today\'s challenge to get ranked</span>';
      else status.innerHTML = Save.data.name ? `<button class="link" id="btn-rename" data-tip="Be someone else">Rename ${esc(Save.data.name)}</button>` : '';
      const rn = $('btn-rename'); if (rn) rn.onclick = () => openRename(false);
      const jn = $('btn-join'); if (jn) jn.onclick = () => openRename(true);
      const rs = $('btn-resend'); if (rs) rs.onclick = () => { Sfx.click(); Save.data.daily.sent = ''; Save.save(); openBoard(); };
      if (join && jn) openRename(true);
    } catch (e) {
      console.warn(e);
      if (stale()) return;
      status.classList.remove('loading');
      status.textContent = 'Leaderboard offline. Try again later.';
    }
  }
  function openRename(join) {
    Sfx.click();
    $('board-status').classList.add('hidden');
    $('rename-form').classList.remove('hidden');
    const input = $('rename-input');
    const label = join ? 'Name for the leaderboard' : 'New leaderboard name';
    input.placeholder = label; input.setAttribute('aria-label', label);
    $('rename-form').querySelector('button').textContent = join ? 'Join' : 'Save';
    input.value = Save.data.name || '';
    input.focus(); input.select();
    if (join && !Save.data.seen.lb) toast($('lb-note').textContent, 4000);
  }
  function closeRename() {
    $('rename-form').classList.add('hidden');
    $('board-status').classList.remove('hidden');
  }
  const takenMsg = (n) => `<b>${esc(n)}</b> isn't available. Try another name`;
  async function claimName(n, form) {
    if (!TYPED_NAME_RE.test(n)) { toast(NAME_HINT); return false; }
    form.classList.add('busy');
    const free = await LB.nameFree(n, Save.data.player);
    form.classList.remove('busy');
    if (!free) { toast(takenMsg(n)); return false; }
    Save.data.name = n; Save.save();
    return true;
  }
  async function rename(e) {
    e.preventDefault();
    const form = $('rename-form');
    if (form.classList.contains('busy')) return;
    const n = $('rename-input').value.trim(), prev = Save.data.name;
    if (n === prev) { closeRename(); return; }
    if (!await claimName(n, form)) return;
    $('rename-input').blur();
    if (Save.data.daily.best && Save.data.daily.replay) {
      form.classList.add('busy');
      try { await submitDaily(); Side.refresh(); }
      catch (err) {
        if (LB.taken(err)) { Save.data.name = prev; Save.save(); toast(takenMsg(n)); }
        else console.warn(err);
      }
      form.classList.remove('busy');
    }
    if (G.state === 'board') openBoard();
  }
  const sendSig = () => `${Save.data.daily.best}|${Save.data.name}`;
  const unsent = () => { const d = Save.data; return !!(LB.enabled && d.name && d.daily.best && d.daily.replay && d.daily.sent !== sendSig()); };
  function todayBest() { const d = Save.data.daily; return d.day === dayKey() && d.best > 0 && d.replay ? d.best : 0; }
  let sending = null;
  function submitDaily() {
    const sig = sendSig();
    if (sending && sending.sig === sig) return sending.p;
    const p = sendDaily(sig).finally(() => { if (sending && sending.p === p) sending = null; });
    sending = { sig, p };
    return p;
  }
  async function sendDaily(sig) {
    const d = Save.data;
    if (!LB.enabled || !d.name || !d.daily.best || !d.daily.replay) return null;
    if (d.daily.sent === sig) {
      const m = await LB.mine(d.daily.day, d.player);
      if (m && m.score === d.daily.best && m.name === d.name) return m.rank;
    }
    const rep = Replay.decode(d.daily.replay);
    const v = Replay.verify(rep);
    const rank = await LB.submit({ player: d.player, name: d.name, day: rep.day, score: v.score, gems: v.gems, time: v.time, replay: d.daily.replay });
    if (d.daily.replay && rep.day === d.daily.day) d.daily.sent = sig;
    d.seen.lb = true; Save.save();
    return rank;
  }
  function dropName(n) {
    if (!n || Save.data.name !== n) return;
    Save.data.name = ''; Save.save();
    toast(takenMsg(n), 4000);
  }
  async function resendDaily() {
    if (!unsent()) return;
    const n = Save.data.name;
    try { await submitDaily(); }
    catch (e) { if (LB.taken(e)) dropName(n); else console.warn(e); }
  }
  function showNameForm(prefill) {
    $('lb-status').classList.add('hidden');
    $('name-form').classList.remove('hidden');
    $('name-input').value = prefill && TYPED_NAME_RE.test(prefill) ? prefill : '';
  }
  function lbLine(html, arr) { $('lb-status').innerHTML = `<span>${html}</span><span class="arr">${arr || 'Board ›'}</span>`; $('lb-status').dataset.tip = arr ? 'Send it again' : 'Open the leaderboard'; }
  async function showDailyRank() {
    $('lb-status').innerHTML = ghostLoader('Submitting your run', true);
    const n = Save.data.name;
    try { lbLine(`<b>#${await submitDaily()}</b> today`); Side.refresh(); }
    catch (e) {
      if (!LB.taken(e)) { console.warn(e); lbLine(esc(LB.why(e)), 'Retry ›'); return; }
      dropName(n);
      showNameForm(n);
    }
  }

  const SIDE_W = 300;
  const STAR = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, r = i % 2 ? 3.9 : 8.2; return `${(8 + Math.cos(a) * r).toFixed(2)},${(8 + Math.sin(a) * r).toFixed(2)}`; }).join(' ');
  function itemIcon(it, known) {
    const paint = known ? `fill="${it.color}"` : 'fill="none" stroke="currentColor" stroke-width="1.3"';
    const ring = known ? `fill="none" stroke="${it.color}" stroke-width="2" stroke-dasharray="3 2"` : 'fill="none" stroke="currentColor" stroke-width="1.3"';
    const ink = known ? it.color : 'currentColor';
    const own = { clock: `<circle cx="8" cy="8" r="6" fill="none" stroke="${ink}" stroke-width="1.4" stroke-dasharray="2.4 1.6"/><path d="M8 8 12 4.6" stroke="${ink}" stroke-width="2" stroke-linecap="round"/>`, wall: `<path d="M6 1h4v4.6H6zM6 10.4h4V15H6z" fill="${ink}"/>`, mirror: `<path d="M1 8h14" stroke="${ink}" stroke-width="1"/><path d="M4 5.6h8L8 1.4zM4 10.4h8L8 14.6z" fill="${ink}"/>`, shadow: `<path d="M1.5 8h6" stroke="${ink}" stroke-width="3" stroke-linecap="round"/><circle cx="11" cy="8" r="3.6" fill="${ink}"/>` };
    const shape = own[it.id] ? own[it.id] : it.kind === 'avoid' ? `<polygon points="${STAR}" fill="${known ? it.color : 'currentColor'}"/><circle cx="8" cy="8" r="2.5" fill="#12060d"/>` : it.kind === 'gate' ? `<circle cx="8" cy="8" r="5.6" ${ring}/>`
      : it.id === 'amber' ? `<ellipse cx="8" cy="8" rx="6.6" ry="4" ${known ? `fill="${it.color}" fill-opacity="0.35" stroke="${it.color}"` : paint}/>`
      : it.id === 'shard' ? `<path d="M8 4 10.4 8 8 12 5.6 8z" ${paint}/>` : it.id === 'fork' ? `<path d="M5 2.5 7.6 6.6 5 10.7 2.4 6.6zM11 5.3 13.6 9.4 11 13.5 8.4 9.4z" ${paint}/>` : `<path d="M8 1.6 12.6 8 8 14.4 3.4 8z" ${paint}/>`;
    return `<svg viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>`;
  }
  const Guide = {
    key: '', lists: [], rows: [], bars: {},
    known(it, drift) { return !it.fresh || !!(drift ? Save.data.drift.seen : Save.data.seen)[it.id]; },
    html(drift) {
      const items = drift ? DRIFT_ITEMS : ITEMS;
      const row = (it) => {
        const known = this.known(it, drift);
        return `<li class="gi ${it.kind}${known ? '' : ' unknown'}" data-id="${it.id}" style="--c:${it.color}">${itemIcon(it, known)}` +
          `<span class="gi-t"><b>${known ? it.name : '???'}</b><small>${known ? it.text : `Can appear ${it.from}`}</small></span><i class="gi-bar"><i></i></i></li>`;
      };
      const pick = (avoid) => items.filter((it) => (it.kind === 'avoid') === avoid).map(row).join('');
      return `${pick(false)}<li class="gi-avoid"><div class="gi-head"><b>AVOID</b><small>${drift ? 'Keep clear of these' : 'Skim past for points'}</small></div><ul>${pick(true)}</ul></li>`;
    },
    render() {
      const html = this.html(!!G.drift);
      this.lists = [$('guide-list'), $('pause-guide-list')];
      this.lists.forEach((ul) => { ul.innerHTML = html; });
      this.rows = this.lists.flatMap((ul) => [...ul.querySelectorAll('.gi')]);
      this.bars = {};
      this.key = '';
    },
    learn(id) {
      const d = Save.data;
      if (d.seen[id]) return false;
      d.seen[id] = true; Save.save();
      this.render();
      this.lists.forEach((ul) => { const li = ul.querySelector(`[data-id="${id}"]`); if (li) li.classList.add('new'); });
      return true;
    },
    tick(sim) {
      const live = !!(sim && sim.alive);
      const on = live ? [sim.gem && sim.gem.type !== 'gem' ? sim.gem.type : '', sim.trap ? sim.trap.type : '', sim.gate ? 'gate' : '', sim.shards.length ? 'shard' : '', sim.gem && sim.gem.alt ? 'fork' : ''] : [];
      const act = live ? {
        phase: sim.phasing && sim.phaseLen ? (sim.phaseUntil - sim.step) / sim.phaseLen : 0, stasis: sim.frozen ? (sim.stasisUntil - sim.step) / (sim.stasisLen || C.STASIS_TIME * C.HZ) : 0, haste: sim.hasted ? (sim.hasteUntil - sim.step) / (C.HASTE_TIME * C.HZ) : 0,
        warp: sim.warping ? (sim.warpUntil - sim.step) / (sim.warpLen || C.WARP_TIME * C.HZ) : 0, hunt: sim.hunting ? (sim.huntUntil - sim.step) / sim.huntLen : 0, blackout: sim.blacked ? (sim.blackUntil - sim.step) / (C.BLACKOUT_TIME * C.HZ) : 0, volt: sim.voltOn ? (sim.voltUntil - sim.step) / ((C.VOLT_ARM + C.VOLT_TIME) * C.HZ) : 0, spare: sim.spares > 0 ? 1 : 0,
      } : {};
      const key = on.join() + '|' + Object.keys(act).filter((k) => act[k] > 0).join();
      if (key !== this.key) {
        this.key = key;
        for (const li of this.rows) {
          li.classList.toggle('on', on.includes(li.dataset.id));
          li.classList.toggle('act', act[li.dataset.id] > 0);
        }
      }
      for (const id in act) {
        if (!(act[id] > 0)) continue;
        const bar = this.bars[id] || (this.bars[id] = $('guide-list').querySelector(`[data-id="${id}"] .gi-bar i`));
        if (bar) bar.style.transform = `scaleX(${act[id].toFixed(3)})`;
      }
    },
  };
  const Side = {
    rows: null, mine: null, err: false, busy: false, timer: 0, key: '', liveRank: 0, flashUntil: 0, lastDraw: 0,
    get wide() { return window.innerWidth >= 980 && window.innerHeight >= 560; },
    get railed() { return this.wide && !G.drift && !['menu', 'goals', 'fieldguide', 'shop', 'board', 'settings', 'records', 'journey', 'museum', 'boot'].includes(G.state); },
    get visible() { return LB.enabled && this.railed; },
    get warm() { return this.visible || (LB.enabled && this.wide && !G.drift && G.state === 'menu'); },
    get live() { return G.daily && G.sim && ['ready', 'play', 'dying', 'continue', 'pause'].includes(G.state); },
    layout() {
      const wide = this.wide;
      document.body.classList.toggle('wide', wide);
      Render.sideW = wide ? SIDE_W : 0;
      Render.resize();
      if (DriftPlay) DriftPlay.resize();
      if (G.state === 'museum') PS.DriftMuseum.resize();
      this.sync();
      bareArena();
      fit(true);
    },
    sync() {
      $('rail').classList.toggle('hidden', !this.railed);
      $('side').classList.toggle('hidden', !this.visible);
      if (this.visible) this.render(true);
    },
    start() {
      this.layout();
      this.refresh();
      const poll = (+flag('poll') || num(cfg.lbPollSec, 60)) * 1000;
      clearInterval(this.timer);
      this.timer = setInterval(() => this.refresh(), poll);
    },
    get idle() { return !!(G.sim && !G.daily && !G.watch && ['ready', 'play', 'dying', 'continue', 'pause'].includes(G.state)); },
    async refresh() {
      if (!this.warm || document.hidden || this.idle) return;
      if (this.busy) { this.again = true; return; }
      this.busy = true;
      const day = dayKey();
      try {
        await resendDaily();
        const rows = await LB.board(day, Save.data.player, 50, num(cfg.lbSideVerify, 12));
        this.mine = rows.some((r) => r.is_me) ? null : await LB.mine(day, Save.data.player);
        this.rows = rows; this.day = day; this.err = false;
      } catch (e) { console.warn(e); this.err = true; }
      this.busy = false;
      this.render(true);
      if (this.again) { this.again = false; this.refresh(); }
    },
    entries() {
      const others = (this.rows || []).filter((r) => !r.is_me);
      let me = null;
      if (this.live) me = { name: Save.data.name || 'You', score: G.sim.score, is_me: true, live: true };
      else me = (this.rows || []).find((r) => r.is_me) || (this.mine && Object.assign({ is_me: true }, this.mine)) || null;
      const all = others.slice();
      if (me) {
        let i = all.findIndex((r) => r.score < me.score);
        if (i < 0) i = all.length;
        all.splice(i, 0, me);
      }
      const idx = me ? all.indexOf(me) : -1;
      const pinnedMine = me && !me.live && this.mine && me.rank && others.length >= 50;
      const beyond = me && me.live && idx === all.length - 1 && others.length >= 50;
      let rankAt = 0;
      for (let i = 0; i < all.length; i++) {
        if (i === 0 || all[i].score !== all[i - 1].score) rankAt = i + 1;
        all[i].dispRank = all[i] === me && pinnedMine ? me.rank : rankAt;
      }
      if (beyond) me.dispRank = others.length + '+';
      const keep = new Set();
      const top = idx >= 0 && idx < 7 ? 8 : (idx < 0 ? 10 : 3);
      for (let i = 0; i < Math.min(top, all.length); i++) keep.add(i);
      if (idx >= 0) for (let i = Math.max(0, idx - 2); i <= Math.min(all.length - 1, idx + 1); i++) keep.add(i);
      const out = [];
      let prev = -1;
      [...keep].sort((a, b) => a - b).forEach((i) => {
        const jump = all[i] === me && pinnedMine;
        if (prev >= 0 && (i > prev + 1 || jump)) out.push({ gap: true });
        out.push(all[i]); prev = i;
      });
      if (idx < 0 && !this.live && all.length > top) out.push({ gap: true });
      return { out, me, idx, all, beyond };
    },
    render(force) {
      if (!this.visible) return;
      const now = performance.now();
      if (!force && now - this.lastDraw < 200) return;
      this.lastDraw = now;
      const body = $('side-body'), foot = $('side-foot');
      $('side-num').textContent = '#' + dailyNumber();
      $('side').classList.toggle('is-live', !!this.live);
      if (!this.rows) {
        if (this.key !== 'load') { this.key = 'load'; body.innerHTML = this.err ? '<p class="side-empty">Leaderboard offline</p>' : ghostLoader('Summoning players'); foot.innerHTML = ''; }
        return;
      }
      const { out, me, idx, all, beyond } = this.entries();
      const join = !me && !Save.data.name && !!todayBest();
      if (this.live && me) {
        const r = typeof me.dispRank === 'number' ? me.dispRank : 999;
        if (this.liveRank && r < this.liveRank && G.state === 'play') { this.flashUntil = now + 700; Sfx.pass(); }
        this.liveRank = r;
      } else this.liveRank = 0;
      const flash = now < this.flashUntil;
      const key = JSON.stringify(out.map((r) => r.gap ? '-' : [r.dispRank, r.name, r.score, !!r.is_me])) + flash + !!this.live;
      if (key !== this.key || force) {
        this.key = key;
        if (!all.length) body.innerHTML = '<p class="side-empty">No runs yet today.<br>Be the first!</p>';
        else body.innerHTML = out.map((r, i) => r.gap ? '<div class="sr gap">···</div>' :
          `<button class="sr${r.is_me ? ' me' : ''}${r.live ? ' live' : ''}${r.is_me && flash ? ' flash' : ''}${r.dispRank <= 3 ? ' r' + r.dispRank : ''}" data-i="${i}" ${r.rid || r.replay ? '' : 'disabled'}>` +
          `<span class="rk">${r.dispRank}</span><span class="nm">${esc(r.is_me && r.live ? (Save.data.name || 'You') : r.name)}</span><span class="sc">${r.score.toLocaleString()}</span></button>`).join('');
        body.querySelectorAll('button.sr').forEach((b) => {
          const r = out[+b.dataset.i];
          if (r && (r.rid || r.replay) && !this.live) { b.onclick = () => watchRow(r, 'menu', this.day); b.dataset.tip = r.is_me ? 'Watch yourself' : `Watch ${r.name}`; }
        });
      }
      let f;
      if (this.live && me) {
        const above = all[idx - 1];
        f = beyond ? `<span class="target"><b>+${(above.score - me.score + 1).toLocaleString()}</b> to reach the top ${all.length - 1}</span>`
          : above ? `<span class="target"><b>+${(above.score - me.score + 1).toLocaleString()}</b> to pass ${esc(above.name)}</span>` : '<span class="target top">You\'re #1 today</span>';
      } else f = `<button class="side-more" id="side-more" data-tip="${join ? 'Get on the board' : 'See everyone'}">${join ? 'Add your name to join ›' : 'Full leaderboard ›'}</button>`;
      if (foot.dataset.f !== f) { foot.dataset.f = f; foot.innerHTML = f; const m = $('side-more'); if (m) m.onclick = () => { Sfx.init(); Sfx.click(); openBoard('today', !Save.data.name); }; }
    },
  };

  function renderOverBoard() {
    const on = G.daily && LB.enabled && G.run.score > 0;
    $('over-lb').classList.toggle('hidden', !on);
    $('lb-note').classList.toggle('hidden', !on || !!Save.data.seen.lb);
    if (!on) return;
    const named = !!Save.data.name;
    $('name-form').classList.toggle('hidden', named);
    $('lb-status').classList.toggle('hidden', !named);
    if (!named) return;
    showDailyRank();
  }

  const RaceCache = { code: '', track: null, busy: false };
  function raceTrack(seed) {
    const d = Save.data;
    if (!d.daily.replay || d.daily.day !== G.runDay) return null;
    if (RaceCache.code !== d.daily.replay) {
      RaceCache.code = d.daily.replay; RaceCache.track = null;
      try {
        const rep = Replay.decode(d.daily.replay);
        const tr = rep.daily && !rep.haunt && rep.day === G.runDay ? Replay.trackSync(rep, Replay.HAUNT_STEPS) : null;
        if (tr) RaceCache.track = Object.assign(tr, { seed: rep.seed });
      } catch (e) {}
    }
    const t = RaceCache.track;
    return t && t.scores && t.seed === seed ? t : null;
  }
  const yieldNow = () => new Promise((r) => setTimeout(r, 0));
  async function warmRace() {
    const code = Save.data.daily.replay;
    if (RaceCache.busy || !code || RaceCache.code === code) return;
    RaceCache.busy = true;
    try {
      const rep = Replay.decode(code);
      if (!rep.daily || rep.haunt || rep.day !== dayKey() || rep.steps > Replay.HAUNT_STEPS) return;
      const p = new Replay.Player(rep), scores = new Int32Array(rep.steps + 1);
      let n = 0;
      while (p.step()) {
        p.sim.events.length = 0; scores[p.sim.step] = p.sim.score;
        if (++n % 1500 === 0) { await yieldNow(); if (RaceCache.code === code) return; }
      }
      if (RaceCache.code === code || p.sim.alive) return;
      const sm = p.sim;
      RaceCache.code = code;
      RaceCache.track = { hx: sm.hx.slice(0, sm.step + 1), hy: sm.hy.slice(0, sm.step + 1), end: sm.step, score: sm.score, scores: scores.slice(0, sm.step + 1), seed: rep.seed };
    } catch (e) {
    } finally { RaceCache.busy = false; }
  }
  function logScore() {
    const s = G.sim;
    if (s.step >= G.scoreLog.length) { const n = new Int32Array(G.scoreLog.length * 2); n.set(G.scoreLog); G.scoreLog = n; }
    G.scoreLog[s.step] = s.score;
  }
  function forceItem(sim) {
    const f = G.force, fresh = sim.gem && sim.gem.type === 'gem' && sim.gem.born === sim.step;
    if (!sim.alive || sim.gems < 1) return;
    if (['rewind', 'phase', 'stasis', 'warp', 'spare', 'hunt'].includes(f) && fresh && sim.gems % 2) {
      sim.gem.type = f;
      for (const e of sim.events) if (e.type === 'gemSpawn') e.gemType = f;
    }
    if (TRAP_COL[f] && !sim.trap && sim.gem) sim.spawnTrap(f);
    if (f === 'gate' && fresh && !sim.gate) sim.spawnGate();
    if (f === 'fork' && fresh && !sim.gem.alt) sim.forkGem();
    if (f === 'shard' && !sim.shards.length && sim.step % 90 === 0) {
      const sh = { x: Math.max(30, Math.min(C.W - 30, sim.x + Math.cos(sim.angle) * 90)), y: Math.max(30, Math.min(C.H - 30, sim.y + Math.sin(sim.angle) * 90)), born: sim.step, life: C.SHARD_LIFE * C.HZ, n: 0 };
      sim.shards.push(sh);
      sim.emit('shardSpawn', { x: sh.x, y: sh.y, n: 0 });
    }
  }
  function stepRun(t, silent) {
    G.rec.push(t);
    G.sim.update(t);
    if (G.force) forceItem(G.sim);
    logScore();
    handleEvents(G.sim, silent);
    tallyStep(G.sim, G.tally);
    if (G.stage) stageStep();
    if (G.sim.step % 12 === 0 || !G.sim.alive) checkMissions(silent);
  }
  const FREE = { open: ['wraps'], hunt: ['caught', 'combo'] };
  function newTally() { return { clean: 0, early: 0, combo: 0, crowd: 0, burst: 0, powers: 0, close: [] }; }
  function tallyStep(s, t) {
    if (!s.trapHits) t.clean = s.score;
    if (s.step <= 30 * C.HZ) t.early = s.gems;
    if (s.combo > t.combo) t.combo = s.combo;
    if (s.ghosts.length >= 8) t.crowd++;
  }
  function tallyClose(t, step) {
    t.close.push(step);
    while (step - t.close[0] > 5 * C.HZ) t.close.shift();
    if (t.close.length > t.burst) t.burst = t.close.length;
  }
  function runStats() {
    const s = G.sim, t = G.tally, st = G.stage;
    const out = { score: s.score, gems: s.gems, grazes: s.grazes, time: s.time, bestChain: s.bestChain, ghosts: s.maxGhosts, rewinds: s.rewinds, skims: s.skims, freezes: s.freezes,
      chapter: s.chapter, shards: s.shardsGot, wraps: s.wraps, spares: s.sparesGot, caught: s.caught, perks: s.perks.length,
      clean: t.clean, early: t.early, combo: t.combo, crowd: Math.floor(t.crowd / C.HZ), burst: t.burst, powers: t.powers, medals: st ? st.fresh : 0 };
    if (!st) return out;
    out.perks -= (st.def.perks || []).length;
    for (const key of stageMods(st.def, st.round).flatMap((m) => FREE[m] || []).concat(st.def.free || [])) out[key] = 0;
    return out;
  }
  function checkMissions(silent) {
    Save.checkMissions(runStats()).forEach((m, i) => {
      if (silent) return;
      Render.float(G.sim.x, G.sim.y - 70 - i * 24, `MISSION DONE +${m.reward}`, '#ffe45c', 18, 1.6);
      Sfx.mission();
    });
  }

  function startDrift(opts) { withDrift(() => flyDrift(opts)); }
  function flyDrift(opts) {
    G.sim = null; G.watch = null; G.haunt = null; G.stage = null; G.race = null; G.kill = null; G.daily = false;
    G.drift = true; G.state = 'drift';
    document.body.classList.add('drift');
    $('hint').classList.add('hidden');
    DriftPlay.begin(opts || {});
    Guide.render();
    show(null);
  }
  function openMuseum(from, era) {
    withDrift(() => {
      const tabbed = from === 'records';
      G.museumFrom = from; G.state = 'museum';
      $('mu-tabs').classList.toggle('hidden', !tabbed);
      $('museum').classList.toggle('still', tabbed);
      $('museum').classList.toggle('tabbed', tabbed);
      $('mu-head').textContent = tabbed ? 'RECORDS' : 'MUSEUM';
      show('museum');
      PS.DriftMuseum.open(era === undefined ? DriftPlay.eraNow() : era);
    });
  }
  function flyFrom(era) {
    const kept = G.drift && G.museumFrom === 'pause' ? DriftPlay.bank() : null;
    startDrift({ era });
    if (kept) toast(`Last flight kept: <b>+${kept.earned.toLocaleString()}</b>${COIN}`, 3200);
  }
  function closeMuseum() {
    const from = G.museumFrom;
    PS.DriftMuseum.close();
    if (from === 'pause' && G.drift) { G.state = 'pause'; show('pause'); }
    else if (from === 'flight' && G.drift) { G.state = 'flight'; show('flight'); }
    else goMenu();
  }
  function settleDrift(flight) {
    const res = Save.applyDrift(flight), news = newsOf(res), list = $('fl-news');
    G.state = 'flight'; G.overAt = performance.now();
    if (res.eraUp) { news.unshift(`New era: <b>${res.eraUp.name}</b>`); G.eraFlash = true; setTimeout(() => Sfx.era(), 450); }
    if (flight.round) news.unshift('Once around time: <b>a mark in your museum</b>');
    list.classList.toggle('hidden', !news.length);
    list.innerHTML = newsList(news);
    return { best: res.best, was: res.was, news: news.length, earned: res.coins + res.completed.reduce((a, m) => a + m.reward, 0) + res.logged.reduce((a, e) => a + e.reward, 0) };
  }

  function startRun(daily, haunt, stage) {
    leaveDrift();
    G.haunt = haunt || null;
    G.stage = stage || null;
    G.daily = !haunt && !stage && !!daily;
    G.runDay = dayKey();
    const seed = stage ? stage.seed : haunt ? haunt.rep.seed : flag('seed') ? +flag('seed') >>> 0 : G.daily ? dailySeed(G.runDay) : (Math.random() * 2 ** 32) >>> 0;
    const fr = +flag('rules');
    const rules = fr >= 1 && fr < RULES ? fr : G.daily ? rulesFor(G.runDay) : RULES;
    G.sim = stage ? stageSim(Sim, stage.def, stage.round, stage.tracks, seed) : new Sim(seed, rules, G.daily ? flag('twist') || twistFor(G.runDay) : '');
    if (stage) {
      const foes = [G.sim.haunt].concat(G.sim.pack.map((p) => p.track)).filter(Boolean).map((track) => ({ track, label: `ROUND ${track.round}` }));
      stage.foe = foes[0] || null; stage.pack = foes.slice(1);
    }
    G.tally = newTally();
    applyLook();
    if (haunt) G.sim.haunt = haunt.track;
    G.rec = new Replay.Recorder();
    if (!G.scoreLog) G.scoreLog = new Int32Array(1 << 15);
    G.scoreLog[0] = 0;
    G.watch = null;
    G.acc = 0;
    G.nem = stage ? null : Save.nemesis(); G.killers = []; G.lastKill = null; G.kill = null; G.nemSpawn = -1;
    G.race = G.daily && Save.data.raceFx ? raceTrack(seed) : null;
    G.paceKey = null;
    releaseInput();
    setLook(Save.skin(), Save.ghost().color);
    resetFx();
    G.mode = stage ? (stage.def.boss ? `ROUND ${stage.round}` : `STAGE ${stageNo(stage.def)}`) : haunt ? 'HAUNT' : G.daily ? `DAILY #${dailyNumber(G.runDay)}` : '';
    if (G.daily) warmPar();
    G.hud.mode = $('hud-mode').textContent = G.mode;
    $('pace').className = 'pace' + (haunt ? ' haunt' : '');
    if (G.race || G.haunt || G.stage) updatePace();
    toReady();
    if (G.bot) {
      beginPlay();
      const ff = +flag('ff') || 0;
      for (let i = 0; i < ff * C.HZ && G.sim.alive && !(G.stage && G.stage.end); i++) stepRun(G.sim.botTurn(), true);
      if (!G.sim.alive) {
        onDeath();
        const go = flag('go');
        if (go === 'continue') afterDeath(); else if (go === 'over') finishRun();
      } else if (G.stage && G.stage.end) onClear();
      if (flag('once') === '1') G.bot = false;
    }
  }
  function hName(start) { return (G.haunt && G.haunt.name) || (start ? 'Your friend' : 'your friend'); }
  function toReady() {
    G.state = 'ready'; show(null);
    const hint = $('hint'), extra = $('hint-extra');
    hint.classList.remove('hidden');
    hint.classList.toggle('first', !Save.data.tutorialDone);
    let html = '';
    const tw = TWISTS[G.sim.twist];
    if (G.stage) {
      const st = G.stage, b = st.def.boss;
      const last = lastRound(st), ask = roundGoal(st.def).text(last ? st.def.at[Math.min(2, st.had)] : roundTarget(st.def, st.round)), hunt = st.tracks.length;
      if (st.round > 1) html = `<b class="v">Round ${st.round}.</b> ${ask}${last ? ` for ${MEDALS[Math.min(2, st.had) + 1].toLowerCase()}` : ''}. ${hunt > 1 ? `Your last ${hunt} rounds hunt you, one after the other.` : 'The violet ghost is your round 1. It leaves a second after you.'}${st.def.last && last ? ' <b>The walls are live.</b>' : ''}`;
      else html = `<b class="v">${st.def.name}</b>. ${ask}${b ? st.def.loop ? ' to close the loop' : ' to face yourself' : ` for ${MEDALS[Math.min(2, st.had) + 1].toLowerCase()}`}.${st.def.tip ? `<br>${st.def.tip}` : ''}`;
    } else if (G.sim.step === 0 && G.haunt) html = `<b class="v">${esc(hName(true))}</b> is the violet ghost. Same start as you, deadly after a second, so take a different path. Outlive their run to beat them.`;
    else if (G.sim.step === 0 && G.race && !Save.data.seen.race) html = 'The white ring marked <b>YOUR BEST</b> is your best run today. It can\'t hurt you. The pill up top shows if you\'re ahead.';
    else if (G.sim.step === 0 && tw) html = `Today's twist: <b class="v">${tw.name}</b>. ${tw.text}.`;
    extra.innerHTML = html;
    extra.classList.toggle('hidden', !html);
  }
  function beginPlay() {
    G.state = 'play'; G.acc = 0;
    $('hint').classList.add('hidden');
    const d = Save.data;
    if (!d.tutorialDone || (G.race && !d.seen.race) || (G.haunt && !d.seen.haunt)) {
      d.tutorialDone = true;
      if (G.race) d.seen.race = true;
      if (G.haunt) d.seen.haunt = true;
      Save.save();
    }
    setTimeout(() => Music.arm(), 500);
  }
  function onDeath() {
    stickUp();
    G.state = 'dying'; G.slow = DYING;
  }
  function onClear() {
    stickUp();
    G.state = 'clear'; G.slow = CLEAR;
  }
  function skipDeath() {
    if (G.state === 'dying' && G.slow < DYING - SKIP_AFTER) afterDeath();
    else if (G.state === 'clear' && G.slow < CLEAR - SKIP_AFTER) afterClear();
  }
  function killCam(sim, n, wall) {
    if (wall) return { k: sim.step, x: sim.x, y: sim.y, wall: true, age: 0, title: 'LIVE WALL', text: 'walls were live' };
    const g = n > 0 && sim.ghosts.find((x) => x.n === n);
    if (!g) return null;
    const k = sim.gIdx(g);
    return { k, base: g.base, age: 0, title: `PAST YOU #${n}`, text: `your move at ${(k / C.HZ).toFixed(1)}s` };
  }
  function updatePace() {
    let key, txt, cls = '', lead = '';
    if (G.stage) {
      const st = G.stage, d = st.def, v = st.value, first = !lastRound(st), m = first ? 0 : stageMedal(d, v);
      const to = first ? roundTarget(d, st.round) : d.at[aim(st, m)];
      key = v + '/' + to;
      if (key === G.paceKey) return;
      txt = `${Math.min(v, to).toLocaleString()} / ${to.toLocaleString()} ${roundGoal(d).name}`;
      cls = first ? ' haunt' : ` md m${aim(st, m) + 1}`;
    } else if (G.race) {
      const tr = G.race, diff = G.sim.score - tr.scores[Math.min(G.sim.step, tr.end)];
      key = diff;
      if (key === G.paceKey) return;
      txt = diff > 0 ? `${diff.toLocaleString()} ahead of your best` : diff < 0 ? `${(-diff).toLocaleString()} behind your best` : 'Level with your best';
      cls = diff > 0 ? ' up' : diff < 0 ? ' down' : '';
      if (diff) lead = icon(diff > 0 ? 'up' : 'down');
    } else if (G.haunt) {
      const left = G.haunt.track.end - G.sim.step;
      key = left > 0 ? Math.ceil(left / C.HZ) : -1;
      if (key === G.paceKey) return;
      txt = left > 0 ? `Outlive ${hName(true)}: ${key}s to go` : `You outlived ${hName(false)}`;
      cls = left > 0 ? ' haunt' : ' haunt up';
    } else return;
    G.paceKey = key;
    const el = $('pace');
    el.innerHTML = G.stage ? icon('medal') + txt : lead + esc(txt);
    el.className = 'pace' + cls;
  }
  function afterDeath() {
    const s = G.sim;
    if (s.canRevive && !G.stage) {
      G.state = 'continue'; G.contTimer = 5;
      const spare = s.revived;
      $('btn-revive').classList.toggle('spare', spare);
      $('revive-sub').textContent = spare ? 'uses your spare · clears nearby ghosts' : s.spares ? 'clears nearby ghosts · spare kept' : 'clears nearby ghosts';
      $('cont-score').textContent = s.score.toLocaleString();
      $('cont-best').textContent = s.score > Save.data.best ? 'New best run' : `${(Save.data.best - s.score + 1).toLocaleString()} points from your best`;
      $('continue').classList.add('locked');
      setTimeout(() => $('continue').classList.remove('locked'), 550);
      show('continue');
    } else finishRun();
  }
  function revive() {
    if (G.state !== 'continue') return;
    const sim = G.sim;
    if (sim.revive()) { handleEvents(sim, false); G.paceKey = null; toReady(); }
    else finishRun();
  }
  function encodeRun(name) {
    const s = G.sim;
    return Replay.encode({
      rules: s.rules, daily: G.daily, haunt: !!G.haunt, seed: s.seed, dailyNumber: dailyNumber(G.runDay),
      skin: G.skin.id, ghost: Save.data.ghostSkin, name: name || Save.data.name || '', score: s.score,
    }, G.rec);
  }
  function killLine(n, wasNem) {
    const k = Save.kills(n), now = Save.nemesis();
    if (k <= 1) return pick(FIRST_KILL);
    if (wasNem) return pick(NEMESIS_KILL)(k);
    if (now && now.n === n) return k === 2 ? `That's twice. Past You #${n} is now your nemesis.` : `Past You #${n} is your new nemesis. ${k} kills.`;
    return pick(REPEAT_KILL)(k);
  }
  function overTitle() {
    const s = G.sim, kill = G.lastKill || {}, n = kill.ghost || 0;
    const wasNem = !!(G.nem && G.nem.n === n);
    const killed = kill.wall ? 'THE WALLS WERE LIVE' : n ? `KILLED BY ${wasNem ? 'YOUR NEMESIS' : 'PAST YOU'} #${n}` : 'YOUR PAST CAUGHT UP';
    if (G.stage) {
      const st = G.stage, d = st.def, by = kill.haunt ? `Round ${kill.round} you` : n ? `Past You #${n}` : '';
      const after = st.end === 'time' ? 'Time ran out.' : st.end === 'miss' ? 'A gem burnt out.' : by ? `${by} got you after that.` : 'The walls got you after that.';
      if (st.end === 'win') return ['STAGE CLEARED', d.boss ? 'You beat yourself. Nobody else could.' : 'Gold. Nothing left to prove here.', ''];
      if (d.loop && st.round > 1) return [`${st.round - 1} ROUND${st.round === 2 ? '' : 'S'} CLEARED`, `${by || 'A live wall'} got you in round ${st.round}.`, ''];
      if (st.fresh) return [`${MEDALS[st.medal].toUpperCase()} WON`, after, ''];
      if (st.end === 'time') return ['TIME IS UP', pick(TIME_OUT), ''];
      if (st.end === 'miss') return ['MISSED ONE', pick(MISSED), ''];
      if (kill.haunt) return [`ROUND ${kill.round} YOU GOT YOU`, pick(BOSS_KILL), ''];
      return [n ? `KILLED BY PAST YOU #${n}` : killed, kill.wall ? pick(WALL_KILL) : '', ''];
    }
    if (!G.haunt) return [killed, kill.wall ? pick(WALL_KILL) : n ? (Save.data.games === 1 && !G.daily ? FIRST_EXPLAIN : killLine(n, wasNem)) : '', ''];
    const tr = G.haunt.track, who = hName(true), t = s.time.toFixed(1);
    if (kill.haunt) return [`${who.toUpperCase()} GOT YOU AT ${t}S`, pick(HAUNT_KILL), `${who} got me at ${t}s`];
    if (s.step > tr.end) return [`YOU OUTLIVED ${who.toUpperCase()}`, `${who} lasted ${tr.time.toFixed(1)}s. You lasted ${t}s.` + (n ? ` Past You #${n} got you after.` : ''), `I outlived ${who}: ${tr.time.toFixed(1)}s vs my ${t}s`];
    return [killed, `${who} lasted ${tr.time.toFixed(1)}s. You made it to ${t}s.`, `${who} outlasted me: ${tr.time.toFixed(1)}s vs my ${t}s`];
  }
  function sparkSvg(scores) {
    const W = 132, H = 34, n = scores.length, max = Math.max(1, ...scores);
    const x = (i) => (n === 1 ? W / 2 : 4 + (i * (W - 8)) / (n - 1)), y = (v) => H - 4 - (v / max) * (H - 8);
    const pts = scores.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const lx = x(n - 1).toFixed(1), ly = y(scores[n - 1]).toFixed(1);
    return `<polyline points="${pts}" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="3.4"/>`;
  }
  function renderForm(on) {
    const box = $('rec-form'), normal = Save.formList('normal'), daily = Save.formList('daily');
    const mode = normal.length < 2 && daily.length > 1 ? 'daily' : 'normal', list = mode === 'daily' ? daily : normal;
    box.classList.toggle('hidden', !on || list.length < 2);
    if (!on || list.length < 2) return;
    const st = PS.formStats(list), n = st.scores.length;
    $('form-svg').innerHTML = sparkSvg(st.scores);
    $('form-label').textContent = `YOUR FORM · LAST ${n} ${mode === 'daily' ? 'DAILY RUNS' : 'RUNS'}`;
    const line = $('form-line');
    line.textContent = st.line || `${5 - n} more run${5 - n === 1 ? '' : 's'} to see your trend`;
    line.className = st.tone ? 'f-' + st.tone : '';
  }
  const logNews = (e) => `Logbook: ${e.name} <b>+${e.reward}</b>${COIN}`;
  function renderEarned() {
    $('st-coins').textContent = '+' + G.earned.toLocaleString();
    renderUnlock(true);
  }
  const STAGE_NEWS = (i) => (i === ERAS.length - 1 ? 'The <b>Time Loop</b> is open' : `<b>${ERAS[i].name}</b> stages are open`);
  const newsOf = (res) => res.ships.map((x) => `New ship: <b>${x.name}</b>`)
    .concat(res.shapes.map((x) => `New rift shape: <b>${x.name}</b>`), res.songs.map((x) => `New song: <b>${x.name}</b>`), res.skins.map((x) => `New trail: <b>${x.name}</b>`))
    .concat(res.nemesisBonus ? [`Outlasted nemesis #${G.nem.n} <b>+${res.nemesisBonus}</b>${COIN}`] : [])
    .concat(res.logged.map(logNews), res.completed.map((m) => `${m.text} <b>+${m.reward}</b>${COIN}`));
  function newsList(news) {
    const max = 3, more = news.length - max;
    return news.slice(0, more > 0 ? max - 1 : max).map((h) => `<li>${h}</li>`).join('') + (more > 0 ? `<li class="more">and ${more + 1} more</li>` : '');
  }
  function renderGoal(news) {
    const box = $('over-goal'), list = $('over-news');
    list.classList.toggle('hidden', !news.length);
    list.innerHTML = newsList(news);
    box.classList.toggle('hidden', !!news.length);
    if (news.length) return;
    const g = G.goal = Save.closest(G.stage && G.stage.def.id);
    box.disabled = g.kind !== 'stage';
    $('goal-label').textContent = box.disabled ? 'CLOSEST GOAL' : 'PLAY THIS STAGE ›';
    $('goal-text').textContent = g.text;
    $('goal-note').innerHTML = g.reward ? `${g.note}<b>+${g.reward}</b>${COIN}` : g.note;
    $('goal-bar').style.width = Math.round(Math.min(1, g.frac) * 100) + '%';
  }
  function finishRun() {
    const s = G.sim;
    const stage = G.stage;
    G.replayCode = stage ? '' : encodeRun();
    G.run = Object.assign(runStats(), {
      replay: G.replayCode, dailyNumber: G.daily ? dailyNumber(G.runDay) : 0,
      killers: stage ? [] : G.killers.slice(), nemesisN: G.nem ? G.nem.n : 0, nemesisSpawnSec: G.nemSpawn >= 0 ? G.nemSpawn / C.HZ : -1,
    });
    let stageScore = 0, stageUp = false;
    if (stage) {
      stageScore = stage.def.loop ? stage.round - 1 : stage.value;
      stageUp = (stage.def.loop || lastRound(stage)) && stageScore > stage.best;
      if (stageUp) Save.noteStage(stage.def.id, stageScore);
      Object.assign(G.run, { earlierSec: stage.sec, earlierScore: stage.score, earlierGems: stage.gems });
    }
    const res = Save.applyRun(G.run, G.daily, G.runDay, { haunt: !!G.haunt, stage: !!stage });
    if (res.dailyBest) {
      RaceCache.code = G.replayCode;
      RaceCache.track = { hx: s.hx.slice(0, s.step + 1), hy: s.hy.slice(0, s.step + 1), end: s.step, score: s.score, scores: G.scoreLog.slice(0, s.step + 1), seed: s.seed };
    }
    G.state = 'over'; G.overAt = performance.now();
    const [title, sub, line] = overTitle();
    G.shareLine = line;
    $('over-title').textContent = title;
    $('over-title').className = stage && (stage.end === 'win' || stage.fresh) ? `won m${stage.medal}` : '';
    $('over-sub').textContent = sub;
    $('over-sub').classList.toggle('hidden', !sub);
    $('over-mode').textContent = stage ? `${ERAS[stage.def.era].name.toUpperCase()} · ${stage.def.name.toUpperCase()}` : G.haunt ? `HAUNT · ${hName(true).toUpperCase()}` : G.daily ? `DAILY #${dailyNumber(G.runDay)}` : '';
    $('over-score').textContent = '0';
    countUp($('over-score'), stage ? stageScore : s.score, 700);
    const best = $('over-best');
    best.className = 'best-line' + (res.newBest || res.dailyBest || (stageUp && stage.best) ? ' newbest' : '');
    best.textContent = stage ? `${stageUp && stage.best ? 'NEW BEST · ' : ''}${GOALS[stage.def.goal].name}${stage.def.boss && !stage.def.loop ? ` in round ${stage.round}` : ''}${!stageUp && stage.best ? ` · best ${stage.best.toLocaleString()}` : ''}` : G.haunt ? 'Haunt runs don\'t count toward your best' : res.newBest ? 'NEW BEST' : res.dailyBest ? 'DAILY BEST' : `Best ${Save.data.best.toLocaleString()}`;
    const eraEl = $('over-era');
    eraEl.classList.toggle('hidden', !res.eraUp);
    if (res.eraUp) {
      eraEl.textContent = `NEW ERA · ${res.eraUp.name.toUpperCase()}`;
      G.eraFlash = true;
      applyLook();
      setTimeout(() => { Sfx.era(); Render.flashScreen('#ffd23f', 0.25); }, 450);
    }
    $('st-gems').textContent = s.gems;
    $('st-chain').textContent = '×' + Math.min(s.bestChain + 1, C.MAX_MULT);
    $('st-chapter').textContent = s.chapter;
    renderOverMedal(res);
    $('st-time').textContent = s.time.toFixed(1) + 's';
    G.earned = res.coins + res.completed.reduce((a, m) => a + m.reward, 0) + res.logged.reduce((a, e) => a + e.reward, 0) + (stage ? stage.coins : 0);
    renderEarned();
    const news = G.news = (stage && stage.opened ? [STAGE_NEWS(stage.opened)] : []).concat(stage ? stage.gifts.map((x) => `New ${x.kind}: <b>${x.name}</b>`) : [], newsOf(res));
    renderGoal(news);
    if (news.length) setTimeout(() => Sfx.coin(), 700);
    renderAgain();
    renderOverBoard();
    if (res.newBest) setTimeout(() => Sfx.best(), 300);
    $('over').classList.add('locked');
    setTimeout(() => $('over').classList.remove('locked'), 550);
    show('over');
  }
  function renderOverMedal(res) {
    const el = $('over-medal');
    if (G.stage) {
      const st = G.stage, d = st.def, m = st.medal, first = !lastRound(st) && !d.loop, v = d.loop ? st.round - 1 : st.value;
      const next = aim(st, m), to = first ? roundTarget(d, st.round) : m < 3 ? d.at[next] : 0;
      el.className = 'medal-line' + (m ? ` m${m} up` : '');
      el.innerHTML = (m ? `<b>${icon('medal')}${MEDALS[m].toUpperCase()}</b>` : '') + (st.coins ? `<em>+${st.coins}${COIN}</em>` : '') + (to ? `<span>${(to - v).toLocaleString()} more ${first ? `to reach round ${st.round + 1}` : `for ${MEDALS[next + 1].toLowerCase()}`}</span>` : '');
      return;
    }
    const par = G.daily && medalPar();
    el.classList.toggle('hidden', !par);
    if (!par) return;
    const m = res.medal, next = par[m];
    el.className = 'medal-line' + (m ? ` m${m}` : '') + (res.medalUp ? ' up' : '');
    const have = m ? `<b>${icon('medal')}${MEDALS[m].toUpperCase()}</b>` : '';
    const want = next ? `${(next - G.run.score).toLocaleString()} more for ${MEDALS[m + 1].toLowerCase()}` : 'Top medal today';
    el.innerHTML = have + `<span>${want}</span>`;
  }
  function renderAgain() {
    const st = G.stage;
    G.next = st && st.medal && !st.def.loop ? Save.nextStage(st.def) : null;
    $('btn-again').textContent = !st ? 'PLAY AGAIN' : G.next ? 'NEXT STAGE' : 'TRY AGAIN';
    $('btn-again').dataset.tip = !st ? 'One more. Just one.' : G.next ? 'Keep going' : 'You know better now';
    for (const id of ['btn-share', 'btn-watch']) $(id).classList.toggle('hidden', !!st);
    $('btn-retry').classList.toggle('hidden', !G.next);
    $('btn-stages').classList.toggle('hidden', !st);
  }
  function goAgain() {
    if ($('over').classList.contains('locked')) return;
    if (G.next) startStage(G.next); else playAgain();
  }
  function renderUnlock(animate) {
    const item = nextUnlock(), coins = Save.data.coins;
    const row = $('over-unlock'), have = $('ul-have'), gain = $('ul-gain');
    row.classList.toggle('ready', !!item && coins >= item.price);
    row.dataset.tab = item ? item.tab : 'trail';
    row.dataset.tip = item && coins >= item.price ? 'Treat yourself' : 'See what else there is';
    if (!item) {
      $('ul-sw').style.cssText = 'display:none';
      $('ul-name').textContent = 'All skins unlocked';
      $('ul-kind').textContent = '';
      $('ul-count').innerHTML = `${coins.toLocaleString()}${COIN}`;
      have.style.width = '100%'; gain.style.width = '0';
      return;
    }
    const ready = coins >= item.price;
    $('ul-sw').style.cssText = item.tab === 'sound' ? trackSwatch(item.color) : swatchStyle(item, item.tab === 'ghost', item.tab === 'rift');
    $('ul-name').textContent = item.name;
    $('ul-kind').textContent = ready ? 'ready to unlock' : item.tab === 'ghost' ? 'next ghost colour' : item.tab === 'rift' ? 'next rift' : item.tab === 'sound' ? 'next song' : 'next skin';
    $('ul-count').innerHTML = ready ? 'Unlock' : `${coins.toLocaleString()}<small> / ${item.price.toLocaleString()}</small>${COIN}`;
    const pct = (v) => Math.min(100, (Math.max(0, v) / item.price) * 100);
    const before = pct(coins - G.earned), after = pct(coins);
    have.style.width = before + '%';
    if (animate) { gain.style.transition = 'none'; gain.style.width = '0'; void gain.offsetWidth; gain.style.transition = ''; }
    requestAnimationFrame(() => { gain.style.width = after - before + '%'; });
  }
  function playAgain(daily) {
    if (daily === undefined && G.stage) { retryStage(); return; }
    startRun(daily === undefined ? G.daily : daily, daily === undefined ? G.haunt : null);
  }
  function pause() {
    if (G.state !== 'play' && G.state !== 'ready' && G.state !== 'drift') return;
    G.state = 'pause';
    releaseInput();
    const quit = $('btn-pause-menu');
    quit.lastElementChild.textContent = G.drift ? 'END FLIGHT' : 'QUIT RUN';
    quit.dataset.tip = G.drift ? 'Keep what you earned' : 'Give up. Nobody saw.';
    $('btn-pause-retry').classList.toggle('hidden', !G.stage);
    $('btn-pause-museum').classList.toggle('hidden', !G.drift);
    if (G.drift) { Guide.render(); DriftPlay.how($('pause-how')); pauseTab('how'); }
    show('pause');
  }
  function pauseTab(tab) {
    document.querySelectorAll('#pause-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    $('pause').classList.toggle('how', tab === 'how');
    $('pause-guide-list').scrollTop = 0;
  }
  function resume() {
    if (G.state !== 'pause') return;
    if (G.drift) { G.state = 'drift'; DriftPlay.release(); show(null); return; }
    toReady();
  }

  function cleanName(n) { return NAME_RE.test(n || '') ? n : ''; }
  function startWatch(rep, from, extra) {
    leaveDrift();
    extra = extra || {};
    rep.name = cleanName(rep.name);
    const haunt = rep.haunt ? extra.haunt : null;
    if (rep.haunt && !haunt) { toast('That replay link is broken'); goMenu(); return; }
    const skin = byId(SKINS, rep.skin), ghost = byId(GHOSTS, rep.ghost);
    G.watch = { rep, player: new Replay.Player(rep, haunt && haunt.track), speed: 1, hold: 0.6, revivePause: -1, endIn: -1, from, code: extra.code || '', haunt, lastKill: null };
    G.sim = G.watch.player.sim;
    G.haunt = null; G.stage = null; G.race = null; G.kill = null;
    applyLook();
    G.state = 'watch'; G.acc = 0;
    setLook(skin, ghost.color);
    resetFx();
    const mode = haunt ? `HAUNTING ${(haunt.name || 'A FRIEND').toUpperCase()}` : rep.daily ? `DAILY #${rep.dailyNumber}` : '';
    G.mode = haunt ? 'HAUNT' : rep.daily ? `DAILY #${rep.dailyNumber}` : '';
    G.hud.mode = $('hud-mode').textContent = G.mode;
    $('wb-name').textContent = rep.name || (from === 'over' ? 'You' : 'Someone');
    $('wb-mode').textContent = mode;
    $('btn-speed').textContent = '1×';
    $('btn-wb-haunt').classList.toggle('hidden', !hauntTarget());
    show(null);
  }
  function hauntTarget() {
    const w = G.watch;
    if (!w || w.from === 'over') return null;
    if (w.haunt) return { rep: w.haunt.rep, code: w.haunt.code };
    return w.code ? { rep: w.rep, code: w.code } : null;
  }
  const TrackCache = new Map();
  async function buildHaunt(rep, code) {
    const name = cleanName(rep.name);
    if (TrackCache.has(code)) return Object.assign({}, TrackCache.get(code), { rep, code, name });
    const track = await Replay.track(rep, () => new Promise((r) => setTimeout(r, 0)));
    if (TrackCache.size >= 3) TrackCache.delete(TrackCache.keys().next().value);
    TrackCache.set(code, { track });
    return { track, rep, code, name };
  }
  let hauntBusy = false;
  async function playInside() {
    const t = hauntTarget();
    if (!t || hauntBusy) return;
    hauntBusy = true;
    const btn = $('btn-we-haunt'), was = btn.innerHTML;
    btn.disabled = true; $('btn-wb-haunt').disabled = true;
    btn.innerHTML = ghostLoader(`Summoning ${esc(cleanName(t.rep.name) || 'their run')}`, true);
    $('btn-wb-haunt').textContent = 'Loading…';
    try {
      const haunt = await buildHaunt(t.rep, t.code);
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      startRun(false, haunt);
    } catch (e) {
      console.warn(e);
      toast(/too (long|heavy)/.test(e && e.message) ? 'That run is too long to play inside' : 'Can\'t play inside that run');
    }
    btn.innerHTML = was; btn.disabled = false; $('btn-wb-haunt').disabled = false; $('btn-wb-haunt').textContent = 'Play inside';
    hauntBusy = false;
  }
  function watchTick(dt) {
    const w = G.watch, p = w.player, s = p.sim;
    if (w.endIn >= 0) { w.endIn -= dt; if (w.endIn < 0) watchEnd(); return; }
    if (w.hold > 0) { w.hold -= dt; return; }
    if (!s.alive || p.done) {
      if (p.done) { w.endIn = 1.2; return; }
      if (w.revivePause !== s.step) { w.revivePause = s.step; w.hold = 1.2; Render.float(s.x, s.y - 40, s.revived ? 'SPARE REVIVE' : 'REVIVE', s.revived ? '#ffffff' : '#5cffb0', 18, 1); return; }
    }
    G.acc += dt * w.speed;
    while (G.acc >= C.DT) {
      G.acc -= C.DT;
      if (!p.step()) break;
      handleEvents(s, w.speed > 1);
      if (!s.alive) { G.acc = 0; break; }
    }
  }
  function watchEnd() {
    const w = G.watch, s = w.player.sim, rep = w.rep;
    G.state = 'watchend';
    const ok = !s.alive && s.score === rep.score;
    const who = (rep.name || (w.from === 'over' ? 'You' : 'Someone')).toUpperCase();
    let title = `${who} SCORED`;
    if (w.haunt) {
      const fr = (w.haunt.name || 'their friend').toUpperCase();
      title = w.lastKill && w.lastKill.haunt ? `${fr} GOT ${who === 'YOU' ? 'YOU' : who} AT ${s.time.toFixed(1)}S` : s.step > w.haunt.track.end ? `${who} OUTLIVED ${fr}` : `${who} SCORED`;
    }
    $('we-mode').textContent = w.haunt ? 'HAUNT RUN' : rep.daily ? `DAILY #${rep.dailyNumber}` : '';
    $('we-title').textContent = title;
    $('we-score').textContent = s.score.toLocaleString();
    $('we-sub').innerHTML = `${s.gems} gems · ${s.time.toFixed(1)}s · ${s.chapter > 1 ? `chapter ${s.chapter}` : `${s.maxGhosts} past selves`}` + (ok ? ` · verified ${icon('check', 'tiny')}` : '');
    const todays = rep.daily && rep.day === dayKey();
    $('btn-we-play').textContent = todays ? 'BEAT IT' : 'PLAY';
    const t = hauntTarget();
    $('btn-we-haunt').classList.toggle('hidden', !t);
    if (t) {
      const nm = cleanName(t.rep.name);
      $('we-haunt-title').textContent = w.haunt ? `PLAY INSIDE ${(nm || 'THE FIRST').toUpperCase()}'S RUN` : 'PLAY INSIDE THIS RUN';
      $('we-haunt-sub').textContent = `${nm ? nm + '\'s' : 'Their'} path becomes a ghost you must dodge`;
    }
    show('watchend');
  }
  function exitWatch() {
    const from = G.watch && G.watch.from;
    G.watch = null; G.sim = null;
    if (from === 'board') openBoard(); else if (from === 'records') openRecords(); else goMenu();
  }

  let shareBusy = false;
  async function share() {
    const r = G.run; if (!r || shareBusy) return;
    shareBusy = true;
    try {
      let head, key, value, tail;
      if (G.haunt) {
        head = `PAST SELF · Haunt run\n${G.shareLine}`;
        key = 'h'; value = Replay.encodeHaunt(G.haunt.code, encodeRun());
        tail = 'Watch it & play inside their run:';
      } else {
        head = G.daily ? `PAST SELF · Daily #${dailyNumber(G.runDay)}` : 'PAST SELF';
        key = 'w'; value = encodeRun();
        tail = 'Watch my run & try to beat it:';
      }
      const link = shareBase() + '#' + key + '=' + value;
      const ch = r.chapter > 1 ? ` · reached chapter ${r.chapter}` : '';
      const text = `${head}\n🏆 ${r.score} pts · 💎 ${r.gems} · ⚡×${Math.min(r.bestChain + 1, C.MAX_MULT)} · ⏱ ${r.time.toFixed(1)}s\nOutran ${r.ghosts} of my past selves${ch} ${'👻'.repeat(Math.min(r.ghosts, 12))}\n${tail}`;
      await sendShare(text, link);
    } finally { shareBusy = false; }
  }
  const shareBase = () => cfg.shareUrl || location.origin + location.pathname;
  async function sendShare(text, link) {
    if (navigator.share) {
      try { await navigator.share({ text, url: link }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const full = `${text} ${link}`;
    try { await navigator.clipboard.writeText(full); toast('Copied, with a link to watch your run!'); }
    catch (e) { window.prompt('Copy your result:', full); }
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

  const foeRound = (i) => [G.stage.foe].concat(G.stage.pack)[i || 0].track.round;
  function handleEvents(sim, silent) {
    const sfx = silent ? null : Sfx;
    const skinCol = Render.skinSolid(attractState() ? SKINS[0] : G.skin);
    const GH = attractState() ? GHOST : G.ghostCol;
    const watching = G.state === 'watch';
    const own = sim === G.sim && !G.watch && !!G.rec;
    const ev = sim.events;
    if (!ev.length) return;
    for (const e of sim.drainEvents()) {
      switch (e.type) {
        case 'gem': {
          const col = GEM_COL[e.gemType];
          Render.burst(e.x, e.y, col, 22, 260, 0.6, 5);
          Render.ring(e.x, e.y, col, 10, 60, 0.4, 3);
          Render.float(e.x, e.y - 24, '+' + e.pts, col, 20 + Math.min(e.mult, 10) * 2);
          if (e.chain >= 2 && e.fast) Render.float(e.x, e.y - 52, `×${e.mult} CHAIN`, '#fff', 16, 0.8);
          if (e.saved) Render.float(e.x, e.y + 24, 'CHAIN SAVED', '#5cffb0', 14, 0.9);
          else if (!e.fast && sim.gems > 1) Render.float(e.x, e.y + 24, 'chain lost', '#9a92c8', 13, 0.7);
          Render.kick(5);
          if (own && e.gemType !== 'gem') G.tally.powers++;
          if (sfx) { sfx.gem(e.chain); if (!watching) vibrate(8); }
          break;
        }
        case 'ghost': {
          const nem = own && G.nem && G.nem.n === e.n;
          if (nem) G.nemSpawn = e.step;
          Render.ring(e.x, e.y, GH, 6, nem ? 130 : 90, 0.7, 4);
          Render.burst(e.x, e.y, GH, 14, 160, 0.6, 4);
          if (!silent) {
            const echoPair = e.cause === 'echo' && !e.back;
            if (nem) Render.float(e.x, e.y - 40 - (e.back ? 22 : 0), `YOUR NEMESIS #${e.n}`, GH, 17, 1.6);
            else if (e.cause !== 'echo' || echoPair) Render.float(e.x, e.y - 40, e.cause === 'expire' ? `TOO SLOW! #${e.n}` : echoPair ? `ECHO #${e.n} + #${e.n + 1}` : `PAST YOU #${e.n}`, GH, 15, 1.1);
          }
          if (sfx) { if (nem) sfx.nemesis(); else if (e.cause === 'expire') sfx.expire(); else if (e.cause !== 'echo') sfx.ghost(); }
          break;
        }
        case 'hauntEnd': {
          Render.burst(e.x, e.y, FRIEND, 30, 260, 0.9, 5);
          Render.ring(e.x, e.y, FRIEND, 6, 110, 0.8, 4);
          const round = own && G.stage ? `ROUND ${foeRound(e.rival)}` : '', who = own ? hName(true) : (G.watch && G.watch.haunt && G.watch.haunt.name) || 'Their';
          if (!silent) Render.float(e.x, e.y - 34, round ? `${round} IS OVER` : `${who.toUpperCase()}'S RUN ENDED`, FRIEND, 15, 1.6);
          if (sfx) sfx.pass();
          break;
        }
        case 'expire':
          Render.burst(e.x, e.y, '#ffe45c', 10, 120, 0.5, 3);
          break;
        case 'graze':
          if (own) tallyClose(G.tally, e.step);
          Render.float(e.x, e.y - 26, `CLOSE! +${e.pts}`, '#ffffff', 16, 0.8);
          Render.burst(e.x, e.y, '#ffffff', 8, 180, 0.35, 3);
          Render.kick(3);
          if (sfx) { sfx.graze(); if (!watching) vibrate(5); }
          break;
        case 'rewind':
          Render.burst(e.x, e.y, '#c77dff', 30, 300, 0.8, 5);
          Render.ring(e.x, e.y, '#c77dff', 5, 70, 0.5, 4);
          Render.float(e.x, e.y - 30, 'ERASED', '#c77dff', 18, 1);
          if (sfx) sfx.rewind();
          break;
        case 'phase':
          Render.flashScreen('#5cffb0', 0.15);
          Render.float(e.x, e.y + 44, 'PHASE', '#5cffb0', 18, 1);
          if (sfx) sfx.phase();
          break;
        case 'hunt':
          Render.flashScreen(HUNT, 0.18);
          Render.float(e.x, e.y + 44, 'HUNT THEM', HUNT, 19, 1.1);
          for (const g of sim.ghosts) { const k = sim.gIdx(g); Render.ring(sim.hx[k], sim.hy[k], HUNT, 40, 12, 0.45, 2); }
          if (sfx) { sfx.hunt(); if (!watching) vibrate(20); }
          break;
        case 'caught':
          Render.burst(e.x, e.y, HUNT, 26, 320, 0.7, 5);
          Render.ring(e.x, e.y, HUNT, 6, 70, 0.45, 4);
          Render.float(e.x, e.y - 26, `CAUGHT #${e.n} +${e.pts}`, HUNT, 16 + Math.min(e.count, 6) * 2, 1);
          Render.kick(6);
          if (sfx) { sfx.caught(e.count - 1); if (!watching) vibrate(12); }
          break;
        case 'bounce':
          Render.burst(e.x, e.y, skinCol, 5, 120, 0.3, 3);
          if (sfx) sfx.bounce();
          break;
        case 'death': {
          if (own) { G.lastKill = { ghost: e.ghost || 0, haunt: !!e.haunt, wall: !!e.wall, round: e.haunt && G.stage ? foeRound(e.rival) : 0 }; if (e.ghost > 0) G.killers.push(e.ghost); }
          else if (watching && G.watch) G.watch.lastKill = { ghost: e.ghost || 0, haunt: !!e.haunt, wall: !!e.wall };
          if ((own || watching) && !silent) G.kill = killCam(sim, e.ghost, e.wall);
          const hit = e.wall ? VOLT : GH;
          Render.burst(e.x, e.y, skinCol, 50, 420, 1.1, 6);
          Render.burst(e.x, e.y, hit, 30, 300, 0.9, 5);
          Render.ring(e.x, e.y, '#ffffff', 5, 140, 0.6, 5);
          if (!silent) { Render.kick(22); Render.flashScreen(hit, 0.35); }
          if (sfx) { if (e.wall) sfx.zap(); sfx.death(); if (!watching) vibrate(70); }
          break;
        }
        case 'revive':
          G.kill = null;
          e.removed.forEach((p) => { Render.burst(p.x, p.y, '#c77dff', 16, 220, 0.7, 4); });
          Render.ring(e.x, e.y, e.spare ? GEM_COL.spare : '#5cffb0', 10, C.REVIVE_CLEAR, 0.7, 5);
          Render.flashScreen('#ffffff', 0.4);
          if (e.spare && !silent) Render.float(e.x, e.y + 44, 'SPARE USED', GEM_COL.spare, 16, 1.2);
          if (sfx) sfx.revive();
          break;
        case 'warp':
          Render.flashScreen(WARP, 0.14);
          Render.float(e.x, e.y + 44, 'WARP · WALLS OPEN', WARP, 17, 1.1);
          if (sfx) { sfx.warp(); if (!watching) vibrate(12); }
          break;
        case 'warpOff':
          if (!silent) Render.float(e.x, e.y + 40, e.live ? 'WALLS LIVE AGAIN' : 'WALLS CLOSED', e.live ? VOLT : '#9a92c8', 13, 0.9);
          if (sfx) sfx.warpOff();
          break;
        case 'wrap':
          Render.ring(e.fromX, e.fromY, WARP, 4, 34, 0.35, 3);
          Render.ring(e.x, e.y, WARP, 34, 4, 0.35, 3);
          Render.burst(e.x, e.y, WARP, 10, 160, 0.4, 3);
          if (sfx) sfx.wrap();
          break;
        case 'spare':
          Render.flashScreen('#ffffff', 0.22);
          Render.burst(e.x, e.y, GEM_COL.spare, 30, 300, 0.9, 4);
          Render.float(e.x, e.y + 44, 'SPARE REVIVE', GEM_COL.spare, 18, 1.4);
          if (sfx) { sfx.spare(); if (!watching) vibrate(25); }
          break;
        case 'volt':
          if (!silent) Render.float(e.x, e.y + 44, 'HANDS OFF THE WALLS', VOLT, 15, 1.3);
          break;
        case 'voltLive':
          if (!silent) Render.flashScreen(VOLT, 0.12);
          if (sfx) { sfx.voltLive(); if (!watching) vibrate(15); }
          break;
        case 'voltOff':
          if (!silent) Render.float(e.x, e.y + 40, 'WALLS SAFE', '#9a92c8', 13, 0.9);
          if (sfx) sfx.voltOff();
          break;
        case 'gemSpawn':
          Render.ring(e.x, e.y, GEM_COL[e.gemType], 40, 12, 0.35, 2);
          break;
        case 'stasis': {
          Render.flashScreen(GEM_COL.stasis, 0.16);
          Render.float(e.x, e.y + 44, 'STASIS', GEM_COL.stasis, 18, 1);
          for (const g of sim.ghosts) { const k = sim.gIdx(g); Render.ring(sim.hx[k], sim.hy[k], GEM_COL.stasis, 4, 26, 0.5, 2); }
          if (sfx) { sfx.stasis(); if (!watching) vibrate(12); }
          break;
        }
        case 'trapSpawn':
          Render.ring(e.x, e.y, TRAP_COL[e.trapType], 46, 14, 0.4, 2);
          if (sfx) sfx.trapSpawn();
          break;
        case 'trap': {
          const col = TRAP_COL[e.trapType];
          Render.burst(e.x, e.y, col, 26, 280, 0.7, 5);
          Render.ring(e.x, e.y, col, 8, 80, 0.5, 4);
          Render.float(e.x, e.y - 30, e.trapType === 'haste' ? 'HASTE' : e.trapType === 'volt' ? 'VOLT' : e.trapType === 'blackout' ? 'LIGHTS OUT' : 'ECHO ×2', col, 19, 1.1);
          if (!silent) { Render.kick(9); Render.flashScreen(col, 0.18); }
          if (sfx) { if (e.trapType === 'haste') sfx.haste(); else if (e.trapType === 'volt') sfx.volt(); else if (e.trapType === 'blackout') sfx.blackout(); else sfx.echo(); if (!watching) vibrate(30); }
          break;
        }
        case 'skim': {
          const col = TRAP_COL[e.trapType];
          Render.float(e.x, e.y - 30, `SKIMMED +${e.pts}`, col, 16, 0.9);
          Render.burst(e.x, e.y, col, 10, 160, 0.4, 3);
          Render.kick(3);
          if (sfx) { sfx.skim(); if (!watching) vibrate(6); }
          break;
        }
        case 'trapGone':
          Render.burst(e.x, e.y, TRAP_COL[e.trapType], 8, 90, 0.5, 3);
          break;
        case 'gateSpawn':
          Render.ring(e.x, e.y, '#ffffff', 60, 20, 0.45, 2);
          if (e.alt) Render.ring(e.alt.x, e.alt.y, '#ffffff', 60, 20, 0.45, 2);
          if (sfx) sfx.gateSpawn();
          break;
        case 'gate': {
          const col = chapterCol(e.chapter);
          Render.ring(e.x, e.y, '#ffffff', 10, 120, 0.6, 4);
          Render.ring(e.fromX, e.fromY, GH, 40, 4, 0.5, 3);
          Render.ring(e.x, e.y, GH, 60, 20, 0.7, 3);
          Render.burst(e.x, e.y, col, 30, 300, 0.8, 5);
          if (!silent) {
            Render.float(e.x, e.y - 34, `CHAPTER ${e.chapter}`, col, 24, 1.5);
            const p = PERK[e.perk];
            Render.float(e.x, e.y + 30, p ? `${p.name} +${e.pts}` : `+${e.pts} · GHOSTS START HERE`, '#ffffff', p ? 20 : 14, 1.8);
            if (p) Render.float(e.x, e.y + 53, p.text, '#f2efff', 16, 1.8);
            Render.kick(8); Render.flashScreen(col, 0.18);
          }
          if (sfx) { sfx.gate(); if (e.perk) sfx.perk(); Music.lift(); if (!watching) vibrate(20); }
          break;
        }
        case 'gateGone':
          Render.burst(e.x, e.y, '#ffffff', 14, 120, 0.5, 3);
          if (!silent) Render.float(e.x, e.y - 30, 'GATE CLOSED', '#9a92c8', 13, 0.9);
          break;
        case 'shardSpawn':
          Render.ring(e.x, e.y, SHARD, 22, 6, 0.3, 2);
          break;
        case 'shard':
          Render.float(e.x, e.y - 22, '+' + e.pts, SHARD, 16, 0.8);
          Render.burst(e.x, e.y, SHARD, 12, 180, 0.45, 3);
          if (sfx) { sfx.shard(); if (!watching) vibrate(6); }
          break;
        case 'shardGone':
          Render.burst(e.x, e.y, SHARD, 5, 60, 0.35, 2);
          break;
        case 'fade':
          Render.burst(e.x, e.y, GH, 16, 120, 0.7, 3);
          if (!silent) Render.float(e.x, e.y - 26, `#${e.n} FADED`, GH, 13, 0.9);
          if (sfx) sfx.fade();
          break;
      }
    }
  }

  const cue = { sim: null, phase: 0, stasis: 0, haste: 0, hunt: 0, black: 0 };
  function endCues(sim) {
    const phase = sim.phaseUntil - sim.step, stasis = sim.stasisUntil - sim.step, haste = sim.hasteUntil - sim.step, hunt = sim.huntUntil - sim.step, black = sim.blackUntil - sim.step;
    if (cue.sim === sim) {
      if (cue.phase > 60 && phase <= 60 && phase > 0) Sfx.phaseEnd();
      if (cue.stasis > 60 && stasis <= 60 && stasis > 0) Sfx.stasisEnd();
      if (cue.haste > 0 && cue.haste < 30 && haste <= 0) Sfx.hasteEnd();
      if (cue.hunt > 72 && hunt <= 72 && hunt > 0) Sfx.huntEnd();
      if (cue.black > 0 && cue.black < 30 && black <= 0) Sfx.blackoutEnd();
    }
    cue.sim = sim; cue.phase = phase; cue.stasis = stasis; cue.haste = haste; cue.hunt = hunt; cue.black = black;
  }

  function meet(sim) {
    if (!sim.alive) return;
    const seen = Save.data.seen, g = sim.gem && sim.gem.type, t = sim.trap && sim.trap.type;
    let id = '', at = null;
    if (g && ITEM[g].fresh && !seen[g]) { id = g; at = sim.gem; }
    else if (sim.gem && sim.gem.alt && !seen.fork) { id = 'fork'; at = sim.gem.alt; }
    else if (t && !seen[t]) { id = t; at = sim.trap; }
    else if (sim.gate && (!seen.gate || (sim.gate.perk && !seen.perks))) { id = 'gate'; at = sim.gate; seen.gate = false; seen.perks = seen.perks || !!sim.gate.perk; }
    else if (sim.shards.length && !seen.shard) { id = 'shard'; at = sim.shards[0]; }
    if (!id) return;
    Guide.learn(id);
    Render.showCallout(ITEM[id], at, at === sim.trap);
  }

  const SETTINGS = [
    { key: 'music', tips: ['Bring the beat', 'Fly in silence'], name: 'Music', sub: 'Opens up as your multiplier climbs' },
    { key: 'stick', tips: ['Steer with a joystick', 'Go back to holding sides'], name: 'Joystick', sub: 'Drag anywhere to steer, instead of holding a side' },
    { key: 'driftHold', tips: ['Hold to steer in Drift', 'Go back to dragging'], name: 'Hold to drift', sub: 'In Drift, hold the top or bottom half instead of dragging', when: () => matchMedia('(pointer: coarse)').matches },
    { key: 'radar', tips: ['See what is coming', 'Fly by eye'], name: 'Radar', sub: 'A small map of the sky ahead in Drift' },
    { key: 'raceFx', tips: ['Chase your best run', 'Race nobody'], name: 'Race your best', sub: 'Show today\'s best run as a ring in daily runs' },
    { key: 'haptics', tips: ['Feel every crash', 'Stop the buzzing'], name: 'Vibration', sub: 'Buzz on gems, near misses and crashes', when: () => canVibrate },
    { key: 'shake', tips: ['Feel the impact', 'Keep it steady'], name: 'Screen shake', sub: 'Shake and flash on crashes and big moments' },
  ];
  function privacyText() {
    const lb = LB.enabled ? ' If you join the daily leaderboard, your name, score and replay are public and kept for about a week, linked to a random player ID. To limit abuse, the leaderboard server keeps a salted hash of your IP address for up to two days, and its host (Supabase) may briefly log requests.' : '';
    return `<b>Privacy</b> Your progress is saved on this device.${lb} The game itself has no ads, analytics or tracking.`;
  }
  const KEYS = `(or <kbd>${icon('left')}</kbd> <kbd>${icon('right')}</kbd>)`;
  function applySettings() {
    const d = Save.data;
    document.body.classList.toggle('stick', d.stick);
    Render.calm = !d.shake;
    if (DriftPlay) DriftPlay.settings();
    $('hint-how').innerHTML = d.stick ? `Touch and drag anywhere to steer ${KEYS}` : `Hold left / right side ${KEYS} to start`;
  }
  function renderSettings() {
    const list = $('set-list'); list.innerHTML = '';
    $('set-privacy').innerHTML = privacyText();
    for (const o of SETTINGS) {
      if (o.when && !o.when()) continue;
      const row = document.createElement('button');
      row.className = 'set-row'; row.dataset.key = o.key;
      row.setAttribute('role', 'switch');
      row.setAttribute('aria-checked', String(!!Save.data[o.key]));
      row.innerHTML = `<span class="set-txt"><b>${o.name}</b><small>${o.sub}</small></span><i class="switch" aria-hidden="true"></i>`;
      row.dataset.tip = o.tips[Save.data[o.key] ? 1 : 0];
      row.onclick = () => toggleSetting(o.key);
      list.appendChild(row);
    }
  }
  function toggleSetting(key) {
    const d = Save.data;
    Sfx.init(); Sfx.click();
    d[key] = !d[key]; Save.save();
    if (key === 'haptics') vibrate(15);
    if (key === 'music') { if (G.drift) DriftPlay.song(); else syncMusic(); if (d.music) Music.arm(true); }
    if (key === 'raceFx' && G.setFrom === 'pause' && G.sim) {
      G.race = d.raceFx && G.daily ? raceTrack(G.sim.seed) : null;
      G.paceKey = null;
      if (G.race) updatePace();
    }
    applySettings();
    renderSettings();
  }
  function openSettings() {
    G.setFrom = G.state === 'pause' ? 'pause' : 'menu';
    if (G.setFrom === 'menu') G.state = 'settings';
    renderSettings();
    show('settings');
    const first = $('set-list').firstElementChild;
    if (first && !matchMedia('(hover: none)').matches) first.focus({ preventScroll: true });
  }
  function closeSettings() {
    if (G.setFrom === 'pause' && G.state === 'pause') show('pause'); else goMenu();
  }
  const settingsOpen = () => !$('settings').classList.contains('hidden');

  const STICK_R = 40, STICK_DEAD = 9;
  function drawStick(kx, ky) {
    const s = G.stick, el = $('stick');
    el.style.transform = `translate3d(${s.bx}px,${s.by}px,0)`;
    el.firstElementChild.style.transform = `translate3d(${kx - s.bx}px,${ky - s.by}px,0)`;
  }
  function stickDown(e) {
    G.stick = { id: e.pointerId, bx: e.clientX, by: e.clientY, dir: -1 };
    drawStick(e.clientX, e.clientY);
    $('stick').classList.add('on');
  }
  function stickMove(e) {
    const s = G.stick;
    if (!s || s.id !== e.pointerId) return;
    let dx = e.clientX - s.bx, dy = e.clientY - s.by;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) {
      dx *= STICK_R / d; dy *= STICK_R / d;
      s.bx = e.clientX - dx; s.by = e.clientY - dy;
    }
    s.dir = d < STICK_DEAD ? -1 : (Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * C.N_DIR) + C.N_DIR) % C.N_DIR;
    drawStick(s.bx + dx, s.by + dy);
  }
  function stickUp(e) {
    if (!G.stick || (e && G.stick.id !== e.pointerId)) return;
    G.stick = null;
    $('stick').classList.remove('on');
  }
  function releaseInput() { G.keys.left = G.keys.right = false; G.pointers.clear(); stickUp(); if (G.drift) DriftPlay.release(); }

  function turnInput() {
    let l = G.keys.left, r = G.keys.right;
    if (!l && !r && G.stick) {
      if (G.stick.dir < 0) return 0;
      const n = C.N_DIR, diff = (((G.stick.dir - G.sim.h) % n) + n + n / 2) % n - n / 2;
      return diff > 0 ? 1 : diff < 0 ? -1 : 0;
    }
    for (const side of G.pointers.values()) { if (side < 0) l = true; else r = true; }
    return (r ? 1 : 0) - (l ? 1 : 0);
  }
  function anyInput() { Sfx.init(); if (G.state === 'ready') beginPlay(); }
  function cycleSpeed() {
    if (!G.watch) return;
    const w = G.watch; w.speed = w.speed === 1 ? 2 : w.speed === 2 ? 4 : 1;
    $('btn-speed').textContent = w.speed + '×';
  }

  function bindInput() {
    Tip.bind();
    Scroll.bind();
    const KEYL = ['ArrowLeft', 'KeyA'], KEYR = ['ArrowRight', 'KeyD'];
    window.addEventListener('keydown', (e) => {
      if (e.target && e.target.tagName === 'INPUT') return;
      if ((e.code === 'Enter' || e.code === 'Space') && e.target && e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible') && e.target.getClientRects().length) return;
      if (e.code === 'Escape' && G.drift && DriftPlay.escaping()) return;
      if (G.state !== 'journey' && G.state !== 'play' && G.state !== 'drift' && Scroll.key(e)) return;
      if (G.state === 'museum') { PS.DriftMuseum.key(e); return; }
      if (settingsOpen()) { if (e.code === 'Escape') { e.preventDefault(); Sfx.click(); closeSettings(); } return; }
      if (G.state === 'drift' && e.code !== 'Escape' && e.code !== 'KeyP') { DriftPlay.key(e, true); return; }
      if (G.state === 'journey') {
        const flat = KEYL.includes(e.code) ? -1 : KEYR.includes(e.code) ? 1 : 0, deep = e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0;
        if (flat || deep) { e.preventDefault(); if (flat) stepMap(flat); else turnMap(deep); return; }
      }
      if (KEYL.includes(e.code)) { G.keys.left = true; anyInput(); e.preventDefault(); }
      else if (KEYR.includes(e.code)) { G.keys.right = true; anyInput(); e.preventDefault(); }
      else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) return;
        Sfx.init();
        if (G.state === 'menu') startRun(false);
        else if (G.state === 'dying' || G.state === 'clear') skipDeath();
        else if (G.state === 'over' && performance.now() - G.overAt > 550) goAgain();
        else if (G.state === 'journey') $('btn-stage-play').click();
        else if (G.state === 'ready') beginPlay();
        else if (G.state === 'pause') { if (e.code !== 'ArrowUp' || !G.drift) resume(); }
        else if (G.state === 'flight') { if (e.code !== 'ArrowUp' && DriftPlay.settled) startDrift(); }
        else if (G.state === 'watch') cycleSpeed();
        else if (G.state === 'watchend') $('btn-we-play').click();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (G.state === 'pause') resume();
        else if (G.state === 'watch' || G.state === 'watchend') exitWatch();
        else if (G.state === 'journey' || G.state === 'goals' || G.state === 'fieldguide') goMenu();
        else if (e.code === 'KeyP' && e.repeat) return;
        else pause();
      } else if (e.code === 'ArrowDown' || e.code === 'PageDown' || e.code === 'PageUp') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (G.drift) DriftPlay.key(e, false);
      if (KEYL.includes(e.code)) G.keys.left = false;
      if (KEYR.includes(e.code)) G.keys.right = false;
    });
    const cv = Render.canvas;
    const side = (e) => (e.clientX < Render.ox + (C.W * Render.scale) / 2 ? -1 : 1);
    cv.addEventListener('pointerdown', (e) => {
      if (G.state === 'dying' || G.state === 'clear') { skipDeath(); return; }
      if (G.state !== 'ready' && G.state !== 'play') return;
      e.preventDefault();
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      if (!Save.data.stick) G.pointers.set(e.pointerId, side(e));
      else if (!G.stick) stickDown(e);
      anyInput();
    });
    cv.addEventListener('pointermove', (e) => {
      if (G.pointers.has(e.pointerId)) G.pointers.set(e.pointerId, side(e));
      else if (G.stick) stickMove(e);
    });
    const up = (e) => { G.pointers.delete(e.pointerId); stickUp(e); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { releaseInput(); pause(); });
    document.addEventListener('visibilitychange', () => { Sfx.sleep(document.hidden); if (document.hidden) pause(); else Side.refresh(); });
    window.addEventListener('resize', () => Side.layout());
    window.addEventListener('hashchange', () => { const link = hashLink(); if (link) openLink(link); });
  }

  function bindButtons() {
    const on = (id, fn) => $(id).addEventListener('click', (e) => { e.stopPropagation(); Sfx.init(); Sfx.click(); fn(e); });
    on('btn-play', () => startRun(false));
    on('btn-daily', () => startRun(true));
    on('btn-drift', () => startDrift());
    for (const type of ['pointerenter', 'pointerdown', 'focus']) $('btn-drift').addEventListener(type, () => { loadDrift().catch(() => {}); }, { once: true });
    on('btn-fl-museum', () => openMuseum('flight'));
    on('btn-pause-museum', () => openMuseum('pause'));
    on('btn-museum', () => openMuseum('records', 0));
    on('btn-fl-again', () => { if (DriftPlay.settled) startDrift(); });
    on('btn-fl-menu', goMenu);
    document.querySelectorAll('#pause-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); pauseTab(b.dataset.tab); }));
    on('btn-d-pause', pause);
    on('btn-d-full', () => DriftPlay.full());
    on('btn-shop', () => openShop());
    on('btn-records', () => openRecords('runs'));
    on('btn-records-back', goMenu);
    on('btn-journey', () => openJourney());
    on('btn-goals', openGoals);
    on('btn-goals-back', goMenu);
    on('btn-guide', () => openGuide('run'));
    on('btn-guide-back', goMenu);
    document.querySelectorAll('#fg-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); openGuide(b.dataset.tab); }));
    document.querySelectorAll('#mu-tabs button').forEach((b) => b.addEventListener('click', () => { if (b.dataset.tab === 'museum') return; Sfx.click(); PS.DriftMuseum.close(); openRecords(b.dataset.tab, true); }));
    on('btn-journey-back', goMenu);
    on('btn-stage-play', () => startStage(byId(STAGES, G.pick)));
    let swipe = null;
    $('journey').addEventListener('pointerdown', (e) => { swipe = e.target.closest('.btn') ? null : { x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointerup', (e) => {
      if (!swipe) return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      swipe = null;
      if (G.state === 'journey' && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.5) turnMap(dx < 0 ? 1 : -1);
    });
    window.addEventListener('pointercancel', () => { swipe = null; });
    on('over-goal', () => { if (G.goal && G.goal.kind === 'stage' && !$('over').classList.contains('locked')) startStage(byId(STAGES, G.goal.id)); });
    on('btn-pause-retry', retryStage);
    on('btn-stages', () => openJourney(G.stage && G.stage.def.id));
    on('btn-retry', () => { if (!$('over').classList.contains('locked')) playAgain(); });
    document.querySelectorAll('#records-tabs button[data-tab]').forEach((b) => b.addEventListener('click', () => { Sfx.click(); openRecords(b.dataset.tab); }));
    on('over-unlock', () => {
      const item = nextUnlock(), d = Save.data;
      if (!item || d.coins < item.price) { openShop($('over-unlock').dataset.tab); return; }
      d.coins -= item.price;
      if (item.tab === 'ghost') { d.ghostSkins.push(item.id); d.ghostSkin = item.id; }
      else if (item.tab === 'rift') { d.rifts.push(item.id); d.rift = item.id; }
      else if (item.tab === 'sound') { d.tracks.push(item.id); d.track = item.id; d.music = true; syncMusic(); Music.arm(true); }
      else { d.skins.push(item.id); d.skin = item.id; }
      Save.save(); Sfx.coin();
      toast(`<b>${item.name}</b> unlocked &amp; equipped`);
      G.earned = 0;
      renderUnlock(false);
    });
    on('lb-status', () => openBoard('today'));
    on('btn-shop-back', goMenu);
    document.querySelectorAll('#shop-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); pickShopTab(b.dataset.tab); }));
    on('btn-board', () => openBoard('today'));
    on('btn-board-back', goMenu);
    on('btn-board-play', () => startRun(true));
    document.querySelectorAll('#board-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); openBoard(b.dataset.day); }));
    on('btn-mute', () => { Save.data.muted = !Save.data.muted; Sfx.setMuted(Save.data.muted); Save.save(); syncMusic(); renderMenu(); });
    on('btn-tip', () => { if (cfg.tipUrl) window.open(cfg.tipUrl, '_blank', 'noopener'); });
    on('btn-settings', openSettings);
    on('btn-pause-settings', openSettings);
    on('btn-settings-back', closeSettings);
    on('btn-again', goAgain);
    on('btn-over-menu', goMenu);
    on('btn-share', share);
    on('btn-watch', () => startWatch(Replay.decode(encodeRun()), 'over', { haunt: G.haunt }));
    on('btn-wb-haunt', playInside);
    on('btn-we-haunt', playInside);
    on('btn-revive', revive);
    on('btn-skip', () => { if (G.state === 'continue') finishRun(); });
    on('btn-pause', pause);
    on('btn-resume', resume);
    on('btn-pause-menu', () => { if (G.drift) DriftPlay.finish(); else if (G.stage) openJourney(G.stage.def.id); else goMenu(); });
    on('btn-speed', cycleSpeed);
    on('btn-watch-exit', exitWatch);
    on('btn-we-again', () => startWatch(G.watch.rep, G.watch.from, { code: G.watch.code, haunt: G.watch.haunt }));
    on('btn-we-menu', exitWatch);
    on('btn-we-play', () => {
      const rep = G.watch && G.watch.rep;
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      playAgain(!!(rep && rep.daily && rep.day === dayKey()));
    });
    $('name-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = $('name-form');
      if (form.classList.contains('busy')) return;
      if (!await claimName($('name-input').value.trim(), form)) return;
      $('name-input').blur();
      $('name-form').classList.add('hidden');
      $('lb-status').classList.remove('hidden');
      showDailyRank();
    });
    $('rename-form').addEventListener('submit', rename);
    $('rename-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeRename(); } });
  }

  function setText(key, el, v) { if (G.hud[key] !== v) { G.hud[key] = v; el.textContent = v; return true; } return false; }
  let hudEl = null;
  function updateHud() {
    const s = G.sim; if (!s) return;
    const h = hudEl || (hudEl = { score: $('hud-score'), mult: $('hud-mult'), ghosts: $('hud-ghosts'), label: $('hud-ghosts-label'), time: $('hud-time'), mode: $('hud-mode'), spare: $('hud-spare') });
    if (G.hud.spare !== s.spares) {
      const had = G.hud.spare || 0;
      G.hud.spare = s.spares;
      h.spare.classList.toggle('hidden', !s.spares);
      if (s.spares > had) bump(h.spare);
    }
    if (setText('score', h.score, s.score.toLocaleString())) bump(h.score);
    if (setText('mult', h.mult, '×' + s.mult)) {
      h.mult.classList.toggle('off', s.mult < 2);
      h.mult.classList.toggle('hot', s.mult >= 4);
      if (s.mult >= 2) bump(h.mult);
    }
    if (setText('ghosts', h.ghosts, String(s.ghosts.length))) {
      h.label.textContent = s.ghosts.length === 1 ? 'ghost' : 'ghosts';
      if (s.ghosts.length) bump(h.ghosts);
    }
    const mode = s.chapter < 2 ? G.mode : G.mode ? `${G.mode.replace('DAILY ', '')} · CH ${s.chapter}` : `CHAPTER ${s.chapter}`;
    if (setText('mode', h.mode, mode) && s.chapter > 1) bump(h.mode);
    const tenths = Math.floor(s.step / 12);
    if (G.hud.tenths !== tenths) {
      G.hud.tenths = tenths;
      const limit = G.stage && G.stage.def.limit ? G.stage.def.limit * 10 : 0, left = Math.max(0, limit - tenths);
      h.time.textContent = ((limit ? left : tenths) / 10).toFixed(1) + 's';
      h.time.classList.toggle('low', limit > 0 && left <= 100);
      if (limit && left <= 50 && left > 0 && left % 10 === 0 && G.state === 'play') { Sfx.tick(left / 10); bump(h.time); }
    }
    if (G.race || G.haunt || G.stage) updatePace();
    const perks = s.perks.join();
    if (G.hud.perks !== perks) {
      const had = G.hud.perks || '';
      G.hud.perks = perks;
      const box = $('perks');
      box.innerHTML = s.perks.map((id) => `<i role="img" aria-label="${PERK[id].name}: ${PERK[id].text}">${icon(PERK[id].icon)}</i>`).join('');
      if (perks.length > had.length && box.lastChild) bump(box.lastChild);
    }
  }
  function setTint(col) {
    if (G.tint === col) return;
    G.tint = col;
    const el = $('tint');
    if (col) el.style.backgroundColor = col;
    el.classList.toggle('on', !!col);
  }

  function demoTick(dt) {
    if (!G.demo || (!G.demo.alive && (G.demoWait -= dt) <= 0)) {
      G.demo = new Sim((Math.random() * 2 ** 32) >>> 0);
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
    if (st !== 'play' && st !== 'drift') Scroll.tick(now);
    if (G.drift) { DriftPlay.frame(dt, st === 'pause' || (st === 'museum' && G.museumFrom === 'pause')); requestAnimationFrame(frame); return; }
    if (st === 'play') {
      G.acc += dt;
      while (G.acc >= C.DT) {
        stepRun(G.bot ? G.sim.botTurn() : turnInput(), false);
        G.acc -= C.DT;
        if (!G.sim.alive) { onDeath(); break; }
        if (G.stage && G.stage.end) { onClear(); break; }
      }
    } else if (st === 'dying') {
      G.slow -= dt;
      if (G.slow <= 0) afterDeath();
    } else if (st === 'clear') {
      G.slow -= dt;
      if (G.slow <= 0) afterClear();
    } else if (st === 'continue') {
      G.contTimer -= dt;
      const left = Math.max(0, G.contTimer);
      $('cont-ring').style.setProperty('--p', left / 5);
      setText('cont', $('cont-num'), String(Math.ceil(left)));
      if (G.contTimer <= 0) finishRun();
    } else if (st === 'watch') {
      watchTick(dt);
    } else if (attractState() && showsDemo()) {
      demoTick(dt);
    }
    Render.tick(dt);
    if (G.kill) G.kill.age += dt;
    const attract = attractState();
    if (attract && !showsDemo()) { Music.mood('menu', 1, false, false, false, false); requestAnimationFrame(frame); return; }
    const o = G.drawOpts;
    o.ghost = attract ? GHOST : G.ghostCol;
    o.best = !attract && G.race && !G.watch ? G.race : null;
    o.friend = attract ? null : G.watch ? G.watch.haunt : G.stage ? G.stage.foe : G.haunt;
    o.pack = !attract && G.stage ? G.stage.pack : null;
    o.rift = attract || G.watch ? null : Save.rift().color;
    o.shape = attract || G.watch ? null : Save.riftShape();
    o.ship = attract ? null : Save.ship();
    o.dark = !attract && !!G.sim && (G.sim.twist === 'dark' || (!!G.stage && stageMods(G.stage.def, G.stage.round).includes('dark')));
    o.kill = !attract && (st === 'dying' || st === 'continue' || st === 'watch') ? G.kill : null;
    if (o.friend && !o.friend.label) o.friend.label = (o.friend.name || 'FRIEND').toUpperCase();
    setTint(!attract && G.sim && G.sim.chapter > 1 ? chapterCol(G.sim.chapter) : '');
    Render.draw(attract ? G.demo : G.sim, attract ? SKINS[0] : G.skin, o);
    if (G.sim && !attract) { updateHud(); if (st === 'play' || st === 'watch') meet(G.sim); }
    if (st === 'play' || (st === 'watch' && G.sim.alive)) endCues(G.sim);
    const m = attract ? null : G.sim, live = st === 'play' || st === 'ready' || st === 'dying' || st === 'clear' || st === 'watch';
    if (m && live) Music.mood('play', m.mult, m.frozen, (m.hasted && m.hasteUntil < FOREVER) || (m.voltOn && m.voltUntil < FOREVER), o.dark || m.blacked, st === 'dying' || (st === 'watch' && !m.alive));
    else Music.mood(st === 'pause' || st === 'continue' ? 'hush' : 'menu', 1, false, false, false, false);
    if (Side.railed) Guide.tick(attract ? G.demo : G.sim);
    if (Side.live) Side.render(false);
    requestAnimationFrame(frame);
  }

  function parseLink(kind, code, broken) {
    if (typeof code !== 'string' || code.length > 2 * Replay.MAX_CODE + 1) return broken();
    if (kind === 'w' && /^[A-Za-z0-9_-]+$/.test(code)) {
      try { const rep = Replay.decode(code); return rep.haunt ? broken() : { rep, code }; } catch (e) { return broken(); }
    }
    if (kind === 'h' && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(code)) {
      try { return { haunt: Replay.decodeHaunt(code) }; } catch (e) { return broken(); }
    }
    return broken();
  }
  function hashLink() {
    const m = location.hash.match(/^#([wh])=([A-Za-z0-9_.-]*)/);
    if (!m) return null;
    return parseLink(m[1], m[2], () => { toast('That replay link is broken'); history.replaceState(null, '', location.pathname + location.search); return null; });
  }
  let linkSeq = 0;
  async function openLink(link) {
    const seq = ++linkSeq;
    if (link.rep) { startWatch(link.rep, 'link', { code: link.code }); return; }
    const hl = link.haunt;
    if (G.state !== 'menu') goMenu();
    const t = document.createElement('div');
    t.className = 'toast'; t.innerHTML = ghostLoader('Loading haunt run', true);
    $('toasts').appendChild(t);
    try {
      const haunt = await buildHaunt(hl.friend, hl.friendCode);
      if (seq !== linkSeq || G.state !== 'menu') return;
      startWatch(hl.mine, 'link', { haunt });
    } catch (e) {
      console.warn(e);
      if (seq === linkSeq) toast(/too (long|heavy)/.test(e && e.message) ? 'That haunt run is too long to load' : 'That replay link is broken');
    } finally { t.remove(); }
  }

  async function boot() {
    Render.init($('game'), $('bg'));
    Render.draw(null, SKINS[0], {});
    if (DEV && /[?&]mocklb=/.test(location.search)) await loadScript('src/dev.js').catch((e) => console.warn(e));
    Save.load();
    const streak = Save.claimStreak();
    Sfx.setMuted(Save.data.muted);
    applySettings();
    applyLook();
    Guide.render();
    bindInput();
    bindButtons();
    if (window.ResizeObserver) {
      let pending = 0;
      const ro = new ResizeObserver(() => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; fit(false); }); });
      SCREENS.forEach((s) => ro.observe($(s).firstElementChild));
    }
    const link = hashLink();
    const firstVisit = !link && !G.bot && !Save.data.tutorialDone && Save.data.games === 0;
    if (link && link.rep) { renderMenu(); openLink(link); }
    else if (firstVisit) { renderMenu(); startRun(false); }
    else { goMenu(); if (link) openLink(link); }
    Side.start();
    if (streak && Save.data.streak.count > 1) setTimeout(() => toast(`Day ${Save.data.streak.count} streak! <b>+${streak}</b>${COIN}`, 3200), 600);
    requestAnimationFrame(frame);
    if (document.fonts) document.fonts.load('800 16px Oxanium').then(() => { Render.labels.clear(); fit(true); }, () => {});
    setTimeout(warmRace, 1200);
    setTimeout(warmPar, 700);
    setTimeout(() => resendDaily().then(() => Side.refresh()), 1500);
    const dev = flag('stage') && STAGES.find((x) => x.id === flag('stage'));
    if (flag('drift')) {
      await loadDrift();
      if (flag('pilot') || flag('place') || flag('cross')) await loadScript('tools/drift-pilot.js').catch((e) => console.warn(e));
      if (flag('found')) DriftPlay.fill(+flag('found'));
      flyDrift({ era: flag('cross') ? ['dust', 'hole', 'pulsar', 'rings', 'eclipse', 'sling', 'dark', 'worm'].indexOf(flag('cross')) : +flag('era') || 0, place: flag('place'), quick: flag('quick') === '1', from: +flag('from') || 0, seed: flag('seed') ? +flag('seed') >>> 0 : undefined, free: flag('free') === '1', pilot: flag('pilot') && PS.Pilot && new PS.Pilot(flag('pilot'), 1) });
      if (flag('place') || flag('cross')) DriftPlay.visit(flag('place'), flag('cross'));
      DriftPlay.skip(+flag('ff') || 0);
      if (flag('museum')) openMuseum('pause', +flag('museum') - 1);
    }
    if (G.bot && dev) startStage(dev);
    else if (G.bot && !link) startRun(flag('daily') === '1');
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  boot();
})();
