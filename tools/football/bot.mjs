// A scripted person: only sees m.state and only presses buttons, with a slow finger.
const DECIDE = 12; // steps between decisions, 0.2 s

export function makeBot(side) {
  const atk = side === 0 ? 1 : -1, inp = { x: 0, z: 0 };
  let n = 0, hold = 0, button = '';
  return (s) => {
    n++;
    const me = s.players[s.controlled], b = s.ball, mine = b.owner === me.id;
    if (hold > 0) { hold--; if (!hold) { inp[button] = false; button = ''; } return inp; }
    inp.trick = null;
    if (n % DECIDE) return inp;
    const foes = s.players.filter((p) => p.team !== side && !p.keeper).map((p) => ({ p, d: Math.hypot(p.x - me.x, p.z - me.z) })).sort((a, c) => a.d - c.d);
    const to = (x, z, fast) => { const d = Math.hypot(x - me.x, z - me.z) || 1; inp.x = (x - me.x) / d; inp.z = (z - me.z) / d; inp.sprint = fast && me.stamina > 0.3; };
    const press = (name, steps) => { button = name; hold = steps; inp[name] = true; };
    if (mine) {
      const goal = Math.hypot(atk * 15 - me.x, me.z), room = (x, z) => Math.min(...foes.map((o) => Math.hypot(o.p.x - x, o.p.z - z)));
      // Run where there is space, on the whole forwards.
      let best = -9;
      for (let a = -2; a <= 2; a++) {
        const w = Math.atan2(-me.z, atk * 15 - me.x) + a * 0.6, x = me.x + Math.cos(w) * 2.5, z = me.z + Math.sin(w) * 2.5;
        const v = Math.min(3, room(x, z)) - Math.abs(a) * 0.35 - (Math.abs(z) > 9 || Math.abs(x) > 14 ? 3 : 0);
        if (v > best) { best = v; to(x, z, foes[0].d > 3); }
      }
      const shut = foes.some(({ p: o, d }) => d < 2.5 && ((o.x - me.x) * (atk * 15 - me.x) - (o.z - me.z) * me.z) / (d * goal) > 0.92);
      if (goal < 9.5 && Math.abs(me.z) < 6 && (!shut || goal < 4)) { const z = s.players[(1 - side) * 5].z > 0 ? -1.3 : 1.3; to(atk * 15, z); press('shoot', n % 60 === 0 ? 8 : 18 + ((n / 12) % 3) * 6); return inp; }
      if (foes[0].d < 2.3) {
        if (n % 84 === 0) { inp.trick = { x: 0, z: 0 }; return inp; }
        const lane = (p) => Math.min(...foes.map(({ p: o }) => { const dx = p.x - me.x, dz = p.z - me.z, t = Math.max(0, Math.min(1, ((o.x - me.x) * dx + (o.z - me.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(o.x - me.x - dx * t, o.z - me.z - dz * t); }));
        const mates = s.players.filter((p) => p.team === side && !p.keeper && p !== me).map((p) => ({ p, d: Math.hypot(p.x - me.x, p.z - me.z), v: lane(p) / (0.5 + 0.1 * Math.hypot(p.x - me.x, p.z - me.z)) + (p.x - me.x) * atk * 0.05 })).sort((a, c) => c.v - a.v);
        if (mates[0].v > 1) { to(mates[0].p.x, mates[0].p.z); press(n % 60 === 0 ? 'through' : 'pass', 4); }
        else if (n % 60 === 0) { to(mates[0].p.x, mates[0].p.z); press('loft', 4); }
      }
      return inp;
    }
    const d = Math.hypot(b.x - me.x, b.z - me.z), theirs = b.owner >= 0 && s.players[b.owner].team !== side;
    if (theirs || b.owner < 0) {
      // Stay goal-side, and go in when the ball is loose from his foot or now and then.
      const back = theirs ? 1.1 : 0, g = Math.hypot(-atk * 15 - b.x, b.z) || 1;
      to(b.x + b.vx * 0.2 + ((-atk * 15 - b.x) / g) * back, b.z + b.vz * 0.2 - (b.z / g) * back, d > 3);
      if (theirs && d < 1.35 && n % 36 === 0) press('shoot', 3);
      else if (theirs && d > 7) press('switch', 3);
    } else to(b.x + atk * 5, me.z);
    return inp;
  };
}
