// The controls, drawn for whatever is in the player's hands.
const cap = k => `<kbd>${k}</kbd>`;
const ps = { cross: '<path d="M6 6l8 8M14 6l-8 8"/>', circle: '<circle cx="10" cy="10" r="4.6"/>', square: '<path d="M6 6h8v8H6z"/>', triangle: '<path d="M10 5.4l5 8.4H5z"/>' };
const face = (letter, shape) => pad => pad === 'ps' ? `<span class="fb-face"><svg viewBox="0 0 20 20" role="img" aria-label="${shape}">${ps[shape]}</svg></span>` : `<span class="fb-face">${letter}</span>`;
const bumper = (xbox, sony) => pad => `<kbd>${pad === 'ps' ? sony : xbox}</kbd>`;
// action, keys, pad
const ROWS = [
  ['Move', cap('W') + cap('A') + cap('S') + cap('D'), () => cap('Left stick')],
  ['Pass, or press', cap('J'), face('A', 'cross')],
  ['Shoot, or tackle', cap('Space'), face('B', 'circle')],
  ['Through ball', cap('I'), face('Y', 'triangle')],
  ['Lofted pass, or slide', cap('L'), face('X', 'square')],
  ['Trick', cap('K'), bumper('RB', 'R1')],
  ['Sprint', cap('Shift'), bumper('RT', 'R2')],
  ['Switch player', cap('Q'), bumper('LB', 'L1')],
  ['Pause', cap('Esc'), bumper('Menu', 'Options')],
];
const TOUCH = [['Run', 'Hold the left side and slide'], ['Shoot', 'Hold longer, hit it harder'], ['Trick', 'Tap it when the arrow lights up. Your run picks the side'], ['Without the ball', 'Press, Switch and Tackle take over'], ['Sprint', 'Hold, then roll your thumb onto Shoot']];

export function controlsHTML(kind, pad) {
  if (kind === 'touch') return `<dl class="fb-controls fb-says">${TOUCH.map(([a, b], i) => `<div style="--n:${i}"><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  return `<dl class="fb-controls">${ROWS.map(([a, k, p], i) => `<div style="--n:${i}"><dt>${a}</dt><dd>${kind === 'pad' ? p(pad) : k}</dd></div>`).join('')}</dl><p class="fb-small">Hold Shoot longer to hit it harder. Trick: press when the arrow over your head lights up. Steer the side you want to go, or straight at him for a nutmeg.</p>`;
}
