// The size and shape of the cage. Metres; x along the length, z across, y up.
export const PITCH = Object.freeze({ L: 30, W: 20, WALL: 1.2, CAGE: 4.5, GOAL_W: 3.6, GOAL_H: 2, GOAL_D: 1.1 });

export const HALF_L = PITCH.L / 2;
export const HALF_W = PITCH.W / 2;
export const MOUTH = PITCH.GOAL_W / 2; // m, middle of the goal to a post
export const BALL_R = 0.11; // m
export const POST_R = 0.06; // m, posts and crossbar
export const DT = 1 / 60; // s

// Team 0 attacks +x, team 1 attacks -x. Ends never change.
export const attack = (team) => (team === 0 ? 1 : -1);
export const homeX = (team) => -attack(team) * HALF_L; // x of the team's own goal line
