// Five-a-side in the cage at Blackfriars. Ride up, press E, play. The pitch stands in the street scene itself, so the city, the weather and the hour stay as they are.
// This file only joins the parts: the match (sim/) decides, the rest shows it. See docs/FOOTBALL.md.
import * as THREE from 'three';
import { U } from '../../data.js';
import { SITE, clearSite } from './ground/site.js';
import { Tape, viewOf } from './tape.js';
import { createJuice } from './juice.js';
import { Rider } from './net/rider.js';

const STEP = 1 / 60;           // s, one step of the match
const MOST_STEPS = 4;          // a frame: after a hiccup the match slows down rather than jumping
const REACH = 7;               // m from the gate at which E works
const PARKED = 6;              // m/s, slower than this counts as stopping
const WAKE = 220;              // m, the pitch is fetched from here
const FADE = .28;              // s, to black and back
const MINUTES = 180;           // s of play

const BACK_UP = .4;            // share of a slow stretch in which it runs back up to speed
const REPLAY = { seconds: 6, before: 2.8, tap: 1.4, after: .55, wait: 2.1, theirs: 1.7 };      // s of tape, s shown before the goal, before a tap-in, and after, s of joy first, yours and theirs
const PACE = { run: .85, slow: .24, ease: .16, strike: [.1, .16], line: [.12, .2] }; // of a replay: between the moments, at them, s to change, and s before and after the strike and the line that are slow
const WIPE = .8;              // s of the picture change to and from a replay. The cut is in the middle, when nothing shows
const JOY_LEAST = 1;           // s of celebration before it can be skipped
const RETRY = 20;              // s before a pitch that could not be fetched is tried again while riding past
const OVER_WAIT = { won: 3.6, lost: 2.2 }; // s between the last whistle and the result

const HEAD = 1.98;             // m, just over a player's head
const SPOT = new THREE.Vector3();

const STORE = 'polystation-football';
const TOLD = ['phase', 'phaseT', 'clock', 'score', 'side', 'controlled', 'charge', 'beatable', 'stats', 'scorers']; // of the match, handed on as it is
const NOTHING = { x: 0, z: 0, pass: false, through: false, loft: false, shoot: false, sprint: false, switch: false, trick: null };

const wait = s => new Promise(r => setTimeout(r, s * 1000));

export class Football {
  /** g = { scene, camera, renderer, finish, bike, ui, sound, sky, root, streets, props, together } */
  constructor(g) {
    this.g = g; this.door = SITE.gate; this.inside = false; this.busy = false; this.opts = { mode: 'play', tape: null }; this.juice = createJuice(); this.heard = []; this.saved = load(); this.rider = new Rider(this, g.together); this.duel = null;
    this.dark = Object.assign(document.createElement('div'), { className: 'pubdark' }); g.root.append(this.dark);
    for (const [ax, az, bx, bz] of SITE.walls) g.streets.wall(ax, az, bx, bz);
    clearSite(g.streets, g.props.green);
  }

  /** What E does at the gate. */
  get invite() { return this.rider.invite; }

  far(x, z) { return Math.hypot(x - this.door.x - this.door.nx * 2, z - this.door.z - this.door.nz * 2); }

  /** Called a few times a second while riding: fetches the pitch ahead of time, and says whether the gate is in reach. */
  near(x, z, v) {
    const d = this.far(x, z); if (d < WAKE && performance.now() > (this.retryAt ?? 0)) this.ready();
    return d < REACH && Math.abs(v) < PARKED && !this.busy;
  }

  ready() {
    return this.loading ??= this.load().catch(e => { console.error('football', e); this.loading = null; this.retryAt = performance.now() + RETRY * 1000; return null; });
  }

