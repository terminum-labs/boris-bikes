// What London is like at this moment. From TfL's open data: which streets are closed, where there are road works, and how many bikes stand at each hire dock. From the airports' weather reports: rain, cloud, fog, wind and warmth.
// Asked for only when a game wants it, and then at most every few minutes, however many are playing. Nothing about the players is sent. See docs/LIVE.md.
// Powered by TfL Open Data. The weather reports are read from the Aviation Weather Center of the US National Weather Service, which gives them to everybody.
const BOX = { w: -.186, e: -.004, s: 51.478, n: 51.541 }; // all pieces of the map (src/outline.json), with a little to spare; tools/check-map.mjs compares
const ROADS = 180e3, DOCKS = 60e3, SKY = 300e3, AGAIN = 30e3; // how long an answer is good for; how soon to ask again when there was none
const WAIT = 12e3, PATIENCE = 3e3; // how long TfL may take; how long a rider waits for it before going with the last word, or without. Some hosts let in only a few questions beside the riders, and these must not hold up the page
const STALE = 30 * 60e3, MOST = 30e6; // when TfL does not answer, its last word counts this long and is then forgotten; more bytes than this in one answer are not read
const DAY = 86400e3;

// How busy the roads of central London usually are, hour by hour: 1 is the busiest. Our own rough guess, not a measurement: TfL's open feeds say what is closed, not how many cars there are.
const WEEKDAY = [.34, .26, .22, .22, .27, .42, .64, .86, .98, .92, .86, .86, .87, .87, .88, .92, .97, 1, .97, .85, .72, .62, .56, .46], SATURDAY = [.46, .4, .34, .3, .29, .32, .4, .5, .62, .74, .84, .9, .93, .92, .9, .9, .9, .9, .88, .82, .74, .68, .66, .6], SUNDAY = [.5, .43, .37, .32, .29, .28, .32, .4, .5, .62, .74, .82, .85, .85, .84, .83, .82, .8, .74, .66, .58, .5, .43, .36];
const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });

/** The usual traffic at a moment, by London's clock: { busy, buses, day, hour }. */
export function usual(when = new Date()) {
  const p = Object.fromEntries(CLOCK.formatToParts(when).map(q => [q.type, q.value])), h = +p.hour, k = +p.minute / 60, date = `${+p.day}/${+p.month}`, christmas = date === '25/12';
  const T = christmas || date === '26/12' || date === '1/1' || p.weekday === 'Sunday' ? SUNDAY : p.weekday === 'Saturday' ? SATURDAY : WEEKDAY, busy = T[h] + (T[(h + 1) % 24] - T[h]) * k;
  return { busy: +(busy * (christmas ? .6 : 1)).toFixed(2), buses: !christmas, day: christmas ? 'Christmas Day' : p.weekday, hour: h }; // no bus runs in London on Christmas Day
}

/** Somebody else's words, made safe and short enough to show. */
const words = (s, n = 160) => { const t = String(s ?? '').replace(/<[^>]*>|[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n).replace(/\s+\S*$/, '') + '…' : t; };
/** "[A3031] ALBERT BRIDGE ROAD (SW11 ,SW3 ) (Wandsworth)" is Albert Bridge Road. */
export const street = s => words(s, 80).replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a, b) => a + b.toUpperCase());
/** What is going on, without the part that says where: that is on the street sign already. */
const why = s => words(words(s, 400).replace(/^.+?(?<!\d) - (?!\d)/, ''), 110); // "22:00 - 05:00" is no place
export const inside = ([x, y]) => Number.isFinite(x) && Number.isFinite(y) && x > BOX.w && x < BOX.e && y > BOX.s && y < BOX.n;
const line = s => { try { const L = typeof s === 'string' ? JSON.parse(s) : s; return Array.isArray(L) ? (Array.isArray(L[0]) ? L : [L]).filter(p => Array.isArray(p) && p.length >= 2).map(p => [+p[0], +p[1]]) : []; } catch { return []; } };
const list = v => Array.isArray(v) ? v : [];
/** When something counts: from, to, and the hours, as some works only count at certain ones and outside them the street is open. */
const when = (q, now) => { const L = list(q.recurringSchedules).map(s => [Date.parse(s?.startTime), Date.parse(s?.endTime)]); return { from: Date.parse(q.startDateTime), to: Date.parse(q.endDateTime), hours: L.length ? L.filter(p => p[1] >= now && p[0] <= p[1]).sort((a, b) => a[0] - b[0]).slice(0, 60) : null }; };
const over = (w, now) => w.to < now || w.hours?.length === 0;
const counts = (w, now) => !(w.from > now) && !(w.to < now) && (!w.hours || w.hours.some(([a, b]) => a <= now && b >= now));
const MANY = 1000; // rows of an answer that are kept: far more than there are in the middle of London

