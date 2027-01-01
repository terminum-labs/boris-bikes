// A made-up match for looking at the screens and testing the controls without the real one. window.T is the handle the checks use.
import { createInput } from '/src/polystation/football/input.js';
import { createUI } from '/src/polystation/football/ui/index.js';
import { createSound } from '/src/polystation/football/sound.js';
const NAMES = [['Kofi', 'Marlon', 'Dee', 'Yusuf', 'Sal'], ['Ivo', 'Tariq', 'Fernandez', 'Beck', 'Olu']], NUM = [1, 4, 7, 10, 9];
const SPOT = [[-14, 0], [-7, -4], [-5, 5], [1, -2], [6, 3]];
const player = (id, team) => ({ id, team, keeper: id % 5 === 0, name: NAMES[team][id % 5], number: NUM[id % 5], x: SPOT[id % 5][0] * (team ? -1 : 1) + team, z: SPOT[id % 5][1] + team * 1.6, vx: 0, vz: 0, yaw: team ? Math.PI : 0, stamina: .72, act: null });
const stat = o => ({ shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, possession: 0, nutmegs: 0, saves: 0, ...o });
const state = { phase: 'play', phaseT: 0, clock: 102, score: [2, 1], side: 0, controlled: 3, charge: null, ball: { x: 1.5, y: .1, z: -1.7, vx: 0, vy: 0, vz: 0, owner: 3 }, players: Array.from({ length: 10 }, (_, i) => player(i, i < 5 ? 0 : 1)),
  stats: [stat({ shots: 9, onTarget: 6, passes: 41, possession: .58 }), stat({ shots: 5, onTarget: 3, passes: 28, possession: .42 })], scorers: [{ team: 0, id: 3, clock: 151 }, { team: 1, id: 7, clock: 120 }, { team: 0, id: 4, clock: 64 }],
  mood: { heat: [0, 0], tension: 0, danger: 0, streak: { team: -1, n: 0 } } };
const root = document.getElementById('ui'), log = [], saved = { played: 7, wins: 4, best: [5, 1] };
const call = n => o => log.push([n, o]);
const inp = createInput(root), snd = createSound(() => null), ui = createUI(root, { onStart: call('start'), onAgain: call('again'), onLeave: call('leave'), onResume: call('resume'), onTick: call('tick'), saved });
const c = document.getElementById('view'), g = c.getContext('2d');
const at = (x, z) => { const d = 1.35 - z * .035, s = Math.max(innerWidth, 640) / 30 / d; return { x: innerWidth / 2 + (x - 1) * s, y: innerHeight * .5 + (z * 17 + 40) / d * innerHeight / 800, s }; };
function paint() {
  c.width = innerWidth; c.height = innerHeight; g.fillStyle = '#8d97a3'; g.fillRect(0, 0, c.width, c.height); const P = [[-15, -10], [15, -10], [15, 10], [-15, 10]].map(p => at(...p)); g.fillStyle = '#4c7f63'; g.beginPath(); P.forEach(p => g.lineTo(p.x, p.y)); g.fill(); g.strokeStyle = '#e8ece8'; g.lineWidth = 3; g.closePath(); g.stroke();
  for (const p of state.players) { const q = at(p.x, p.z); g.fillStyle = p.team ? '#17151f' : '#efecf4'; g.fillRect(q.x - q.s * .25, q.y - q.s * 1.8, q.s * .5, q.s * 1.8); }
}
paint(); addEventListener('resize', paint);
const extra = { power: { x: 0, y: 0 }, marker: { x: 0, y: 0 }, camYaw: -Math.PI / 2 }, T = window.T = { state, ui, inp, snd, log, saved, extra, reads: [], auto: true, point: true, paint, frame() { const me = at(state.players[state.controlled].x, state.players[state.controlled].z); extra.power.x = me.x; extra.power.y = me.y; extra.marker.x = me.x; extra.marker.y = me.y - me.s * 1.9; ui.update(state, inp.kind, T.point ? extra : undefined); } };
/** A moment as juice.js makes it. */
T.moment = (name, o = {}) => ui.moment({ name, size: 1, x: 0, y: 0, z: 0, id: 3, on: -1, team: 0, mine: (o.team ?? 0) === state.side, title: '', hold: 0, slow: 0, pace: 1, rumble: null, ...o });
/** Holds everything that moves at so many ms after now, for a strip of pictures. */
T.hold = ms => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = ms; } };
let screen = 'setup'; T.show = n => { screen = n; ui.show(n); }; T.show('setup');
const copy = i => ({ ...i, x: +i.x.toFixed(3), z: +i.z.toFixed(3) });
T.read = () => copy(inp.read(state, extra.camYaw));
(function loop() { requestAnimationFrame(loop); if (!T.auto) return; const m = inp.menu(); if (m) { T.log.push(['menu', m]); ui.menu(m); } if (screen === 'play') { const r = T.read(); const l = T.reads.at(-1); if (JSON.stringify(r) !== JSON.stringify(l)) T.reads.push(r); } T.frame(); })();
document.fonts.ready.then(() => { T.ready = true; });
