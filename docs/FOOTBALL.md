# The football match

Five-a-side street football in a cage at Blackfriars, on the real pitch by Queen Victoria Street (51.510888, -0.100378).

## Design

- **Getting in:** ride up, park at the gate, press E (tap the hint on a phone), pick a side and a difficulty, kick off. Full time offers Play again or Back to the bike. You can leave at any time; that loses the match. Football marker on the city map, floodlights visible from the road at night.
- **Match:** a keeper and four outfield each. Three minutes. A draw goes to golden goal. Goals alone decide the score. Play stops only for goals: the ball comes back off the boards and the cage. No throw-ins, corners, offside, fouls or headers.
- **Moves:** pass, through ball, lofted pass, shot (one button, hold for power), first-time pass and shot, standing tackle, slide tackle, calling a teammate to press, sprint with stamina, switching player, passes off the wall, and three tricks: step-over, drag-back, nutmeg. The computer plays both keepers.
- **Difficulty:** Easy, Normal (default), Hard.
- **Teams:** PolyStation light mode (off-white shirt, violet trim) against dark mode (near-black shirt, violet trim).
- **Look:** raised side camera following the ball. Score and clock top left, player name and stamina at the bottom, small radar, power bar under the player, goal replay, full-time screen with shots and possession. PolyStation style: violet `#A58BFF`, deep violet `#33305a` to `#1b1830`, near black `#0d0c14`, cold steel greys. No neon grid, no pink or purple glow haze.
- **Atmosphere:** a few people watching at the cage; kick, cage rattle, whistle and crowd sounds; no commentary. Wins and best score are remembered.

| | Xbox / PlayStation pad | Keyboard |
|---|---|---|
| Move | Left stick | WASD or arrows |
| Pass / call a press | A / Cross | J |
| Shoot / standing tackle | B / Circle | Space |
| Through ball | Y / Triangle | I |
| Lofted pass / slide tackle | X / Square | L |
| Sprint | Right trigger | Shift |
| Switch player | Left bumper | Q |
| Trick | Right bumper (or right stick, to pick the side) | K |
| Pause | Menu / Options | Esc |

One Shoot button: hold longer, hit harder. The game curls a soft one by itself. One Trick button: the match picks the move that suits the defender, the stick picks the side, and the arrow over your player lights up when a trick would beat him. Straight at him and close = nutmeg; he lunges or charges, or you pull back = drag-back; otherwise a step-over. Phones: hold and slide to run; Pass, Through, Shoot, Sprint, Trick with the ball; Press, Switch, Tackle, Sprint without it.

## Build

Everything new is in `src/polystation/football/`.

| Part | Files | Imports three.js |
|---|---|---|
| Match | `sim/*.js`, tests in `tools/football/*.test.mjs` (`node --test`) | never, nor the DOM |
| Player | `body/*.js`, data in `public/data/football/` | yes |
| Ground and camera | `ground/*.js` | yes |
| Screens, input, sound | `ui/*.js`, `input.js`, `sound.js`, `football.css` | no |
| Joining up | `index.js`, plus small hooks in `src/main.js` | yes |

### Units
Pitch space: metres, middle spot at 0,0; `x` along the length, `z` across, `y` up. `PITCH = { L: 30, W: 20, WALL: 1.2, CAGE: 4.5, GOAL_W: 3.6, GOAL_H: 2, GOAL_D: 1.1 }` in `sim/pitch.js`. The walls stand on the lines: solid board up to WALL, then mesh up to CAGE (bouncier and duller respectively), and a net roof that keeps the ball in. Team 0 = light, attacks +x. Team 1 = dark, attacks -x. Ends never change. `yaw`: facing = [cos yaw, sin yaw] in (x, z). `index.js` puts one Group at the real place and angle; nothing else knows about London.

