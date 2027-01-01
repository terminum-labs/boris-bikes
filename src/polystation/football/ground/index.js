// The ground: everything to be seen at the pitch except the players. See docs/FOOTBALL.md for what the match hands over.
// on() takes events of the match, also when a replay plays them again; moment() what the director makes of them, only once; update() draws the frame.
import * as THREE from 'three';
import { PITCH } from './size.js';
import { makeTurf } from './turf.js';
import { makeCage } from './cage.js';
import { makeNets } from './goals.js';
import { makeScenery } from './scenery.js';
import { makeMarks } from './marks.js';
import { makeAir } from './air.js';
import { makeEffects } from './effects.js';
import { makeRings, FLAT } from './rings.js';
import { makeStreamers } from './streamers.js';
import { makeStrikes } from './strikes.js';
import { makeFeet } from './feet.js';
import { makeJoy } from './joy.js';
import { makeControl } from './control.js';
import { makeTension } from './tension.js';
import { makeBall } from './ball.js';
import { makePeople } from './people.js';
import { shine, floodlit } from './flood.js';
export { createCam } from './camera.js';
export { SITE, clearSite } from './site.js';

const L = PITCH.L / 2, W = PITCH.W / 2;
const FAR = 105, BACK = 95, PEOPLE = 70;    // metres: cheap version beyond, real one again within, people within
const HARD_WALL = 20, HARD_NET = 18, HARD_FALL = 11; // m/s that count as a full blow
const CUT = 4;                              // metres the camera moves in one frame when the picture cuts
const LOST = 20;                            // frames without being drawn before the people stop moving
const WAIT = .05;                           // s of play a kick is given to show how fast the ball went
const SHOTS = /shoot|finesse|volley/;
const BANG = .22, ROWDY = .6;               // how hard people knock on the boards, and the heat of your team from which they do
const LEFT = .16, SWEEP = 2.2;              // share of the paper that still shows once the ball rolls again, so that nothing white is taken for it; how fast the rest goes (1/s)
const PULSES = 3.4;                         // s the lamps swell and sink after your goal