  async load() {
    const [{ createMatch }, { loadSquad }, { buildGround, createCam }, { createInput }, { createUI, styles }, { createSound, warm }, { Duel }] = await Promise.all([
      import('./sim/index.js'), import('./body/index.js'), import('./ground/index.js'), import('./input.js'), import('./ui/index.js'), import('./sound.js'), import('./net/duel.js')]);
    const { renderer, scene, camera } = this.g; this.make = { Duel, createMatch, createInput, createUI, createSound };
    const [ground, squad] = await Promise.all([buildGround({ renderer }), loadSquad({ url: './data/football/', renderer }), styles(), warm()]);
    this.ground = ground; this.squad = squad; this.cam = createCam({ aspect: camera.aspect });
    this.match = this.fresh(0, 'normal'); this.view = viewOf(this.match.state); this.tape = new Tape(Math.round(REPLAY.seconds / STEP), this.view.players.length); this.tape.write(this.match.state);
    this.bodies = this.view.players.map(p => squad.make({ team: p.team, keeper: p.keeper, number: p.number, name: p.name, look: p.id }));
    this.team = new THREE.Group(); for (const b of this.bodies) { this.team.add(b.root); b.root.traverse(o => { if (o.material) ground.floodlit(o.material); }); }
    this.place = new THREE.Group(); this.place.name = 'football'; this.place.position.set(SITE.x, SITE.y, SITE.z); this.place.rotation.y = SITE.yaw; this.place.add(ground.root, this.team);
    await this.prepare(); this.team.visible = ground.ball.visible = false; scene.add(this.place);
    return this;
  }

  /** Every shader is made now, so nothing stalls once the ball is rolling. */
  async prepare() {
    const { renderer, finish, camera, scene } = this.g, hidden = [], target = renderer.getRenderTarget();
    this.place.updateMatrixWorld(true); this.place.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    renderer.setRenderTarget(finish.rt); const made = renderer.compileAsync(this.place, camera, scene); renderer.setRenderTarget(target);
    await made; for (const o of hidden) o.visible = false;
  }

  fresh(side, level) { return this.make.createMatch({ side, level, seed: (Math.random() * 2 ** 31) | 0, seconds: MINUTES }); }

  // ---- in and out

  async enter() {
    if (this.busy || this.inside) return;
    this.busy = true; const { ui, sound, bike, root } = this.g; ui.hint(''); bike.v = 0; this.dark.classList.add('on');
    const [ok] = await Promise.all([this.ready(), wait(FADE)]);
    if (!ok) { this.busy = false; this.dark.classList.remove('on'); ui.toast('The gate is locked', 'The pitch could not load. Try again.', '', 3000); return; }
    this.inp = this.make.createInput(root); this.snd = this.make.createSound(() => sound.m);
    this.ui = this.make.createUI(root, { onStart: o => this.start(o), onAgain: () => this.again(), onLeave: () => this.leave(), onResume: () => this.resume(), onTick: k => this.snd.tick(k), onLink: () => this.rider.copy(), online: this.rider.there, saved: this.saved });
    root.classList.add('infootball'); ui.riding(false); ui.toastEl.classList.add('off'); bike.rider(false); this.away = this.pauseIfAway.bind(this); addEventListener('blur', this.away); document.addEventListener('visibilitychange', this.away);
    this.inside = true; this.ground.watchers(1); this.team.visible = this.ground.ball.visible = true; this.setup(); this.g.finish.fresh = true;
    await wait(.05); this.dark.classList.remove('on'); this.busy = false;
  }

  async leave() {
    if (this.busy || !this.inside) return;
    this.busy = true; if (this.begun && !this.counted) { if (this.settled()) this.finish(); else if (!this.rider.gone) this.count(false); }
    this.rider.stop();
    const { ui, bike, root, finish } = this.g; this.dark.classList.add('on'); this.snd.quiet(); await wait(FADE);
    this.inside = false; removeEventListener('blur', this.away); document.removeEventListener('visibilitychange', this.away);
    this.inp.dispose(); this.ui.dispose(); this.inp = this.ui = this.snd = this.duel = null; this.team.visible = this.ground.ball.visible = false; this.ground.watchers(0);
    root.classList.remove('infootball'); bike.rider(true); ui.riding(true); finish.fresh = true;
    await wait(.05); this.dark.classList.remove('on'); this.busy = false;
  }

