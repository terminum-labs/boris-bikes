// The skeleton, its resting pose and the picture layout. Shared by the converter and the game, so it imports nothing.
// Axes: x forward, y up, z to the player's right. Metres, for a player 1.82 m tall.
// The joints: pelvis, chest, head, armL, foreL, armR, foreR, thighL, shinL, footL, thighR, shinR, footR.
export const PELVIS = 0, CHEST = 1, HEAD = 2, ARM = [3, 5], FORE = [4, 6], THIGH = [7, 10], SHIN = [8, 11], FOOT = [9, 12]; // pairs are left, right
export const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11];
export const HIP_Y = .96;
// Google's legs exactly, so its foot contacts hold. The trunk is 9 cm shorter and the shoulders wider: theirs made a long-backed player of 1.95 m.
export const OFFSET = [[0, HIP_Y, 0], [0, .13, 0], [.012, .425, 0], [-.005, .387, -.17], [0, -.3, 0], [-.005, .387, .17], [0, -.3, 0], [0, -.01, -.087], [0, -.42, 0], [.04, -.44, 0], [0, -.01, .087], [0, -.42, 0], [.04, -.44, 0]];
export const THIGH_LEN = .42, SHIN_LEN = Math.hypot(.04, .44), HAND_REACH = .36; // elbow to the middle of the palm
export const SOLE = .09, TOE_X = .115, HEEL_X = -.055; // below and along from the ankle; TOE_X is where the shoe bends

// Bones the skin follows: the joints, and helpers that take half of a bend so elbows, knees, hips and shoulders stay round. The last four are soft: they trail the body, see cloth.js.
export const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'armL', 'elbowL', 'foreL', 'handL', 'shoulderR', 'armR', 'elbowR', 'foreR', 'handR', 'hipL', 'thighL', 'kneeL', 'shinL', 'footL', 'toeL', 'hipR', 'thighR', 'kneeR', 'shinR', 'footR', 'toeR', 'hem', 'hair', 'clothL', 'clothR'];
export const B = Object.fromEntries(BONES.map((n, i) => [n, i]));
// Resting pose of the skin: arms and legs held away from the body, so that sleeves and shorts have room.
export const REST_ARM = .72, REST_LEG = .2; // rad

// Places in the 1024 x 1024 picture: x, y, w, h.
export const ATLAS = { size: 1024, front: [0, 0, 400, 600], back: [400, 0, 400, 600], sleeveL: [800, 0, 224, 200], sleeveR: [800, 200, 224, 200], arm: [800, 400, 112, 200], hand: [912, 400, 112, 100], leg: [912, 500, 112, 100], head: [0, 600, 424, 424], shortsF: [424, 600, 300, 212], shortsB: [424, 812, 300, 212], sock: [724, 600, 300, 200], boot: [724, 800, 300, 110], hair: [724, 910, 300, 114] };
// What each of those places covers on the resting body.
export const SPAN = { shirtZ: .27, shirtY: [.8, 1.6], headY: [1.5, 1.86], shortsZ: .32, shortsY: [.56, 1.06], sockY: [.05, .47], bootX: [-.1, .22], bootY: [0, .14] };
export const HAIR = ['none', 'crop', 'quiff', 'curls', 'bun', 'long', 'mohican'];
