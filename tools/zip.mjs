// Turn the built site's JSON into gzip files. The map uses the same steps as tools/build_map.py:
// consecutive offsets and indices, pairs of coordinates, and four values per signal.
import { bits, KX, KZ, gridLimit, readPack } from '../src/data.js';
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, gzip } from 'node:zlib';
import { promisify } from 'node:util';

const gz = promisify(gzip);
function stride(name) {
  if (name === 'signals') return 4;
  if (name === 'nodes' || name.endsWith('.xy') || /(^|\.)v$/.test(name)) return 2;
  if (name === 'rings' || name.endsWith('.at') || /(^|\.)i$/.test(name)) return 1;
  return 0;
}

// OSM uses 1e-7 degree coordinates. Store the exact scales with the data so
// decoding doesn't depend on the browser's implementation of Math.cos.
// Kerbs and other lines worked out from them are rounded to the centimetre.
const grids = [[KX / 1e7, KZ / 1e7], [.01, .01]];
function onGrid(values, grid) {
  const xy = new Float32Array(values.buffer);
  for (let i = 0; i < xy.length; i++) {
    // Integers have no negative zero. Compare against the zero we'd actually decode.
    const scale = grid[i % 2], n = Math.round(xy[i] / scale) || 0;
    if (Math.abs(n) < gridLimit && Object.is(Math.fround(n * scale), xy[i])) values[i] = n;
    // Off-grid floats keep their bits. If those look like a grid coordinate,
    // abandon this transform for the entire section.
    else if (Math.abs(values[i] | 0) < gridLimit) return false;
  }
  return true;
}

// Group corresponding bytes of fixed-size records so gzip sees runs and small steps.
function rows(raw, width) {
  const count = raw.length / width;
  if (!Number.isInteger(count)) throw new Error('Incomplete row');
  const block = Buffer.allocUnsafe(raw.length);
  for (let j = 0; j < width; j++) {
    let prev = 0;
    for (let i = 0; i < count; i++) {
      const v = raw[i * width + j];
      block[j * count + i] = v - prev;
      prev = v;
    }
  }
  return block;
}

// Numbers of up to `width` bytes, each as the difference to the one `step` before it, by byte plane.
function stream(values, step, width) {
  const n = values.length, out = Buffer.allocUnsafe(n * width);
  for (let i = 0; i < n; i++) {
    const d = (values[i] - (i < step ? 0 : values[i - step])) << 32 - 8 * width >> 32 - 8 * width, zig = (d << 1) ^ (d >> 31);
    for (let j = 0; j < width; j++) out[j * n + i] = zig >>> (8 * j);
  }
  return out;
}

// Points of the ground that were there before are named, not repeated; again() in
// src/data.js reads this and explains it. Zeros fill up what a section no longer
// needs, so that all of them stay where they were. With too few repeats to fit,
// a section is packed like the others.
function repeats(head, get) {
  const V = get('v'), at = get('kerb.at'), xy = get('kerb.xy'), key = (x, z) => x * 65536 + z, out = {};
  const write = (name, size, width, points) => {
    const ops = [], fresh = [], far = []; let ref = -9;
    for (const [x, z, end, find] of points) {
      const is = j => j >= 0 && j < end && V[j * 2] === x && V[j * 2 + 1] === z;
      const op = is(ref + 1) ? 1 : is(ref - 1) ? 2 : find.at(x, z) !== undefined ? 3 : 0;
      if (op === 1) ref++; else if (op === 2) ref--; else if (op) { ref = find.at(x, z); far.push(find.off(ref)); } else fresh.push(x, z);
      ops.push(op); find.seen?.(x, z);
    }
    const parts = [Buffer.from(ops), stream(fresh, 2, width), stream(far, 1, 3)], used = parts.reduce((n, p) => n + p.length, 0);
    if (used <= size) out[name] = [Buffer.concat([...parts, Buffer.alloc(size - used)]), [fresh.length, far.length, width]];
  };
  write('v', V.byteLength, 2, (function* () {
    const last = new Map(); let i = 0;
    const find = { at: (x, z) => { const j = last.get(key(x, z)); return i - j < 60000 ? j : undefined; }, off: j => i - j, seen: (x, z) => last.set(key(x, z), i) };
    for (; i < V.length / 2; i++) yield [V[i * 2], V[i * 2 + 1], i, find];
  })());
  write('kerb.xy', xy.byteLength, 3, (function* () {
    let line = 0;
    for (const t of head.tiles) {
      const own = new Map(), [x0, z0] = [t[0], t[1]].map(k => k * head.tile * 100 - 2000), find = { at: (x, z) => own.get(key(x, z)), off: j => j - t[2] };
      for (let l = 2; l < 18; l += 4) for (let i = t[l]; i < t[l] + t[l + 1]; i++) if (!own.has(key(V[i * 2], V[i * 2 + 1]))) own.set(key(V[i * 2], V[i * 2 + 1]), i);
      if (t[18] !== line) throw new Error('The kerbs are not in the order of the tiles');
      line += t[19];
      for (let i = at[t[18]]; i < at[line]; i++) yield [Math.round(xy[i * 2] * 100) - x0, Math.round(xy[i * 2 + 1] * 100) - z0, V.length / 2, find];
    }
    if (at[line] * 2 !== xy.length) throw new Error('A kerb belongs to no tile');
  })());
  return out;
}

