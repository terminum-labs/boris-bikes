// What the pub's windows show: the real street. Each run of panes has a flat sheet just outside it, and the street is drawn onto that sheet from the eye that looks
// through it, with a frustum that passes exactly through the part of the sheet in sight. In a mirror the eye is the mirrored one, so the street there is right too.
// One sheet at most is drawn in a frame. Until its next turn a picture is slid and stretched as if everything in it stood FAR metres off, so it stays put as you walk.
import * as THREE from 'three';
import { clamp, U } from '../../data.js';

const FAR = 8, REACH = 150, /* no window looks further down a street */ EDGE = .05, V = (...a) => new THREE.Vector3(...a), SIZE = [[1280, 896], [640, 512]]; // for a window, for a window in a mirror
/** Changes when a thing, or anything in a set of things, has moved. */
const stamp = ({ instanceMatrix: I, matrixWorld: { elements: e } }) => (I?.version ?? 0) * 1e6 + e[12] * 3 + e[13] * 5 + e[14] * 7;
export class Outlook {
  /** R: the room, whose panes these are. */
  constructor(pub, g, R) {
    this.g = g; this.hidden = {}; this.n = this.seen = this.owed = this.idle = this.shade = 0; this.F = new THREE.Frustum(); this.M = new THREE.Matrix4(); this.eye = V(); this.near = new THREE.Plane(); this.holes = [0, 1, 2, 3].map(() => new THREE.Plane()); this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false;
    const D = pub.door; this.city = new THREE.Matrix4().makeRotationY(Math.atan2(D.nx, D.nz)).setPosition(D.x, g.streets.height(D.x + D.nx, D.z + D.nz), D.z); // the room stands in the city with its door in the real doorway
    this.panes = R.panes.map(p => { const { mesh, w, h } = p, k = p.mirror ? 1 : 0, t = new THREE.WebGLRenderTarget(...SIZE[k], { type: THREE.HalfFloatType, samples: k ? 2 : 4 }); t.scissorTest = true; mesh.material.map = t.texture;
      return { ...p, k, t, at: mesh.matrix.clone().setPosition(0, 0, 0), in: mesh.matrixWorld.clone().invert(), back: p.mirror || new THREE.Matrix4(), corners: [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ u: x / 2, v: y / 2, p: V(x / 2, y / 2, 0).applyMatrix4(mesh.matrixWorld) })), hole: p.glass?.map(v => V(...v)), eye: V(), was: V(), box: [0, 0, 1, 1], used: [1, 1], last: -1e9, drawn: false }; });
  }
  /** Which part of a sheet is in sight, in its own metres, and how big it is on the screen (0 to 2): the sheet cut by the edges of the picture and of the mirror. */
  part({ hole, corners }, camera) {
    const { eye, near } = this, cuts = [...this.F.planes.slice(0, 4), near]; camera.getWorldDirection(near.normal); near.constant = -near.normal.dot(eye) - .04;
    if (hole) { const mid = V().lerpVectors(hole[0], hole[2], .5); this.holes.forEach((q, i) => { q.setFromCoplanarPoints(eye, hole[i], hole[(i + 1) % 4]); if (q.distanceToPoint(mid) < 0) q.negate(); cuts.push(q); }); }
    let A = corners; for (const c of cuts) { A = A.flatMap((a, i) => { const b = A[(i + 1) % A.length], da = c.distanceToPoint(a.p), db = c.distanceToPoint(b.p), k = da / (da - db), L = da >= 0 ? [a] : []; if (da >= 0 !== db >= 0) L.push({ u: a.u + (b.u - a.u) * k, v: a.v + (b.v - a.v) * k, p: V().lerpVectors(a.p, b.p, k) }); return L; }); if (A.length < 3) return null; }
    const S = A.map(a => V().copy(a.p).project(camera)), span = (L, k) => { const n = L.map(q => q[k]); return [Math.min(...n), Math.max(...n)]; }, [x0, x1] = span(S, 'x'), [y0, y1] = span(S, 'y'), [u0, u1] = span(A, 'u'), [v0, v1] = span(A, 'v'); return (x1 - x0) * (y1 - y0) < 2e-4 ? null : [u0, v0, u1, v1, x1 - x0, y1 - y0];
  }
  /** Every frame inside, once the camera is set and before the room is drawn. */
  draw(camera) {
    const { eye } = this, slow = this.g.finish.level ? 1 : 2; /* on a slow machine half as often, and coarser */ this.n++; this.seen = 0; eye.setFromMatrixPosition(camera.matrixWorld); this.F.setFromProjectionMatrix(this.M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); let best = null, top = 0; const late = [];
    for (const q of this.panes) {
      q.eye.copy(eye).applyMatrix4(q.in); q.now = q.eye.z > .05 ? this.part(q, camera) : null; if (!q.now) { q.drawn = false; continue; } this.seen++;
      const [a, b, c, d] = q.now, B = q.box, age = this.n - q.last, gone = !q.drawn || a < B[0] - .01 && B[0] > -q.w / 2 || b < B[1] - .01 && B[1] > -q.h / 2 || c > B[2] + .01 && B[2] < q.w / 2 || d > B[3] + .01 && B[3] < q.h / 2; // out of its picture: this one cannot wait
      const due = gone ? 1000 + (q.k ? 0 : 500) + q.now[4] : age >= (q.k ? 6 : 2) * slow ? age * (q.k ? 1 : 3) : 0; if (due > top) { top = due; best = q; } if (!q.drawn) late.push(q);
    }
    const { width, height } = this.g.finish.rt; for (const q of new Set([best, ...late])) if (q) this.shoot(q, width, height); // just come into sight: all of them, at once
    for (const q of this.panes) if (q.now) this.lay(q);
  }
  /** Slides the picture to where its street would be for the eye as it is now. */
  lay(q) {
    const { eye: e, was: o, box: [x, y, x1, y1], used: [ux, uy], t: { texture: t } } = q, k = FAR / e.z, s = o.z / (o.z + FAR), a = s * (1 + k), slide = (o, e, size, from) => o * (1 - s) - s * k * e - a * size / 2 - from, X = ux / (x1 - x), Y = uy / (y1 - y);
    t.repeat.set(a * q.w * X, a * q.h * Y); t.offset.set(slide(o.x, e.x, q.w, x) * X, slide(o.y, e.y, q.h, y) * Y); q.mesh.material.color.setScalar(clamp(this.g.sky.exposure, .3, 3) * (1.55 - .4 * U.uNight.value)); // from a dim room the day outside looks bright
  }
  /** again(draw): to go over the same picture once more, for survey(). */
  shoot(q, w, h, again) {
    const { renderer, scene, sky, streets, finish } = this.g, { cam: C, M } = this, [a, b, c, d, sx, sy] = q.now, S = SIZE[q.k], fine = (q.k ? .3 : .4) * (finish.level ? 1 : .7), px = clamp(Math.round(sx * w * fine), 48, S[0]), py = clamp(Math.round(sy * h * fine), 48, S[1]), gx = (c - a) * EDGE + .02, gy = (d - b) * EDGE + .02, e = q.eye, n = e.z + .02, k = n / e.z;
    const B = q.box = [Math.max(-q.w / 2, a - gx), Math.max(-q.h / 2, b - gy), Math.min(q.w / 2, c + gx), Math.min(q.h / 2, d + gy)]; q.used = [px / S[0], py / S[1]]; q.was.copy(e); q.last = this.shot = this.n; q.drawn = true;
    C.near = n; C.projectionMatrix.makePerspective((B[0] - e.x) * k, (B[2] - e.x) * k, (B[3] - e.y) * k, (B[1] - e.y) * k, n, REACH, C.coordinateSystem); C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); C.matrixWorld.multiplyMatrices(this.city, M.copy(q.at).setPosition(V().copy(this.eye).applyMatrix4(q.back))); C.matrix.copy(C.matrixWorld).decompose(C.position, C.quaternion, C.scale); C.matrixWorldInverse.copy(C.matrixWorld).invert();
    if (sky.rain.visible = sky.pour > .1) sky.rain.update(C, streets, 0, 0); q.t.viewport.set(0, 0, px, py); q.t.scissor.set(0, 0, px, py);
    const was = renderer.getRenderTarget(), Z = renderer.shadowMap, auto = Z.autoUpdate; Z.autoUpdate = false; if (sky.sun.shadow.needsUpdate /* a new one, after a change of quality: nothing lit is drawn before it is */ || this.seen && !q.k && sky.sun.intensity > .01 && this.n - this.shade > 45) { this.shade = this.n; Z.needsUpdate = true; } /* cars take their shadows with them */
    const hide = (this.hidden[q.mesh.name] || []).filter(h => h.stamp === stamp(h.o)), cast = Z.render, show = () => { for (const h of hide) h.o.layers.enable(0); };
    for (const h of hide) h.o.layers.disable(0); Z.render = (...a) => { show(); Z.render = cast; cast.apply(Z, a); }; /* by now it is settled what is drawn, and everything may throw its shadow */ renderer.setRenderTarget(q.t); renderer.clear(); try { renderer.render(scene, C); again?.(() => renderer.render(scene, C)); } finally { show(); Z.render = cast; renderer.setRenderTarget(was); Z.autoUpdate = auto; }
  }
  /** Most of the city can never be seen from in here, but the graphics card would work through all of it for every picture. So, on the way in, the street is looked at from close behind each window,
   *  and the card is asked of every single thing whether any of it shows. What does not is left out of that window: hidden = { front: [{ o, stamp }] }. A thing that has moved since (cars, your bike) comes back by itself, and it is all asked again once parts of the city have been put away. */
  async survey(next, calm) {
    const { renderer } = this.g, gl = renderer.getContext(), draw = renderer.renderBufferDirect, asked = [], old = Object.values(this.hidden).flat(); this.rest(); if (old.length && old.every(h => h.o.parent)) return;
    for (const q of this.panes) if (!q.mirror) for (const [u, v] of [[-.45, -.3], [.45, .3], [-.38, .05], [.3, 0], [0, .4]]) {
      this.eye.set(u * q.w, v * q.h, .4).applyMatrix4(q.mesh.matrixWorld); this.whole(q, again => { renderer.renderBufferDirect = (...a) => { const ask = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, ask); draw.apply(renderer, a); gl.endQuery(gl.ANY_SAMPLES_PASSED); asked.push([q.mesh.name, a[4], ask, stamp(a[4])]); }; try { again(); } finally { renderer.renderBufferDirect = draw; } });
      await next();
    }
    await calm(); await next(); /* an answer read too soon is no */ const all = {}; for (const [name, o, ask, was] of asked) { const M = all[name] ??= new Map(); M.set(o, M.get(o) || o.isBatchedMesh || was !== stamp(o) || !gl.getQueryParameter(ask, gl.QUERY_RESULT_AVAILABLE) || !!gl.getQueryParameter(ask, gl.QUERY_RESULT)); gl.deleteQuery(ask); }
    for (const name in all) this.hidden[name] = [...all[name]].filter(([, seen]) => !seen).map(([o]) => ({ o, stamp: stamp(o) }));
  }
  /** One window's whole sheet, seen from this.eye. */
  whole(q, again) { q.eye.copy(this.eye).applyMatrix4(q.in); q.now = [-q.w / 2, -q.h / 2, q.w / 2, q.h / 2, 1, 1]; this.shoot(q, 1024, 1024, again); q.drawn = false; }
  /** The whole of each window once, from the middle of its room: for the room's picture of itself, and to have the shaders ready. */
  async first(next) {
    for (const q of this.panes) if (!q.mirror) { this.eye.set(...q.mesh.name === 'back' ? [-.5, 1.7, -8.8] : [.1, 1.75, -3.1]); this.whole(q); this.lay(q); await next(); }
  }
  /** Out in the street these pictures are of no use: their memory goes back, and is taken again behind the dark of the next way in. */
  rest() { this.seen = 0; for (const q of this.panes) { q.drawn = false; q.t.dispose(); } }
  /** Traffic and people go on outside while somebody can see them: a step for every picture, in a frame that draws none if there is one. */
  live(dt) {
    if (!this.seen) return; this.owed = Math.min(.1, this.owed + dt); this.idle++; if (this.idle < 2 || this.shot !== this.n && this.idle < 3) return; const { traffic: t, bike } = this.g; t.bv = 0; t.update(this.owed, bike.pos, U.uTime.value, true); this.owed = this.idle = 0; t.crash.bangs.length = 0; t.people.knock = 0;
  }
}
