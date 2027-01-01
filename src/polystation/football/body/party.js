// After a goal: how each man shows it. The match says that he celebrates or despairs and where he walks; this picks the clips, by the kind of goal.
// A scorer has one way to run and one to finish, once he is near the corner or stands.
import { HALF_L, HALF_W, attack } from '../sim/pitch.js';

const CORNER = { x: HALF_L - 4, z: HALF_W - 2.5 }; // m, where sim/feelings.js sends the scorer
const SLIDE_FROM = 2.3, SLIDE_BY = 1.15; // m from the corner, or s after the goal, when he goes down on his knees
const TOO_FAR = 2.1; // s of running after which he will not get there to dance, so he slides
const SOON = .35; // s he runs at least
const STANDS = .9; // m/s
const M = {}, moves = (o, names) => { for (const [n, clip] of Object.entries(names)) M[n] = { clip, follow: 9, ...o }; };
moves({ arms: 1 }, { plane: 'plane', sky: 'skyPoint', badge: 'badge', ear: 'earCup', roar: 'roar', windmill: 'windmill', wild: 'cheerWild', slump: 'slump', head: 'handsHead', hips: 'hips', hide: 'faceHide' });
moves({ free: 1 }, { pumps: 'fistPumps', leap: 'leap', huddle: 'huddle', robot: 'robot', floss: 'floss', folded: 'armsFolded' }); // free: legs play too, unless he has to run
moves({ loose: 1, slides: 1 }, { slide: 'kneeSlide' }); moves({ loose: 1 }, { knees: 'onKnees' });
moves({ arms: 1, follow: 2.6 }, { gloom: 'gloom' }); moves({ arms: 1, path: 'turf' }, { turf: 'slump' });
const SCORER = { // how: [ways to run], [ways to finish]
  hattrick: [[M.roar, M.windmill], [M.slide, M.robot, M.floss]], late: [[M.windmill, M.roar], [M.slide]], golden: [[M.windmill, M.roar], [M.slide]],
  screamer: [[M.plane, M.windmill, M.sky], [M.slide, M.folded]], thunder: [[M.windmill, M.roar], [M.slide, M.pumps]], volley: [[M.plane, M.sky], [M.slide, M.robot]], finesse: [[M.ear, M.badge], [M.floss, M.folded, M.robot]],
  post: [[M.sky, M.ear], [M.pumps, M.floss]], tap: [[M.sky, M.badge], [M.robot, M.floss]], level: [[M.roar, M.badge], [M.pumps, M.leap]], plain: [[M.plane, M.badge, M.sky, M.ear], [M.slide, M.pumps, M.robot, M.floss, M.leap]],
};
const MATES = [M.plane, M.roar, M.windmill, M.wild], ROUND = [M.huddle, M.leap, M.pumps], WILD_ROUND = [M.leap, M.huddle, M.leap], KEEPER = [M.pumps, M.leap, M.pumps];
const SAD = [M.turf, M.head, M.hips, M.hide, M.slump, M.gloom], SAD_KEEPER = [M.knees, M.head, M.knees];
const pick = (list, n) => list[n % list.length];

/** How one man takes a goal: { run, end, star }. goal: { how, star, n }, n counts goals so that no two look alike. */
export function plan(name, p, { how, star, n }, seed) {
  if (name === 'dejected') return { run: p.keeper ? pick(SAD_KEEPER, n) : pick(SAD, seed + n * 5) };
  if (p.keeper) return { run: pick(KEEPER, n) };
  if (p.id !== star) return { run: pick(MATES, seed + n), end: pick(/hattrick|late|golden/.test(how) ? WILD_ROUND : ROUND, seed + n) };
  const [runs, ends] = SCORER[how] ?? SCORER.plain; return { star: true, run: pick(runs, n + seed), end: pick(ends, n * 2 + seed) };
}
/** Time to go from the run to the finish? */
export function finish(way, p, t, v) {
  if (!way.end || t < SOON) return false; if (way.star && t > TOO_FAR && v > STANDS) way.end = M.slide;
  return v < STANDS || way.end.slides && (t > SLIDE_BY || Math.hypot(p.x - attack(p.team) * CORNER.x, Math.abs(p.z) - CORNER.z) < SLIDE_FROM);
}
