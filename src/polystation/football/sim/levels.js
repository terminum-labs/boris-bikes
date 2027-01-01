// What Easy, Normal and Hard change: how fast the computer reacts, how true it strikes the ball
// and how keen it is. Never speed, stamina or physics. Tuned so that the scripted player in tools/football/bot.mjs,
// who is cruder than a person, wins about two in three on Easy, one in three on Normal and hardly ever on Hard.
export const LEVELS = Object.freeze({
  easy: {
    react: 0.35,        // s before something new is acted on
    think: 0.284,        // s between decisions
    passError: 0.095,   // rad
    shotError: 0.135,   // rad
    judgement: 0.114,    // random part of choosing what to do
    contain: 1.7,       // m kept from the man on the ball
    tackle: 1.2,        // tackle attempts a second when in reach
    tackleSkill: 0.52,   // chance of a clean win with the ball in front
    pressX: -1.8,         // m from halfway towards the other goal: presses only this far up
    marking: 2.55,       // m from the marked man
    keeperReact: 0.35,  // s before a dive
    keeperError: 0.385,  // m, misjudging where the shot will cross
    hands: 0.511,        // chance of holding a firm shot
    trick: 0.015,       // tricks a second when a defender is close
    fooled: 0.95,       // chance he buys one of yours
  },
  normal: {
    react: 0.29, think: 0.228, passError: 0.072, shotError: 0.12, judgement: 0.082, contain: 1.58,
    tackle: 1.5, tackleSkill: 0.56, pressX: 1, marking: 2.2,
    keeperReact: 0.315, keeperError: 0.21, hands: 0.72, trick: 0.03, fooled: 0.88,
  },
  hard: {
    react: 0.25, think: 0.168, passError: 0.047, shotError: 0.071, judgement: 0.048, contain: 1.42,
    tackle: 1.95, tackleSkill: 0.605, pressX: 5.2, marking: 1.78,
    keeperReact: 0.268, keeperError: 0.21, hands: 0.72, trick: 0.06, fooled: 0.76,
  },
  // Your own side, whatever the difficulty: better than Normal, so they are worth passing to.
  mates: {
    react: 0.24, think: 0.15, passError: 0.05, shotError: 0.065, judgement: 0.035, contain: 1.6,
    tackle: 1.45, tackleSkill: 0.63, pressX: 6, marking: 1.6,
    keeperReact: 0.25, keeperError: 0.17, hands: 0.8, trick: 0.03, fooled: 0.8,
  },
});

// The person playing: the stick already carries their error, so the feet add little.
export const HUMAN = Object.freeze({ passError: 0.055, shotError: 0.045, tackleSkill: 0.78 });
