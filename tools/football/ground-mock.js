// A pretend match for looking at the ground: ten people and a ball that move believably, with no rules at all.
const HOME = [[-14, 0], [-7, -4], [-6, 5], [1, -5], [3, 4]];
export function mock(t, over = {}) {
  const leg = 1.15, n = Math.floor(t / leg), k = t / leg - n, players = [];
  for (let i = 0; i < 10; i++) { const team = i < 5 ? 0 : 1, s = team ? -1 : 1, [hx, hz] = HOME[i % 5], keeper = i % 5 === 0, w = keeper ? .3 : 1, a = t * .35 + i * 1.7, x = s * hx + w * (3.4 * Math.sin(a) + 3 * Math.sin(t * .22)), z = s * hz + w * 2.4 * Math.cos(a * 1.2), vx = w * 3.4 * .35 * Math.cos(a), vz = -w * 2.4 * .42 * Math.sin(a * 1.2); players.push({ id: i, team, keeper, number: i + 1, name: 'P' + i, x: Math.max(-14.4, Math.min(14.4, x)), z, vx, vz, yaw: Math.atan2(vz, vx), stamina: 1, act: null }); }
  const who = j => [1, 2, 4, 9, 6, 3, 8, 7][((j % 8) + 8) % 8], a = players[who(n)], b = players[who(n + 1)], e = k * k * (3 - 2 * k), ball = { x: a.x + (b.x - a.x) * e, z: a.z + (b.z - a.z) * e, y: .11 + (n % 3 === 2 ? 1.6 * Math.sin(Math.PI * k) : 0), wx: 0, wy: 0, wz: 0, owner: -1 }; const f = 6 * k * (1 - k) / leg; ball.vx = (b.x - a.x) * f; ball.vz = (b.z - a.z) * f; ball.vy = 0; ball.wx = ball.vz / .11; ball.wz = -ball.vx / .11;
  return { phase: 'play', phaseT: t, clock: 120, score: [2, 1], side: 0, controlled: [1, 2, 3, 4].sort((p, q) => Math.hypot(players[p].x - ball.x, players[p].z - ball.z) - Math.hypot(players[q].x - ball.x, players[q].z - ball.z))[0], charge: null, players, ball: { ...ball, ...over }, stats: [{}, {}], scorers: [{ team: 0, id: 4, clock: 100 }] };
}
