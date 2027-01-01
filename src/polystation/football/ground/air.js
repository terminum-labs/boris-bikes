// What everything thrown into the air has in common: one clock, the light, where the ball is, and lists that are written once for each piece, its whole flight being worked out in the shader.
import * as THREE from 'three';
import { white } from './paint.js';

const RESTART = 900;                      // s after which the clock goes back to nought, to stay exact
/** The four corners of a piece, drawn `count` times. */
export function quads(count, corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; return g;
}

export function makeAir() {
  const u = { uT: { value: 0 }, uParty: { value: 1 }, uSun: { value: 1 }, uBall: { value: new THREE.Vector3(0, -9, 0) }, uMan: { value: new THREE.Vector3(0, -9, 0) } }, pools = [];
  const clear = () => { for (const p of pools) p.clear(); };
  return {
    u, clear,
    /** Room for `max` pieces on a mesh; the oldest make room. sizes: numbers a piece has in each list. The first list holds x, y, z and when it starts. */
    pool(mesh, max, sizes) {
      const all = Object.entries(sizes).map(([name, n]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage); mesh.geometry.setAttribute(name, a); return { a, n, list: a.array }; }); // our own handle on the lists: the page lets go of the attribute's
      let next = 0, until = 0, lo = max, hi = -1; mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.visible = false; mesh.onAfterRender = () => { lo = max; hi = -1; }; // only what has been drawn has reached the graphics card
      const p = {
        lists: all.map(q => q.list),
        /** The place of the next piece, which is gone `end` s after now. */
        take(end) { const i = next; next = (next + 1) % max; lo = Math.min(lo, i); hi = Math.max(hi, i); until = Math.max(until, u.uT.value + end); return i; },
        clear() { all[0].list.fill(-99); lo = 0; hi = max - 1; until = 0; },
        get busy() { return u.uT.value < until; },
        send() { mesh.visible = p.busy; if (hi >= 0) for (const { a, n, list } of all) { a.array = list; a.clearUpdateRanges(); a.addUpdateRange(lo * n, (hi - lo + 1) * n); a.needsUpdate = true; } },
      };
      p.clear(); pools.push(p); return p;
    },
    /** party: how much of the paper shows, 0..1. */
    update(dt, night, ball, man, party) {
      u.uT.value += dt; if (u.uT.value > RESTART && !pools.some(p => p.busy)) { u.uT.value = 0; clear(); }
      u.uParty.value = party; u.uSun.value = white(night); if (ball) u.uBall.value.copy(ball); else u.uBall.value.y = -9; if (man) u.uMan.value.set(man.x, .95, man.z); else u.uMan.value.y = -9;
      for (const p of pools) p.send();
    },
  };
}