  /** Choosing a side: the players stand ready and the camera wanders round them. */
  setup() { this.rider.stop(); this.duel = null; this.deal(this.saved.side ?? 0, this.saved.level ?? 'normal'); this.begun = false; this.go('setup'); this.rider.show(); }

  start({ side, level, rider }) { this.saved.rider = !!rider; if (rider) { this.saved.side = side; store(this.saved); return this.rider.search(side); } this.saved.side = side; this.saved.level = level; store(this.saved); this.deal(side, level); this.begun = true; this.go('play'); }

  /** Another go: against the same person if they want to, or from the start. */
  again() { if (this.duel && !this.rider.gone) this.rider.again(); else this.setup(); }

  /** Somebody to play has been found. */
  meet({ side, seed, seconds, names }) {
    this.duel = new this.make.Duel({ side, seed, seconds, send: b => this.rider.send(b), ask: () => this.rider.say({ do: 'whole' }) }); this.deal(side, '', this.duel); this.view.names = names; this.ui.against(names); this.watched = false; this.begun = true; this.go('play');
  }

  deal(side, level, match = this.fresh(side, level)) {
    this.match = match; if (match !== this.duel) this.ui?.against(null); this.view.names = null; this.tape.clear(); this.tape.write(this.match.state);
    this.juice.reset(); this.heard.length = 0; this.view.mood = this.juice.mood; this.owed = this.still = this.slow = this.joy = this.done = 0; this.pace = this.slowTo = this.slowFor = 1; this.wiping = null; this.ui?.wipe(0); this.goalAt = -1; this.worth = { mine: true, tap: false }; for (const b of this.bodies ?? []) b.done = 0; this.since = 0; this.counted = false; this.look();
  }

  /** screen: 'setup' | 'play' | 'replay' | 'pause' | 'over' */
  go(screen) { this.screen = screen; this.ui.show(screen); }

  pause() { if (this.screen === 'play' || this.screen === 'replay') { this.before = this.screen; this.snd.quiet(); this.go('pause'); } }
  resume() { if (this.screen === 'pause') this.go(this.duel ? 'play' : this.before); }
  pauseIfAway(e) { if (this.duel) return; /* a match with somebody else goes on */ if (e.type === 'blur' || document.hidden) this.pause(); }

  // ---- one frame

  sim(dt) {
    if (!this.inside) return;
    this.real = dt; this.passed = 0; this.menus(); if (!this.inside || !this.ui) return; if (this.screen !== 'pause' || this.duel) this.wipe(dt); this.rider.watch();
    if (this.duel && this.screen !== 'setup' && this.screen !== 'over') this.share(dt); else if (this.screen === 'play') this.play(dt); else if (this.screen === 'replay') this.replay(dt); else if (this.screen !== 'pause') this.passed = dt;
  }

  menus() {
    const m = this.inp.menu(); if (!m) return;
    if (m === 'pause') { if (this.screen === 'pause') this.resume(); else if (this.screen === 'play' || this.screen === 'replay') this.pause(); else this.ui.menu(m); }
    else if (this.wiping) return;
    else if (this.screen === 'replay' && m === 'ok') this.cut(() => this.endReplay());
    else if (this.goalAt >= 0 && m === 'ok') { if (this.joy > JOY_LEAST) this.cut(() => this.afterGoal()); }
    else if (this.screen !== 'play') this.ui.menu(m);
  }

  play(dt) {
    const pace = this.pace = this.speed(dt); this.owed += dt * pace;
    let steps = Math.min(MOST_STEPS, Math.floor(this.owed / STEP)); if (this.owed > MOST_STEPS * STEP) this.owed = steps * STEP;
    if (steps > 0) { // buttons are only read when a step will use them, so a quick tap is never lost
      const s = this.match.state, input = s.phase === 'over' ? NOTHING : this.inp.read(s, this.cam.yaw ?? 0);
      for (; steps > 0; steps--) { this.match.step(input); this.owed -= STEP; this.tape.write(this.match.state); if (this.match.state.phase === 'kickoff') this.since = this.tape.head; this.hear(this.match.drain(), STEP); if (input !== NOTHING) input.trick = null; if (this.still > 0) { this.owed = 0; break; } }
    }
    this.passed = dt * pace; this.look(); this.after(dt);
  }

