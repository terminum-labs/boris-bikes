import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { appendFileSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { zip } from './tools/zip.mjs';
import { landing } from './tools/landing.mjs';
import { bits, KX, KZ, gridLimit } from './src/data.js';
import { COUNT } from './tools/count.mjs';
// Where the shared London is (world/). A full wss:// address, or a path if the same server brings the game. Without it everybody rides alone.
const WORLD = (process.env.WORLD_URL || '').trim(); if (WORLD && !/^(wss:\/\/[\w.:-]+)?\/[\w./-]*$/.test(WORLD)) throw new Error('WORLD_URL is neither a wss:// address nor a path: ' + WORLD);
// The data folder changes as a unit when the source data, the packer or what it takes from src/data.js changes.
const prints = d => readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(e => e.isDirectory() ? prints(`${d}/${e.name}`) : e.name[0] === '.' ? [] : [`${d}/${e.name} ` + createHash('sha256').update(readFileSync(`${d}/${e.name}`)).digest('hex')]);
const DATA = () => 'data-' + createHash('sha256').update([...prints('public/data'), readFileSync('tools/zip.mjs', 'utf8'), JSON.stringify([KX, KZ, gridLimit, Object.entries(bits).map(([k, T]) => [k, T.name])])].join('\n')).digest('hex').slice(0, 10);
/** The game's code travels zipped as well, and the page opens it: a few lines in the page fetch it, ask for the map, and start the game. An import map gives the unzipped copy to the other parts that ask for it. If any of that fails, the plain file is used. */
const START = (app, data) => `(async () => { ${WORLD ? `self.WORLD = '${WORLD}';` : ''} ${COUNT}
  const early = f => new Promise(ok => document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: f, onload: ok, onerror: ok }))), files = ['./assets/${app}.z', ...['ground', 'buildings', 'streets', 'layout'].map(n => './${data}/' + n + '.z')]; let off = false;
  if (self.LULL) (async () => { while (!off && files.length) { await LULL(); if (!off) await early(files.shift()); } })(); // a head start while somebody looks at the page: one file at a time, and only downloads. Each is asked for once. Chrome hands on one that failed as well, so whoever needs it asks again (src/net.js does)
  await self.RIDE; off = true; files.forEach(early);
  const at = self.APP = new URL('./assets/${app}.js', document.baseURI).href;
  if (self.SINCE) fetch('./assets/${app}.z', { method: 'HEAD', cache: 'no-store' }).then(r => r.status === 404 && location.reload(), () => {}); // the page was left open and a new version has taken its place: its address is that of the ride by now, so this starts the new one, at the same spot
  if (!self.DecompressionStream) { document.querySelector('.load p').textContent = 'This browser is too old for the ride. Please update it, or try another one.'; return; }
  try {
    const get = async () => { const r = await fetch('./assets/${app}.z', { priority: 'high' }); if (!r.ok) throw r.status; return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }, b = await get().catch(get); // the first answer may be that of a head start that was cut off
    document.head.append(Object.assign(document.createElement('script'), { type: 'importmap', textContent: JSON.stringify({ imports: { [at]: URL.createObjectURL(new Blob([b], { type: 'text/javascript' })) } }) })); } catch (e) { console.warn('zipped start failed', e); }
  await import(at);
})().catch(e => {
  console.error(e);
  const box = document.querySelector('.load');
  box.className = 'err';
  box.querySelector('p').textContent = 'London could not load. Check your connection, then reload the page.';
});`;
function start(out, data) {
  const page = `${out}/index.html`, h = readFileSync(page, 'utf8'), tag = /<script type="module" src="\.\/assets\/(app-[\w-]+)\.js"><\/script>\s*/, app = tag.exec(h)[1], js = readFileSync(`${out}/assets/${app}.js`, 'utf8');
  writeFileSync(`${out}/assets/${app}.z`, gzipSync(js.replaceAll('import.meta.url', 'self.APP').replace(/import\(`\.\/([\w-]+\.js)`\)/g, 'import(new URL(`$1`,self.APP).href)'), { level: 9 }));
  for (const f of readdirSync(`${out}/assets`).filter(f => f.endsWith('.wasm'))) { const p = `${out}/assets/${f}`; writeFileSync(p.replace(/wasm$/, 'z'), gzipSync(readFileSync(p), { level: 9 })); rmSync(p); } // src/net.js opens it
  const zipped = f => writeFileSync(f + '.gz', gzipSync(readFileSync(f), { level: 9 })); for (const f of readdirSync(`${out}/assets`)) if (/\.(js|css)$/.test(f) && f !== app + '.js') zipped(`${out}/assets/${f}`); // the rest of the code: world/server.mjs sends these copies to browsers that take them
  writeFileSync(page, landing(h.replace(tag, ''), out, SITE).replace('</body>', () => `<script>${START(app, data)}</script>\n</body>`)); zipped(page);
}
/** Vite lists the packages it finds in the code, with their licences. These come without a package.json of their own: a decoder that three.js brings along (people/crowd.js), the typefaces, and what the football started from. */
const CARRIED = { 'meshoptimizer (meshopt_decoder.module.js in three)': 'node_modules/meshoptimizer/LICENSE.md', 'Cabin': 'src/fonts/cabin-licence.txt', 'Archivo Narrow': 'src/fonts/archivo-narrow-licence.txt', 'Pocket Pitch and Garuda Street Cup': 'src/polystation/football/code-licence.txt', 'Google Research Football': 'src/polystation/football/movements-licence.txt' };
function freshData() {
  let name, out; const swap = code => code.includes('./data/') ? { code: code.replaceAll('./data/', `./${name}/`), map: null } : null;
  return { name: 'fresh-data', apply: 'build', configResolved(c) { out = c.build.outDir; name = DATA(); }, renderChunk: swap,
    async closeBundle() { renameSync(`${out}/data`, `${out}/${name}`); const [a, b] = await zip(`${out}/${name}`); for (const [k, f] of Object.entries(CARRIED)) appendFileSync(`${out}/licences.txt`, `\n## ${k}\n\n${readFileSync(f, 'utf8').trim()}\n`); console.log(`data: ${(a / 1e6).toFixed(1)} MB zipped to ${(b / 1e6).toFixed(1)} MB`); start(out, name); } };
}
// The site's full address, for link previews and search engines, such as https://example.com
const SITE = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
/** While developing, the page's own server says what London's roads are like, as the shared London does once the game is online (world/live.mjs). */
const liveRoads = () => ({ name: 'live-roads', apply: 'serve', async configureServer(s) { const { Live } = await import('./world/live.mjs'), live = new Live({ key: process.env.TFL_KEY || '' }); s.middlewares.use('/live', (q, r) => live.answer(q, r).catch(() => r.destroy())); const { Tube } = await import('./world/tube.mjs'), tube = new Tube({ key: process.env.TFL_KEY || '' }); s.middlewares.use('/tube', (q, r) => tube.answer(q, r).catch(() => r.destroy())); } });
// Relative paths, so the build can be hosted from any folder.
export default defineConfig({
  base: './', server: { port: 5199, strictPort: true }, build: { chunkSizeWarningLimit: 1200, reportCompressedSize: false, license: { fileName: 'licences.txt' }, rolldownOptions: { output: { entryFileNames: 'assets/app-[hash].js', assetFileNames: 'assets/app-[hash][extname]' } } },
  plugins: [freshData(), liveRoads(), { name: 'plain-tags', enforce: 'post', transformIndexHtml: h => { h = h.replace(/ crossorigin(?=[ >])/g, ''); return SITE ? h.replace(/(<meta property="og:image" content=")[^"]*"/, `$1${SITE}/share.jpg"`).replace('</head>', `<meta property="og:url" content="${SITE}/">\n</head>`) : h; } }],
});