// What the map tools write and nothing reads: where cars wait at the lights.
export const UNREAD = ['stops'];
function without(head, body, name) {
  const [type, off, len] = head.sections[name], gap = len * bits[type].BYTES_PER_ELEMENT & ~7; // the others stay on whole numbers of eight bytes
  delete head.sections[name];
  for (const s of Object.values(head.sections)) if (s[1] > off) s[1] -= gap;
  return Buffer.concat([body.subarray(0, off), body.subarray(off + gap)]);
}

// Difference like coordinates and group their low bytes together, then the next bytes, etc.
// src/data.js reverses this on the raw bits, including those of floating point numbers.
// The result is read back at once. A section whose points could not be named without
// losing something (a kerb off the grid) is done again like the others, listed in plain.
function pack(parts, plain = []) {
  const file = Buffer.concat(parts.map(s => Buffer.from(s, 'base64')));
  if (file.toString('latin1', 0, 4) !== 'LDN1') return null;
  const start = 8 + file.readUInt32LE(4);
  const head = JSON.parse(file.toString('utf8', 8, start));
  let body = file.subarray(start);
  for (const name of UNREAD) if (head.sections[name]) body = without(head, body, name);
  const source = Buffer.from(body);
  const get = k => { const [t, o, n] = head.sections[k]; return new bits[t](body.buffer, body.byteOffset + o, n); };
  const named = head.tiles ? repeats(head, k => k === 'kerb.xy' ? new Float32Array(get(k).buffer, get(k).byteOffset, get(k).length) : get(k)) : {};
  for (const [name, section] of Object.entries(head.sections)) {
    const [type, off, len] = section, step = stride(name);
    if (named[name] && !plain.includes(name)) { named[name][0].copy(body, off); section.push('again', named[name][1]); continue; }
    const fields = name === 'pts' ? 6 : name === 'edges' ? 8 : 0;
    if (fields) {
      const width = bits[type].BYTES_PER_ELEMENT;
      rows(body.subarray(off, off + len * width), fields * width).copy(body, off);
      section.push(fields * width, 'bytes');
      continue;
    }
    if (!step) continue;
    const Type = bits[type];
    if (!Type) throw new Error('Unknown map type ' + type);
    const source = new Type(body.buffer, body.byteOffset + off, len);
    const width = Type.BYTES_PER_ELEMENT, shift = 32 - 8 * width;
    const planes = values => {
      const out = Buffer.allocUnsafe(len * width);
      for (let i = 0; i < len; i++) {
        // Sign-extend at the section's width, then zigzag so small negative steps also have zero high bytes.
        const delta = (values[i] - (i < step ? 0 : values[i - step])) << shift >> shift;
        const zig = (delta << 1) ^ (delta >> 31);
        for (let j = 0; j < width; j++) out[j * len + i] = zig >>> (8 * j);
      }
      return out;
    };
    let best = planes(source);
    if (type === 'float32' && step === 2) {
      // Keep whichever grid leaves the fewest bytes after gzip, or none if every grid costs more.
      let size = deflateSync(best).length;
      for (const grid of grids) {
        const values = source.slice();
        if (!onGrid(values, grid)) continue;
        const next = planes(values), n = deflateSync(next).length;
        if (n < size || (n === size && !section[4])) { best = next; size = n; section[4] = grid; }
      }
    }
    best.copy(body, off);
    section[3] = step;
  }
  const out = world(head, body), back = readPack(new Uint8Array(out), 'packed');
  for (const [name, [type, off, len]] of Object.entries(head.sections)) {
    const a = back.get(name);
    if (source.subarray(off, off + len * bits[type].BYTES_PER_ELEMENT).equals(Buffer.from(a.buffer, a.byteOffset, a.byteLength))) continue;
    if (!named[name] || plain.includes(name)) throw new Error('Packing changed ' + name);
    return pack(parts, [...plain, name]);
  }
  return out;
}

