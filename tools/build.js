'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SRC = ['config.js', 'sim.js', 'replay.js', 'stages.js', 'icons.js', 'storage.js', 'audio.js', 'leaderboard.js', 'render.js', 'drift.js', 'drift-sky.js', 'drift-eras.js', 'drift-pen.js', 'drift-lands.js', 'drift-lands2.js', 'drift-finds.js', 'drift-space.js', 'drift-world.js', 'drift-view.js', 'drift-sound.js', 'drift-play.js', 'drift-museum.js', 'main.js'];
const EXTRA = ['icon.svg', 'icon-512.png', 'og.png', 'manifest.webmanifest', 'sw.js', 'privacy.html', 'CREDITS.txt'];
const ASSETS = ['fonts/oxanium.woff2', 'fonts/OFL.txt', 'fx/swirl.png', 'fx/sigil.png', 'fx/compass.png', 'fx/eclipse.png', 'fx/reactor.png', 'fx/lens.svg', 'ships/dart.png', 'ships/needle.png', 'ships/manta.png', 'ships/flint.png', 'ships/rocket.png', 'ships/lancer.png', 'ships/talon.png', 'ships/warden.png', 'ships/voyager.svg', 'sfx/boom.mp3', 'sfx/field.mp3',
  'music/orbital.mp3', 'music/synthwave.mp3', 'music/portal.mp3', 'music/spacelife.mp3', 'music/prowler.mp3', 'music/boss.mp3', 'music/midnight.mp3', 'music/echoes.mp3', 'music/drift.mp3', 'music/drift-over.mp3'].map((f) => 'assets/' + f);
const ZIP = 'past-self-web.zip';
const LIMITS = { files: 1500, bytes: 20 * 1024 * 1024 };

const read = (f) => fs.readFileSync(path.join(ROOT, f));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function baseConfig() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('src/config.js').toString(), sandbox);
  return sandbox.window.PS_CONFIG;
}

function collect() {
  const cfg = baseConfig();
  const files = new Map();
  files.set('index.html', read('index.html'));
  files.set('style.css', read('style.css'));
  for (const f of SRC) if (f !== 'config.js') files.set('src/' + f, read('src/' + f));
  for (const f of EXTRA.concat(ASSETS)) files.set(f, read(f));
  const stamp = sha(Buffer.concat([...files.values(), Buffer.from(JSON.stringify(cfg))])).slice(0, 10);
  cfg.build = stamp;
  files.set('src/config.js', Buffer.from(`window.PS_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`));
  const sw = files.get('sw.js').toString();
  if (!/const VERSION = PREFIX \+ '[^']*';/.test(sw)) throw new Error('sw.js VERSION line not found');
  files.set('sw.js', Buffer.from(sw.replace(/const VERSION = PREFIX \+ '[^']*';/, `const VERSION = PREFIX + '${stamp}';`)));
  return { files, cfg };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
})();

function zip(files) {
  const DOS_TIME = 0, DOS_DATE = ((2026 - 1980) << 9) | (12 << 5) | 1;
  const locals = [], centrals = [];
  let offset = 0;
  for (const name of [...files.keys()].sort()) {
    const data = files.get(name);
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = comp.length < data.length;
    const body = useDeflate ? comp : data;
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = CRC(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(useDeflate ? 8 : 0, 8); lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(useDeflate ? 8 : 0, 10); ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36); ch.writeUInt32LE((0o100644 << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameBuf, body);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

function check(files, cfg) {
  const problems = [];
  const names = [...files.keys()];
  const banned = [/^tests?\//, /^tools\//, /^supabase\//, /^docker/, /dev\.js$/, /\.md$/, /\.sh$/, /\.sql$/, /^\./];
  for (const f of names) if (banned.some((re) => re.test(f))) problems.push(`forbidden file ${f}`);
  const html = files.get('index.html').toString();
  const icons = new Set([...files.get('src/icons.js').toString().matchAll(/(\w+): \[?'/g)].map((m) => m[1]).concat('loop', 'full'));
  if (!/http-equiv="Content-Security-Policy"/.test(html)) problems.push('CSP missing');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = m[1];
    if (ref.startsWith('#i-')) { if (!icons.has(ref.slice(3))) problems.push(`unknown icon ${ref}`); }
    else if (/^(https?:)?\/\//.test(ref) || ref.startsWith('/')) problems.push(`absolute reference ${ref}`);
    else if (!files.has(ref)) problems.push(`missing referenced file ${ref}`);
  }
  const code = [...files].filter(([f]) => /\.(js|css)$/.test(f)).map(([, b]) => b.toString()).join('\n');
  for (const m of code.matchAll(/assets\/[\w/-]+\.\w+/g)) if (!files.has(m[0])) problems.push(`missing asset ${m[0]}`);
  if (cfg.supabaseAnonKey && !/^sb_publishable_|^eyJ/.test(cfg.supabaseAnonKey)) problems.push('unexpected Supabase key type');
  if (/service_role|sb_secret_/.test([...files.values()].join(''))) problems.push('secret key material present');
  const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
  if (names.length > LIMITS.files) problems.push(`too many files (${names.length})`);
  if (bytes > LIMITS.bytes) problems.push(`too large (${bytes} bytes)`);
  return { problems, bytes };
}

function build() {
  const { files, cfg } = collect();
  const { problems, bytes } = check(files, cfg);
  if (problems.length) throw new Error(problems.join('; '));
  const out = zip(files);
  fs.mkdirSync(DIST, { recursive: true });
  const dest = path.join(DIST, ZIP);
  const tmp = dest + '.tmp';
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, dest);
  const gz = [...files.values()].reduce((a, b) => a + zlib.gzipSync(b, { level: 9 }).length, 0);
  console.log(`built dist/${ZIP}  ${files.size} files, ${(bytes / 1024).toFixed(1)} KB raw, ${(gz / 1024).toFixed(1)} KB gzipped, zip ${(out.length / 1024).toFixed(1)} KB, sha256 ${sha(out).slice(0, 16)}  [${cfg.build}]`);
  return dest;
}

if (require.main === module) {
  try { build(); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { build, check, collect, zip, ZIP };
