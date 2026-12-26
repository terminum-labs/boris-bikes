// Long pieces of work, written once as generators that stop now and then. The centre does them in one go while loading; a piece of the map (src/pieces.js) does them a few milliseconds at a time, behind the ride.
/** All of it, now. */
export const whole = g => { let r; while (!(r = g.next()).done); return r.value; };
/** As much as fits, then pause(), which waits for the next picture when the time is used up, or in any case where the generator yields true. */
export async function eased(g, pause) { let r; while (!(r = g.next()).done) await pause(r.value); return r.value; }
