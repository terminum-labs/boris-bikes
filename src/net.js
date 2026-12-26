// Each early download belongs to one consumer. If it asks before its turn in the
// queue, remove the entry and fetch normally. Never clone a response body.
const early = new Map();
const packed = url => import.meta.env?.PROD && /\.(json|wasm)$/.test(url);

async function request(url) {
  const r = await fetch(packed(url) ? url.slice(0, -5) + '.z' : url);
  if (!r.ok) throw new Error(url + ': ' + r.status);
  return r;
}

export function fromBase64(s) {
  if (typeof s !== 'string') return s; // a built copy has the bytes themselves
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const b = atob(s), a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
}

export async function asset(url) {
  const pending = early.get(url);
  early.delete(url);
  const r = (await pending) ?? await request(url);
  return packed(url) ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))) : r;
}

/** A line that drops halfway gets a second try. */
export const twice = get => get().catch(get);
export const json = url => twice(async () => (await asset(url)).json());
export const picture = url => twice(async () => createImageBitmap(await (await asset(url)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));

// Leave the line clear for the map first, then street furniture, then people and cars.
export async function ahead(base, names, map) {
  if (!import.meta.env?.PROD) return;
  for (const name of names) early.set(base + name, null);
  try { await map; } catch { return; } // boot reports the map error
  const later = /^(people|hero)|\.car\.json$|mini|british|police/;
  for (const last of [false, true]) {
    const queue = names.filter(n => later.test(n) === last).values();
    async function next() {
      for (const name of queue) {
        const url = base + name;
        if (!early.has(url)) continue;
        // Drain the network before starting another request. A failed prefetch
        // gets one fresh attempt when the game asks for the asset.
        const pending = request(url).then(r => r.blob()).then(b => new Response(b)).catch(() => null);
        early.set(url, pending);
        await pending;
      }
    }
    await Promise.all(Array.from({ length: 8 }, next));
  }
}

/** Gives the page a turn between two pieces of work. Timers of nothing still wait 4 ms each once they follow one another. */
let turn; const due = [];
export const rest = () => new Promise(r => { if (!turn) { turn = new MessageChannel(); turn.port1.onmessage = () => due.shift()(); } due.push(r); turn.port2.postMessage(0); });
