const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const REPO = path.join(__dirname, '../..');
const SUB = path.join(REPO, 'dist/submission');
const OLD = path.join(SUB, 'original'), NEW = path.join(SUB, 'crazygames'), OUT = path.join(SUB, 'compare');
const COVERS = ['cover-landscape-1920x1080.png', 'cover-portrait-800x1200.png', 'cover-square-800x800.png'];
const VIDEOS = ['preview-landscape-1920x1080.mp4', 'preview-portrait-1080x1620.mp4'];
const WIDTHS = [100, 150, 200];
const FRAMES = [2.2, 7, 12.5, 18];
if (!fs.existsSync(OLD)) { console.log('no dist/submission/original: copy the previous assets there to compare'); process.exit(0); }
fs.mkdirSync(OUT, { recursive: true });
const uri = (f) => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
for (const [tag, dir] of [['original', OLD], ['refined', NEW]]) {
  for (const v of VIDEOS) for (const t of FRAMES) {
    const f = path.join(OUT, `${tag}-${v.split('-')[1]}-${t}s.png`);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', path.join(dir, v), '-frames:v', '1', '-vf', 'scale=320:-1', f]);
  }
}
const cell = (src, w, label) => `<figure><img src="${src}" style="width:${w}px"><figcaption>${label}</figcaption></figure>`;
const coverRows = COVERS.map((c) => `<section><h2>${c.replace('.png', '')}</h2><div class="row">
  <div class="set"><h3>Original</h3><div class="cells">${WIDTHS.map((w) => cell(uri(path.join(OLD, c)), w, w + 'px')).join('')}</div></div>
  <div class="set"><h3>Refined</h3><div class="cells">${WIDTHS.map((w) => cell(uri(path.join(NEW, c)), w, w + 'px')).join('')}</div></div>
</div></section>`).join('');
const frameRows = VIDEOS.map((v) => {
  const k = v.split('-')[1];
  return `<section><h2>${v.replace('.mp4', '')} (frames at ${FRAMES.join('s, ')}s, 320px wide)</h2>
  <div class="set"><h3>Original</h3><div class="cells">${FRAMES.map((t) => cell(uri(path.join(OUT, `original-${k}-${t}s.png`)), k === 'landscape' ? 320 : 160, t + 's')).join('')}</div></div>
  <div class="set"><h3>Refined</h3><div class="cells">${FRAMES.map((t) => cell(uri(path.join(OUT, `refined-${k}-${t}s.png`)), k === 'landscape' ? 320 : 160, t + 's')).join('')}</div></div></section>`;
}).join('');
const css = `body{margin:0;padding:20px;background:#0c0d14;color:#cfcae8;font:13px system-ui,sans-serif}h1{font-size:18px;margin:0 0 12px}h2{font-size:14px;margin:18px 0 8px;color:#fff}h3{font-size:12px;margin:0 0 6px;color:#8d86b5;text-transform:uppercase;letter-spacing:1px}.row{display:flex;gap:40px;flex-wrap:wrap}.set{margin-bottom:10px}.cells{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap}figure{margin:0}figcaption{font-size:11px;color:#8d86b5;margin-top:3px}img{display:block;border-radius:8px}video{width:100%;display:block;border-radius:8px;background:#000}.vids{display:grid;grid-template-columns:1fr 1fr;gap:16px;max-width:1400px}`;
const sheet = `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>Past Self covers at thumbnail widths (1x pixel density)</h1>${coverRows}`;
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 1 });
  await p.setContent(sheet);
  await p.screenshot({ path: path.join(OUT, 'covers-thumbnails.png'), fullPage: true });
  await p.setContent(`<!doctype html><meta charset="utf-8"><style>${css}</style><h1>Past Self video frames</h1>${frameRows}`);
  await p.screenshot({ path: path.join(OUT, 'video-frames.png'), fullPage: true });
  await b.close();
  const rel = (dir, f) => path.relative(OUT, path.join(dir, f));
  const vids = VIDEOS.map((v) => `<section><h2>${v}</h2><div class="vids"><div><h3>Original</h3><video src="${rel(OLD, v)}" controls muted loop playsinline></video></div><div><h3>Refined</h3><video src="${rel(NEW, v)}" controls muted loop playsinline></video></div></div></section>`).join('');
  fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Past Self asset comparison</title><style>${css}</style><h1>Past Self: original vs refined CrazyGames assets</h1>${coverRows}${frameRows}${vids}`);
  console.log('compare/covers-thumbnails.png, compare/video-frames.png, compare/index.html');
})();
