// The blue plaques of London: real ones from the map, readable on the walls they are on.
import * as THREE from 'three';
const R = .25, Y = 3.55, NEAR = 10;
/** Writes a plaque: name large, the rest small, all kept inside the circle. */
function draw(c, name, text) {
  const g = c.getContext('2d'), W = c.width, m = W / 2; g.clearRect(0, 0, W, W); g.fillStyle = '#1d4f91'; g.fillRect(0, 0, W, W); g.strokeStyle = '#f3f1e8'; g.lineWidth = W * .022; g.beginPath(); g.arc(m, m, m * .93, 0, 7); g.stroke(); g.fillStyle = '#f7f5ee'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let rest = text.replace(/\s+/g, ' ').trim(); if (rest.toLowerCase().startsWith(name.toLowerCase())) rest = rest.slice(name.length).replace(/^[\s,.:;]+/, ''); if (rest.length > 110) rest = rest.slice(0, 108).replace(/\s\S*$/, '') + '…';
  const wrap = (t, font, max) => { g.font = font; const L = []; let l = ''; for (const w of t.split(' ')) { const n = l ? l + ' ' + w : w; if (g.measureText(n).width > max && l) { L.push(l); l = w; } else l = n; } if (l) L.push(l); return L; };
  for (let k = 1; k > .45; k -= .05) { const a = W * .115 * k, b = W * .066 * k, A = wrap(name.toUpperCase(), `600 ${a}px Lato, Gill Sans, sans-serif`, W * .74), B = rest ? wrap(rest, `400 ${b}px Lato, Gill Sans, sans-serif`, W * .7) : [], h = A.length * a * 1.12 + (B.length ? b * .7 + B.length * b * 1.22 : 0), rows = []; let y = m - h / 2; for (const t of A) { y += a * .56; rows.push([t, y, `600 ${a}px Lato, Gill Sans, sans-serif`]); y += a * .56; } y += b * .7; for (const t of B) { y += b * .61; rows.push([t, y, `400 ${b}px Lato, Gill Sans, sans-serif`]); y += b * .61; } if (rows.every(([t, y, f]) => { g.font = f; return Math.hypot(g.measureText(t).width / 2, Math.abs(y - m) + a * .4) < m * .88; }) || k <= .5) { for (const [t, y, f] of rows) { g.font = f; g.fillText(t, m, y); } return; } }
}
/** Puts up the plaques of the centre, or of a piece of the map, whose name goes before their numbers. */
export function hang(scene, list, data, piece = '') {
  const L = list.map((o, i) => o && { ...o, id: piece ? piece + i : i, name: data[i][2], text: data[i][3] || '' }).filter(Boolean); L.forEach((o, i) => { for (let k = 0; k < 5; k++) { const c = L.slice(0, i).find(q => Math.hypot(q.x - o.x, q.z - o.z) < R * 2.2); if (!c) break; o.x = c.x + Math.cos(c.yaw) * R * 2.4; o.z = c.z + Math.sin(c.yaw) * R * 2.4; o.yaw = c.yaw; } });
  const geo = new THREE.CylinderGeometry(R, R, .035, 28).rotateX(-Math.PI / 2), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const far = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x1d4f91, roughness: .35 }), L.length); L.forEach((o, i) => { M.compose(new THREE.Vector3(o.x + Math.sin(o.yaw) * .03, Y, o.z - Math.cos(o.yaw) * .03), q.setFromAxisAngle(up, -o.yaw), one); far.setMatrixAt(i, M); }); far.computeBoundingSphere(); scene.add(far); return L;
}
export class Plaques {
  constructor(scene, list, data) {
    this.list = hang(scene, list, data);
    this.near = Array.from({ length: NEAR }, () => { const c = document.createElement('canvas'); c.width = c.height = 384; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.CircleGeometry(R * .995, 32).rotateY(Math.PI), new THREE.MeshStandardMaterial({ map: t, roughness: .35 })); m.visible = false; scene.add(m); return { m, c, t, id: -1 }; }); this.wait = 0;
  }
  /** More of them, with a piece of the map: what hang() gave back. */
  widen(L) { this.list.push(...L); this.wait = 0; }
  /** Keeps the closest plaques written out; returns the one the rider can read, if any. */
  update(dt, x, z) {
    if ((this.wait -= dt) > 0) return this.at; this.wait = .35; const L = []; for (const o of this.list) { const dx = o.x - x, dz = o.z - z; if (Math.abs(dx) > 60 || Math.abs(dz) > 60) continue; L.push([Math.hypot(dx, dz), o]); } L.sort((a, b) => a[0] - b[0]); const want = L.slice(0, NEAR).map(q => q[1]), ids = new Set(want.map(o => o.id)), have = new Set(); for (const n of this.near) if (ids.has(n.id)) have.add(n.id); else { n.id = -1; n.m.visible = false; }
    for (const o of want) if (!have.has(o.id)) { const n = this.near.find(n => n.id < 0); n.id = o.id; draw(n.c, o.name, o.text); n.t.needsUpdate = true; n.m.position.set(o.x + Math.sin(o.yaw) * .052, Y, o.z - Math.cos(o.yaw) * .052); n.m.rotation.y = -o.yaw; n.m.visible = true; }
    const c = L[0]; return this.at = c && c[0] < 9 && (x - c[1].x) * Math.sin(c[1].yaw) - (z - c[1].z) * Math.cos(c[1].yaw) > .5 ? c[1] : null;
  }
}
