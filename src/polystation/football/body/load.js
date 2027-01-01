// Fetches the packed shapes and animations and spreads them into arrays the player can read.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { json } from '../../../net.js';
import { N, sample } from './maths.js';

export async function load(url) {
  const [data, buf] = await Promise.all([json(url + 'players.json'), fetch(url + 'players.bin').then(r => r.arrayBuffer())]);
  data.view = (T, [at, n]) => new T(buf, at, n);
  const turns = o => { const a = data.view(Int16Array, o), q = new Float32Array(a.length / 3 * 4); for (let i = 0, k = 0; i < a.length; i += 3, k += 4) { let left = 1; for (let j = 0; j < 3; j++) { const v = q[k + j] = a[i + j] / 32767; left -= v * v; } q[k + 3] = Math.sqrt(Math.max(0, left)); } return q; }; // the fourth number follows from the other three
  data.cycles = Object.fromEntries(data.cycles.map(c => [c.name, { ...c, upper: turns(c.upper), legs: c.legs.map(turns) }]));
  for (const a of Object.values(data.acts)) { a.q = turns(a.q); a.y = Float32Array.from(data.view(Int16Array, a.y), v => v / data.pos * 4); a.plants = data.view(Uint8Array, a.plants); }
  return data;
}

const TURNED = [0, 1, 2, 5, 6, 3, 4, 10, 11, 12, 7, 8, 9]; // left and right change places in the mirror picture
/** Turn j of a clip at frame f (which may lie between two), mirrored if asked. */
export function joint(o, clip, f, flip, j) { const i = Math.floor(f); sample(o, clip.q, i * N + (flip ? TURNED[j] : j), i + 1 < clip.n ? N : 0, f - i); return flip ? o.set(-o.x, -o.y, o.z, o.w) : o; }

function part({ view, pos }, m) {
  const g = new THREE.BufferGeometry(), normal = view(Int8Array, m.normal), shade = view(Uint8Array, m.shade), n = shade.length, set = (name, a, size, unit = true) => g.setAttribute(name, new THREE.BufferAttribute(a, size, unit));
  const four = (T, f, last) => T.from({ length: n * 4 }, (_, i) => i % 4 < 3 ? f(i >> 2, i % 4) : last); // graphics cards like steps of four bytes
  set('position', Float32Array.from(view(Int16Array, m.pos), v => v / pos), 3, false); set('normal', four(Int8Array, (i, k) => normal[i * 3 + k], 0), 4); set('uv', view(Uint16Array, m.uv), 2); set('color', four(Uint8Array, i => shade[i], 255), 4);
  set('skinIndex', view(Uint8Array, m.bone), 4, false); set('skinWeight', view(Uint8Array, m.weight), 4); return g.setIndex(new THREE.BufferAttribute(view(Uint16Array, m.index), 1));
}
/** One geometry for a hairstyle at a level of detail (0 closest). */
export function geometry(data, hair, level) {
  const g = mergeGeometries([data.body, data.hair[hair]].filter(Boolean).map(l => part(data, l[level])));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 2.2); g.boundingBox = new THREE.Box3(new THREE.Vector3(-2, -.2, -2), new THREE.Vector3(2, 3, 2)); return g;
}
