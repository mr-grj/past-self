/* PAST SELF — replays. A run is just its seed + per-step inputs; the deterministic sim does the rest.
 *
 * Binary layout (then base64url):
 *   u8 version | u8 flags(bit0 daily) | u32le seed | varint dailyNumber | str skin | str ghost | str name
 *   | varint claimedScore | varint run* where run = (length * 4) + (turn + 1)
 * A death followed by more inputs means the player used their one revive at that point.
 */
(function (root) {
  'use strict';
  const PS = typeof module !== 'undefined' && module.exports ? require('./sim.js') : root.PS;
  const VERSION = 1;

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

  /** Records inputs during live play. */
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
    w.u8(VERSION);
    w.u8(meta.daily ? 1 : 0);
    w.u32(meta.seed >>> 0);
    w.varint(meta.daily ? meta.dailyNumber : 0);
    w.str(meta.skin); w.str(meta.ghost); w.str(meta.name);
    w.varint(meta.score);
    for (const [turn, len] of rec.runs) w.varint(len * 4 + (turn + 1));
    return b64urlEncode(w.bytes());
  }

  function decode(str) {
    const r = new Reader(b64urlDecode(str));
    if (r.u8() !== VERSION) throw new Error('unknown replay version');
    const flags = r.u8();
    const rep = { daily: !!(flags & 1), seed: r.u32(), dailyNumber: r.varint() };
    rep.skin = r.str(); rep.ghost = r.str(); rep.name = r.str();
    rep.score = r.varint();
    const inputs = [];
    let total = 0;
    while (!r.done) {
      const v = r.varint(), turn = (v % 4) - 1, len = Math.floor(v / 4);
      if (turn < -1 || turn > 1 || len < 1) throw new Error('bad run');
      total += len;
      if (total > 120 * 60 * 30) throw new Error('replay too long');
      inputs.push([turn, len]);
    }
    rep.runs = inputs; rep.steps = total;
    if (rep.daily) rep.day = dayFromNumber(rep.dailyNumber);
    return rep;
  }

  function dayFromNumber(n) { return new Date(Date.UTC(2026, 11, 1) + (n - 1) * 86400000).toISOString().slice(0, 10); }

  /** Iterates a replay's per-step inputs, applying the implicit revive. */
  class Player {
    constructor(rep) {
      this.rep = rep; this.sim = new PS.Sim(rep.seed);
      this.ri = 0; this.left = rep.runs.length ? rep.runs[0][1] : 0;
    }
    get done() { return this.ri >= this.rep.runs.length; }
    /** Advance one step. Returns false when finished. */
    step() {
      if (this.done) return false;
      const sim = this.sim;
      if (!sim.alive && !sim.revive()) { this.ri = this.rep.runs.length; return false; }
      sim.update(this.rep.runs[this.ri][0]);
      if (--this.left === 0) { this.ri++; if (!this.done) this.left = this.rep.runs[this.ri][1]; }
      return true;
    }
  }

  /** Re-simulates a replay. Returns { ok, score, gems, time } — ok when it reproduces the claim. */
  function verify(rep) {
    if (rep.daily && rep.seed !== PS.dailySeed(rep.day)) return { ok: false, reason: 'seed' };
    const p = new Player(rep);
    while (p.step()) { p.sim.events.length = 0; }
    const s = p.sim;
    return { ok: !s.alive && s.score === rep.score, score: s.score, gems: s.gems, time: s.time, sim: s };
  }

  const api = { Recorder, encode, decode, verify, Player, dayFromNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, { Replay: api });
})(typeof window !== 'undefined' ? window : globalThis);
