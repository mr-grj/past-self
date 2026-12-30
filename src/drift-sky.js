(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { mulberry32 } = node ? require('./sim.js') : root.PS;
  const STARS = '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AQMDAQICAwECAgECAwEBAAACAQICAgADAgEBAAECAAEDAgIAAQICAwACAgABAQEBAQICAwACAAMBAAACAAECAgEAAAEBAQAAAAEBAgACAgMBAAECAgIBAgABAQADAgADAgECAQIDAAIBAgECAgEBAQECAQMAAwICAQEDAQAAAQIAAAADAQIBAQMAAQICAAMCAQICAAIBAQECAgMBAQECAgIBAAEBAAIAAAICAwABAgICAQIAAwIBAAAAAQEAAAIBAAMCAAEAAQICAQEBAgECAAEBAAACAAICAAMCAQEDAAIBAwIDAQEBAQADAQABAgEBAQIBAAACAgICAwEDAgEAAAEAAAAAAwMAAQEAAQMAAAEBAgABAgEDAgADAAMBAwECAQIDAQECAAICAQIBAAMCAAICAgMBAwIAAgEBAgIAAQEBAQEAAAEDAQABAwIBAgICAQAAAQABAQMBAAEAAQEAAQACAwIBAQEBAwABAgIBAAEBAgAAAwABAwIAAQEBAAMDAwECAQAAAwACAQICAgEBAgAAAQIAAAAAAQICAQEBAQACAAEAAAEBAQEBAQACAQABAwACAAMDAgMAAwEDAAADAQEBAQEBAQECAwIBAgADAwEBAAICAgAAAAECAgEBAQEBAAEAAQABAwEAAwMAAgACAgICAgEDAQAAAQEDAQAAAAAAAQEAAAEAAgEBAAEBAgIDAAEAAwMBAwEBAgIDAwAAAgABAQECAwAAAQIDAgMCAwADAQEBAQMBAgABAgMDAwICAwECAQEBAAICAwAAAAABAgEDAQEAAAAAAQECAQEDAQIAAQAAAwIAAgMBAQMCAQABAgMAAwIBAQIBAAACAwABAAICAgMBAQEAAQADAAADAgACAAABAQMAAQADAwMBAAICAAABAQIDAgEBAAEBAwECAQEAAgMCAQIAAgAAAAMAAQIBAAEAAQICAQEAAQEAAQICAgACAQIBAAEAAgEBAQIBAQEAAQECAAEDAQEAAQMAAAEBAQECAQADAgAAAAIAAQMAAQICAQEAAgEBAQEAAQICAwICAAMAAwACAQIBAAEAAAACAQACAQEBAQMDAwECAgMCAgECAQIDAAACAwIAAQABAQEBAwACAgIBAQAAAQMBAQEDAgEBAQEAAQIAAAEBAwADAwAAAAAAAQIDAAABAgACAAMBAgMDAQEDAQE=';
  const NEAR = [[0,0.379,-5.4], [2,0.742,-25.1], [4,0.128,-20.6], [7,0.285,-4.5], [11,0.195,-26.6], [16,0.097,3.4], [61,0.091,-0.2], [129,0.134,23.1], [130,0.093,10.8], [208,0.125,22.5], [265,0.12,-17.8], [273,0.169,8.4], [286,0.274,-16.6], [298,0.11,-6.2], [310,0.164,-21.5], [315,0.12,32.0], [324,0.112,-9.2], [325,0.091,4.5], [369,0.311,16.4], [400,0.113,-18.2], [535,0.192,-5.8], [637,0.108,-29.8], [646,0.116,9.3], [659,0.109,5.3], [666,0.118,6.3], [677,0.166,87.9], [793,0.113,-15.4], [826,0.2,-42.3], [983,0.149,1.4], [1086,0.173,26.7], [1097,0.275,-40.0], [1164,0.117,-7.8]];
  const COUNT = 1169;
  const NAMES = { Thuban: 350, Polaris: 50, Vega: 4, Acrux: 12, Mimosa: 19, Gacrux: 25, DeltaCru: 122, Dubhe: 33, Merak: 77, Alkaid: 39, Betelgeuse: 8, Rigel: 6, Sirius: 0, Alcyone: 143, Aldebaran: 13, Antares: 14, Kochab: 57 };
  const RAD = Math.PI / 180, SEC = RAD / 3600, TAU = Math.PI * 2;
  const TINT = ['200,216,255', '240,243,255', '255,228,196', '255,205,160'];
  const GALAXY = [[-0.8676661, -0.1980764, 0.4559838], [-0.0548756, -0.8734371, -0.483835]];

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => { const n = Math.sqrt(dot(v, v)); return [v[0] / n, v[1] / n, v[2] / n]; };
  const turn = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
  const frameOf = (six) => { const x = six.slice(0, 3), z = six.slice(3); return [x, cross(z, x), z]; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  let table = null;
  function catalogue() {
    if (table) return table;
    const text = node ? Buffer.from(STARS, 'base64').toString('latin1') : atob(STARS), n = COUNT, near = new Map(NEAR.map((q) => [q[0], q]));
    const two = (at) => text.charCodeAt(at) | (text.charCodeAt(at + 1) << 8), signed = (at) => { const v = two(at); return v > 32767 ? v - 65536 : v; };
    table = [];
    for (let i = 0; i < n; i++) {
      const q = near.get(i);
      table.push({ ra: (two(i * 2) / 65536) * 360, dec: (signed(n * 2 + i * 2) / 32767) * 90, pma: signed(n * 4 + i * 2) / 1000, pmd: signed(n * 6 + i * 2) / 1000, mag: text.charCodeAt(n * 8 + i) / 36 - 2, tint: text.charCodeAt(n * 9 + i), plx: q ? q[1] : 0, rv: q ? q[2] : 0 });
    }
    return table;
  }
  function starAt(s, year) {
    const a = s.ra * RAD, d = s.dec * RAD, t = year - 2000, ca = Math.cos(a), sa = Math.sin(a), cd = Math.cos(d), sd = Math.sin(d);
    const r = [cd * ca, cd * sa, sd], p = [-sa, ca, 0], q = [-sd * ca, -sd * sa, cd], along = (s.rv * s.plx * SEC) / 4.74047;
    return unit(r.map((v, i) => v + t * (p[i] * s.pma * SEC + q[i] * s.pmd * SEC + v * along)));
  }
  function magAt(s, year) {
    if (!s.plx) return s.mag;
    const t = year - 2000, far = 1 + (t * s.rv * s.plx * SEC) / 4.74047, side = t * Math.sqrt(s.pma * s.pma + s.pmd * s.pmd) * SEC;
    return s.mag + 5 * Math.log10(Math.max(0.001, Math.sqrt(far * far + side * side)));
  }
  function made(seed, count, warm) {
    const rng = mulberry32(seed), out = [];
    for (let i = 0; i < count; i++) {
      const z = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - z * z), mag = Math.max(-1, 5 + Math.log10(rng() + 0.0001) / 0.46), pick = rng();
      out.push({ v: [r * Math.cos(a), r * Math.sin(a), z], mag, tint: warm ? (pick < 0.75 ? 3 : 2) : pick < 0.2 ? 0 : pick < 0.68 ? 1 : pick < 0.86 ? 2 : 3 });
    }
    return out;
  }

  function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  const cloud = (x, y) => noise(x, y) * 0.52 + noise(x * 2.1 + 7, y * 2.1) * 0.29 + noise(x * 4.3, y * 4.3 + 3) * 0.19;

  function lens(o) {
    const la = o.lat * RAD, th = o.lst * 15 * RAD, A = o.az * RAD, k = o.ppd / RAD;
    const up = [Math.cos(la) * Math.cos(th), Math.cos(la) * Math.sin(th), Math.sin(la)], east = [-Math.sin(th), Math.cos(th), 0], north = [-Math.sin(la) * Math.cos(th), -Math.sin(la) * Math.sin(th), Math.cos(la)];
    const ahead = north.map((n, i) => n * Math.cos(A) + east[i] * Math.sin(A)), right = north.map((n, i) => east[i] * Math.cos(A) - n * Math.sin(A));
    const alt = (o.horizon - o.h * 0.42) / k, front = ahead.map((f, i) => f * Math.cos(alt) + up[i] * Math.sin(alt)), top = up.map((u, i) => u * Math.cos(alt) - ahead[i] * Math.sin(alt)), cy = o.horizon - alt * k;
    return {
      altitude: (v) => Math.asin(Math.max(-1, Math.min(1, dot(v, up)))) / RAD,
      point(v) { const z = dot(v, front); if (z < -0.2) return null; const s = (2 * k) / (1 + z); return [o.w / 2 + dot(v, right) * s, cy - dot(v, top) * s]; },
      ray(x, y) { const X = (x - o.w / 2) / (2 * k), Y = (cy - y) / (2 * k), r = X * X + Y * Y, z = (1 - r) / (1 + r), f = 1 + z; return [front[0] * z + right[0] * X * f + top[0] * Y * f, front[1] * z + right[1] * X * f + top[1] * Y * f, front[2] * z + right[2] * X * f + top[2] * Y * f]; },
    };
  }

  function* river(g, w, h, eye, turned, strength, k, tint) {
    const pole = turned[0], core = turned[1], side = cross(pole, core), q = Math.max(6, Math.round(5.5 * k)), mw = Math.ceil(w / q), mh = Math.ceil(h / q), c = canvas(mw, mh), m = c.getContext('2d'), im = m.createImageData(mw, 1);
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const v = eye.ray(x * q, y * q), b = Math.asin(Math.max(-1, Math.min(1, dot(v, pole)))) / RAD, p = x * 4;
        let a = 0;
        if (b > -40 && b < 40) {
          const l = Math.atan2(dot(v, side), dot(v, core)) / RAD, al = Math.abs(l), wide = 7 + 9 * Math.exp((-al * al) / 900), bright = 0.45 + 0.75 * Math.exp((-al * al) / 1800);
          a = bright * Math.exp((-b * b) / (2 * wide * wide)) * (0.35 + 1.1 * cloud(l * 0.13 + 40, b * 0.2 + 9));
          const lane = (b - 1.2 + 4 * (noise(l * 0.09, 3) - 0.5)) / 2.6;
          a *= 1 - 0.62 * Math.min(1, Math.exp(-lane * lane) * (al < 75 ? 1 : 0.35) * (0.35 + noise(l * 0.2, b * 0.3 + 20)));
          a *= Math.max(0, Math.min(1, (eye.altitude(v) - 2) / 22));
        }
        im.data[p] = tint[0]; im.data[p + 1] = tint[1]; im.data[p + 2] = tint[2]; im.data[p + 3] = Math.max(0, Math.min(255, a * 92 * strength));
      }
      m.putImageData(im, 0, y);
      if (y % 2) yield;
    }
    g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, mw * q, mh * q);
    yield;
  }
  function star(g, x, y, mag, tint, dim, k, big) {
    const r = Math.max(0.55, 2.6 - 0.42 * mag) * k * (big || 1), a = Math.min(1, 1.18 - 0.13 * mag) * dim, col = TINT[tint];
    if (mag < 2.2) {
      const R = r * 5, glow = g.createRadialGradient(x, y, 0, x, y, R);
      glow.addColorStop(0, `rgba(${col},${0.5 * a})`); glow.addColorStop(0.3, `rgba(${col},${0.16 * a})`); glow.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = glow; g.fillRect(x - R, y - R, R * 2, R * 2);
    }
    g.fillStyle = `rgba(${col},${a})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }

  function* paint(g, w, h, k, look, horizon) {
    const grad = g.createLinearGradient(0, 0, 0, horizon * 1.06), spots = [];
    for (const [at, col] of look.sky) grad.addColorStop(at, col);
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    yield spots;
    const real = !!look.turn, eye = lens({ w, h, horizon, ppd: (horizon / 62) * (look.wide || 1), lat: look.lat === undefined ? 20 : look.lat, lst: look.lst || 0, az: look.az || 0 });
    const m = real ? frameOf(look.turn) : null;
    if (look.milky) {
      const rng = mulberry32((look.seed || 1) * 31), pole = real ? turn(m, GALAXY[0]) : unit([rng() - 0.5, rng() - 0.5, rng() - 0.5]), core = real ? turn(m, GALAXY[1]) : unit(cross(pole, [0.3, 0.5, 0.8]));
      yield* river(g, w, h, eye, [pole, core], look.milky, k, look.haze || [205, 212, 240]);
    }
    const list = real ? catalogue() : made(look.seed || 1, look.count === undefined ? 1100 : look.count, look.warm), limit = look.limit === undefined ? 6 : look.limit;
    let n = 0;
    for (const s of list) {
      const mag = real ? magAt(s, look.year) : s.mag;
      if (mag > limit) continue;
      const v = real ? turn(m, starAt(s, look.year)) : s.v, p = eye.point(v);
      if (++n % 40 === 0) yield;
      if (!p || p[0] < -9 || p[0] > w + 9 || p[1] < -9 || p[1] > horizon + 4) continue;
      const alt = eye.altitude(v);
      if (alt < -0.5) continue;
      star(g, p[0], p[1], mag, s.tint, Math.max(0.15, Math.min(1, (alt + 1) / 14)) * (look.dim || 1), k);
      if (mag < 1.6 && spots.length < 9) spots.push([p[0] / k, p[1] / k, Math.max(0.55, 2.6 - 0.42 * mag)]);
    }
    yield;
    const dust = ((w * h) / (9000 * k * k)) * (look.dust === undefined ? look.milky || 0 : look.dust);
    for (let i = 0; i < dust; i++) { g.fillStyle = `rgba(225,230,255,${0.1 + hash(i, 73) * 0.22})`; g.fillRect(hash(i, 71) * w, hash(i, 72) * horizon * 0.92, k, k); if (i % 60 === 59) yield; }
    return spots;
  }

  const api = { DriftSky: { catalogue, starAt, magAt, frameOf, turn, dot, unit, paint, star, noise, hash, canvas, lens, NAMES, TINT } };
  if (node) module.exports = api;
  else root.PS = Object.assign(root.PS || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
