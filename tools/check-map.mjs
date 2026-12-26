// Check the actual production packs against the uncompressed game data, including
// the bit patterns of the coordinates and every section the opening ride skips.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { UNREAD, zip } from './zip.mjs';
import { gunzipSync } from 'node:zlib';
import { readPack, readRows } from '../src/data.js';
import { Streets } from '../src/streets.js';
import { pack } from './pack.mjs';
import { openLists } from '../src/road/open.js';
import { Props } from '../src/props.js';
import { BOXES, CUTS, RIDE } from '../src/outline.js';
import { inside } from '../world/live.mjs';
import { place } from '../src/data.js';

const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const dirs = fs.readdirSync('dist').filter(n => n.startsWith('data-'));
assert.equal(dirs.length, 1);
const pieces = fs.readdirSync('public/data', { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(`public/data/${d.name}/streets.json`)).map(d => d.name + '/');
assert.ok(pieces.includes('east/'));
for (const name of ['', ...pieces].flatMap(at => ['ground', 'buildings', 'streets'].map(n => at + n))) {
  const source = pack(name), path = `dist/${dirs[0]}/${name}.z`;
  const built = readPack(gunzipSync(fs.readFileSync(path)), path);
  for (const key of UNREAD) delete source.head.sections[key];
  for (const [key, section] of Object.entries(built.head.sections)) {
    assert.ok(bytes(source.get(key)).equals(bytes(built.get(key))), name + ': ' + key);
    section.length = 3; // discard the packing metadata
    section[1] = source.head.sections[key][1]; // those after one that was left out have moved up
  }
  assert.deepEqual(built.head, source.head);
  console.log(name, Object.keys(source.head.sections).length, 'sections match');
}

// The outlines the game, its horizon and the live roads go by are those the maps were cut to.
const area = at => pack(at + 'ground').head.area.map(p => p.join()), corners = ([x0, z0, x1, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
assert.deepEqual(Object.keys(BOXES).map(id => id + '/').sort(), [...pieces].sort());
for (const [id, boxes] of Object.entries(BOXES)) for (const p of boxes.flatMap(corners)) assert.ok(area(id + '/').includes(p.join()), `${id}: corner ${p}`);
for (const p of [[RIDE[2], RIDE[1]], [RIDE[0], RIDE[3]], [CUTS[0][2], CUTS[0][1]], [CUTS[0][2], CUTS[0][3]], [CUTS[1][2], CUTS[1][1]]]) assert.ok(area('').includes(p.join()), `centre: corner ${p}`);
for (const at of ['', ...pieces]) for (const p of pack(at + 'ground').head.area) assert.ok(inside(place(...p).reverse()), 'world/live.mjs leaves out ' + p);
console.log('outlines match');

// Every street shares one length table. Check both ends of each edge and
// the bends in between, independent of how the table is indexed.
// Then the same again with the other pieces joined on.
const streets = new Streets(pack('streets'), null, [], pack('ground'));
for (const at of ['', ...pieces]) {
 if (at) { const own = pack(at + 'streets'), n = streets.n, joins = own.head.join; assert.ok(joins.length > 20); streets.extend(new Streets(own, null, [], pack(at + 'ground')), joins); assert.ok(streets.n > n); }
 for (let e = 0; e < streets.n; e++) {
  const p = streets.pts.of(e);
  let distance = 0;
  for (let k = 0; k < p.length; k += 2) {
    if (k) distance += Math.hypot(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
    const { x, z } = streets.at(e, distance);
    assert.ok(Math.hypot(x - p[k], z - p[k + 1]) < 1e-8, `street ${e} point ${k / 2}`);
  }
 }
}
console.log(streets.n, 'street paths match');

for (const at of ['', ...pieces]) {
  const green = JSON.parse(fs.readFileSync(`public/data/${at}green.json`));
  const file = `dist/${dirs[0]}/${at}green.z`;
  const built = readPack(gunzipSync(fs.readFileSync(file)), file);
  for (const key of ['trees', 'plants']) {
    assert.ok(bytes(built.get(key)).equals(Buffer.from(green[key], 'base64')), key);
  }
}
console.log('greenery rows match');

// The lists of what stands in the streets are packed like the map.
for (const name of ['', ...pieces].flatMap(at => [at + 'layout', at + 'open'])) {
  const path = `dist/${dirs[0]}/${name}.z`, built = readRows(new Uint8Array(gunzipSync(fs.readFileSync(path))), path);
  let lists = 0;
  const text = JSON.stringify(built, (k, v) => v instanceof Uint8Array ? (lists++, bytes(v).toString('base64')) : v);
  assert.ok(lists > 2 && text === JSON.stringify(JSON.parse(fs.readFileSync(`public/data/${name}.json`))), name);
}
console.log('lists match');

// What stands in the streets: reading a layout and packing it again gives the same
// file, and nothing lies further from the streets of its piece than a dead end does.
for (const at of ['', ...pieces]) {
  const file = JSON.parse(fs.readFileSync(`public/data/${at}layout.json`)), L = Props.unpack(file), [x0, z0, x1, z1] = pack(at + 'ground').head.bounds;
  const again = JSON.parse(JSON.stringify(Props.pack(L, file.at)));
  if (!file.at) delete again.at;
  assert.deepEqual(again, file);
  const { docks, rows, things, ...lists } = L;
  for (const [kind, list] of Object.entries({ ...lists, ...things })) for (const q of list) if (q) assert.ok(Math.max(x0 - q.x, q.x - x1, z0 - q.z, q.z - z1) < 100, `${at}${kind} at ${q.x}, ${q.z}`);
}
assert.throws(() => Props.pack({ docks: [], things: { bin: [{ x: 9000, z: 0, yaw: 0 }] } }, [-4800, -3000]), /does not fit/);
// Just before the corner a place has the same bits as nothing, all but its turning.
for (const yaw of [0, 1, 65535 / 65536 * 6.283185]) {
  const [q, none] = Props.unpack(Props.pack({ docks: [], things: { bin: [{ x: -4800.01, z: -3000.01, yaw }, null] } })).things.bin;
  assert.ok(q && Math.hypot(q.x + 4800.01, q.z + 3000.01) < .001 && Math.abs(q.yaw - yaw) < 2e-4, `a place turned by ${yaw}`);
  assert.equal(none, null);
}
console.log('layouts match');

// Off-grid coordinates normally keep their float bits. A subnormal whose
// bits look like a grid integer forces the entire section back to raw deltas.
const dir = fs.mkdtempSync(join(tmpdir(), 'london-map-'));
try {
  for (const end of [0x3f800000, 1]) {
    const raw = new Uint32Array([0, 0x80000000, 0x7fc12345, 0x7f800000, 0xff800000, end]);
    const header = Buffer.alloc(64, 32);
    header.write('LDN1');
    header.writeUInt32LE(header.length - 8, 4);
    header.write(JSON.stringify({ sections: { nodes: ['float32', 0, raw.length] } }), 8);
    const input = Buffer.concat([header, bytes(raw)]).toString('base64');
    fs.writeFileSync(join(dir, 'test.json'), JSON.stringify([input]));
    await zip(dir);
    const result = readPack(gunzipSync(fs.readFileSync(join(dir, 'test.z'))));
    assert.equal(!!result.head.sections.nodes[4], end !== 1);
    assert.deepEqual(bytes(result.get('nodes')), bytes(raw));
  }
  // A kerb off the grid keeps its bits: that section is then packed like the others.
  const whole = Buffer.concat(JSON.parse(fs.readFileSync('public/data/east/ground.json')).map(s => Buffer.from(s, 'base64'))), ground = readPack(new Uint8Array(whole)), kerbs = ground.get('kerb.xy');
  for (const off of [2 ** -9 * 1.5, 0]) {
    const i = kerbs.indexOf(3072), was = kerbs[i];
    assert.ok(i >= 0);
    kerbs[i] = was + off;
    fs.writeFileSync(join(dir, 'test.json'), JSON.stringify([bytes(new Uint8Array(kerbs.buffer)).toString('base64')]));
    await zip(dir);
    const result = readPack(gunzipSync(fs.readFileSync(join(dir, 'test.z'))));
    assert.ok(bytes(kerbs).equals(bytes(result.get('kerb.xy'))), 'a kerb at ' + kerbs[i]);
    assert.equal(result.head.sections.v[3], 'again');
    assert.equal(result.head.sections['kerb.xy'][3], off ? 2 : 'again');
    kerbs[i] = was;
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

// Two benches in one group can share a square. For later groups the last
// object in layout order wins, even when the benches were added more recently.
const layout = { bench: [], things: { bin: [{ x: 1.8, z: 0 }] } };
const things = { bench: [[.1, 0, 0], [.2, 0, 0]], lamp: [[.2, 0, 0], [1.8, 0, 0]], post: [[.3, 0, 0]] };
openLists({ open: { things } }, layout);
assert.deepEqual(layout.bench.map(o => o.x), [.1, .2]);
assert.deepEqual(layout.things.lamp.map(o => o.x), [.2]);
assert.equal(layout.things.post.length, 0);
