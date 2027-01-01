// What the camera feels: shake, the kick of a hard shot, the punch of the lens. It lies on top of the picture and never changes where the camera is going.
import * as THREE from 'three';
import { Bounce, grain } from './springs.js';

const { degToRad } = THREE.MathUtils;
const MOST = { live: 1.1, rest: 1.7 };           // degrees of shake
const DECAY = 1.7, FLOOR = .3;                   // how fast shake dies, 1/s
const THEIRS = .6;                               // share of the other side's moments
const SWAY = { rate: .55, most: .22 };           // of a hand-held camera: 1/s, degrees
// rate: new directions a second. turn: share of the shake up-down, sideways and in roll. move: metres. ring: a clear note on top, swings a second
const VOICES = {
  sharp: { rate: 15, turn: [.8, .8, .5], move: .05, ring: 0 },
  high: { rate: 27, turn: [.45, .5, .8], move: .02, ring: 14 },
  low: { rate: 7.5, turn: [1, .35, .45], move: .09, ring: 0 },
};
// At size 1. shake: 0..1, squared before it is seen. zoom: share of the picture's height. kick: metres along the shot, or the ball. drop: metres down
const FEEL = {
  shot: { shake: .7, zoom: .04, kick: .5 }, thunder: { shake: 1, zoom: .095, kick: 1.1 }, post: { shake: .95, voice: 'high', zoom: .065 }, save: { shake: .8, voice: 'low', zoom: .05, kick: .45 },
  crunch: { shake: .85, voice: 'low', zoom: .03, drop: .3 }, skinned: { shake: .25, zoom: .025 }, nutmeg: { shake: .4, voice: 'high', zoom: .04 }, near: { shake: .5, zoom: .02 },
  wallpass: { zoom: .014 }, streak: { zoom: .018 }, last: { zoom: .035 }, kickoff: { shake: .3, zoom: .06 }, golden: { shake: .55, zoom: .1 }, goal: { shake: 1, zoom: .15 }, over: { shake: .6, zoom: .1 },
  strike: { shake: .75, zoom: .07, kick: .1 }, line: { shake: .8, voice: 'low', zoom: .07 }, // the two blows of a replay
};
const FULL_BALL = 9;                             // m/s of ball that give the whole kick

/** calm: for people who asked for less movement. No shake, no kick, no punch. */
export function createFeel(calm) {
  const kick = [new Bounce(15, .42), new Bounce(17, .4), new Bounce(15, .42)], punch = new Bounce(13, .5), move = new THREE.Vector3(), turn = new THREE.Vector3(); let trauma = 0, clock = 0, voice = VOICES.sharp;
  return {
    move, turn, calm, get zoom() { return 1 - punch.x; }, get trauma() { return trauma; },
    /** v: { vx, vz }, the way things fly. */
    hit(name, size, mine, v) {
      const f = FEEL[name]; if (!f || calm) return; const k = size * (mine ? 1 : THEIRS), shake = (f.shake || 0) * k;
      if (shake >= trauma) { trauma = shake; voice = VOICES[f.voice || 'sharp']; }
      punch.hit((f.zoom || 0) * k); if (f.drop) kick[1].hit(-f.drop * k);
      if (f.kick && v) { const fast = Math.hypot(v.vx, v.vz) || 1, far = f.kick * k * Math.min(1, fast / FULL_BALL); kick[0].hit(v.vx / fast * far); kick[2].hit(v.vz / fast * far); }
    },
    /** live: a match is being steered. sway: 0..1, how much the camera is held by hand. */
    step(dt, live, sway) {
      clock += dt; const e = Math.exp(-DECAY * dt); trauma = Math.max(0, (trauma + FLOOR) * e - FLOOR); punch.step(dt); for (const k of kick) k.step(dt);
      const most = degToRad(live ? MOST.live : MOST.rest), k = trauma * trauma, t = clock * voice.rate, note = voice.ring ? Math.sin(clock * voice.ring * Math.PI * 2) : 0;
      turn.set(grain(t, 1) * voice.turn[0], grain(t, 2) * voice.turn[1], voice.ring ? .35 * grain(t, 3) + .65 * note * voice.turn[2] : grain(t, 3) * voice.turn[2]).multiplyScalar(k * most * 1.25).clampLength(0, most);
      move.set(kick[0].x, kick[1].x + grain(t, 5) * voice.move * k, kick[2].x); move.x += grain(t, 4) * voice.move * k;
      if (sway && !calm) { const s = degToRad(SWAY.most) * sway, c = clock * SWAY.rate; turn.x += grain(c, 6) * s; turn.y += grain(c, 7) * s; turn.z += grain(c, 8) * s; }
    },
  };
}