// What stands in the streets: JSON with lists of small records in base64. Those
// go into sections of their own; loadRows() in src/data.js puts them back.
function lists(rest) {
  const sections = {}, blocks = []; let offset = 0;
  const take = v => {
    if (v && typeof v === 'object') { for (const k in v) v[k] = take(v[k]); return v; }
    if (typeof v !== 'string') return v;
    if (v[0] === '=') throw new Error('A name that looks like a list: ' + v);
    if (v.length < 64) return v;
    const raw = Buffer.from(v, 'base64'), name = String(blocks.length); if (raw.toString('base64') !== v) return v;
    const [block, width] = [2, 6, 7, 9].filter(w => raw.length % w === 0).map(w => [rows(raw, w), w]).concat([[raw]]).sort((a, b) => deflateSync(a[0]).length - deflateSync(b[0]).length)[0];
    sections[name] = ['uint8', offset, raw.length, ...width ? [width] : []]; blocks.push(block); offset += raw.length;
    return '=' + name;
  };
  rest = take(rest);
  return world({ sections, rest }, Buffer.concat(blocks));
}

function greenery(source) {
  const sections = {}, blocks = [];
  let offset = 0;
  for (const [key, width] of [['trees', 5], ['plants', 10]]) {
    const raw = Buffer.from(source[key], 'base64');
    sections[key] = ['uint8', offset, raw.length, width];
    blocks.push(rows(raw, width));
    offset += raw.length;
  }
  return world({ sections }, Buffer.concat(blocks));
}

function world(head, body) {
  const json = Buffer.from(JSON.stringify(head));
  const header = Buffer.alloc(8 + Math.ceil(json.length / 8) * 8, 32);
  header.write('LDN3');
  header.writeUInt32LE(header.length - 8, 4);
  json.copy(header, 8);
  return Buffer.concat([header, body]);
}

export async function zip(dir) {
  const files = fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.json')).values();
  let before = 0, after = 0;
  async function next() {
    for (const name of files) {
      const file = path.join(dir, name), raw = fs.readFileSync(file);
      const parts = raw[0] === 91 ? JSON.parse(raw) : [];
      const kind = path.basename(name), map = kind === 'green.json' ? greenery(JSON.parse(raw)) : kind === 'layout.json' || kind === 'open.json' ? lists(JSON.parse(raw)) : typeof parts[0] === 'string' && pack(parts);
      const out = await gz(map || raw, { level: map ? 6 : 9 });
      before += raw.length;
      after += out.length;
      fs.writeFileSync(file.slice(0, -5) + '.z', out);
      fs.rmSync(file);
    }
  }
  // Share the iterator across the four zlib jobs so only four files need to be in memory.
  await Promise.all(Array.from({ length: 4 }, next));
  return [before, after];
}
