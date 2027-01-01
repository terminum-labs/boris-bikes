// Who is playing: two strips that slide in from either side while the teams line up, and out at the whistle.
import { make, move, stop, TEAM, HIT } from './dom.js';
const STAY = 2400; // ms at most
const row = d => [[0, `translateX(${d * -110}vw)`, 1, HIT], [.16, `translateX(${d * 12}px)`, 1], [.2, 'none', 1], [.94, `translateX(${d * 14}px)`, 1, 'ease-in'], [1, `translateX(${d * 110}vw)`, 1]];

export function createLineup(parent) {
  const el = make('div', 'fb-lineup', '<div></div><div></div>', parent), rows = [...el.children]; let on = false;
  return {
    show(s) {
      on = true; rows.forEach((r, t) => { r.innerHTML = `<b></b>${s.players.filter(p => p.team === t).map(p => `<span><em>${p.number}</em> ${p.name}</span>`).join('')}`; r.firstChild.textContent = s.names?.[t] ?? TEAM[t]; r.dataset.team = t; move(r, row(t ? -1 : 1), STAY, { delay: 160 + t * 90 }); });
    },
    hide() { if (!on) return; on = false; rows.forEach(r => stop(r)); },
    /** The whistle: off they go. */
    away() { if (!on) return; on = false; rows.forEach((r, t) => move(r, [[0, 'none', 1, 'cubic-bezier(.7, 0, 1, .5)'], [1, `translateX(${t ? -110 : 110}vw)`, 1]], 200)); },
  };
}
