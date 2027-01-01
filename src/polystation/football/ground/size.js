// Sizes in pitch space, metres. PITCH is the match's own; the rest is only for the eye.
export { PITCH, BALL_R } from '../sim/pitch.js';
export const APRON = 1.7;                      // paving outside the boards
export const BAY = 2.5;                        // one board, and one gap between fence posts
export const D_R = 5, CIRCLE_R = 3, LINE = .09; // goal area, centre circle, width of a painted line
export const GATE = { x: -11.25, w: 1.3, h: 2.15 }; // in the +z side
export const MAST = { x: 15.75, z: 10.85, h: 7.4 }; // four floodlight masts, at plus and minus
export const STEP = { h: .42, deep: 1, z: .82, runs: [[-13.2, -6.9], [-2.5, 3.2], [7.9, 13.2]] }; // a low step behind the far boards, so that the people see over them: height, depth, middle behind the wall, from x to x
export const SIDE = { near: 0, far: 1, left: 2, right: 3, roof: 4 }; // near is +z, right is +x
