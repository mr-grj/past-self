(function () {
  'use strict';
  const { DriftEras: Eras, DriftFinds: Finds, DriftWorld: World, Save, icon } = window.PS;
  const $ = (id) => document.getElementById(id);
  const S = { era: 0, pick: '', host: null };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const found = () => Save.data.drift.found, been = (id) => Save.data.drift.been.includes(id), open = (era) => era <= Save.data.drift.open;
  const wide = () => window.innerWidth >= 900;
  const tick = (p) => {
    if (p.on !== undefined) return Eras.yearText(p).replace(/^In a? ?/, '').replace(' years', '').replace(/ (m|b|tr|quadr)illion/, (x, a) => ` ${{ m: 'M', b: 'B', tr: 'T', quadr: 'Q' }[a]}`);
    return p.y < -1e5 ? `${+(-p.y / 1e6).toFixed(1)} M` : Eras.yearText(p);
  };
  const UNIT = ['Millions of years ago', '', '', '', '', '', 'Years from now. M is a million', 'Years from now. B, T, Q: billion, trillion, quadrillion'];
  const near = (f) => `${f.else ? cap(f.where.split(', ').pop()) : cap(f.place.short)}, ${Eras.yearText(f.place).replace(/^In /, 'in ')}`;
  const size = (c, k) => { const r = c.getBoundingClientRect(), w = Math.round((r.width || 180) * k), h = Math.round((r.height || 110) * k); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return [w, h]; };
  const sharp = () => Math.min(2, window.devicePixelRatio || 1);

  function tabs() {
    const box = $('mu-eras');
    box.innerHTML = '';
    Eras.ERA.forEach((e, i) => {
      const b = document.createElement('button'), list = Eras.FINDS[i], got = list.filter((f) => found()[f.id]).length;
      b.className = `j-tab${i === S.era ? ' on' : ''}${open(i) ? '' : ' shut'}${got === list.length ? ' full' : ''}`;
      b.dataset.era = i; b.dataset.tip = `${e.name}: ${got} of ${list.length} found`;
      b.setAttribute('aria-label', `${e.name}, ${got} of ${list.length} found`); b.setAttribute('aria-pressed', String(i === S.era));
      b.innerHTML = `${icon(e.icon)}<i><i style="width:${Math.round((got / list.length) * 100)}%"></i></i>`;
      b.onclick = () => { S.host.click(); go(i); };
      box.appendChild(b);
    });
  }
  function shelf() {
    const era = Eras.ERA[S.era], list = Eras.FINDS[S.era], got = list.filter((f) => found()[f.id]).length, total = Save.findCount(), left = list.length - got, body = $('mu-body');
    body.style.setProperty('--era', World.TINTS[S.era][0]);
    $('mu-count').innerHTML = `${Save.data.drift.round ? `<span class="mu-round" role="img" aria-label="Once around time">${World.round}</span>` : ''}${total}/${Eras.ALL.length}`;
    $('mu-title').innerHTML = `${era.name.toUpperCase()}${UNIT[S.era] ? `<small>${UNIT[S.era]}</small>` : ''}`;
    $('mu-line').innerHTML = '';
    for (const p of Eras.PLACES[S.era]) {
      const b = document.createElement('button'), seen = been(p.id);
      b.className = `${seen ? 'been' : ''}${S.pick === p.id ? ' on' : ''}`; b.dataset.id = p.id; b.textContent = tick(p);
      b.dataset.tip = seen ? p.name : 'You have not flown here yet'; b.setAttribute('aria-label', `${Eras.yearText(p)}, ${seen ? p.name : 'not visited yet'}`);
      b.onclick = () => { S.host.click(); show(p.id); };
      $('mu-line').appendChild(b);
    }
    $('mu-grid').innerHTML = '';
    for (const f of list) {
      const b = document.createElement('button'), has = found()[f.id], c = document.createElement('canvas');
      b.className = `mu-card${has ? '' : ' no'}${S.pick === f.id ? ' on' : ''}`; b.dataset.id = f.id; b.dataset.tip = has ? 'Read about it' : 'Fly there to find it';
      b.appendChild(c); b.insertAdjacentHTML('beforeend', `<span><b>${has ? f.name : 'NOT FOUND YET'}</b><small>${near(f)}</small></span>`);
      b.onclick = () => { S.host.click(); show(f.id); };
      $('mu-grid').appendChild(b);
      size(c, sharp()); Finds.photo(c, f.id, has & 2 ? Save.ghost().color : '', !!has);
    }
    const x = Eras.CROSS[S.era], card = $('mu-cross'), seen = x && been('x' + x.id);
    card.classList.toggle('hidden', !x);
    if (x) {
      card.className = `mu-card mu-cross${seen ? '' : ' no'}${S.pick === 'x' + x.id ? ' on' : ''}`; card.dataset.id = 'x' + x.id; card.dataset.tip = seen ? 'Read about it' : 'Fly past this era to see it';
      card.querySelector('b').textContent = seen ? x.name : 'NOT SEEN YET'; card.querySelector('small').textContent = S.era < 7 ? `Space, on the way to ${Eras.ERA[S.era + 1].from}` : Save.data.drift.round ? 'You flew once around time' : 'The way back to the beginning';
      const c = card.querySelector('canvas'); size(c, sharp()); World.postcard(c, 'x' + S.era, seen);
    }
    $('mu-note').textContent = total === Eras.ALL.length ? (Save.bombCount() === total ? 'You found everything, and past you is in every picture.' : `You found everything. Past you is in ${Save.bombCount()} of ${total}. Get past you into them all.`) : !open(S.era) ? 'Fly this far once, and you can start from here.' : left ? `${left} left to find here. Any flight through this era brings one.` : `This shelf is full. Past you is in ${list.filter((f) => found()[f.id] & 2).length} of ${list.length} pictures.`;
    if (S.host.paused() && open(S.era)) $('mu-note').textContent += ' Starting here ends the flight you paused, and you keep what it earned.';
    const fly = $('btn-mu-fly');
    fly.disabled = !open(S.era);
    fly.textContent = `FLY FROM ${S.era ? era.from.toUpperCase() : 'THE BEGINNING'}`;
    fly.dataset.tip = S.host.paused() ? 'You keep what this flight earned' : S.era ? 'Through a wormhole, and gently' : 'From the very start';
    $('mu-key').innerHTML = Eras.LABELS.map(([l, t]) => `<i class="tag ${l.toLowerCase()}">${l}</i> ${t}`).join(' ');
  }
  function detail() {
    const id = S.pick, f = Eras.FIND[id], p = Eras.SPOT[id], x = id[0] === 'x' && Eras.CROSS.find((q) => 'x' + q.id === id), has = f ? found()[f.id] : been(id), c = $('mu-pic');
    size(c, sharp());
    const text = (name, label, where, fact, src) => { $('mu-name').textContent = name; $('mu-tag').textContent = label; $('mu-tag').className = label ? `tag ${label.toLowerCase()}` : 'hidden'; $('mu-where').textContent = where; $('mu-fact').textContent = fact; $('mu-src').textContent = src; };
    $('mu-bomb').classList.toggle('hidden', !(f && has & 2));
    if (f) {
      Finds.photo(c, id, has & 2 ? Save.ghost().color : '', !!has);
      if (has) text(f.name, f.label, `${f.where} · ${Eras.yearText(f.place)}`, f.fact, `How we know: ${f.src}.`);
      else text('Not found yet', '', near(f), open(f.era) ? 'A white frame will hang in the sky there. Fly through it.' : `Reach ${Eras.ERA[f.era].from} to look for it.`, '');
    } else if (p) {
      World.postcard(c, id, has);
      const guess = p.on !== undefined ? p.on > 13000 : p.y < -1e5;
      if (has) text(p.name, '', Eras.yearText(p), id === 'nothing' ? 'No stars are left. All the light here is yours.' : guess ? 'Nobody knows this sky. These stars are a guess.' : 'These are the real stars, moved back to where they stood that year.'.replace('back to', p.on ? 'on to' : 'back to'), guess ? '' : `Worked out from ${Eras.STARS.toLocaleString('en')} star positions in Wikidata and the slow wobble of the Earth.${World.pattern ? ` The lines show ${World.pattern}, as we call it today.` : ''}`);
      else text('Not visited yet', '', `${cap(p.short)}, ${Eras.yearText(p).replace(/^In /, 'in ')}`, 'Every flight passes three of the five places in an era.', '');
    } else if (x) {
      World.postcard(c, 'x' + Eras.CROSS.indexOf(x), has);
      if (has) text(x.name, x.label, 'Between the eras', x.fact, `${x.scale} How we know: ${x.src}.`); else text('Not seen yet', '', 'Between the eras', 'It waits in space, after this era.', '');
    }
  }
  function show(id) {
    S.pick = id; detail();
    document.querySelectorAll('#mu-body [data-id]').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    if (!wide()) { S.last = document.activeElement; $('mu-big').classList.add('up'); $('mu-big').scrollTop = 0; $('btn-mu-close').focus({ preventScroll: true }); }
  }
  function hide() { const up = $('mu-big').classList.contains('up'); $('mu-big').classList.remove('up'); if (up && S.last && S.last.isConnected) S.last.focus({ preventScroll: true }); return up; }
  function go(era) {
    S.era = Math.max(0, Math.min(7, era));
    const list = Eras.FINDS[S.era], first = list.find((f) => found()[f.id]) || list[0];
    S.pick = wide() ? first.id : '';
    const held = $('museum').contains(document.activeElement);
    $('mu-big').classList.remove('up'); tabs(); shelf(); $('mu-body').scrollTop = $('mu-hall').scrollTop = 0;
    if (wide()) detail();
    if (held && !$('museum').contains(document.activeElement)) $('mu-eras').children[S.era].focus({ preventScroll: true });
  }

  window.PS.DriftMuseum = {
    bind(host) {
      S.host = host;
      const on = (id, fn) => $(id).addEventListener('click', () => { host.click(); fn(); });
      on('btn-museum-back', () => host.back()); on('btn-mu-close', hide); on('btn-mu-fly', () => { if (open(S.era)) host.fly(S.era); });
      $('mu-cross').addEventListener('click', () => { host.click(); show('x' + Eras.CROSS[S.era].id); });
      let swipe = null;
      $('museum').addEventListener('pointerdown', (e) => { if (e.target.id === 'museum' || !e.target.closest('#mu-big')) { if ($('mu-big').classList.contains('up')) { hide(); e.preventDefault(); return; } } swipe = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; });
      $('museum').addEventListener('pointerup', (e) => { if (!swipe) return; const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8 && !$('mu-big').classList.contains('up')) go(S.era + (dx < 0 ? 1 : -1)); });
    },
    open(era) { go(era || 0); },
    close() { $('mu-big').classList.remove('up'); $('mu-grid').innerHTML = ''; },
    resize() { const pick = S.pick; go(S.era); if (wide() && pick) { S.pick = pick; show(pick); } },
    key(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); if (!hide()) S.host.back(); }
      else if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !$('mu-big').classList.contains('up')) { e.preventDefault(); go(S.era + (e.code === 'ArrowRight' ? 1 : -1)); }
    },
    peek: () => ({ era: S.era, pick: S.pick }),
  };
})();