### Match interface (`sim/index.js`)
```js
const m = createMatch({ side: 0|1, level: 'easy'|'normal'|'hard', seed, seconds: 180 });
m.step(input);                 // exactly 1/60 s, deterministic for a seed; same inputs give the same match
input = { x, z,                // wanted direction in pitch space, length 0..1
  pass, through, loft, shoot, sprint, switch, // held booleans; the match finds presses and releases itself
  trick }                      // null, or { x, z }: do a trick, to that side in pitch space; 0, 0 = whichever way the run is going
m.state = {
  phase,      // 'kickoff' | 'play' | 'goal' | 'golden' | 'over'
  phaseT, clock /* seconds left */, score: [0, 0], side, controlled /* player id */,
  charge: null | { kind, power /* 0..1 */ }, beatable /* id of the man a trick would beat now, or -1 */,
  ball: { x, y, z, vx, vy, vz, wx, wy, wz /* rad/s */, owner /* id or -1 */ },
  players: [{ id, team, keeper, name, number, x, z, vx, vz, yaw, stamina /* 0..1 */,
    act: null | { name, t, dur, contact /* s from start */, dir /* rad, relative to yaw */, foot, height, seq } }],
  stats: [{ shots, onTarget, passes, passesDone, tackles, possession, nutmegs, saves }, {...}],
  scorers: [{ team, id, clock }] }
m.skip()                       // ends the celebration of a goal at once: next line-up, or full time after a golden goal
m.drain()                      // events since the last call, each { type, x, y, z, ... }
```
`act.name`: pass, through, loft, shoot, finesse, volley, tackle, slide, stumble, fall, getup, trap, stepover, dragback, nutmeg, dive, catch, parry, throw, celebrate, dejected. `seq` rises by one for every new act.
Events: kick {id, power, kind}, bounce {speed}, wall {speed, part: 'board'|'mesh'|'post'|'roof'}, trap {id}, tackle {id, on, won}, slide {id}, nutmeg {id, on}, trick {id, name, on /* the man who fell for it, or -1 */}, save {id, kind}, goal {team, id, own}, near {} (just wide or off the frame), whistle {kind: 'start'|'goal'|'end'|'golden'}, switch {id}, over {winner}.
The ball leaves the foot at `act.contact`, never at the button press; the act is short enough that this still feels instant. The match owns where players are; animation follows it and never moves them.

### Other interfaces
```js
// body/index.js
const squad = await loadSquad({ url: './data/football/', renderer });     // shared shapes and clips
const p = squad.make({ team, keeper, number, name, look });               // p.root is an Object3D in pitch space
p.update(dt, player, ball);                                               // blends movement, plays acts, plants feet, looks at the ball
squad.dispose();
// ground/index.js
const ground = await buildGround({ renderer });                           // ground.root (Group), ground.ball (Object3D)
ground.update(dt, { night, ball, state, eye, replay }); ground.on(event); ground.watchers(level);   // net, cage shake, dust, scuffs, crowd 0..1
const cam = createCam({ aspect }); cam.update(dt, state, opts); cam.on(event); cam.apply(camera, ground.root); // opts: { mode: 'play'|'intro'|'goal'|'replay'|'over' }
// input.js
const inp = createInput(root); inp.read(state, camYaw) /* -> match input */; inp.menu() /* one-shot 'up'|'down'|'left'|'right'|'ok'|'back'|'pause' */; inp.rumble(strength, ms); inp.kind /* 'keys'|'pad'|'touch' */; inp.dispose();
// ui/index.js
const ui = createUI(root, { onStart({ side, level }), onAgain, onLeave, onResume, saved }); ui.update(state, kind); ui.on(event); ui.show('setup'|'play'|'replay'|'pause'|'over'); ui.dispose();
// sound.js
const snd = createSound(() => mixer); snd.update(dt, state); snd.on(event); snd.quiet();   // mixer = g.sound.m, bank in src/sound; may be null at first
```
Slow motion, the short hold in a big tackle and the replay buffer (last 6 s of state) belong to `index.js`.

### Details of play
- **Dribbling:** turning the stick more than 0.45 rad off the ball's line makes the next touch a cut: the ball goes to where the turning body will be. Sprint touches stay within a stride (about 0.9 m). The stick is only taken over when the ball is further off, or when a kick or trick is waiting for it. A kick waits up to 1 s and a trick 0.5 s for your own ball. Tests: `tools/football/steer.test.mjs`.
- **Standing tackle:** the leg counts from 0.12 to 0.25 s, not at one instant.
- **Line-up:** nothing asked for before it is kept.
- **Replay:** never reaches back past the last line-up; cuts from the build-up to the boot, then to the clearest view from behind the net, over the bar or by the post (the boot shot is skipped when the ball flies under 0.2 s); steps round bodies; no paper; goes straight on to the kick-off.
- **Winning the ball:** a man who takes the ball cleanly cannot have it nicked off his toe for 0.45 s, and the man he nicked it from waits 0.5 s. A poor first touch, a tackle or a slide can still take it.
- **Kicks and the foot:** a nutmeg waits until the ball is in front, then the ball is brought to the foot as for a pass. A turning volley uses the standing shot clip.
- **Replay and bodies:** the camera steps aside, and rises over the head of anybody who still gets close.
- **Celebration:** team-mates leave a gap towards the camera. On a narrow phone the Goal band sits under the score, clear of players and buttons.
- **Graphics quality** may step down during a match, but only at the setup screen, a replay or full time.

### Juice
The match itself is never changed, buttons pressed in a hold are kept, nothing hides the ball, under 3 flashes a second, no neon grid, no pink or purple haze.