  /** The same against another person. Time is theirs as well, so it never stops or slows: not for a hit, a menu or a replay. */
  share(dt) {
    const d = this.duel, seen = this.screen === 'replay'; this.pace = 1; this.passed = dt;
    const input = () => { const i = this.screen === 'play' && d.facts.phase !== 'over' ? this.inp.read(d.state, this.cam.yaw ?? 0) : { ...NOTHING }; i.skip = this.watched; return i; };
    d.play(dt, input, (events, late) => {
      if (seen) return; // the tape is being watched
      if (!late) this.tape.write(d.state, d.nudge); if (d.state.phase === 'kickoff') this.since = this.tape.head; this.hear(events, late ? 0 : STEP);
    });
    const { phase } = d.facts; if (phase !== 'goal') this.watched = false;
    if (seen) { if (phase !== 'goal' && !this.wiping) this.cut(() => this.endReplay()); this.replay(dt); } else { this.look(); this.after(dt); }
  }

  /** How fast time runs: not at all in a hold, then slowly, then back up to full speed without a jolt. */
  speed(dt) {
    if (this.still > 0) { this.still -= dt; return 0; }
    if (this.slow <= 0) return 1;
    this.slow -= dt; const k = Math.min(1, Math.max(0, 1 - this.slow / (this.slowFor * BACK_UP))); return this.slowTo + (1 - this.slowTo) * k * k * (3 - 2 * k);
  }

  /** Changes the picture behind a wipe: `then` runs in the middle, when nothing of the match can be seen. */
  cut(then) { if (!this.wiping) this.wiping = { t: 0, then }; }
  wipe(dt) {
    const w = this.wiping; if (!w) return;
    w.t += dt / WIPE; if (w.then && w.t >= .5) { const then = w.then; w.then = null; w.t = .5; then(); }
    if (this.wiping === w && w.t >= 1) this.wiping = null; const k = this.wiping ? w.t : 0; this.ui.wipe(k); this.snd.wipe(k);
  }

  /** What follows a goal or the last whistle. */
  after(dt) {
    const { phase } = this.facts, over = phase === 'over';
    if (this.goalAt >= 0) { this.joy += dt; if (this.joy > (this.worth.mine ? REPLAY.wait : REPLAY.theirs) || (!over && phase !== 'goal')) this.cut(() => this.afterGoal()); return; }
    if (over && (this.done += dt) > (this.won() ? OVER_WAIT.won : OVER_WAIT.lost)) { this.finish(); this.go('over'); }
  }

  /** The match as far as it is certain. */
  get facts() { return this.match.facts ?? this.match.state; }

  /** Copies the present moment, smoothed between two steps, into what is drawn. */
  look() {
    const s = this.facts, v = this.view; this.tape.read(this.tape.head - 1 + (this.duel ? this.duel.part : Math.min(1, (this.owed || 0) / STEP)), v);
    for (const k of TOLD) v[k] = s[k];
    for (let i = 0; i < v.players.length; i++) { v.players[i].name = s.players[i].name; v.players[i].number = s.players[i].number; }
  }

  // ---- replay

  /** Your goals are shown again, a tap-in more briefly. Theirs are not, unless one ends the match. */
  afterGoal() { if (this.duel ? this.facts.phase === 'goal' : this.worth.mine || this.match.state.golden) this.startReplay(); else { this.goalAt = -1; this.joy = 0; this.endReplay(); } }

