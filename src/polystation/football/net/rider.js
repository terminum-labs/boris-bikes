// Finding somebody to play and staying in touch with them, over the line that the shared London already has (src/together.js).
// Messages: see "Five-a-side" in world/README.md.
import { nameOf } from '../../../together.js';
import { TEAM } from '../ui/dom.js';

const REMIND = 90000;          // ms before riders are told again that somebody is waiting
const QUIET = 1200;            // ms without news in a match before you are told

export class Rider {
  constructor(game, line) { this.game = game; this.line_ = line; this.side = 0; this.searching = this.gone = false; this.waits = 0; this.name = this.other = ''; this.toldAt = -REMIND; if (line) line.pitch = this; }
  /** Is there a server at all? */
  get there() { return !!this.line_?.there; }
  get up() { return !!this.line_?.code; }
  get invite() { return this.waits ? `Play five-a-side with ${this.name}` : 'Play five-a-side'; }
  say(m) { this.line_?.send(JSON.stringify({ t: 'pitch', ...m })); }
  send(bytes) { this.line_.send(bytes); }
  /** What both of you did, sixty times a second. */
  kicks(bytes) { this.game.duel?.hear(bytes); }

  search(side) { if (this.searching) { this.stop(); return this.show(); } if (!this.up) return this.show(); this.side = side; this.searching = true; this.gone = false; this.say({ do: 'wait', side }); this.show(); }
  stop() { if (this.searching || (this.game.duel && !this.gone)) this.say({ do: 'stop' }); this.searching = this.gone = false; this.other = ''; }
  again() { this.say({ do: 'again' }); this.game.ui.rematch(this.wants ? 'Here we go' : `Waiting for ${this.other}`); }
  async copy() {
    const l = this.line_?.link; if (!l) return this.show('Not connected yet. Try again in a moment.');
    try { await navigator.clipboard.writeText(l); this.show('Link copied. It brings them to you, here at the pitch.'); } catch { this.show(l); }
  }

  /** What the first screen says about it. */
  show(news) {
    const L = this.line_, ui = this.game.ui; if (!ui || !this.game.inside) return;
    ui.rider(news ?? (!L?.on ? 'You are riding alone. Choose Ride together in the menu to play somebody.' : !this.up ? 'Not connected just now. Trying again.' : this.searching ? 'Looking for somebody. Everyone riding has been told.' : this.waits ? `${this.name} is waiting, in ${TEAM[this.theirs]}. Kick off to play them in ${TEAM[1 - this.theirs]}.` : 'Nobody is waiting yet. Kick off, and everyone riding is told you want a game.'), this.searching);
  }

  /** The line has come up or gone down. */
  line(up) { if (up && this.searching) this.say({ do: 'wait', side: this.side }); if (!up) this.waits = 0; this.show(); }

  /** News from the server. */
  told(m) {
    const G = this.game;
    if (m.wait !== undefined) { const me = m.wait === this.line_.id; this.waits = me ? 0 : m.wait; this.name = this.waits ? nameOf(m.name) : ''; this.theirs = m.side === 1 ? 1 : 0; this.show(); this.call(); }
    if (m.go) this.start(m.go);
    if (m.whole && G.duel) G.duel.repair(m.whole);
    if (m.gone && G.duel) { this.gone = true; if (G.screen === 'over') G.ui.rematch(`${this.other} has left`, 'New match'); }
    if (m.again && G.duel) { this.wants = true; G.ui.rematch(`${this.other} wants to play again`); }
  }
  start(go) {
    const G = this.game; if (go.back && G.duel && !this.gone) return; // the whole match comes with it
    if (!G.inside || G.busy || (!this.searching && !G.duel)) return this.say({ do: 'stop' }); // it was meant for a page that is no longer there
    this.searching = this.gone = this.wants = false; this.other = nameOf(go.names[1 - go.side]); this.show(); G.meet({ ...go, names: go.names.map(nameOf) });
  }
  /** Whoever is riding about hears that somebody wants a game. */
  call() {
    const G = this.game, now = performance.now(); if (!this.waits || G.inside || G.busy || now - this.toldAt < REMIND) return;
    this.toldAt = now; G.g.ui.toast(`${this.name} wants a game of five-a-side`, 'They are waiting at the pitch, by Blackfriars.', 'It is on the map.', 7000);
  }

  /** Once a frame in a match: says what is wrong, if anything is. */
  watch() {
    const G = this.game, d = G.duel, ui = G.ui; if (!d) return ui.note('');
    const over = d.facts.phase === 'over'; if (over) return ui.note(''); const mute = performance.now() - d.heardAt;
    ui.note(mute > QUIET ? 'Connection lost. Trying to get back' : this.gone ? `${this.other} has left. The computer plays on for them` : d.away ? `${this.other} is not answering. The computer plays for them` : G.watched && d.facts.phase === 'goal' && G.screen === 'play' ? `${this.other} is still watching the replay` : '');
  }
}