`juice.js` is the director. Each step it turns match events into **moments** and keeps the **mood**. `index.js` hands every moment to each part and rumbles, holds or slows time itself. All strengths of time and rumble are in its `FEEL` table.
```js
moment = { name, size /* 0..1, scale everything by it */, x, y, z, id, on /* player ids or -1 */, team, mine, title /* call-out or '' */, hold, slow, pace, rumble, ... }
// names: shot thunder {kind, power, vx, vy, vz} | post | save {kind} | crunch | skinned (beat a man with a trick) | nutmeg | wallpass | streak {n} | near
//        goal {how: own golden hattrick late post volley screamer finesse thunder tap level plain, scorer, metres} | kickoff | last (30 s left) | golden | over {winner}
cam.moment(m); ground.moment(m); snd.moment(m); ui.moment(m); body.moment(m) // every body gets every moment. All optional
view.mood = { heat: [0..1, 0..1] /* per team, momentum */, tension: 0..1 /* a close last half minute, golden goal */, danger: 0..1 /* ball near a goal */, streak: { team, n } }  // state.mood in every update
ui.wipe(k)      // k 0..1: 0 nothing, .5 the whole picture covered, 1 gone again. index.js cuts to and from a replay at .5
snd.pace(p)     // how fast time runs now: 0 in a hold, about .3 in slow motion, 1 normally
opts.tape       // for the replay camera: { from, to, at, strike, goal /* frames of the tape, 60 a second of match */, seconds, read }
e.again         // true on an event that a replay plays a second time to ground.on and snd.on
```
With `prefers-reduced-motion`, shake, screen flashes, zoom punches and the wipe's movement are left out.

### One shot, one trick
The rules of tricks are in `sim/tricks.js`: a defender buys the feint as it starts, not when the foot is done, and you are carried past him. Computer players' own tricks come off 60% of the time at most. The last 8% of the power bar is a risk, not a certain miss.
- **When moments count:** "Hat-trick" is the third goal only. "At the death" needs a goal that levels it or puts you one up. "Big save" is a parry of a hard shot, and only that slows time. A thunderbolt starts at .82, inside the marked part of the bar. Nothing the ball does after a goal makes a moment.
- **After a goal:** yours is replayed, a tap-in more briefly; theirs goes straight to the kick-off, unless it is a golden goal. A win gets 3.6 s of party before the result.
- **Call-outs:** the band crosses the picture only when nobody is playing (kick-off, golden goal, full time). With the ball high in the picture (`at.ball`) the words play lower down. Kick off clears at the first kick.
- `ui.pace(p)` is the same as `snd.pace`. The wipe takes .8 s, and is hidden while paused.

### House rules
- No lights added or removed while the game runs, and lists that change need `DynamicDrawUsage`.
- Readable code: one job per file, named constants together at the top with units, comments only for why. No allocation in per-frame paths.
- Aim: 60 frames a second on a laptop, under 3 ms of script a frame for the whole match, under 60 extra draw calls, under 4 MB to download.
- Copy is short and plain, no em dashes.

## Playing another person

One against one, each with a whole side. On the first screen: Against, Computer or Another rider. It uses the shared London of the cycling (`world/`): whoever kicks off waits, everybody riding is told, and the next to kick off plays them. A friend's link brings them to you. The choice only shows when the game was built with a server.

**How it works.** The server plays the match with `sim/` and has the last word. Only buttons travel. `net/duel.js` keeps two copies: `sure`, which follows the server, and `guess`, which runs ahead so your man answers at once, and starts again from `sure` when it guessed the other wrong. What jumps is eased over a few frames.

Rules that must hold, or two computers drift apart:
- Nothing in `sim/` may use `Math.sin`, `cos`, `atan2`, `hypot`, `exp`, `pow` or `**`. Use `sim/exact.js`.
- Everything a match remembers lives in the world object, as plain data. No memory in modules or closures.
- `sim/` never asks which side is being looked at. `driven(w, p)` says whether somebody plays a man; `w.seats` holds what each person has. `state.controlled`, `charge` and `beatable` show the seat of `state.side`.

**What differs from a match against the computer.** Time never stops: no holds, no slow motion in play, and the menu does not pause. Both see every goal again; play goes on when both have, or after 9 seconds. Goals and whistles wait for the server's word. Two people get the same help from their own team, so nobody picks a difficulty. Wins against people are counted apart.

**When somebody goes.** After 1.5 s of silence the computer plays for them until they are back. After 45 s, or if they leave, the other plays it out against the computer.

Checks: `tools/football/online.test.mjs` (whole matches over good and poor lines), `tools/football/online.mjs` (two real browsers). Messages and settings: `world/README.md`.
