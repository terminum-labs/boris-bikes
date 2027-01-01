// The camera: which picture is on, and how one passes into the next. The pictures themselves are in camera/. Interface: docs/FOOTBALL.md.
import * as THREE from 'three';
import { createFeel } from './camera/feel.js';
import { createPlay } from './camera/play.js';
import { createScenes } from './camera/scenes.js';
import { createReplay } from './camera/replay.js';
import { ease } from './camera/springs.js';

const SETTLE = .8;                               // s from the setup picture into play
const HAND = { play: .35, intro: .5, goal: 1.6, replay: .9, over: 1.3 }; // how much the camera is held by hand. In play only as the match gets tense
const picture = () => ({ pos: new THREE.Vector3(), aim: new THREE.Vector3(), fov: 30, roll: 0 });
const keep = (to, from) => { to.pos.copy(from.pos); to.aim.copy(from.aim); to.fov = from.fov; to.roll = from.roll; };

/** calm: less movement, for those who ask their device for it. */
export function createCam({ aspect = 1.6, calm = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } = {}) {
  const feel = createFeel(calm), play = createPlay(), scenes = createScenes(calm), replay = createReplay(feel), now = picture(), was = picture();
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), tip = new THREE.Quaternion(), e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
  let mode = '', t = 0, end = 1, fresh = true, settling = false;

  const cam = {
    aspect, yaw: -Math.PI / 2, pos: now.pos, aim: now.aim, get fov() { return now.fov; }, get angle() { return mode === 'replay' ? replay.angle : mode; }, // yaw: stays the same all through play, so the stick never flips
    cut: false,                                  // true for the frame in which the picture jumps
    /** dt: real time, also while the match is held or slowed. */
    update(dt, s, opts = {}) {
      const m = HAND[opts.mode] ? opts.mode : 'play'; cam.cut = false;
      if (m !== mode) {
        const old = mode; keep(was, now); mode = m; t = 0; settling = m === 'play' && old === 'intro'; cam.cut = !settling && !(old === 'play' && m !== 'replay') && !(old === 'goal' && m === 'over');
        if (m === 'play' && !settling) fresh = true; if (m === 'replay') replay.plan(s, opts.tape, end);
      } else t += dt;
      const p = m === 'replay' ? null : play.step(dt, s, cam.aspect, fresh); if (p) fresh = false;
      if (m === 'replay') cam.cut = replay.step(now, dt, s, opts.tape, cam.aspect) || cam.cut;
      else if (m === 'play') { const k = settling ? ease(t / SETTLE) : 1; if (k === 1) { settling = false; keep(now, p); } else { now.pos.lerpVectors(was.pos, p.pos, k); now.aim.lerpVectors(was.aim, p.aim, k); now.fov = was.fov + (p.fov - was.fov) * k; now.roll = was.roll * (1 - k) + p.roll * k; } }
      else scenes[m](now, t, dt, s, was, end, cam.aspect);
      feel.step(dt, m === 'play', m === 'play' ? HAND.play * (s.mood?.tension || 0) : HAND[m]);
    },
    on(ev) { if (ev.type === 'goal') end = Math.sign(ev.x) || 1; },
    moment(m) {
      if (m.name === 'goal') { end = Math.sign(m.x) || end; scenes.moment(m); }
      feel.hit(m.name, m.size, m.mine || m.team < 0, m.vx === undefined ? null : m); play.moment(m, calm);
    },
    /** place: the Group that puts the pitch in the world. Shake, kick and punch are laid on here, so `pos` stays where the picture is taken from. */
    apply(camera, place) {
      M.lookAt(now.pos, now.aim, up); q.setFromRotationMatrix(M).multiply(tip.setFromEuler(e.set(feel.turn.x, feel.turn.y, feel.turn.z + now.roll)));
      place.updateWorldMatrix(true, false); camera.position.copy(now.pos).add(feel.move).applyMatrix4(place.matrixWorld); camera.quaternion.setFromRotationMatrix(M.extractRotation(place.matrixWorld)).multiply(q);
      const fov = now.fov * feel.zoom; if (Math.abs(camera.fov - fov) > 1e-4) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
  };
  return cam;
}
