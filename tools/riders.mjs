// Films the riders of the landing page (src/film/riders.js) inside the real game.
//   node tools/riders.mjs still r-westminster@2 ...      pictures to look at -> work/riders/ (--set '{"ev":.4}' tries other values)
//   node tools/riders.mjs film [ids]                     the films -> work/riders/<id>.mkv, then public/landing/ in two sizes, each as H.264 and AV1
//   node tools/riders.mjs pack [ids]                     only the last step
//   node tools/riders.mjs pictures [ids]                  first pictures, portraits, the places on the map (still s-albert@1 ...) and the reels
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { spawn, execFileSync } from 'node:child_process'; import sharp from 'sharp'; import { open } from './chrome.mjs'; import { serve, ROOT } from './serve.mjs';
const A = process.argv.slice(2), cmd = A.shift(), i = A.indexOf('--set'), over = i < 0 ? {} : JSON.parse(A.splice(i, 2)[1]), DIR = path.join(ROOT, 'work/riders'), OUT = path.join(ROOT, 'public/landing'); fs.mkdirSync(DIR, { recursive: true });
const { RIDERS, PLACES } = await import('../src/film/riders.js'), BEAT = .6, BIG = { w: 1920, h: 1080, fps: 60, subs: 6, ss: 1.25, msaa: 4 }, LOOK = { w: 1280, h: 720, fps: 30, subs: 4, ss: 1.25, msaa: 4 };
async function rig() {
  const s = await serve(); let sink = null; const back = http.createServer((q, r) => { const b = []; q.on('data', d => b.push(d)); q.on('end', async () => { await sink?.(+q.url.slice(1), Buffer.concat(b)); r.writeHead(200, { 'access-control-allow-origin': '*' }); r.end(); }); }); await new Promise(ok => back.listen(0, '127.0.0.1', ok));
  const b = await open('about:blank', { w: 1280, h: 720 }); await b.c.addInitScript(() => { let s = 1; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }); b.p.setDefaultTimeout(900000); await b.p.goto(`http://127.0.0.1:${s.port}/index.html?film=render`); await b.p.waitForFunction(() => window.FILM || document.querySelector('.err'), null, { timeout: 240000 }); await b.p.waitForTimeout(600);
  return { ...b, url: `http://127.0.0.1:${back.address().port}/`, to: f => sink = f, stage: id => b.p.evaluate(([id, o]) => FILM.stage(Object.keys(o).length ? { ...FILM.shots.find(s => s.id === id), ...o } : id), [id, over]), close: async () => { await b.close(); s.close(); back.close(); } };
}
// one frame at a time and in order; slower than tools/film.mjs, and simpler
const roll = (g, o, list) => g.p.evaluate(async ([url, o, list]) => { const F = window.FILM, buf = new Uint8Array(o.w * o.h * 4); let last = null; for (const [i, f] of list.entries()) { F.draw(f, o); F.print.read(buf); await last; last = fetch(url + i, { method: 'POST', mode: 'no-cors', body: buf.slice() }); } await last; }, [g.url, o, list]);
/** What a phone held upright shows of the picture. */
const TALL = 'crop=608:1080:1040:0';
function pack(id) {
  const src = path.join(DIR, id + '.mkv'), n = id.slice(2), ff = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', src, ...a], { stdio: 'inherit' }); fs.mkdirSync(OUT, { recursive: true }); const color = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
  const h264 = (crf, vf, file) => ff(['-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', String(crf), '-maxrate', '4600k', '-bufsize', '9200k', '-vf', vf, '-pix_fmt', 'yuv420p', '-profile:v', 'high', ...color, '-movflags', '+faststart', path.join(OUT, file)]);
  h264(25, 'null', `ride-${n}.mp4`); h264(26, TALL, `ride-${n}-s.mp4`);
  // the same pictures in about half the bytes, for browsers that know AV1, and within the same limit
  const av1 = (crf, vf, file) => ff(['-an', '-c:v', 'libsvtav1', '-preset', '4', '-crf', String(crf), '-maxrate', '4600k', '-bufsize', '9200k', '-g', '240', '-vf', vf, '-pix_fmt', 'yuv420p10le', ...color, '-movflags', '+faststart', path.join(OUT, file)]);
  av1(50, 'null', `ride-${n}-av1.mp4`); av1(45, TALL, `ride-${n}-s-av1.mp4`);
}
/** First pictures, portraits, the places on the map, and the reels put together from shots of the launch film (node tools/film.mjs final <shots> --fps 30 --subs 6 --size 1280x720). */
const REELS = { sights: ['trafalgar', 'westminster', 'eye'], jobs: ['cheapside', 'soho'], wander: ['wheelie', 'battersea'] };
async function pictures() {
  const frame = (f, t = 0) => execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1e8 }), to = n => path.join(OUT, n);
  for (const s of RIDERS.filter(s => !A.length || A.includes(s.id))) { const f = path.join(DIR, s.id + '.mkv'), n = s.id.slice(2); if (!fs.existsSync(f)) continue; const a = frame(f), [x, y, when = 2] = FACES[n] || [1345, 480], b = frame(f, when); await sharp(a).resize(1600).webp({ quality: 76 }).toFile(to(`ride-${n}.webp`)); await sharp(a).extract({ left: 1040, top: 0, width: 608, height: 1080 }).resize(540).webp({ quality: 74 }).toFile(to(`ride-${n}-s.webp`)); await sharp(b).extract({ left: x - 80, top: y - 92, width: 160, height: 160 }).resize(132).webp({ quality: 80 }).toFile(to(`face-${n}.webp`)); }
  if (A.length) return; // named riders: only their pictures
  for (const s of PLACES) { const f = path.join(DIR, s.id + '-1.png'); if (fs.existsSync(f)) await sharp(f).extract({ left: 64, top: 0, width: 1152, height: 720 }).resize(1120).webp({ quality: 76 }).toFile(to(`stop-${s.id.slice(2)}.webp`)); }
  for (const [n, L] of Object.entries(REELS)) { const F = L.map(id => path.join(ROOT, 'work/film/final', id + '.mkv')); if (!F.every(f => fs.existsSync(f))) { console.log('no reel yet:', n); continue; } execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...F.flatMap(f => ['-i', f]), '-filter_complex', F.map((_, i) => `[${i}:v]`).join('') + `concat=n=${F.length}:v=1,format=yuv420p`, '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '27', '-profile:v', 'high', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', to(`reel-${n}.mp4`)]); await sharp(frame(F[0], .4)).webp({ quality: 74 }).toFile(to(`reel-${n}.webp`)); }
}
const FACES = { westminster: [1325, 466, 1], mall: [1338, 468, 1], stpauls: [1358, 480, 1], tower: [1322, 474, 1], albert: [1358, 505, 0.5], soho: [1352, 470, 1] }; // where a face is, and when, if not where the others are
if (cmd === 'pictures') await pictures();
if (cmd === 'still') {
  const g = await rig(); let last; for (const a of A) { const [id, t = 2] = a.split('@'); try { if (last !== id) await g.stage(id); last = id; const f = path.join(DIR, `${id}-${t}.png`); g.to((_, b) => sharp(b, { raw: { width: LOOK.w, height: LOOK.h, channels: 4 } }).flip().removeAlpha().png().toFile(f)); await roll(g, LOOK, [Math.round(t * LOOK.fps)]); console.log(path.relative(ROOT, f)); } catch (e) { console.log(a, 'FAILED', e.message.slice(0, 900)); } } if (g.errors.length) console.log('page:', [...new Set(g.errors)].slice(0, 5)); await g.close();
} else if (cmd === 'film') {
  for (const s of RIDERS.filter(s => !A.length || A.includes(s.id))) { const g = await rig(), t0 = Date.now(), n = Math.round(s.beats * BEAT * BIG.fps), f = path.join(DIR, s.id + '.mkv'), enc = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${BIG.w}x${BIG.h}`, '-r', String(BIG.fps), '-i', '-', '-vf', 'vflip,scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '10', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', f], { stdio: ['pipe', 'inherit', 'inherit'] }), done = new Promise((ok, no) => enc.on('close', c => c ? no(new Error('ffmpeg ' + c)) : ok()));
    await g.stage(s.id); g.to((_, b) => enc.stdin.write(b) ? null : new Promise(r => enc.stdin.once('drain', r))); await roll(g, BIG, Array.from({ length: n }, (_, i) => i)); enc.stdin.end(); await done; await g.close(); pack(s.id); console.log(s.id, n, 'frames', Math.round((Date.now() - t0) / 1000), 's'); }
} else if (cmd === 'pack') for (const s of RIDERS.filter(s => !A.length || A.includes(s.id))) pack(s.id);
process.exit(0);