/** Everything is made here, once, and stays in the scene, so that renderer.compileAsync(ground.root) reaches every material. */
export async function buildGround() {
  const root = new THREE.Group(); root.name = 'ground';
  const [cage, people] = await Promise.all([makeCage(), makePeople().catch(e => { console.error('football crowd', e); return null; })]);
  const turf = makeTurf(), air = makeAir(), nets = makeNets(), things = makeScenery(), marks = makeMarks(), bits = makeEffects(air), rings = makeRings(), streamers = makeStreamers(air), ball = makeBall();
  const strikes = makeStrikes(bits, rings), feet = makeFeet(bits, marks, strikes), joy = makeJoy(bits, streamers, rings, people?.spots ?? []), control = makeControl(rings), nerves = makeTension();
  const detail = [cage.hard, cage.net, nets.mesh, things.near, marks.mesh]; root.add(turf, ...detail, things.far, things.halo, ball.trail, rings.mesh, control.mesh, bits.mesh, streamers.mesh, ball.root); if (people) root.add(people.mesh);
  for (const o of [turf, ...detail, things.far, things.halo]) o.matrixAutoUpdate = false;

  const eye = new THREE.Vector3(0, 12, 60), last = new THREE.Vector3(), M = new THREE.Matrix4(); let unseen = 0, night = 0, far = false;
  turf.onBeforeRender = (r, s, c) => { eye.setFromMatrixPosition(c.matrixWorld).applyMatrix4(M); unseen = 0; }; // where we are looked at from, without anybody having to tell us
  const end = x => x < 0 ? -1 : 1, kick = { due: -1, id: -1, x: 0, y: 0, z: 0, power: 0, shot: false }, party = { end: 1, size: .9, how: 'plain', mine: true };
  let state = null, again = false, paper = 1; // again: a replay is running
  const mine = id => state?.players[id]?.team === state?.side;
  function strike(vx, vy, vz) { kick.due = -1; strikes.kick(kick.x, kick.y, kick.z, vx, vy, vz, kick.power, kick.shot, mine(kick.id)); if (kick.shot) ball.hit(vx, vy, vz, kick.power); }
  function celebrate() { if (again) joy.again(party.end, party.size, party.mine); else joy.goal(party.end, party.size, party.how, party.mine); if (party.mine) nerves.pulse(PULSES, party.size); }
  /** What is in the air belongs to another moment: a replay starts with a clean pitch. */
  function clear() { air.clear(); rings.clear(); nets.rest(); cage.rest(); nerves.clear(); feet.clear(); people?.calm(); kick.due = -1; }
  function replaying(on) { if (on !== again) { again = on; if (on) clear(); else feet.clear(); } }

  return {
    root, ball: ball.root, floodlit,
    /** o: { night, ball, state, replay, eye }. eye: where the camera stands this frame, so a cut opens the cage at once; without it, where it stood last. */
    update(dt, o) {
      state = o.state; night = o.night; const live = !!o.state && ball.root.visible, b = live ? o.ball : null, mood = live ? o.state.mood : null; root.updateWorldMatrix(true, false); M.copy(root.matrixWorld).invert(); if (o.eye) eye.copy(o.eye); shine(root); unseen++; replaying(!!o.replay);
      const d = Math.hypot(eye.x, eye.z), jump = eye.distanceTo(last) > CUT; last.copy(eye); far = !live && (far ? d > BACK : d > FAR); for (const m of detail) m.visible = !far; things.far.visible = far;
      if (kick.due >= 0) { kick.due -= dt; if (b && b.owner < 0 && Math.hypot(b.vx, b.vz) > 5) strike(b.vx, b.vy, b.vz); else if (kick.due < 0) { const p = state?.players[kick.id], a = p?.yaw ?? 0; strike(Math.cos(a) * 12, 1, Math.sin(a) * 12); } }
      const playing = live && !o.replay ? o.state : null; if (live) feet.update(dt, o.state); control.update(dt, playing, night);
      things.update(nerves.update(dt, night, playing ? mood?.tension ?? 0 : 0, b)); if (nerves.knock && playing && (mood?.tension > .3 || mood?.heat[state.side] > ROWDY)) { const x = bits.any(-12, 12); cage.hit(x, .9, -W, 'board', BANG * bits.any(.6, 1)); }
      const rolling = playing && (playing.phase === 'play' || playing.phase === 'golden' || playing.phase === 'kickoff'); paper = rolling ? LEFT + (paper - LEFT) * Math.exp(-SWEEP * dt) : 1;
      cage.update(dt, eye, live, jump); nets.update(dt, b); marks.update(dt, b, live ? o.state.players : null); rings.update(dt, night); air.update(dt, night, b, playing?.players[playing.controlled], paper); if (live) ball.update(dt, b, eye.distanceTo(b), night); else ball.trail.visible = false;
      if (people) { people.mesh.visible = !far && d < PEOPLE && unseen < LOST; if (people.mesh.visible) people.update(dt, eye, b, mood); }
    },
    on(e) {
      const { x = 0, y = 0, z = 0 } = e; if (e.again) replaying(true);
      switch (e.type) {
        case 'kick': kick.due = WAIT; kick.id = e.id; kick.x = x; kick.y = y; kick.z = z; kick.power = e.power ?? .4; kick.shot = SHOTS.test(e.kind); ball.shot(kick.power, e.kind); break;
        case 'trap': { const v = state?.players[e.id], a = v?.yaw ?? 0; ball.hit(-Math.cos(a), 0, -Math.sin(a), .22); if (y < .4) strikes.burst(x, z, 0, 0, .22, 3, 0); break; } // killed under the foot
        case 'bounce': { const k = (e.speed ?? 0) / HARD_FALL; if (k > .25) ball.hit(0, 1, 0, k * .8); if (k > .45) strikes.burst(x, z, 0, 0, .35 * Math.min(1, k), 5, 1); break; }
        case 'wall': {
          const k = Math.min(1, (e.speed ?? 6) / HARD_WALL); if (k < .08) break;
          if (e.part === 'post') { strikes.post(x, y, z, k); nets.ring(end(x), Math.sqrt(k)); ball.hit(-end(x), 0, 0, k); break; }
          cage.hit(x, y, z, e.part, Math.sqrt(k)); strikes.wall(x, y, z, e.part, k); if (e.part === 'roof') ball.hit(0, -1, 0, k); else { const f = strikes.wallAt(x, z); ball.hit(f.x, 0, f.z, k); }
          break; }
        case 'slide': { const p = state?.players[e.id], a = p?.yaw ?? 0; marks.skid(x + Math.cos(a) * .8, z + Math.sin(a) * .8, a, 1); strikes.burst(x, z, Math.cos(a), Math.sin(a), 1, 18, 5); break; }
        case 'tackle': strikes.burst(x, z, 0, 0, .5, 8, 2); if (e.again && e.won) strikes.crunch(x, z, .6); break;
        case 'goal':
          nets.strike(end(x), Math.min(y || .6, 1.7), z, e.speed ?? HARD_NET);
          if (e.again) celebrate(); { const ours = e.team === undefined || e.team === state?.side; people?.cheer(ours ? 1 : .5, x, z); if (!ours) people?.gasp(.7, x, z); }
          break;
        case 'near': people?.gasp(.85, x, z); people?.cheer(.5, x, z); break;
        case 'save': people?.cheer(.55, x, z); rings.shock(x, y, z, 1, .15, .8, .24, .45, .6); break;
        case 'over': people?.cheer(e.winner === state?.side ? 1 : .5); break;
      }
    },
    /** m: see juice.js. Its own events have already been through on(). */
    moment(m) {
      const k = m.size * (m.mine || m.team < 0 ? 1 : .7);
      switch (m.name) {
        case 'shot': case 'thunder': if (kick.due >= 0 && m.vx !== undefined) strike(m.vx, m.vy, m.vz); if (m.name === 'thunder') people?.cheer(.5, m.x, m.z); break;
        case 'crunch': strikes.crunch(m.x, m.z, k); break;
        case 'nutmeg': strikes.flair(m.x, m.z, k, m.mine ? 14 : 6); people?.cheer(m.mine ? .95 : .55, m.x, m.z); break;
        case 'skinned': strikes.flair(m.x, m.z, k * .8, m.mine ? 7 : 0); people?.cheer(.62 * k + .1, m.x, m.z); break;
        case 'wallpass': rings.shock(m.x, 0, m.z, FLAT, .3, 1.1, .32, .5 * k, 1); break;
        case 'streak': rings.shock(m.x, 0, m.z, FLAT, .3, 1 + k, .36, .55 * k, 1); people?.cheer(.35 + .3 * k, m.x, m.z); break;
        case 'goal': party.end = end(m.x); party.size = m.size; party.how = m.how; party.mine = m.mine; celebrate(); break;
        case 'kickoff': rings.shock(0, 0, 0, FLAT, .3, 3, .5, .6, .8); break;
        case 'last': nerves.clunk(.7); rings.shock(0, 0, 0, FLAT, 1, 17, 1.1, .7, .6); people?.cheer(.6); break;
        case 'golden': nerves.clunk(1); rings.shock(0, 0, 0, FLAT, 1, 18, 1.2, 1, .8); rings.shock(0, 0, 0, FLAT, 1, 15, 1.2, .7, 1, .25); people?.cheer(.9); break;
        case 'over': if (m.mine) { joy.won(); nerves.pulse(PULSES + 1, 1); } break;
      }
    },
    /** 0: standing about, .5: watching, 1: excited. Goals add to it by themselves. */
    watchers(level) { people?.level(level); },
  };
}
