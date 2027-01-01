// Which animation plays an act of the match, chosen by how fast the player runs, where the ball goes and how high it is. Celebrations are in party.js.
const WALKING = 1.8, RUNNING = 6; // m/s: below, from the spot; above, at a sprint
const LOW = .45, HIGH = 1.45; // m, ball height for a dive or a catch
const FAR = .75; // m to the side from which a keeper needs the long dive

// follow: seconds the clip is worth watching after contact. fit: squeezed or stretched to fill the act. loose: feet are free, no planting.
// arms: only the upper body plays while the player runs. lies: 1 on the front, 2 on the back at the end. path: the feet are drawn by player.js.
const kick = { follow: .34, strike: 1 }, down = { fit: 1, loose: 1 }, T = {
  slide: { ...down, strike: 1 }, fallBack: { ...down, lies: 2 }, trapChest: { follow: .4 }, throw: { arms: 1, hands: 1, follow: .4 }, stepover: { clip: '', path: 'stepover' }, dragback: { clip: '', path: 'dragback' },
  catchLow: { hands: 1, follow: .6 }, catchChest: { hands: 1, arms: 1, follow: .45 }, parryChest: { clip: 'catchChest', hands: 1, arms: 1 },
};
for (const [how, names] of [
  [kick, 'passStand passStand90 passRun passRun45 passRun90 passSprint passKnee loftStand loftRun shotStand shotRun shotSprint finesseRun finesseSprint tackleStand tackleSide tackleRun trapStand trapRun trapKnee touchRun touchStand'],
  [{}, 'stumbleRun stumbleSprint stumbleSide'], [{ fit: 1 }, 'upFront upBack'], [{ hands: 1, follow: .5 }, 'catchKnee catchHigh parryHigh'], [{ ...down, lies: 1 }, 'fallRun fallSide'], [{ ...down, lies: 1, hands: 1 }, 'diveLow diveLowNear diveMid diveMidNear diveHigh'],
]) for (const n of names.split(' ')) T[n] = how;
for (const n in T) T[n] = { clip: n, follow: .3, ...T[n] };
export const rise = lies => T[lies === 2 ? 'upBack' : 'upFront']; // getting up, by how the player lies

export function choose({ name, dir, height }, v, lies, reach) {
  if (name === 'getup') return rise(lies); const side = Math.abs(dir), spot = v < WALKING, fast = v > RUNNING, near = reach > FAR ? '' : 'Near', shot = spot ? 'shotStand' : 'shotRun';
  const pick = {
    pass: () => height > .3 ? 'passKnee' : side > 1.1 ? spot ? 'passStand90' : 'passRun90' : spot ? 'passStand' : fast ? 'passSprint' : side > .4 ? 'passRun45' : 'passRun',
    loft: () => spot ? 'loftStand' : 'loftRun',
    shoot: () => fast ? 'shotSprint' : shot,
    finesse: () => spot ? shot : fast ? 'finesseSprint' : 'finesseRun',
    volley: () => height < .35 ? shot : side > 1.1 ? 'shotStand' : 'passKnee',
    tackle: () => side > .7 ? 'tackleSide' : v > 3 ? 'tackleRun' : 'tackleStand',
    stumble: () => v > 5.5 ? 'stumbleSprint' : v > 1.5 ? 'stumbleRun' : 'stumbleSide',
    fall: () => side > 2.2 ? 'fallBack' : v > 2 ? 'fallRun' : 'fallSide',
    trap: () => height > .95 ? 'trapChest' : height > .5 ? 'trapKnee' : spot ? 'trapStand' : 'trapRun',
    nutmeg: () => spot ? 'touchStand' : 'touchRun',
    dive: () => height < LOW ? 'diveLow' + near : height < HIGH ? 'diveMid' + near : 'diveHigh',
    catch: () => height < .35 ? 'catchLow' : height < .85 ? 'catchKnee' : height < 1.75 ? 'catchChest' : 'catchHigh',
    parry: () => height > 1.5 ? 'parryHigh' : height < .35 ? 'catchLow' : 'parryChest',
  }; return T[(name === 'through' ? pick.pass : pick[name])?.() ?? name]; // the rest have a clip of their own name
}
