const assert = require('assert');
const vm = require('vm');
const zlib = require('zlib');
const { check, collect, zip, ZIP } = require('../tools/build.js');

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

const a = collect(), b = collect();
const za = zip(a.files), zb = zip(b.files);
assert(za.equals(zb), 'zip is reproducible');
const files = unzip(za);
assert.deepStrictEqual([...files.keys()].sort(), [...a.files.keys()].sort());
for (const [f, data] of a.files) assert(files.get(f).equals(data), `${f} round-trips`);

const cfg = configOf(files), html = files.get('index.html').toString();
assert(!files.has('src/dev.js'), 'ships no dev mocks');
assert(!/mockRpc|MOCK /.test([...files.values()].join('')), 'contains no mock code');
assert(!/(src|href)="(https?:)?\/\//.test(html), 'uses relative paths only');
assert(files.has('sw.js') && files.has('manifest.webmanifest') && /rel="manifest"/.test(html), 'ships the PWA');
assert(files.has('privacy.html') && files.has('og.png'));
assert.deepStrictEqual(check(a.files, cfg).problems, [], 'the packager accepts it');
const broken = new Map(a.files).set('index.html', Buffer.from(html.replace('#i-pause', '#i-nope')));
assert.deepStrictEqual(check(broken, cfg).problems, ['unknown icon #i-nope'], 'and refuses an icon that does not exist');
assert(/http-equiv="Content-Security-Policy"/.test(html), 'keeps a CSP');
assert(/script-src 'self';/.test(html) && /object-src 'none'/.test(html) && /base-uri 'none'/.test(html) && /form-action 'none'/.test(html));
assert(/const VERSION = PREFIX \+ '[0-9a-f]{10}';/.test(files.get('sw.js').toString()), 'service worker cache is versioned per build');
assert(/^[0-9a-f]{10}$/.test(cfg.build));
const late = [...files.get('src/main.js').toString().match(/DRIFT_FILES = \[([^\]]+)\]/)[1].matchAll(/'([\w-]+)'/g)].map((m) => `src/${m[1]}.js`);
assert(late.length > 8, 'drift loads when it is first opened');
for (const f of a.files.keys()) if (f.startsWith('src/')) assert(html.includes(`<script src="${f}"></script>`) !== late.includes(f), `${f} is loaded once, by index.html or with drift`);
for (const f of late) assert(files.has(f) && files.get('sw.js').toString().includes(`'${f}'`), `${f} ships and is cached for offline play`);
for (const m of html.matchAll(/<script src="([^"]+)"><\/script>/g)) assert(files.get('sw.js').toString().includes(`'${m[1]}'`), `${m[1]} is cached for offline play`);
assert(files.size <= 1500);
console.log(`build ok  ${ZIP}: ${files.size} files, ${za.length} bytes`);
console.log('BUILD TESTS PASSED');