/** What is kept of TfL's closures: those in our part of London, whether they count at this moment or only later. That is judged for each answer, as one may end while TfL is silent. */
const shut = (raw, now) => list(raw).flatMap(q => { const L = /^closed$/i.test(q?.closure || '') ? line(q.lineString) : []; return L.length < 2 || !L.some(inside) ? [] : [{ id: words(q.disruptionId, 40), name: street(q.streetName), dir: /^(north|south|east|west)bound$/i.test(q.directions || '') ? q.directions[0].toUpperCase() : '', why: why(q.comments), line: L.slice(0, 200), when: when(q, now) }]; }).filter(q => !over(q.when, now)).slice(0, MANY);
const shutNow = (rows, now) => { const M = new Map(); for (const { line, when, ...q } of rows) { if (!counts(when, now)) continue; const k = `${q.id}|${q.name}|${q.dir}`; if (!M.has(k)) { if (M.size >= 60) continue; M.set(k, { ...q, lines: [] }); } const c = M.get(k); if (c.lines.length < 80) c.lines.push(line); } return [...M.values()]; };
/** Closed stretches of street: [{ id, name, dir, why, lines: [[[lon, lat], ...], ...] }]. */
export const closures = (raw, now = Date.now()) => shutNow(shut(raw, now), now);
const HOLD = { minimal: .8, moderate: .6, serious: .4, severe: .3 };
const slowed = (raw, now) => list(raw).flatMap(q => { const at = line(q?.point)[0], slow = HOLD[String(q?.severity).toLowerCase()]; return !at || !inside(at) || !slow ? [] : [{ id: words(q.id, 40), name: street(q.location), why: why(q.comments), works: /\bworks\b/i.test(q.category || ''), at, slow, when: when(q, now) }]; }).filter(q => !over(q.when, now)).slice(0, MANY);
const slowNow = (rows, now) => rows.filter(q => counts(q.when, now)).map(({ when, ...q }) => q);
/** Trouble on the streets: [{ id, name, why, at: [lon, lat], slow }]. slow: how fast cars still get through, 1 is as ever. */
export const troubles = (raw, now = Date.now()) => slowNow(slowed(raw, now), now);
/** The hire docks: { "Name, Area": [bikes, of them electric, free spaces] }. */
export function docks(raw) {
  const o = {}; for (const q of list(raw)) { if (!inside([+q?.lon, +q?.lat])) continue; const p = Object.fromEntries(list(q.additionalProperties).map(a => [a?.key, a?.value])), n = [p.NbBikes, p.NbEBikes, p.NbEmptyDocks].map(v => parseInt(v, 10)); if (n.some(v => !(v >= 0 && v < 500)) || p.Installed === 'false' || p.Locked === 'true') continue; o[dockName(q.commonName)] = n; } return o;
}
export const dockName = s => words(s, 80).replace(/\s+,/g, ',');

const PORTS = [['EGLC', 'London City Airport'], ['EGLL', 'Heathrow']], OLD = 2 * 3600e3; // the nearer to Trafalgar Square first; how old a report may be
const COVER = { SKC: 0, CLR: 0, NSC: 0, NCD: 0, CAVOK: 0, FEW: .2, SCT: .45, BKN: .75, OVC: 1, OVX: 1 };
/** The weather in London, from the airports' half-hourly reports (METAR): { temp, wind (m/s), cloud, rain, wet (each 0 to 1), see (metres, or null if far), snow, words, by, at }, or null. */
export function weather(raw, now = Date.now()) {
  const L = PORTS.map(([id, by]) => [list(raw).filter(q => q?.icaoId === id && now - q.obsTime * 1e3 < OLD && q.obsTime * 1e3 < now + 6e5 && Number.isFinite(q.temp)).sort((a, b) => b.obsTime - a.obsTime)[0], by]).filter(q => q[0]); if (!L.length) return null;
  const [q, by] = L[0], obs = String(q.rawOb || '').replace(/ (TEMPO|BECMG|NOSIG|RMK)\b.*/, ''), sky = r => { const o = String(r.rawOb || ''), C = [r.cover, ...list(r.clouds).map(c => c?.cover)].map(c => COVER[c]).filter(v => v !== undefined); return C.length ? Math.max(...C) : /CAVOK|NSC|NCD|SKC/.test(o) ? 0 : null; };
  let rain = 0, snow = false, mist = '', kind = '', thunder = false; for (const w of String(q.wxString || '').split(/\s+/)) {
    if (/^VC/.test(w)) continue; /* near, not here */ const m = /^([+-]?)(?:MI|BC|PR|DR|BL|SH|TS|FZ)*((?:DZ|RA|SN|SG|PL|GR|GS|UP)*)(BR|FG|HZ|FU)?$/.exec(w); if (!m) continue; if (w.includes('TS')) thunder = true; if (m[3]) mist = { BR: 'Mist', FG: 'Fog', HZ: 'Haze', FU: 'Haze' }[m[3]];
    if (m[2]) { const hard = m[1] === '+' ? 2 : m[1] === '-' ? 0 : 1, white = /SN|SG/.test(m[2]), dz = /^DZ$/.test(m[2]), k = (dz ? [.3, .4, .55] : [.45, .75, 1])[hard]; if (k > rain) { rain = k; snow = white; const s = white ? /RA/.test(m[2]) ? 'sleet' : 'snow' : dz ? 'drizzle' : /GR|GS|PL/.test(m[2]) ? 'hail' : w.includes('SH') ? 'showers' : 'rain'; kind = `${['light ', '', 'heavy '][hard]}${s}`; } }
  }
  const cloud = sky(q) ?? (L[1] && sky(L[1][0])) ?? (rain ? 1 : .45), far = /\+/.test(String(q.visib)) ? null : Math.round(+q.visib * 1609), see = far > 0 && far < 9000 ? far : null, up = s => s[0].toUpperCase() + s.slice(1), w = Number.isFinite(q.wspd) ? Math.min(+(q.wspd * .514).toFixed(1), 40) : 0;
  return { temp: Math.round(q.temp), wind: w, cloud, rain, wet: rain ? Math.min(1, .5 + rain * .6) : / RE\w*(RA|DZ|SN)/.test(obs) ? .45 : 0, see, snow, words: thunder ? 'Thunder' + (kind ? ' and ' + kind : '') : kind ? up(kind) : mist || (cloud >= 1 ? 'Overcast' : cloud > .6 ? 'Mostly cloudy' : cloud > .3 ? 'Some cloud' : cloud > 0 ? 'Hardly a cloud' : 'Clear'), by, at: q.obsTime * 1e3 };
}