  startReplay() {
    const goal = this.goalAt, strike = this.heard.findLast(h => h.e.type === 'kick' && h.at <= goal)?.at ?? goal;
    this.from = Math.max(this.tape.oldest, this.since, Math.min(goal - (this.worth.tap ? REPLAY.tap : REPLAY.before) / STEP, strike - .6 / STEP)); this.to = Math.min(this.tape.head, goal + REPLAY.after / STEP);
    this.goalAt = -1; this.joy = 0; this.at = this.from; this.go('replay');
    const tape = this.opts.tape = { from: this.from, to: this.to, at: this.at, strike, goal, seconds: 0, read: (at, view) => this.tape.read(at, view) };
    for (let at = this.from; at < this.to; at++) tape.seconds += STEP / this.paceAt(at);
    this.tape.read(this.at, this.view); this.view.charge = null; this.g.finish.fresh = true; // this very frame already shows the replay
  }

  /** The pace of a replay at a frame of the tape: brisk, but slow at the strike and at the line. */
  paceAt(at) {
    const { strike, goal } = this.opts.tape, off = (m, [a, b]) => { const s = (at - m) * STEP; return s < -a ? -a - s : s > b ? s - b : 0; };
    const k = Math.min(1, Math.min(off(strike, PACE.strike), off(goal, PACE.line)) / PACE.ease); return PACE.slow + (PACE.run - PACE.slow) * k * k * (3 - 2 * k);
  }

  replay(dt) {
    const was = this.at; this.pace = this.paceAt(this.at); this.at = Math.min(this.to, this.at + dt / STEP * this.pace); this.passed = dt * this.pace; this.opts.tape.at = this.at; this.tape.read(this.at, this.view); this.view.charge = null;
    for (const h of this.heard) if (h.at > was && h.at <= this.at) { h.e.again = true; this.ground.on(h.e); this.snd.on(h.e); } // dust, nets and sounds happen again
    if (this.at >= this.to) this.cut(() => this.endReplay());
  }

  /** Straight to the next kick-off, or to the end after a golden goal: nobody waits out the rest of the celebration. */
  endReplay() {
    if (this.duel) { this.watched = true; this.tape.clear(); this.heard.length = this.since = 0; this.tape.write(this.duel.state); }
    this.match.skip(); this.tape.write(this.match.state); this.tape.write(this.match.state); this.since = this.tape.head; this.owed = this.still = this.slow = 0; this.pace = 1;
    this.go('play'); this.hear(this.match.drain()); this.look(); this.g.finish.fresh = true; }

  // ---- things that happen

  hear(events, dt = 0) {
    for (const e of events) {
      const at = Math.max(0, this.tape.head - (e.ago || 0)); // a goal over the line is only certain a moment after it went in
      this.ground.on(e); this.cam.on(e); this.snd.on(e); this.ui.on(e); this.heard.push({ at, e });
      if (e.type === 'goal') { this.goalAt = at; this.joy = 0; }
    }
    while (this.heard.length && this.heard[0].at < this.tape.oldest) this.heard.shift();
    for (const m of this.juice.step(dt, events, this.match.state)) this.moment(m);
  }

  /** Everything that shows how much a moment matters gets it at once. See juice.js. */
  moment(m) {
    if (m.name === 'goal') this.worth = { mine: m.mine, tap: m.how === 'tap' };
    if (this.duel) m.hold = m.slow = 0; // nobody may stop the other's clock
    if (m.hold) this.still = Math.max(this.still, m.hold);
    if (m.slow) { this.slow = this.slowFor = m.slow; this.slowTo = m.pace; }
    if (m.rumble && (m.mine || m.team < 0 || m.name === 'goal' || this.match.state.players[m.on]?.team === this.match.state.side)) this.inp.rumble(...m.rumble);
    for (const part of [this.cam, this.ground, this.snd, this.ui, ...this.bodies]) part.moment?.(m);
  }

  // ---- what is remembered

  /** The result can no longer change: the last whistle has gone, or a golden goal is in. */
  settled() { const s = this.facts; return s.phase === 'over' || (s.phase === 'goal' && s.golden); }

