// The director. Turns what happens in the match into moments, says how big each one is, and keeps the mood: heat, tension and the run of passes.
// Camera, ground, sound, screens and rumble all get the same moment, so they agree on how much it matters. It never changes the match. No three.js, no DOM: tested with node.
import { HALF_L, attack } from './sim/pitch.js';

// hold: s everything stands still. slow, pace: s of slow motion after it, and how slow. rumble: strength, ms. All at size 1; a smaller moment gets its share.
const FEEL = {
  shot: { hold: .05, rumble: [.7, 110] }, thunder: { hold: .085, rumble: [1, 200] }, post: { hold: .09, slow: .3, pace: .45, rumble: [.9, 160] }, save: { hold: .07, slow: .22, pace: .5, rumble: [.7, 140] },
  crunch: { hold: .075, rumble: [.8, 130] }, skinned: { slow: .2, pace: .55, rumble: [.3, 60] }, nutmeg: { hold: .04, slow: .42, pace: .42, rumble: [.5, 90] }, wallpass: { rumble: [.2, 40] }, streak: { rumble: [.2, 40] },
  near: { rumble: [.4, 120] }, goal: { hold: .12, slow: .75, pace: .28, rumble: [1, 480] }, kickoff: { rumble: [.4, 90] }, last: {}, golden: { rumble: [.6, 200] }, over: { hold: .1, slow: .8, pace: .4, rumble: [.8, 400] },
};
const HARD = .55, THUNDER = .82;       // shot power from which a shot is felt, and from which it is a thunderbolt
const REST = .5;                       // s between two holds of live play, so the match never stutters
const FULL_POST = 18, FULL_SAVE = 20;  // m/s that count as a full blow
const BEAT = { within: 1.1, past: .35 }; // s to get by him; m beyond him that count as past
const WALL_PASS = 1.6;                 // s from a kick to a team-mate's touch, off the boards
const STREAK = 4, STREAK_AGAIN = 3;    // passes in a row that are worth a shout, and how many more for the next
const HEAT = { trick: .1, skinned: .22, nutmeg: .34, shot: .12, save: .16, streak: .2, goal: .6, crunch: .14, wallpass: .14, near: .16, cool: 26 }; // what each adds, 0..1; s it takes to cool from full
const LATE = 30, FINAL = 10;           // s left when tension starts, and when it peaks
const DISTANCE = 13, CLOSE = 4.5;      // m from the goal line: a screamer from beyond, a tap-in within
const LAST_GASP = 8;                   // s left
const SHOTS = /shoot|finesse|volley/;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

