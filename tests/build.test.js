const assert = require('assert');
const vm = require('vm');
const zlib = require('zlib');
const { collect, zip, TARGETS } = require('../tools/build.js');

function unzip(buf) {
  const out = new Map();
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert(end > 0, 'end of central directory');
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50);
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), size = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nlen).toString();
    const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28);
    const body = buf.slice(off + 30 + lnlen + lxlen, off + 30 + lnlen + lxlen + csize);
    const data = method === 8 ? zlib.inflateRawSync(body) : body;
    assert.strictEqual(data.length, size, name);
    out.set(name, data);
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
const configOf = (files) => { const ctx = { window: {} }; vm.runInNewContext(files.get('src/config.js').toString(), ctx); return ctx.window.PS_CONFIG; };

for (const name of Object.keys(TARGETS)) {
  const a = collect(name), b = collect(name);
  const za = zip(a.files), zb = zip(b.files);
  assert(za.equals(zb), `${name} zip is reproducible`);
  const files = unzip(za);
  assert.deepStrictEqual([...files.keys()].sort(), [...a.files.keys()].sort());
  for (const [f, data] of a.files) assert(files.get(f).equals(data), `${name}:${f} round-trips`);

  const cfg = configOf(files), html = files.get('index.html').toString();
  const portal = !!TARGETS[name].portal;
  assert(!files.has('src/dev.js'), `${name} ships no dev mocks`);
  assert(!/mockRpc|mockAd|MOCK /.test([...files.values()].join('')), `${name} contains no mock code`);
  assert(/<script src="src\/platform\.js"><\/script>/.test(html));
  assert(!/(src|href)="(https?:)?\/\//.test(html), `${name} uses relative paths only`);
  assert.strictEqual(portal, !files.has('sw.js'));
  assert.strictEqual(portal, !files.has('manifest.webmanifest'));
  assert.strictEqual(portal, !/rel="manifest"/.test(html));
  assert(/http-equiv="Content-Security-Policy"/.test(html), `${name} keeps a CSP`);
  assert(/object-src 'none'/.test(html) && /base-uri 'none'/.test(html) && /form-action 'none'/.test(html));
  assert.strictEqual(/script-src 'self';/.test(html), !portal, `${name} script-src`);
  assert(files.size <= 1500);

  if (name === 'web') {
    assert.strictEqual(cfg.platform, 'web'); assert.strictEqual(cfg.ads, false);
    assert(files.has('privacy.html') && files.has('og.png'));
    assert(/const VERSION = PREFIX \+ '[0-9a-f]{10}';/.test(files.get('sw.js').toString()), 'service worker cache is versioned per build');
  }
  if (name === 'crazygames-basic') { assert.strictEqual(cfg.platform, 'crazygames'); assert.strictEqual(cfg.ads, false); }
  if (name === 'crazygames-full') { assert.strictEqual(cfg.platform, 'crazygames'); assert.strictEqual(cfg.ads, true); assert.strictEqual(cfg.rewardedRevive, false); }
  if (name === 'poki') {
    assert.strictEqual(cfg.platform, 'poki'); assert.strictEqual(cfg.ads, true);
    assert.strictEqual(cfg.supabaseUrl, '', 'Poki blocks external requests until approved');
    assert.strictEqual(cfg.interstitialEvery, 1); assert.strictEqual(cfg.interstitialOnResume, true);
  }
  if (portal) assert.strictEqual(cfg.tipUrl, '');
  assert(new RegExp(`^${name}-[0-9a-f]{10}$`).test(cfg.build));
  console.log(`build ok  ${name}: ${files.size} files, ${za.length} bytes`);
}
console.log('BUILD TESTS PASSED');