  /** A moment when a change of graphics quality does not disturb play. */
  get calm() { return this.inside && !this.busy && (this.screen === 'setup' || this.screen === 'replay' || this.screen === 'over'); }

  won() { const s = this.facts; return s.score[s.side] > s.score[1 - s.side]; }

  finish() { if (!this.counted) { const s = this.facts, [a, b] = s.side ? [s.score[1], s.score[0]] : s.score; this.count(a > b, a, b); } }

  count(won, mine = 0, theirs = 0) {
    this.counted = true; const S = this.duel ? this.saved.online : this.saved; S.played++; if (won) { S.wins++; if (!S.best || mine - theirs > S.best[0] - S.best[1]) S.best = [mine, theirs]; } store(this.saved);
  }

  // ---- picture

  draw() {
    if (!this.inside) return;
    const { camera } = this.g, dt = this.real || 0, t = this.passed || 0, v = this.view, mode = this.screen === 'replay' ? 'replay' : this.screen === 'setup' ? 'intro' : this.screen === 'over' || v.phase === 'over' ? 'over' : v.phase === 'goal' ? 'goal' : 'play';
    for (let i = 0; i < this.bodies.length; i++) this.bodies[i].update(t, v.players[i], v.ball, v);
    if (this.screen !== 'pause' || this.duel) { this.opts.mode = mode; this.cam.aspect = camera.aspect; this.cam.update(dt, v, this.opts); if (this.cam.cut) this.g.finish.fresh = true; const pace = this.screen === 'play' || this.screen === 'replay' ? this.pace : 1; this.snd.pace(pace); this.ui.pace(pace); this.snd.update(dt, v); }
    this.light(t, this.cam.pos, mode === 'replay');
    this.cam.apply(camera, this.place); this.ui.update(v, this.inp.kind, this.pointers(camera));
  }

  /** Where the power bar and the arrow go on screen: under the feet and over the head of your player, and where the ball is. */
  pointers(camera) {
    const p = this.screen === 'play' && this.view.players[this.view.controlled]; this.marks ??= { power: { x: 0, y: 0 }, marker: { x: 0, y: 0 }, ball: { x: 0, y: 0 }, camYaw: this.cam.yaw, none: { camYaw: this.cam.yaw } };
    if (!p) return this.marks.none;
    camera.updateMatrixWorld(); this.onScreen(camera, p.x, 0, p.z, this.marks.power); this.onScreen(camera, p.x, HEAD, p.z, this.marks.marker); const b = this.view.ball; this.onScreen(camera, b.x, b.y, b.z, this.marks.ball); return this.marks;
  }
  onScreen(camera, x, y, z, out) { const q = SPOT.set(x, y, z).applyMatrix4(this.place.matrixWorld).project(camera); out.x = (q.x + 1) / 2 * innerWidth; out.y = (1 - q.y) / 2 * innerHeight; }

  /** Riding past: the floodlights still follow the hour. */
  idle(dt) { if (this.ground && !this.inside) this.light(dt, null, false); }
  light(dt, eye, replay) { this.ground.update(dt, { night: U.uNight.value, ball: this.view.ball, state: this.view, eye, replay }); }
}

const LEVELS = ['easy', 'normal', 'hard'], whole = n => Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
/** Only what makes sense is kept, so a damaged record cannot stop the game. */
function load() {
  let s = null; try { s = JSON.parse(localStorage.getItem(STORE)); } catch { /* unreadable: start afresh */ } s ??= {};
  const tally = s => ({ played: whole(s?.played), wins: whole(s?.wins), best: Array.isArray(s?.best) && s.best.length === 2 && s.best.every(Number.isFinite) ? s.best : null });
  return { ...tally(s), online: tally(s.online), rider: !!s.rider, side: s.side === 1 ? 1 : 0, level: LEVELS.includes(s.level) ? s.level : 'normal' };
}
function store(s) { try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private window: this match is simply not remembered */ } }