export function createJuice() {
  const mood = { heat: [0, 0], tension: 0, streak: { team: -1, n: 0 }, danger: 0 };
  let now, held, kick, wall, beat, passes, shouted, lastTouch, post, wasLate, out;
  function reset() { mood.heat[0] = mood.heat[1] = mood.tension = mood.danger = 0; mood.streak.team = -1; mood.streak.n = 0; now = 0; held = -9; kick = wall = beat = post = null; passes = 0; shouted = 0; lastTouch = -1; wasLate = false; out = []; }
  reset();

  const warm = (team, k) => { if (team >= 0) { mood.heat[team] = clamp(mood.heat[team] + k); mood.heat[1 - team] = clamp(mood.heat[1 - team] - k * .4); } };
  /** e: where it happened. more: { id, on, title, ... }. title: a call-out, or '' */
  function say(name, size, e, s, more = {}) {
    const f = FEEL[name] || {}, team = more.team ?? s.players[e.id]?.team ?? -1, big = name === 'goal' || name === 'over', felt = name !== 'shot' && name !== 'thunder' || team === s.side, free = big || (felt && now - held > REST); // the other side's shots do not stop your hand
    const m = { name, size, x: e.x, y: e.y ?? 0, z: e.z, id: e.id ?? -1, on: e.on ?? -1, team, mine: team === s.side, title: '', hold: free ? (f.hold || 0) * size : 0, slow: free ? (f.slow || 0) * size : 0, pace: f.pace ?? 1, rumble: f.rumble ? [f.rumble[0] * size, f.rumble[1]] : null, ...more };
    if (m.hold || m.slow) held = now; warm(team, (HEAT[name] || 0) * size); out.push(m);
  }
  const lost = () => { passes = 0; shouted = 0; mood.streak.n = 0; };
  /** A man has the ball: was that a pass that came off, and did it come off the wall? */
  function touched(id, e, s) {
    const p = s.players[id]; if (!p) return; const was = lastTouch >= 0 ? s.players[lastTouch] : null; lastTouch = id;
    if (was && was.team !== p.team) { lost(); kick = null; mood.streak.team = p.team; return; }
    if (!kick || kick.id === id || s.players[kick.id].team !== p.team || SHOTS.test(kick.kind)) return;
    mood.streak.team = p.team; mood.streak.n = ++passes; const at = { ...e, id }, k = kick; kick = null;
    if (wall && wall.t > k.t && now - k.t < WALL_PASS && !p.keeper) say('wallpass', .7, at, s, { title: p.team === s.side ? 'Off the wall' : '' });
    else if (passes >= STREAK && passes - shouted >= (shouted ? STREAK_AGAIN : STREAK)) { shouted = passes; say('streak', clamp(.4 + passes * .06), at, s, { n: passes, title: p.team === s.side ? `${passes} passes` : '' }); }
  }
  function goal(e, s) {
    const g = s.players[e.id], k = kick, d = k ? HALF_L - k.x * attack(e.team) : 9, n = s.scorers.filter(q => q.id === e.id && !q.own).length, diff = s.score[e.team] - s.score[1 - e.team];
    const late = !s.golden && s.clock <= LAST_GASP && diff >= 0 && diff <= 1, how = e.own ? 'own' : s.golden ? 'golden' : n === 3 ? 'hattrick' : late ? 'late' : post && now - post < 1.5 ? 'post' : k?.kind === 'volley' ? 'volley' : k && d > DISTANCE ? 'screamer' : k?.kind === 'finesse' ? 'finesse' : k && k.power > THUNDER ? 'thunder' : k && d < CLOSE ? 'tap' : diff === 0 ? 'level' : 'plain';
    const TITLES = { own: 'Own goal', golden: 'Golden goal', hattrick: 'Hat-trick', late: 'At the death', post: 'In off the post', volley: 'On the volley', screamer: 'Screamer', finesse: 'Curled in', thunder: 'Thunderbolt', tap: 'Tap-in', level: 'All level', plain: '' };
    say('goal', how === 'golden' || how === 'hattrick' || how === 'late' ? 1 : how === 'tap' || how === 'own' ? .8 : .92, e, s, { team: e.team, scorer: g?.name, how, title: TITLES[how], metres: k ? Math.round(d) : 0 }); lost(); kick = beat = null;
  }

  return {
    mood, reset,
    /** Once a step, after the match has moved. Returns the moments of this step; the list is used again next time. */
    step(dt, events, s) {
      out.length = 0; now += dt; const b = s.ball, scored = s.phase === 'goal', cool = dt / HEAT.cool; mood.heat[0] = clamp(mood.heat[0] - cool); mood.heat[1] = clamp(mood.heat[1] - cool);
      for (const e of events) switch (e.type) {
        case 'kick': {
          const p = s.players[e.id], shot = SHOTS.test(e.kind); if (lastTouch >= 0 && p && s.players[lastTouch].team !== p.team) lost(); lastTouch = e.id; kick = { id: e.id, kind: e.kind, power: e.power ?? .5, x: e.x, z: e.z, t: now }; wall = null;
          if (shot && e.power > HARD) { const big = e.power > THUNDER; say(big ? 'thunder' : 'shot', big ? 1 : clamp(.4 + .6 * (e.power - HARD) / (THUNDER - HARD)), e, s, { kind: e.kind, power: e.power, vx: b.vx, vy: b.vy, vz: b.vz }); }
          break; }
        case 'wall': if (e.part === 'post') { post = now; if ((e.speed ?? 0) > 5 && !scored) say('post', clamp(.35 + .65 * e.speed / FULL_POST), e, s, { team: kick ? s.players[kick.id].team : -1, title: 'Off the post' }); } else if (e.part === 'board') wall = { t: now }; break;
        case 'trap': touched(e.id, e, s); break;
        case 'trick': beat = null; if (e.on >= 0) { const p = s.players[e.id], o = s.players[e.on], d = Math.hypot(o.x - p.x, o.z - p.z) || 1; beat = { id: e.id, on: e.on, t: now, fx: (o.x - p.x) / d, fz: (o.z - p.z) / d }; warm(p.team, HEAT.trick); } break;
        case 'nutmeg': beat = null; say('nutmeg', 1, e, s, { title: 'Nutmeg' }); break;
        case 'tackle': if (e.won) { const o = s.players[e.on], down = o?.act && (o.act.name === 'fall' || o.act.name === 'stumble'); say('crunch', down ? 1 : .6, e, s, { title: '' }); } break;
        case 'save': if (scored) break; { const v = Math.hypot(b.vx, b.vz), k = kick?.power ?? .5, big = e.kind === 'parry' && k > .6; say('save', clamp(.35 + .4 * k + .25 * v / FULL_SAVE), e, s, { kind: e.kind, title: big ? 'Big save' : '', ...(big ? {} : { slow: 0 }) }); lost(); break; }
        case 'near': if (!scored) say('near', .8, e, s, { team: kick ? s.players[kick.id].team : -1, title: post && now - post < .3 ? '' : 'So close' }); break;
        case 'goal': goal(e, s); break;
        case 'whistle': if (e.kind === 'start' || e.kind === 'golden') { lost(); kick = beat = wall = null; lastTouch = -1; say(e.kind === 'golden' ? 'golden' : 'kickoff', 1, e, s, { team: -1 }); } break;
        case 'over': say('over', 1, e, s, { team: e.winner ?? -1, winner: e.winner, title: e.winner === s.side ? 'You win' : 'You lose' }); break;
      }
      if (beat) { const p = s.players[beat.id], o = s.players[beat.on]; if (now - beat.t > BEAT.within || (b.owner >= 0 && b.owner !== beat.id)) beat = null; else if ((p.x - o.x) * beat.fx + (p.z - o.z) * beat.fz > BEAT.past) { const at = { x: p.x, y: 1, z: p.z, id: p.id, on: o.id }; beat = null; say('skinned', .8, at, s, { title: p.team === s.side ? 'Skinned' : '' }); } }
      if (b.owner >= 0 && b.owner !== lastTouch) touched(b.owner, b, s);
      const live = s.phase === 'play' || s.phase === 'golden', close = Math.abs(s.score[0] - s.score[1]) <= 1, late = !s.golden && s.clock <= LATE; if (live && late && !wasLate) { wasLate = true; say('last', 1, { x: 0, z: 0 }, s, { team: -1 }); }
      const own = b.owner >= 0 ? s.players[b.owner].team : -1, near = own >= 0 ? clamp((b.x * attack(own) / HALF_L - .35) / .5) : 0;
      const want = !live ? 0 : s.golden ? .85 : late && close ? .45 + .55 * clamp((LATE - s.clock) / (LATE - FINAL)) : 0; mood.tension += (want - mood.tension) * (1 - Math.exp(-dt * 1.4)); mood.danger += ((live ? near : 0) - mood.danger) * (1 - Math.exp(-dt * 3));
      return out;
    },
  };
}