/** Keeps the little that a game may need of one answer (keep) until it is too old, and tells what of it counts at a moment (read). The answer itself is megabytes, and let go. */
class Feed {
  constructor(url, good, get, keep, read = v => v) { Object.assign(this, { url, good, get, keep, read, at: 0, tried: 0, value: null, busy: null, said: '' }); }
  /** What there is to wait for, or null: one question at a time, however many want the answer. Ages without their sign: a clock may be set back. */
  ask(now) { if (!this.busy && Math.abs(now - this.tried) >= (this.said ? AGAIN : this.good)) { this.tried = now; this.busy = this.fetch(now).finally(() => { this.busy = null; }); } return this.busy; }
  last(now) { return this.value && Math.abs(now - this.at) < STALE ? this.read(this.value, now) : null; }
  async fetch(now) {
    const u = this.url(now); try {
      const r = await this.get(u, { signal: AbortSignal.timeout(WAIT), headers: { accept: 'application/json' } }), L = []; let n = 0; for await (const c of r.body) { if ((n += c.length) > MOST) throw new Error('far too long'); L.push(c); } if (!r.ok) throw new Error('answered ' + r.status);
      const j = JSON.parse(Buffer.concat(L)); if (!Array.isArray(j)) throw new Error('not a list'); this.value = this.keep(j, now); this.at = now; this.said = '';
    } catch (e) { const s = String(e.message || e); if (s !== this.said) console.warn(`live London: ${u.split('?')[0].replace(/^.*\/\/[^/]+/, '')}: ${s}`); this.said = s; } // the address may hold a key, so only its path is written down
  }
}

export class Live {
  /** from: where TfL is (or a stand-in for tests, which then answers for the weather too); key: a TfL app key, for more than 50 questions a minute. */
  constructor({ from = 'https://api.tfl.gov.uk', sky = from.includes('tfl.gov.uk') ? 'https://aviationweather.gov' : from, key = '', get = fetch } = {}) {
    const at = (p, q = {}) => { const u = new URL(from + p); for (const k in q) u.searchParams.set(k, q[k]); if (key) u.searchParams.set('app_key', key); return u.href; }, day = t => new Date(t).toISOString().slice(0, 10);
    this.feeds = [new Feed(t => at('/Road/all/Street/Disruption', { startDate: day(t), endDate: day(t + DAY) }), ROADS, get, shut, shutNow), new Feed(() => at('/Road/all/Disruption'), ROADS, get, slowed, slowNow), new Feed(() => at('/BikePoint'), DOCKS, get, docks), new Feed(() => `${sky}/api/data/metar?ids=${PORTS.map(p => p[0]).join()}&format=json&hours=2`, SKY, get, raw => raw.filter(q => PORTS.some(p => p[0] === q?.icaoId)).slice(0, 60), weather)];
  }
  /** Everything a game needs. A part that nobody would tell is null, and the game then goes without it. */
  async now(t = Date.now()) {
    const L = this.feeds.map(f => f.ask(t)).filter(Boolean); if (L.length) { let late; await Promise.race([Promise.all(L), new Promise(k => { late = setTimeout(k, PATIENCE); })]); clearTimeout(late); }
    const [closed, slow, docks, weather] = this.feeds.map(f => f.last(t)), ids = new Set(closed?.map(c => c.id)); return { time: t, usual: usual(new Date(t)), closed, slow: slow && slow.filter(q => !ids.has(q.id)).slice(0, 100), docks, weather }; // a closed street is not slow as well
  }
  /** Answers GET /live. */
  async answer(q, r) {
    const b = JSON.stringify(await this.now()); r.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff', 'content-length': Buffer.byteLength(b) }); r.end(q.method === 'HEAD' ? undefined : b); // public facts, the same for everybody: any page may read them
  }
}
