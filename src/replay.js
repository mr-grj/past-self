(function (root) {
  'use strict';
  const PS = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.PS;
  const MAX_STEPS = 120 * 60 * 30;
  const MAX_CODE = 60000;
  const HAUNT_STEPS = 120 * 60 * 15;
  const HAUNT_MS = 6000;

  function b64urlEncode(bytes) {
    let s;
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') s = Buffer.from(bytes).toString('base64');
    else { let bin = ''; for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]); s = btoa(bin); }
    return s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(str) {
    const s = str.replace(/-/g, '+').replace(/_/g, '/');
    if (typeof Buffer !== 'undefined' && typeof window === 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
    const bin = atob(s); const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  class Writer {
    constructor() { this.b = []; }
    u8(v) { this.b.push(v & 255); }
    u32(v) { for (let i = 0; i < 4; i++) this.b.push((v >>> (8 * i)) & 255); }
    varint(v) { v = Math.max(0, Math.floor(v)); while (v >= 128) { this.b.push((v % 128) | 128); v = Math.floor(v / 128); } this.b.push(v); }
    str(s) { const enc = unescape(encodeURIComponent(s || '')).slice(0, 40); this.u8(enc.length); for (const ch of enc) this.u8(ch.charCodeAt(0)); }
    bytes() { return Uint8Array.from(this.b); }
  }
  class Reader {
    constructor(b) { this.b = b; this.i = 0; }
    get done() { return this.i >= this.b.length; }
    u8() { if (this.i >= this.b.length) throw new Error('truncated'); return this.b[this.i++]; }
    u32() { let v = 0; for (let i = 0; i < 4; i++) v += this.u8() * 2 ** (8 * i); return v >>> 0; }
    varint() { let v = 0, m = 1, c; do { c = this.u8(); v += (c & 127) * m; m *= 128; } while (c & 128 && m < 2 ** 49); return v; }
    str() { const n = this.u8(); let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(this.u8()); try { return decodeURIComponent(escape(s)); } catch (e) { return ''; } }
  }

  class Recorder {
    constructor() { this.runs = []; this.steps = 0; }
    push(turn) {
      const last = this.runs[this.runs.length - 1];
      if (last && last[0] === turn) last[1]++; else this.runs.push([turn, 1]);
      this.steps++;
    }
  }

  function encode(meta, rec) {
    const w = new Writer();
    const rules = meta.rules || (meta.daily ? PS.rulesFor(dayFromNumber(meta.dailyNumber)) : PS.RULES);
    if (!(rules >= 1 && rules <= PS.RULES)) throw new Error('unknown rules');
    w.u8(rules);
    w.u8((meta.daily ? 1 : 0) | (meta.haunt && !meta.daily ? 2 : 0));
    w.u32(meta.seed >>> 0);
    w.varint(meta.daily ? meta.dailyNumber : 0);
    w.str(meta.skin); w.str(meta.ghost); w.str(meta.name);
    w.varint(meta.score);
    for (const [turn, len] of rec.runs) w.varint(len * 4 + (turn + 1));
    return b64urlEncode(w.bytes());
  }

  function decode(str) {
    if (typeof str !== 'string' || str.length > MAX_CODE || !/^[A-Za-z0-9_-]+$/.test(str)) throw new Error('bad replay');
    const r = new Reader(b64urlDecode(str));
    const rules = r.u8();
    if (!(rules >= 1 && rules <= PS.RULES)) throw new Error('unknown replay version');
    const flags = r.u8();
    const rep = { rules, daily: !!(flags & 1), haunt: !(flags & 1) && !!(flags & 2), seed: r.u32(), dailyNumber: r.varint() };
    rep.skin = r.str(); rep.ghost = r.str(); rep.name = r.str();
    rep.score = r.varint();
    const inputs = [];
    let total = 0;
    while (!r.done) {
      const v = r.varint(), turn = (v % 4) - 1, len = Math.floor(v / 4);
      if (turn < -1 || turn > 1 || len < 1) throw new Error('bad run');
      total += len;
      if (total > MAX_STEPS) throw new Error('replay too long');
      inputs.push([turn, len]);
    }
    rep.runs = inputs; rep.steps = total;
    if (rep.daily) rep.day = dayFromNumber(rep.dailyNumber);
    rep.twist = rep.daily && rules > 2 ? PS.twistFor(rep.day) : '';
    return rep;
  }

  function dayFromNumber(n) { return new Date(Date.UTC(2026, 11, 1) + (n - 1) * 86400000).toISOString().slice(0, 10); }

  class Player {
    constructor(rep, track) {
      this.rep = rep; this.sim = new PS.Sim(rep.seed, rep.rules, rep.twist);
      if (track) this.sim.haunt = track;
      this.ri = 0; this.left = rep.runs.length ? rep.runs[0][1] : 0;
    }
    get done() { return this.ri >= this.rep.runs.length; }
    step() {
      if (this.done) return false;
      const sim = this.sim;
      if (!sim.alive && !sim.revive()) { this.ri = this.rep.runs.length; return false; }
      sim.update(this.rep.runs[this.ri][0]);
      if (--this.left === 0) { this.ri++; if (!this.done) this.left = this.rep.runs[this.ri][1]; }
      return true;
    }
  }

  function advance(rep, p, budget) {
    for (; budget > 0; budget--) {
      if (!p.step()) return true;
      p.sim.events.length = 0;
      if (p.sim.score > rep.score) return true;
    }
    return false;
  }
  function result(rep, p) {
    const s = p.sim;
    return { ok: !s.alive && s.score === rep.score, score: s.score, gems: s.gems, time: s.time, sim: s };
  }
  function dailyMismatch(rep) {
    if (!rep.daily) return '';
    if (rep.seed !== PS.dailySeed(rep.day)) return 'seed';
    return rep.rules === PS.rulesFor(rep.day) ? '' : 'rules';
  }
  function verify(rep, track) {
    const bad = dailyMismatch(rep);
    if (bad) return { ok: false, reason: bad };
    if (rep.haunt !== !!track) return { ok: false, reason: 'haunt' };
    const p = new Player(rep, track);
    advance(rep, p, Infinity);
    return result(rep, p);
  }
  async function verifyAsync(rep, pause) {
    const bad = dailyMismatch(rep);
    if (bad) return { ok: false, reason: bad };
    if (rep.haunt) return { ok: false, reason: 'haunt' };
    const p = new Player(rep);
    while (!advance(rep, p, 2000)) await pause();
    return result(rep, p);
  }

  function trackOf(sim, scores) {
    const end = sim.step;
    return { hx: sim.hx.slice(0, end + 1), hy: sim.hy.slice(0, end + 1), end, score: sim.score, gems: sim.gems, time: sim.time, scores };
  }
  function trackSync(rep, maxSteps) {
    if (rep.haunt || rep.steps > (maxSteps || MAX_STEPS)) return null;
    const p = new Player(rep);
    const scores = new Int32Array(rep.steps + 1);
    while (p.step()) { p.sim.events.length = 0; scores[p.sim.step] = p.sim.score; }
    if (p.sim.alive) return null;
    return trackOf(p.sim, scores.subarray(0, p.sim.step + 1));
  }
  async function track(rep, pause, opts) {
    const maxSteps = (opts && opts.maxSteps) || HAUNT_STEPS, maxMs = (opts && opts.maxMs) || HAUNT_MS;
    if (rep.haunt) throw new Error('haunt of a haunt');
    if (rep.steps > maxSteps) throw new Error('too long');
    const p = new Player(rep);
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let spent = 0;
    for (;;) {
      const t0 = now();
      let more = true;
      for (let i = 0; i < 1500 && (more = p.step()); i++) p.sim.events.length = 0;
      spent += now() - t0;
      if (!more) break;
      if (spent > maxMs) throw new Error('too heavy');
      await pause();
    }
    if (p.sim.alive) throw new Error('unfinished');
    return trackOf(p.sim, null);
  }

  const round10 = (v) => Math.round(v / 10) * 10;
  async function par(day, pause) {
    const seed = PS.dailySeed(day), rules = PS.rulesFor(day), twist = PS.twistFor(day), scores = [];
    let n = 0;
    for (let k = 0; k < 12; k++) {
      const rnd = PS.mulberry32(k * 7919 + 13), s = new PS.Sim(seed, rules, twist);
      let wild = 0, wt = 0;
      while (s.time < 300) {
        if (!s.alive && !s.revive()) break;
        if (k && s.step % 12 === 0 && rnd() < 0.04) { wild = 6 + Math.floor(rnd() * 10); wt = Math.floor(rnd() * 3) - 1; }
        s.update(wild-- > 0 ? wt : s.botTurn());
        s.events.length = 0;
        if (pause && ++n % 200 === 0) await pause();
      }
      scores.push(s.score);
    }
    scores.sort((a, b) => a - b);
    const [low, high] = rules > 4 ? [600, 2400] : [500, 1500];
    const silver = Math.min(high, Math.max(low, round10(scores[8])));
    return [round10(silver * 0.45), silver, silver * 2];
  }

  function encodeHaunt(friendCode, code) { return friendCode + '.' + code; }
  function decodeHaunt(str) {
    if (typeof str !== 'string' || str.length > MAX_CODE * 2 + 1) throw new Error('bad haunt');
    const parts = str.split('.');
    if (parts.length !== 2) throw new Error('bad haunt');
    const friend = decode(parts[0]), mine = decode(parts[1]);
    if (friend.haunt || !mine.haunt || friend.seed !== mine.seed) throw new Error('bad haunt');
    return { friend, mine, friendCode: parts[0], code: parts[1] };
  }

  const api = { Recorder, encode, decode, verify, verifyAsync, Player, dayFromNumber, track, trackSync, encodeHaunt, decodeHaunt, par, MAX_CODE, HAUNT_STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, { Replay: api });
})(typeof window !== 'undefined' ? window : globalThis);
