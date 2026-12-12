'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SRC = ['config.js', 'sim.js', 'replay.js', 'storage.js', 'audio.js', 'platform.js', 'leaderboard.js', 'render.js', 'main.js'];
const WEB_CSP = null;
const PORTAL_CSP = "object-src 'none'; base-uri 'none'; form-action 'none'";

const TARGETS = {
  web: {
    zip: 'past-self-web.zip',
    config: {},
    extra: ['icon.svg', 'icon-512.png', 'og.png', 'manifest.webmanifest', 'sw.js', 'privacy.html'],
    csp: WEB_CSP,
  },
  'crazygames-basic': {
    zip: 'past-self-crazygames-basic.zip',
    config: { platform: 'crazygames', ads: false, tipUrl: '' },
    csp: PORTAL_CSP,
    portal: true,
  },
  'crazygames-full': {
    zip: 'past-self-crazygames-full.zip',
    config: { platform: 'crazygames', ads: true, tipUrl: '' },
    csp: PORTAL_CSP,
    portal: true,
  },
  poki: {
    zip: 'past-self-poki.zip',
    config: {
      platform: 'poki', ads: true, tipUrl: '', supabaseUrl: '', supabaseAnonKey: '',
      interstitialEvery: 1, interstitialMinGapSec: 0, interstitialFirstAfterSec: 0, interstitialOnResume: true,
    },
    csp: PORTAL_CSP,
    portal: true,
  },
};
const LIMITS = { files: 1500, bytes: 20 * 1024 * 1024 };

const read = (f) => fs.readFileSync(path.join(ROOT, f));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function baseConfig() {
  const sandbox = { window: {} };
  vm.runInNewContext(read('src/config.js').toString(), sandbox);
  return sandbox.window.PS_CONFIG;
}

function transformHtml(html, t) {
  let out = html;
  const cspRe = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/;
  if (!cspRe.test(out)) throw new Error('index.html has no CSP meta');
  if (t.csp) out = out.replace(cspRe, `<meta http-equiv="Content-Security-Policy" content="${t.csp}">`);
  if (t.portal) {
    const drop = [
      /\s*<meta property="og:[^>]*>/g, /\s*<meta name="twitter:[^>]*>/g,
      /\s*<meta name="apple-mobile-web-app-capable"[^>]*>/g, /\s*<meta name="mobile-web-app-capable"[^>]*>/g,
      /\s*<link rel="manifest"[^>]*>/g, /\s*<link rel="icon"[^>]*>/g, /\s*<link rel="apple-touch-icon"[^>]*>/g,
    ];
    for (const re of drop) out = out.replace(re, '');
  }
  return out;
}

function collect(name) {
  const t = TARGETS[name];
  const cfg = Object.assign({}, baseConfig(), t.config);
  const files = new Map();
  files.set('index.html', Buffer.from(transformHtml(read('index.html').toString(), t)));
  files.set('style.css', read('style.css'));
  for (const f of SRC) if (f !== 'config.js') files.set('src/' + f, read('src/' + f));
  for (const f of t.extra || []) files.set(f, read(f));
  const stamp = sha(Buffer.concat([...files.values(), Buffer.from(JSON.stringify(cfg))])).slice(0, 10);
  cfg.build = `${name}-${stamp}`;
  files.set('src/config.js', Buffer.from(`window.PS_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`));
  if (files.has('sw.js')) {
    const sw = files.get('sw.js').toString();
    if (!/const VERSION = PREFIX \+ '[^']*';/.test(sw)) throw new Error('sw.js VERSION line not found');
    files.set('sw.js', Buffer.from(sw.replace(/const VERSION = PREFIX \+ '[^']*';/, `const VERSION = PREFIX + '${stamp}';`)));
  }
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

function check(name, files, cfg) {
  const t = TARGETS[name];
  const problems = [];
  const names = [...files.keys()];
  const banned = [/^tests?\//, /^tools\//, /^supabase\//, /^docker/, /^publish\//, /dev\.js$/, /\.md$/, /\.sh$/, /\.sql$/, /^\./];
  for (const f of names) if (banned.some((re) => re.test(f))) problems.push(`forbidden file ${f}`);
  const html = files.get('index.html').toString();
  if (!/http-equiv="Content-Security-Policy"/.test(html)) problems.push('CSP missing');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const ref = m[1];
    if (/^(https?:)?\/\//.test(ref) || ref.startsWith('/')) problems.push(`absolute reference ${ref}`);
    else if (!files.has(ref)) problems.push(`missing referenced file ${ref}`);
  }
  if (t.portal && /rel="manifest"|serviceWorker\.register\(/.test(html)) problems.push('PWA hooks in portal html');
  if (t.portal && (files.has('sw.js') || files.has('manifest.webmanifest'))) problems.push('PWA files in portal build');
  if (cfg.platform !== (t.config.platform || 'web')) problems.push('wrong platform');
  if (name === 'web' || name === 'crazygames-basic') { if (cfg.ads !== false) problems.push('ads must be off'); }
  if (cfg.supabaseAnonKey && !/^sb_publishable_|^eyJ/.test(cfg.supabaseAnonKey)) problems.push('unexpected Supabase key type');
  if (/service_role|sb_secret_/.test([...files.values()].join(''))) problems.push('secret key material present');
  const bytes = [...files.values()].reduce((a, b) => a + b.length, 0);
  if (names.length > LIMITS.files) problems.push(`too many files (${names.length})`);
  if (bytes > LIMITS.bytes) problems.push(`too large (${bytes} bytes)`);
  return { problems, bytes };
}

function build(name) {
  if (!TARGETS[name]) throw new Error(`unknown target ${name}; use one of ${Object.keys(TARGETS).join(', ')}`);
  const { files, cfg } = collect(name);
  const { problems, bytes } = check(name, files, cfg);
  if (problems.length) throw new Error(`${name}: ${problems.join('; ')}`);
  const out = zip(files);
  fs.mkdirSync(DIST, { recursive: true });
  const dest = path.join(DIST, TARGETS[name].zip);
  const tmp = dest + '.tmp';
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, dest);
  const gz = [...files.values()].reduce((a, b) => a + zlib.gzipSync(b, { level: 9 }).length, 0);
  console.log(`built dist/${TARGETS[name].zip}  ${files.size} files, ${(bytes / 1024).toFixed(1)} KB raw, ${(gz / 1024).toFixed(1)} KB gzipped, zip ${(out.length / 1024).toFixed(1)} KB, sha256 ${sha(out).slice(0, 16)}  [${cfg.build}]`);
  return dest;
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const list = !args.length || args.includes('all') ? Object.keys(TARGETS) : args;
  try { list.forEach(build); } catch (e) { console.error(e.message); process.exit(1); }
}
module.exports = { build, collect, TARGETS, zip };
