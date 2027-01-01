// A standard gamepad. Browsers only say what is down at this moment, so while one is connected it is looked at between frames too.
const ACTION = { 0: 'pass', 1: 'shoot', 2: 'loft', 3: 'through', 4: 'switch' };                    // A, X, Y, left bumper. The right trigger is read below
const RB = 5, RT = 7;
const MENU = { 0: 'ok', 1: 'back', 9: 'pause', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
const FIRST_ARROW = 12;                 // the d-pad starts here; only it repeats
const COUNT = 17;                       // buttons on a standard pad
const DEAD = .16, FULL = .94;           // stick travel that counts as nothing, and as all the way
const CURVE = 1.35;                     // above 1 = finer control near the middle
const TRIGGER_ON = .3, TRIGGER_OFF = .2;
const FLICK = .7, FLICK_REST = .35;     // right stick, a trick to that side: a flick past the first, and back inside the second before the next
const NUDGE = .55, NUDGE_REST = .35;    // left stick in menus
const AWAKE = .4;                       // stick travel that says somebody has picked the pad up
const REPEAT_FIRST = 380, REPEAT = 120; // ms between menu steps while held
const LOOK = 6;                         // ms between looks
const PLAYSTATION = /054c|playstation|dualshock|dualsense/i;

export function createPad({ set, trick, command, used, style, lost }) {
  const down = new Uint8Array(COUNT);
  let index = -1, timer = 0, sprint = false, armed = true, nudge = '', nudgeAt = 0, dpad = '', dpadAt = 0, resting = false;
  const me = { x: 0, y: 0, poll, release, rumble, dispose };

  const isDown = b => !!b && (b.pressed || b.value > .5);
  function awake(p) { for (let i = 0; i < p.buttons.length; i++) if (isDown(p.buttons[i])) return true; return Math.hypot(p.axes[0] || 0, p.axes[1] || 0) > AWAKE || Math.hypot(p.axes[2] || 0, p.axes[3] || 0) > AWAKE; }
  /** The pad in use, asked for afresh every time. Another takes over as soon as it is touched. */
  function find() {
    const all = navigator.getGamepads?.() || []; let now = null;
    for (const p of all) if (p?.connected && p.index === index) now = p;
    if (now && awake(now)) return now;
    for (const p of all) if (p?.connected && p !== now && (!now || awake(p))) { drop(); resting = false; index = p.index; style(PLAYSTATION.test(p.id) ? 'ps' : 'xbox'); return p; }
    return now;
  }
  function press(i, on) {
    down[i] = on;
    if (MENU[i]) { if (on) { command(MENU[i]); if (i >= FIRST_ARROW) { dpad = MENU[i]; dpadAt = performance.now() + REPEAT_FIRST; } } else if (MENU[i] === dpad) dpad = ''; }
    if (ACTION[i]) set(ACTION[i], !!on);
    if (i === RB && on) trick();
  }
  function poll() {
    if (!timer) return; const p = find(); if (!p) { me.x = me.y = 0; return; }
    if (resting) { if (awake(p)) return; resting = false; }
    const now = performance.now(); let any = false;
    for (let i = 0; i < COUNT; i++) { const on = isDown(p.buttons[i]) ? 1 : 0; if (on !== down[i]) { press(i, on); any ||= !!on; } }
    const pull = p.buttons[RT]?.value || 0, go = pull > (sprint ? TRIGGER_OFF : TRIGGER_ON); if (go !== sprint) { set('sprint', sprint = go); any ||= go; }
    const ax = p.axes[0] || 0, ay = -(p.axes[1] || 0), l = Math.hypot(ax, ay), k = l < DEAD ? 0 : Math.min(1, (l - DEAD) / (FULL - DEAD)) ** CURVE / l; me.x = ax * k; me.y = ay * k;
    const rx = p.axes[2] || 0, ry = -(p.axes[3] || 0), r = Math.hypot(rx, ry); if (armed && r > FLICK) { armed = false; trick(rx, ry); } else if (r < FLICK_REST) armed = true;
    if (any || l > AWAKE || r > AWAKE) used();
    steer(ax, ay, l, now); if (dpad && now > dpadAt) { command(dpad); dpadAt = now + REPEAT; }
  }
  /** The left stick as menu arrows. */
  function steer(ax, ay, l, now) {
    if (l < NUDGE_REST) nudge = ''; if (l < NUDGE) return;
    const d = Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? 'right' : 'left') : ay > 0 ? 'up' : 'down';
    if (d !== nudge) { nudge = d; nudgeAt = now + REPEAT_FIRST; command(d); } else if (now > nudgeAt) { nudgeAt = now + REPEAT; command(d); }
  }
  function drop() { for (let i = 0; i < COUNT; i++) if (down[i]) press(i, 0); if (sprint) set('sprint', sprint = false); me.x = me.y = 0; nudge = dpad = ''; }
  /** Let go of everything, and stay quiet until the hands do too. */
  function release() { drop(); resting = true; }
  function rumble(strength, ms) {
    for (const p of navigator.getGamepads?.() || []) if (p?.index === index) p.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strength), weakMagnitude: Math.min(1, strength * .7) })?.catch?.(() => {});
  }
  function connected() { if (!timer) timer = setInterval(poll, LOOK); }
  function disconnected(e) {
    if (e.gamepad?.index === index) { drop(); index = -1; lost(); }
    for (const p of navigator.getGamepads?.() || []) if (p?.connected) return;
    clearInterval(timer); timer = 0;
  }
  function dispose() { clearInterval(timer); timer = 0; removeEventListener('gamepadconnected', connected); removeEventListener('gamepaddisconnected', disconnected); }
  addEventListener('gamepadconnected', connected); addEventListener('gamepaddisconnected', disconnected);
  for (const p of navigator.getGamepads?.() || []) if (p?.connected) connected();
  return me;
}
