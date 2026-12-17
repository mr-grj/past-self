(function () {
  'use strict';
  const PS = window.PS;
  const { Sim, C, RULES, rulesFor, dayKey, dailySeed, dailyNumber, Replay, Save, SKINS, GHOSTS, ITEMS, Sfx, Platform, LB, Render, GHOST, GEM_COL, TRAP_COL, FRIEND, NEMESIS_BONUS, NEMESIS_SEC, NAME_RE } = PS;
  const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
  const cfg = window.PS_CONFIG || {};
  const $ = (id) => document.getElementById(id);
  const COIN = '<i class="coin"></i>';
  const VIDEO = '<svg class="vid" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="2" y="6" width="14" height="12" rx="2.5" fill="currentColor"/><path d="M17 10.5l5-3v9l-5-3z" fill="currentColor"/></svg>';
  const TYPED_NAME_RE = /^[A-Za-z0-9 _.-]{2,14}$/;
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  const NAME_HINT = 'Use 2 to 14 letters, numbers, space . _ -';
  const canVibrate = typeof navigator.vibrate === 'function';
  const vibrate = (ms) => { if (!canVibrate || !Save.data.haptics || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return; try { navigator.vibrate(ms); } catch (e) {} };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const byId = (list, id) => list.find((x) => x.id === id) || list[0];
  const DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const flag = (name) => (DEV ? (location.search.match(new RegExp('[?&]' + name + '=(\\w+)')) || [])[1] : undefined);

  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const FIRST_KILL = ['First time for everything.', 'Déjà vu, but fatal.', 'History repeated itself.', 'You were in your own way.', 'Should\'ve seen that coming.'];
  const REPEAT_KILL = [(k) => `Again. That's ${k} times.`, (k) => `It knows your moves. ${k} kills now.`, (k) => `${k} times now. It's getting personal.`, (k) => `Old habits. That's ${k} times.`];
  const NEMESIS_KILL = [(k) => `Your nemesis strikes again. That's ${k} times.`, (k) => `Of course it was. ${k} kills and counting.`, (k) => `Your nemesis, again. ${k} times now.`];
  const HAUNT_KILL = ['Their past, your problem.', 'Revenge is one tap away.', 'Haunted by someone else\'s past.'];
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
    run: null, rec: null, replayCode: '', contTimer: 0, overAt: 0, playSec: 0, reviveAd: false, autoNamed: false, starting: false,
    haunt: null, race: null, nem: null, killers: [], lastKill: null, nemSpawn: -1, scoreLog: null, paceKey: null, eraFlash: false,
    drawOpts: { ghost: GHOST, best: null, friend: null },
    watch: null, shopTab: 'trail', boardDay: 'today',
    ghostCol: GHOST, skin: SKINS[0],
    hud: {},
    bot: flag('bot') === '1',
    force: flag('force'),
  };

  const attractState = () => ['menu', 'shop', 'board', 'settings'].includes(G.state);
  const SCREENS = ['menu', 'over', 'shop', 'pause', 'continue', 'board', 'watchend', 'settings'];
  function show(id) {
    if (id) $('hint').classList.add('hidden');
    SCREENS.forEach((s) => $(s).classList.toggle('hidden', s !== id));
    const inGame = !id || ['pause', 'continue', 'over', 'watchend'].includes(id);
    $('hud').classList.toggle('hidden', !(G.sim && inGame));
    $('topbar').classList.toggle('hidden', id !== 'menu');
    $('watchbar').classList.toggle('hidden', G.state !== 'watch');
    document.body.classList.toggle('watching', G.state === 'watch');
    $('btn-pause').classList.toggle('hidden', G.state === 'watch' || G.state === 'watchend');
    $('pace').classList.toggle('hidden', !(G.sim && !G.watch && (G.race || G.haunt) && (!id || id === 'pause' || id === 'continue')));
    Side.sync();
  }
  function toast(html, ms) {
    const el = document.createElement('div');
    el.className = 'toast'; el.innerHTML = html;
    $('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), ms || 2600);
    setTimeout(() => el.remove(), (ms || 2600) + 500);
  }
  function bump(el) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  function setLook(skin, ghostColor) {
    G.skin = skin; G.ghostCol = ghostColor;
    document.documentElement.style.setProperty('--ghost', ghostColor);
  }
  function resetFx() { Render.particles = []; Render.floaters = []; Render.rings = []; Render.shake = 0; Render.flash = 0; Render.callout = null; }

  function renderMenu() {
    const d = Save.data;
    $('coins').textContent = d.coins.toLocaleString();
    $('menu-best').textContent = d.best.toLocaleString();
    $('daily-num').textContent = `#${dailyNumber()}`;
    updateDailyMeta();
    $('btn-mute').classList.toggle('muted', d.muted || Platform.forcedMute);
    $('btn-tip').classList.toggle('hidden', !cfg.tipUrl || !Platform.allowsExternalLinks);
    $('btn-board').classList.toggle('hidden', !LB.enabled);
    $('btn-privacy').classList.toggle('hidden', !LB.enabled);
    const ul = $('missions-list'); ul.innerHTML = '';
    for (const m of d.missions) {
      const li = document.createElement('li');
      const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
      li.innerHTML = `<span class="m-text">${Save.missionText(m)}</span><span class="m-reward">+${m.reward}${COIN}</span><div class="bar-p"><i style="width:${pct}%"></i></div>`;
      ul.appendChild(li);
    }
    const nem = Save.nemesis();
    if (nem) {
      const li = document.createElement('li');
      li.className = 'm-nem';
      li.innerHTML = `<span class="m-text">Survive ${NEMESIS_SEC}s after Past You #${nem.n} appears, without it catching you</span><span class="m-reward">+${NEMESIS_BONUS}${COIN}</span>` +
        `<small class="m-sub"><b>NEMESIS</b> It got you ${nem.kills} times · bonus every run</small>`;
      ul.appendChild(li);
    }
    renderEra();
  }
  function renderEra() {
    const p = Save.eraProgress();
    $('era-name').textContent = p.era.name;
    $('era-next').textContent = p.next ? `Next: ${p.next.name}` : 'Final era';
    $('era-bar').style.width = Math.round(p.frac * 100) + '%';
    $('era-sub').textContent = p.next ? `${fmtDur(Save.data.lifeSec)} survived in all runs · ${fmtDur(p.left)} more to go` : `${fmtDur(Save.data.lifeSec)} survived in all runs. You've seen it all.`;
    const card = $('era');
    card.classList.toggle('up', G.eraFlash);
    G.eraFlash = false;
  }
  function applyEra() {
    const era = Save.era();
    Render.setEra(era);
    Sfx.setKey(era.key);
  }
  function updateDailyMeta() {
    const now = new Date();
    const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const mins = Math.max(1, Math.ceil((next - now) / 60000));
    const left = mins >= 60 ? `${Math.floor(mins / 60)}h left` : `${mins}m left`;
    $('daily-sub').textContent = `${LB.enabled ? 'Same level for all · ranked' : 'Same level for everyone'} · ${left}`;
  }
  setInterval(() => { if (G.state === 'menu') updateDailyMeta(); }, 20000);

  function goMenu() {
    G.state = 'menu'; G.sim = null; G.watch = null; G.haunt = null; G.race = null;
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    Platform.gameplayStop();
    renderMenu(); show('menu');
  }

  function swatchStyle(s, ghost) {
    if (s.color === 'rainbow') return 'background:conic-gradient(#f55,#fd5,#5f8,#5cf,#a7f,#f55);box-shadow:0 0 14px rgba(255,255,255,.5)';
    if (s.color === 'candy') return 'background:repeating-linear-gradient(45deg,#ff2b4a 0 5px,#fff 5px 10px);box-shadow:0 0 14px #ff2b4a';
    if (ghost) return `background:radial-gradient(circle,#fff 0 28%,${s.color} 42%,transparent 72%);box-shadow:0 0 16px ${s.color}`;
    return `background:${s.color};box-shadow:0 0 14px ${s.color}`;
  }
  function nextUnlock() {
    const d = Save.data, now = new Date();
    return SKINS.map((s) => Object.assign({ tab: 'trail', owned: d.skins.includes(s.id) }, s))
      .concat(GHOSTS.map((s) => Object.assign({ tab: 'ghost', owned: d.ghostSkins.includes(s.id) }, s)))
      .filter((s) => !s.owned && s.price > 0 && PS.inSeason(s, now))
      .sort((a, b) => a.price - b.price)[0] || null;
  }
  function openShop(tab) { G.shopTab = tab || G.shopTab; G.state = 'shop'; renderShop(); show('shop'); }
  function renderShop() {
    const d = Save.data, now = new Date();
    const ghostTab = G.shopTab === 'ghost';
    const list = ghostTab ? GHOSTS : SKINS;
    const owned = ghostTab ? d.ghostSkins : d.skins;
    const current = ghostTab ? d.ghostSkin : d.skin;
    $('shop-coins').textContent = d.coins.toLocaleString();
    document.querySelectorAll('#shop-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === G.shopTab));

    const seasonal = list.filter((s) => s.months && PS.inSeason(s, now));
    const banner = $('shop-season');
    banner.classList.toggle('hidden', !seasonal.length);
    if (seasonal.length) {
      const days = Math.min(...seasonal.map((s) => PS.seasonDaysLeft(s, now)));
      banner.textContent = `● Limited drop · ${days} day${days === 1 ? "" : "s"} left`;
    }

    const grid = $('shop-grid'); grid.innerHTML = '';
    for (const s of list) {
      const has = owned.includes(s.id), eq = current === s.id;
      if (s.months && !has && !PS.inSeason(s, now)) continue;
      const card = document.createElement('button');
      card.className = 'skin' + (eq ? ' eq' : '') + (!has && d.coins < s.price ? ' poor' : '');
      const sw = swatchStyle(s, ghostTab);
      const ltd = s.months && !has ? '<span class="ltd">LIMITED</span>' : '';
      card.innerHTML = `${ltd}<i class="sw" style="${sw}"></i><b>${s.name}</b><small>${eq ? 'EQUIPPED' : has ? 'EQUIP' : COIN + s.price.toLocaleString()}</small>`;
      card.onclick = () => {
        Sfx.click();
        if (!has) {
          if (d.coins < s.price) { toast(`Need ${(s.price - d.coins).toLocaleString()} more ${COIN}`); return; }
          d.coins -= s.price; owned.push(s.id); Sfx.coin(); toast(`Unlocked <b>${s.name}</b>!`);
        }
        if (ghostTab) d.ghostSkin = s.id; else d.skin = s.id;
        Save.save(); renderShop();
      };
      grid.appendChild(card);
    }
    const free = $('btn-free-coins');
    const left = 5 - (d.freeCoinsDay === PS.today() ? d.freeCoinsUsed || 0 : 0);
    const shopAds = cfg.rewardedShopCoins !== false;
    free.classList.toggle('hidden', !shopAds || !Platform.canRewarded || left <= 0);
    free.innerHTML = `${VIDEO} +60 ${COIN} <small>${left}/5 today</small>`;
    $('free-note').classList.toggle('hidden', !shopAds || !Platform.rewardedBlocked);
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
  async function openBoard(dayTab) {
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
      el.innerHTML = `<span class="rk">${Number(r.rank) || ''}</span><span class="nm">${esc(r.name)}</span><span class="sc">${r.score.toLocaleString()}</span><span class="pl" aria-hidden="true">▶</span>`;
      el.title = `Watch ${r.name}'s run`;
      el.onclick = () => watchRow(r, 'board', day);
      return el;
    };
    try {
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
      if (!rows.length) status.innerHTML = `<span>${G.boardDay === 'today' ? 'No runs yet. Be the first!' : 'No runs that day.'}</span>`;
      else if (!played && G.boardDay === 'today') status.innerHTML = '<span>Play today\'s challenge to get ranked</span>';
      else status.innerHTML = Save.data.name ? `<button class="link" id="btn-rename">Rename ${esc(Save.data.name)}</button>` : '';
      const rn = $('btn-rename'); if (rn) rn.onclick = openRename;
    } catch (e) {
      console.warn(e);
      if (stale()) return;
      status.classList.remove('loading');
      status.textContent = 'Leaderboard offline. Try again later.';
    }
  }
  function openRename() {
    Sfx.click();
    $('board-status').classList.add('hidden');
    $('rename-form').classList.remove('hidden');
    const input = $('rename-input');
    input.value = Save.data.name || '';
    input.focus(); input.select();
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
  async function submitDaily() {
    const d = Save.data;
    if (!LB.enabled || !d.name || !d.daily.best || !d.daily.replay) return null;
    const sig = `${d.daily.best}|${d.name}`;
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
  async function autoName() {
    const u = Platform.username;
    if (!u || Save.data.name || G.autoNamed) return false;
    G.autoNamed = true;
    if (!NAME_RE.test(u) || !await LB.nameFree(u, Save.data.player)) return false;
    if (Save.data.name) return true;
    Save.data.name = u; Save.save();
    return true;
  }
  function showNameForm(prefill) {
    $('lb-status').classList.add('hidden');
    $('name-form').classList.remove('hidden');
    $('name-input').value = prefill && TYPED_NAME_RE.test(prefill) ? prefill : '';
  }
  function lbLine(html) { $('lb-status').innerHTML = `<span>${html}</span><span class="arr">Board ›</span>`; }
  async function showDailyRank() {
    $('lb-status').innerHTML = ghostLoader('Submitting your run', true);
    try { lbLine(`<b>#${await submitDaily()}</b> today`); Side.refresh(); }
    catch (e) {
      if (!LB.taken(e)) { console.warn(e); lbLine('Leaderboard offline'); return; }
      const n = Save.data.name;
      Save.data.name = ''; Save.save();
      showNameForm(n);
      toast(takenMsg(n), 4000);
    }
  }

  const SIDE_W = 300;
  const STAR = Array.from({ length: 16 }, (_, i) => { const a = (i * Math.PI) / 8, r = i % 2 ? 3.4 : 7.4; return `${(8 + Math.cos(a) * r).toFixed(2)},${(8 + Math.sin(a) * r).toFixed(2)}`; }).join(' ');
  function itemIcon(it, known) {
    const paint = known ? `fill="${it.color}"` : 'fill="none" stroke="currentColor" stroke-width="1.3"';
    const shape = it.kind === 'avoid' ? `<polygon points="${STAR}" ${paint}/>` : `<path d="M8 1.6 12.6 8 8 14.4 3.4 8z" ${paint}/>`;
    return `<svg viewBox="0 0 16 16" aria-hidden="true">${shape}</svg>`;
  }
  const Guide = {
    key: '', lists: [], bars: {},
    known(it) { return !it.fresh || !!Save.data.seen[it.id]; },
    render() {
      const html = ITEMS.map((it) => {
        const known = this.known(it);
        const from = it.kind === 'avoid' ? C.TRAP_GEMS : C.STASIS_GEMS;
        return `<li class="gi ${it.kind}${known ? '' : ' unknown'}" data-id="${it.id}" style="--c:${it.color}">${itemIcon(it, known)}` +
          `<span class="gi-t"><b>${known ? it.name : '???'}</b><small>${known ? it.text : `Can appear after ${from} gems`}</small></span><i class="gi-bar"><i></i></i></li>`;
      }).join('');
      this.lists = [$('guide-list'), $('pause-guide-list')];
      this.lists.forEach((ul) => { ul.innerHTML = html; });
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
      const on = live ? [sim.gem && sim.gem.type !== 'gem' ? sim.gem.type : '', sim.trap ? sim.trap.type : ''] : [];
      const act = live ? { phase: sim.phasing && sim.phaseLen ? (sim.phaseUntil - sim.step) / sim.phaseLen : 0, stasis: sim.frozen ? (sim.stasisUntil - sim.step) / (C.STASIS_TIME * C.HZ) : 0, haste: sim.hasted ? (sim.hasteUntil - sim.step) / (C.HASTE_TIME * C.HZ) : 0 } : {};
      const key = on.join() + '|' + Object.keys(act).filter((k) => act[k] > 0).join();
      if (key !== this.key) {
        this.key = key;
        for (const ul of this.lists) for (const li of ul.children) {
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
    get railed() { return this.wide && !['shop', 'board', 'settings', 'boot'].includes(G.state); },
    get visible() { return LB.enabled && this.railed; },
    get live() { return G.daily && G.sim && ['ready', 'play', 'dying', 'continue', 'pause'].includes(G.state); },
    layout() {
      const wide = this.wide;
      document.body.classList.toggle('wide', wide);
      Render.sideW = wide ? SIDE_W : 0;
      Render.resize();
      this.sync();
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
      if (!this.visible || document.hidden || this.idle) return;
      if (this.busy) { this.again = true; return; }
      this.busy = true;
      const day = dayKey();
      try {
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
          if (r && (r.rid || r.replay) && !this.live) b.onclick = () => watchRow(r, 'menu', this.day);
        });
      }
      let f;
      if (this.live && me) {
        const above = all[idx - 1];
        f = beyond ? `<span class="target"><b>+${(above.score - me.score + 1).toLocaleString()}</b> to reach the top ${all.length - 1}</span>`
          : above ? `<span class="target"><b>+${(above.score - me.score + 1).toLocaleString()}</b> to pass ${esc(above.name)}</span>` : '<span class="target top">You\'re #1 today</span>';
      } else f = '<button class="side-more" id="side-more">Full leaderboard ›</button>';
      if (foot.dataset.f !== f) { foot.dataset.f = f; foot.innerHTML = f; const m = $('side-more'); if (m) m.onclick = () => { Sfx.init(); Sfx.click(); openBoard('today'); }; }
    },
  };

  function renderOverBoard() {
    const on = G.daily && LB.enabled && G.run.score > 0;
    $('over-lb').classList.toggle('hidden', !on);
    $('lb-note').classList.toggle('hidden', !on || !!Save.data.seen.lb);
    if (!on) return;
    if (!Save.data.name && Platform.username && !G.autoNamed) {
      const run = G.run;
      $('name-form').classList.add('hidden');
      $('lb-status').classList.remove('hidden');
      $('lb-status').innerHTML = ghostLoader('Submitting your run', true);
      autoName().then((ok) => { if (G.run !== run) return; if (ok) showDailyRank(); else showNameForm(Platform.username); });
      return;
    }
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
    const f = G.force;
    if (!sim.alive || sim.gems < 1) return;
    if (GEM_COL[f] && sim.gem && sim.gem.type === 'gem' && sim.gem.born === sim.step && sim.gems % 2) {
      sim.gem.type = f;
      for (const e of sim.events) if (e.type === 'gemSpawn') e.gemType = f;
    }
    if (TRAP_COL[f] && !sim.trap && sim.gem) sim.spawnTrap(f);
  }
  function stepRun(t, silent) {
    G.rec.push(t);
    G.sim.update(t);
    if (G.force) forceItem(G.sim);
    logScore();
    handleEvents(G.sim, silent);
  }

  function startRun(daily, haunt) {
    G.haunt = haunt || null;
    G.daily = !haunt && !!daily;
    G.runDay = dayKey();
    const seed = haunt ? haunt.rep.seed : flag('seed') ? +flag('seed') >>> 0 : G.daily ? dailySeed(G.runDay) : (Math.random() * 2 ** 32) >>> 0;
    G.sim = new Sim(seed, flag('rules') === '1' ? 1 : G.daily ? rulesFor(G.runDay) : RULES);
    if (haunt) G.sim.haunt = haunt.track;
    G.rec = new Replay.Recorder();
    if (!G.scoreLog) G.scoreLog = new Int32Array(1 << 15);
    G.scoreLog[0] = 0;
    G.watch = null;
    G.acc = 0;
    G.nem = Save.nemesis(); G.killers = []; G.lastKill = null; G.nemSpawn = -1;
    G.race = G.daily && Save.data.raceFx ? raceTrack(seed) : null;
    G.paceKey = null;
    releaseInput();
    setLook(Save.skin(), Save.ghost().color);
    resetFx();
    $('hud-mode').textContent = haunt ? 'HAUNT' : G.daily ? `DAILY #${dailyNumber(G.runDay)}` : '';
    $('pace').className = 'pace' + (haunt ? ' haunt' : '');
    if (G.race || G.haunt) updatePace();
    toReady();
    if (G.bot) {
      beginPlay();
      const ff = +flag('ff') || 0;
      for (let i = 0; i < ff * C.HZ && G.sim.alive; i++) stepRun(G.sim.botTurn(), true);
      if (!G.sim.alive) {
        onDeath();
        const go = flag('go');
        if (go === 'continue') afterDeath(); else if (go === 'over') finishRun();
      }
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
    if (G.sim.step === 0 && G.haunt) html = `<b class="v">${esc(hName(true))}</b> is the violet ghost. Same start as you, deadly after a second, so take a different path. Outlive their run to beat them.`;
    else if (G.sim.step === 0 && G.race && !Save.data.seen.race) html = 'The white ring marked <b>YOUR BEST</b> is your best run today. It can\'t hurt you. The pill up top shows if you\'re ahead.';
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
    Platform.gameplayStart();
  }
  function onDeath() {
    stickUp();
    G.state = 'dying'; G.slow = 1.0;
    Platform.gameplayStop();
  }
  function updatePace() {
    let key, txt, cls = '';
    if (G.race) {
      const tr = G.race, diff = G.sim.score - tr.scores[Math.min(G.sim.step, tr.end)];
      key = diff;
      if (key === G.paceKey) return;
      txt = diff > 0 ? `▲ ${diff.toLocaleString()} ahead of your best` : diff < 0 ? `▼ ${(-diff).toLocaleString()} behind your best` : 'Level with your best';
      cls = diff > 0 ? ' up' : diff < 0 ? ' down' : '';
    } else if (G.haunt) {
      const left = G.haunt.track.end - G.sim.step;
      key = left > 0 ? Math.ceil(left / C.HZ) : -1;
      if (key === G.paceKey) return;
      txt = left > 0 ? `Outlive ${hName(true)}: ${key}s to go` : `You outlived ${hName(false)}`;
      cls = left > 0 ? ' haunt' : ' haunt up';
    } else return;
    G.paceKey = key;
    const el = $('pace');
    el.textContent = txt;
    el.className = 'pace' + cls;
  }
  function reviveOffer() {
    const s = G.sim;
    if (s.revived || s.gems < C.REVIVE_GEMS) return null;
    if (cfg.rewardedRevive !== true || !Platform.monetized || G.daily || G.haunt) return 'free';
    return Platform.canRewarded ? 'ad' : null;
  }
  function afterDeath() {
    const s = G.sim, offer = reviveOffer();
    if (offer) {
      G.state = 'continue'; G.contTimer = 5; G.reviveAd = offer === 'ad';
      $('continue').classList.toggle('ad', G.reviveAd);
      $('revive-label').innerHTML = G.reviveAd ? `${VIDEO} REVIVE` : 'REVIVE';
      $('cont-score').textContent = s.score.toLocaleString();
      $('cont-best').textContent = s.score > Save.data.best ? 'New best run' : `${(Save.data.best - s.score + 1).toLocaleString()} points from your best`;
      show('continue');
    } else finishRun();
  }
  async function revive() {
    if (Platform.busy || G.state !== 'continue') return;
    const sim = G.sim;
    if (G.reviveAd) {
      const r = await Platform.rewarded();
      if (r.ok) noteAdShown();
      if (G.state !== 'continue' || G.sim !== sim) return;
      if (!r.ok) { adFailed(r); return; }
    }
    if (sim.revive()) { handleEvents(sim, false); G.paceKey = null; toReady(); }
    else finishRun();
  }
  function noteAdShown() {
    const d = Save.data;
    d.deathsSinceAd = 0; d.lastAdAt = Date.now(); Save.save();
  }
  function adFailed(r) {
    if (Platform.provider === 'poki' || ['cancelled', 'declined', 'busy'].includes(r.code)) return;
    if (r.code === 'adblock' || Platform.rewardedBlocked) { toast('Bonus videos are off while an ad blocker is on'); return; }
    toast('No video available right now. Try again later.');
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
    const killed = n ? `KILLED BY ${wasNem ? 'YOUR NEMESIS' : 'PAST YOU'} #${n}` : 'YOUR PAST CAUGHT UP';
    if (!G.haunt) return [killed, n ? (Save.data.games === 1 && !G.daily ? FIRST_EXPLAIN : killLine(n, wasNem)) : '', ''];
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
  function renderForm() {
    const box = $('over-form');
    const list = G.haunt ? [] : Save.formList(G.daily ? 'daily' : 'normal');
    if (list.length < 2) { box.classList.add('hidden'); return; }
    const st = PS.formStats(list);
    const n = st.scores.length;
    box.classList.remove('hidden');
    $('form-svg').innerHTML = sparkSvg(st.scores);
    $('form-label').textContent = `YOUR FORM · LAST ${n} ${G.daily ? 'DAILY RUNS' : 'RUNS'}`;
    const line = $('form-line');
    line.textContent = st.line || `${5 - n} more run${5 - n === 1 ? '' : 's'} to see your trend`;
    line.className = st.tone ? 'f-' + st.tone : '';
  }
  function finishRun() {
    const s = G.sim;
    G.replayCode = encodeRun();
    G.run = {
      score: s.score, gems: s.gems, grazes: s.grazes, time: s.time,
      bestChain: s.bestChain, ghosts: s.maxGhosts, rewinds: s.rewinds, skims: s.skims, freezes: s.freezes, replay: G.replayCode,
      killers: G.killers.slice(), nemesisN: G.nem ? G.nem.n : 0, nemesisSpawnSec: G.nemSpawn >= 0 ? G.nemSpawn / C.HZ : -1,
    };
    const res = Save.applyRun(G.run, G.daily, G.runDay, { haunt: !!G.haunt });
    Save.data.deathsSinceAd++; Save.save();
    if (res.dailyBest) {
      RaceCache.code = G.replayCode;
      RaceCache.track = { hx: s.hx.slice(0, s.step + 1), hy: s.hy.slice(0, s.step + 1), end: s.step, score: s.score, scores: G.scoreLog.slice(0, s.step + 1), seed: s.seed };
    }
    G.state = 'over'; G.overAt = performance.now();
    const [title, sub, line] = overTitle();
    G.shareLine = line;
    $('over-title').textContent = title;
    $('over-sub').textContent = sub;
    $('over-sub').classList.toggle('hidden', !sub);
    $('over-mode').textContent = G.haunt ? `HAUNT · ${hName(true).toUpperCase()}` : G.daily ? `DAILY #${dailyNumber(G.runDay)}` : '';
    $('over-score').textContent = '0';
    countUp($('over-score'), s.score, 700);
    const best = $('over-best');
    best.className = 'best-line' + (res.newBest || res.dailyBest ? ' newbest' : '');
    best.textContent = G.haunt ? 'Haunt runs don\'t count toward your best' : res.newBest ? 'NEW BEST' : res.dailyBest ? 'DAILY BEST' : `Best ${Save.data.best.toLocaleString()}`;
    const eraEl = $('over-era');
    eraEl.classList.toggle('hidden', !res.eraUp);
    if (res.eraUp) {
      eraEl.textContent = `NEW ERA · ${res.eraUp.name.toUpperCase()}`;
      G.eraFlash = true;
      applyEra();
      setTimeout(() => { Sfx.era(); Render.flashScreen('#ffd23f', 0.25); }, 450);
    }
    renderForm();
    $('st-gems').textContent = s.gems;
    $('st-chain').textContent = '×' + Math.min(s.bestChain + 1, C.MAX_MULT);
    $('st-ghosts').textContent = s.maxGhosts;
    $('st-time').textContent = s.time.toFixed(1) + 's';
    G.run.coins = res.coins;
    $('st-coins').textContent = '+' + (res.coins + res.completed.reduce((a, m) => a + m.reward, 0)).toLocaleString();
    G.earned = res.coins + res.completed.reduce((a, m) => a + m.reward, 0);
    renderUnlock(true);
    $('btn-double').classList.toggle('hidden', !(cfg.rewardedDouble !== false && Platform.canRewarded && res.coins >= num(cfg.doubleMinCoins, 10)));
    $('btn-double').disabled = false;
    const notes = res.completed.map((m) => `✓ ${m.text} <b>+${m.reward}</b>${COIN}`);
    if (res.nemesisBonus) notes.unshift(`✓ Outlasted nemesis #${G.nem.n} <b>+${res.nemesisBonus}</b>${COIN}`);
    notes.forEach((html, i) => setTimeout(() => { toast(html, 3000); Sfx.coin(); }, 700 + i * 500));
    renderOverBoard();
    if (res.newBest) { setTimeout(() => Sfx.best(), 300); Platform.happy(); }
    $('over').classList.add('locked');
    setTimeout(() => $('over').classList.remove('locked'), 550);
    show('over');
  }
  function renderUnlock(animate) {
    const item = nextUnlock(), coins = Save.data.coins;
    const row = $('over-unlock'), have = $('ul-have'), gain = $('ul-gain');
    row.classList.toggle('ready', !!item && coins >= item.price);
    row.dataset.tab = item ? item.tab : 'trail';
    if (!item) {
      $('ul-sw').style.cssText = 'display:none';
      $('ul-name').textContent = 'All skins unlocked';
      $('ul-kind').textContent = '';
      $('ul-count').innerHTML = `${coins.toLocaleString()}${COIN}`;
      have.style.width = '100%'; gain.style.width = '0';
      return;
    }
    const ready = coins >= item.price;
    $('ul-sw').style.cssText = swatchStyle(item, item.tab === 'ghost');
    $('ul-name').textContent = item.name;
    $('ul-kind').textContent = ready ? 'ready to unlock' : item.tab === 'ghost' ? 'next ghost colour' : 'next skin';
    $('ul-count').innerHTML = ready ? 'Unlock' : `${coins.toLocaleString()}<small> / ${item.price.toLocaleString()}</small>${COIN}`;
    const pct = (v) => Math.min(100, (Math.max(0, v) / item.price) * 100);
    const before = pct(coins - G.earned), after = pct(coins);
    have.style.width = before + '%';
    if (animate) { gain.style.transition = 'none'; gain.style.width = '0'; void gain.offsetWidth; gain.style.transition = ''; }
    requestAnimationFrame(() => { gain.style.width = after - before + '%'; });
  }
  function interstitialDue() {
    if (!Platform.canInterstitial) return false;
    const d = Save.data;
    return d.deathsSinceAd >= num(cfg.interstitialEvery, 3) &&
      Date.now() - d.lastAdAt >= num(cfg.interstitialMinGapSec, 180) * 1000 &&
      G.playSec >= num(cfg.interstitialFirstAfterSec, 180);
  }
  async function playAgain(daily) {
    if (Platform.busy || G.starting) return;
    const from = G.state;
    if (interstitialDue()) {
      G.starting = true;
      await Platform.interstitial();
      G.starting = false;
      noteAdShown();
      if (G.state !== from) return;
    }
    startRun(daily === undefined ? G.daily : daily, daily === undefined ? G.haunt : null);
  }
  async function doubleCoins() {
    const run = G.run, btn = $('btn-double');
    if (Platform.busy || !run || run.doubled || G.state !== 'over') return;
    btn.disabled = true;
    const r = await Platform.rewarded();
    btn.disabled = false;
    if (r.ok) noteAdShown();
    if (G.run !== run || run.doubled) return;
    if (!r.ok) { adFailed(r); if (!Platform.canRewarded) btn.classList.add('hidden'); return; }
    run.doubled = true;
    Save.data.coins += run.coins; Save.save();
    G.earned += run.coins;
    $('st-coins').textContent = '+' + G.earned.toLocaleString();
    bump($('st-coins'));
    renderUnlock(true);
    $('btn-double').classList.add('hidden');
    Sfx.coin();
  }
  function pause(reason) {
    if (G.state !== 'play' && G.state !== 'ready') return;
    G.state = 'pause';
    releaseInput();
    Platform.gameplayStop(reason);
    show('pause');
  }
  async function resume() {
    if (G.state !== 'pause' || Platform.busy || G.starting) return;
    if (cfg.interstitialOnResume && Platform.canInterstitial) {
      G.starting = true;
      await Platform.interstitial();
      G.starting = false;
      if (G.state !== 'pause') return;
    }
    toReady();
  }

  function cleanName(n) { return NAME_RE.test(n || '') ? n : ''; }
  function startWatch(rep, from, extra) {
    extra = extra || {};
    rep.name = cleanName(rep.name);
    const haunt = rep.haunt ? extra.haunt : null;
    if (rep.haunt && !haunt) { toast('That replay link is broken'); goMenu(); return; }
    const skin = byId(SKINS, rep.skin), ghost = byId(GHOSTS, rep.ghost);
    G.watch = { rep, player: new Replay.Player(rep, haunt && haunt.track), speed: 1, hold: 0.6, revivePause: false, endIn: -1, from, code: extra.code || '', haunt, lastKill: null };
    G.sim = G.watch.player.sim;
    G.haunt = null; G.race = null;
    G.state = 'watch'; G.acc = 0;
    setLook(skin, ghost.color);
    resetFx();
    const mode = haunt ? `HAUNTING ${(haunt.name || 'A FRIEND').toUpperCase()}` : rep.daily ? `DAILY #${rep.dailyNumber}` : '';
    $('hud-mode').textContent = haunt ? 'HAUNT' : rep.daily ? `DAILY #${rep.dailyNumber}` : '';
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
      if (p.done) { w.endIn = 1.0; return; }
      if (!w.revivePause) { w.revivePause = true; w.hold = 1.0; Render.float(s.x, s.y - 40, 'REVIVE', '#5cffb0', 18, 1); return; }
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
    $('we-sub').textContent = `${s.gems} gems · ${s.time.toFixed(1)}s · ${s.maxGhosts} past selves` + (ok ? ' · verified ✓' : '');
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
    if (from === 'board') openBoard(); else goMenu();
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
      const link = await Platform.shareLink(key, value);
      const text = `${head}\n🏆 ${r.score} pts · 💎 ${r.gems} · ⚡×${Math.min(r.bestChain + 1, C.MAX_MULT)} · ⏱ ${r.time.toFixed(1)}s\nOutran ${r.ghosts} of my past selves ${'👻'.repeat(Math.min(r.ghosts, 12))}` + (link ? `\n${tail}` : '');
      if (navigator.share) {
        try { await navigator.share(link ? { text, url: link } : { text }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      const full = link ? `${text} ${link}` : text;
      try { await navigator.clipboard.writeText(full); toast(link ? 'Copied, with a link to watch your run!' : 'Copied your result!'); }
      catch (e) {
        if (Platform.name === 'web') window.prompt('Copy your result:', full);
        else toast('Sharing isn\'t available here');
      }
    } finally { shareBusy = false; }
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
          if (!e.fast && sim.gems > 1) Render.float(e.x, e.y + 24, 'chain lost', '#9a92c8', 13, 0.7);
          Render.kick(5);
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
          const who = own ? hName(true) : (G.watch && G.watch.haunt && G.watch.haunt.name) || 'Their';
          if (!silent) Render.float(e.x, e.y - 34, `${who.toUpperCase()}'S RUN ENDED`, FRIEND, 15, 1.6);
          if (sfx) sfx.pass();
          break;
        }
        case 'expire':
          Render.burst(e.x, e.y, '#ffe45c', 10, 120, 0.5, 3);
          break;
        case 'graze':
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
        case 'bounce':
          Render.burst(e.x, e.y, skinCol, 5, 120, 0.3, 3);
          if (sfx) sfx.bounce();
          break;
        case 'death':
          if (own) { G.lastKill = { ghost: e.ghost || 0, haunt: !!e.haunt }; if (e.ghost > 0) G.killers.push(e.ghost); }
          else if (watching && G.watch) G.watch.lastKill = { ghost: e.ghost || 0, haunt: !!e.haunt };
          Render.burst(e.x, e.y, skinCol, 50, 420, 1.1, 6);
          Render.burst(e.x, e.y, GH, 30, 300, 0.9, 5);
          Render.ring(e.x, e.y, '#ffffff', 5, 140, 0.6, 5);
          if (!silent) { Render.kick(22); Render.flashScreen(GH, 0.35); }
          if (sfx) { sfx.death(); if (!watching) vibrate(70); }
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
          Render.float(e.x, e.y - 30, e.trapType === 'haste' ? 'HASTE' : 'ECHO ×2', col, 19, 1.1);
          if (!silent) { Render.kick(9); Render.flashScreen(col, 0.18); }
          if (sfx) { if (e.trapType === 'haste') sfx.haste(); else sfx.echo(); if (!watching) vibrate(30); }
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
      }
    }
  }

  function meet(sim) {
    if (!sim.alive) return;
    const seen = Save.data.seen, g = sim.gem && sim.gem.type, t = sim.trap && sim.trap.type;
    const id = g && ITEM[g].fresh && !seen[g] ? g : t && !seen[t] ? t : '';
    if (!id) return;
    Guide.learn(id);
    Render.showCallout(ITEM[id], id === t ? sim.trap : sim.gem, id === t);
  }

  const SETTINGS = [
    { key: 'stick', name: 'Joystick', sub: 'Drag anywhere to steer, instead of holding a side' },
    { key: 'raceFx', name: 'Race your best', sub: 'Show today\'s best run as a ring in daily runs' },
    { key: 'haptics', name: 'Vibration', sub: 'Buzz on gems, near misses and crashes', when: () => canVibrate },
    { key: 'shake', name: 'Screen shake', sub: 'Shake and flash on crashes and big moments' },
  ];
  function privacyText() {
    const cg = Platform.name === 'crazygames';
    const where = cg ? 'on this device, and in your CrazyGames account when you are signed in' : 'on this device';
    const lb = LB.enabled ? ` If you join the daily leaderboard, your ${cg ? 'name (your CrazyGames username when signed in)' : 'name'}, score and replay are public and kept for about a week, linked to a random player ID. To limit abuse, the leaderboard server keeps a salted hash of your IP address for up to two days, and its host (Supabase) may briefly log requests.` : '';
    const ads = Platform.name === 'web' ? ' The game itself has no ads, analytics or tracking.' : ` Ads, and the privacy choices that come with them, are handled by ${Platform.name === 'poki' ? 'Poki' : 'CrazyGames'}.`;
    return `<b>Privacy</b> Your progress is saved ${where}.${lb}${ads}`;
  }
  function applySettings() {
    const d = Save.data;
    document.body.classList.toggle('stick', d.stick);
    Render.calm = !d.shake;
    $('hint-how').textContent = d.stick ? 'Touch and drag anywhere to steer (or ← →)' : 'Hold left / right side (or ← →) to start';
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
      row.onclick = () => toggleSetting(o.key);
      list.appendChild(row);
    }
  }
  function toggleSetting(key) {
    const d = Save.data;
    Sfx.init(); Sfx.click();
    d[key] = !d[key]; Save.save();
    if (key === 'haptics') vibrate(15);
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
  function releaseInput() { G.keys.left = G.keys.right = false; G.pointers.clear(); stickUp(); }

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
    const KEYL = ['ArrowLeft', 'KeyA'], KEYR = ['ArrowRight', 'KeyD'];
    window.addEventListener('keydown', (e) => {
      if (Platform.busy) { if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); return; }
      if (e.target && e.target.tagName === 'INPUT') return;
      if (settingsOpen()) { if (e.code === 'Escape') { e.preventDefault(); Sfx.click(); closeSettings(); } return; }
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
        else if (G.state === 'watch') cycleSpeed();
        else if (G.state === 'watchend') $('btn-we-play').click();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        if (G.state === 'pause') resume();
        else if (G.state === 'watch' || G.state === 'watchend') exitWatch();
        else pause();
      } else if (e.code === 'ArrowDown' || e.code === 'PageDown' || e.code === 'PageUp') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      if (KEYL.includes(e.code)) G.keys.left = false;
      if (KEYR.includes(e.code)) G.keys.right = false;
    });
    const cv = Render.canvas;
    const side = (e) => (e.clientX < Render.ox + (C.W * Render.scale) / 2 ? -1 : 1);
    cv.addEventListener('pointerdown', (e) => {
      if (Platform.busy || (G.state !== 'ready' && G.state !== 'play')) return;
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
    window.addEventListener('blur', () => { releaseInput(); pause('focus'); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause('focus'); else Side.refresh(); });
    Platform.onBusy((busy) => { if (busy) releaseInput(); });
    window.addEventListener('resize', () => Side.layout());
    window.addEventListener('hashchange', () => { const link = hashLink(); if (link) openLink(link); });
  }

  function bindButtons() {
    const on = (id, fn) => $(id).addEventListener('click', (e) => { e.stopPropagation(); if (Platform.busy) return; Sfx.init(); Sfx.click(); fn(e); });
    on('btn-play', () => startRun(false));
    on('btn-daily', () => startRun(true));
    on('btn-shop', () => openShop());
    on('over-unlock', () => {
      const item = nextUnlock(), d = Save.data;
      if (!item || d.coins < item.price) { openShop($('over-unlock').dataset.tab); return; }
      d.coins -= item.price;
      if (item.tab === 'ghost') { d.ghostSkins.push(item.id); d.ghostSkin = item.id; }
      else { d.skins.push(item.id); d.skin = item.id; }
      Save.save(); Sfx.coin();
      toast(`<b>${item.name}</b> unlocked &amp; equipped`);
      G.earned = 0;
      renderUnlock(false);
    });
    on('lb-status', () => openBoard('today'));
    on('btn-shop-back', goMenu);
    document.querySelectorAll('#shop-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); G.shopTab = b.dataset.tab; renderShop(); }));
    on('btn-board', () => openBoard('today'));
    on('btn-board-back', goMenu);
    on('btn-board-play', () => startRun(true));
    document.querySelectorAll('#board-tabs button').forEach((b) => b.addEventListener('click', () => { Sfx.click(); openBoard(b.dataset.day); }));
    on('btn-mute', () => { Save.data.muted = !Save.data.muted; Sfx.setMuted(Save.data.muted); Save.save(); renderMenu(); });
    on('btn-tip', () => { if (Platform.allowsExternalLinks && cfg.tipUrl) window.open(cfg.tipUrl, '_blank', 'noopener'); });
    on('btn-settings', openSettings);
    on('btn-privacy', () => { openSettings(); $('set-privacy').scrollIntoView({ block: 'nearest' }); });
    on('btn-pause-settings', openSettings);
    on('btn-settings-back', closeSettings);
    on('btn-again', () => { if (!$('over').classList.contains('locked')) playAgain(); });
    on('btn-over-menu', goMenu);
    on('btn-share', share);
    on('btn-watch', () => startWatch(Replay.decode(encodeRun()), 'over', { haunt: G.haunt }));
    on('btn-wb-haunt', playInside);
    on('btn-we-haunt', playInside);
    on('btn-double', doubleCoins);
    on('btn-revive', revive);
    on('btn-skip', () => { if (G.state === 'continue') finishRun(); });
    on('btn-pause', pause);
    on('btn-resume', resume);
    on('btn-pause-menu', goMenu);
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
    on('btn-free-coins', async () => {
      const d = Save.data, used = () => (d.freeCoinsDay === PS.today() ? d.freeCoinsUsed || 0 : 0);
      if (Platform.busy || used() >= 5) return;
      const r = await Platform.rewarded();
      if (r.ok) noteAdShown();
      if (!r.ok) { adFailed(r); if (G.state === 'shop') renderShop(); return; }
      if (used() >= 5) return;
      if (d.freeCoinsDay !== PS.today()) { d.freeCoinsDay = PS.today(); d.freeCoinsUsed = 0; }
      d.freeCoinsUsed++; d.coins += 60; Save.save(); Sfx.coin();
      toast(`+60 ${COIN} added`);
      if (G.state === 'shop') renderShop();
    });
  }

  function setText(key, el, v) { if (G.hud[key] !== v) { G.hud[key] = v; el.textContent = v; return true; } return false; }
  let hudEl = null;
  function updateHud() {
    const s = G.sim; if (!s) return;
    const h = hudEl || (hudEl = { score: $('hud-score'), mult: $('hud-mult'), ghosts: $('hud-ghosts'), label: $('hud-ghosts-label'), time: $('hud-time') });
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
    const tenths = Math.floor(s.step / 12);
    if (G.hud.tenths !== tenths) { G.hud.tenths = tenths; h.time.textContent = (tenths / 10).toFixed(1) + 's'; }
    if (G.race || G.haunt) updatePace();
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
    if (st === 'play') {
      G.acc += dt; G.playSec += dt;
      while (G.acc >= C.DT) {
        stepRun(G.bot ? G.sim.botTurn() : turnInput(), false);
        G.acc -= C.DT;
        if (!G.sim.alive) { onDeath(); break; }
      }
    } else if (st === 'dying') {
      G.slow -= dt;
      if (G.slow <= 0) afterDeath();
    } else if (st === 'continue') {
      if (!Platform.busy) {
        G.contTimer -= dt;
        const left = Math.max(0, G.contTimer);
        $('cont-ring').style.setProperty('--p', left / 5);
        setText('cont', $('cont-num'), String(Math.ceil(left)));
        if (G.contTimer <= 0) finishRun();
      }
    } else if (st === 'watch') {
      watchTick(dt);
    } else if (attractState()) {
      demoTick(dt);
    }
    Render.tick(dt);
    const attract = attractState();
    const o = G.drawOpts;
    o.ghost = attract ? GHOST : G.ghostCol;
    o.best = !attract && G.race && !G.watch ? G.race : null;
    o.friend = attract ? null : G.watch ? G.watch.haunt : G.haunt;
    if (o.friend && !o.friend.label) o.friend.label = (o.friend.name || 'FRIEND').toUpperCase();
    Render.draw(attract ? G.demo : G.sim, attract ? SKINS[0] : G.skin, o);
    if (G.sim && !attract) { updateHud(); if (st === 'play' || st === 'watch') meet(G.sim); }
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
  function platformLink() {
    const broken = () => { toast('That replay link is broken'); return null; };
    const w = Platform.linkParam('w');
    if (w) return parseLink('w', w, broken);
    const h = Platform.linkParam('h');
    return h ? parseLink('h', h, broken) : null;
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
    Render.init($('game'));
    Render.draw(null, SKINS[0], {});
    await Platform.init(PS.KEY);
    Save.store = Platform.store;
    Save.load();
    Sfx.setMuted(Save.data.muted);
    Sfx.setForced(Platform.forcedMute);
    applySettings();
    applyEra();
    Guide.render();
    bindInput();
    bindButtons();
    const link = hashLink() || platformLink();
    const firstVisit = !link && !G.bot && !Save.data.tutorialDone && Save.data.games === 0;
    if (link && link.rep) { renderMenu(); openLink(link); }
    else if (firstVisit) { renderMenu(); startRun(false); }
    else { goMenu(); if (link) openLink(link); }
    Side.start();
    Platform.loadingDone();
    const streak = Save.claimStreak();
    if (streak && Save.data.streak.count > 1) setTimeout(() => toast(`Day ${Save.data.streak.count} streak! <b>+${streak}</b>${COIN}`, 3200), 600);
    requestAnimationFrame(frame);
    setTimeout(warmRace, 1200);
    if (G.bot && !link) startRun(flag('daily') === '1');
    if (Platform.usesServiceWorker && 'serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  boot();
})();
