# The shared London

A small service that lets people see each other ride. Each game sends its rider's place ten times a second, and the server passes it on to the 30 nearest riders within 250 m. Everybody is in the same London. Riders within 40 m can talk to each other. They also see the same pedestrians, and when one rider knocks somebody over, the others see that person fall. Traffic is still each player's own.

## Knocking each other off, and tag

Ride into somebody at speed (4 m/s faster than they move away, about 9 mph) and they come off; you stay on, slower. Run into each other head on and both do. Slower than that, riders pass through one another, so nobody can block the way.

The game of whoever rams sees it first and says so (`knock`). The server checks that both are on their bikes, near enough and fair game, and tells the two of them; the other's own game then throws them (`src/spill.js`). Nobody can be hit, or hit anybody, while they are down or on foot, for 5 seconds after they are back on the bike, for 12 after they arrive, for 5 after a jump across the map, or while they look at the map, the menu or a dock. "Leave me be" in the menu switches it off for good, and tag with it.

**Tag** (`tag.mjs`): one rider is it, and passes it on by ramming somebody; a touch is enough then, and they are a little faster. When two riders meet head on it is passed on once, whichever of them the server hears first. Whoever is it after three minutes loses. A round starts when three or more riders have been within 60 m of each other for ten seconds, or when somebody knocks another off while neither is playing: whoever was hit is it. Riders who come within 100 m of whoever is it join in, and those who stay more than 250 m away drop out. If whoever is it leaves, the nearest player takes over. After a round there is a pause of 45 seconds.

Voices are off until a rider turns them on. They pass through the server as they are (Opus, about 3 kB/s for each listener) and are not kept or listened to; a rider can mute somebody, for themselves, in the menu. Whoever is off the street, at a dock for instance, neither hears nor is heard: the others could not see or mute them. Riding alone turns the microphone off.

Nothing is stored: no accounts, no addresses, no log of who rode where. When a rider leaves, the server forgets them. Riders can type a name of up to 20 letters and digits, which everybody sees; it is not checked for rude words. Until then the game makes one up. The city map shows everybody in London by name.

## Five-a-side

Two riders can play each other at the pitch by Blackfriars (`football.mjs`, `src/polystation/football/net/`). Whoever wants a game waits, and everybody riding is told; the next who wants one plays them. Each has a whole side.

**The server plays the match itself**, 60 steps a second, with the game's own rules. Only buttons travel: 5 bytes a step from each player, 10 back to both. Each game works out the same match from them, to the last bit, because the rules use no sums that browsers do differently (`sim/exact.js`). So that nobody waits for the line, a game runs a little ahead with its own buttons and corrects itself when the other did something else. Goals and whistles wait for the server's word. With every message comes a fingerprint of the match; if a game finds that its own differs, it asks for the whole match again.

Whoever sends nothing for 1.5 seconds has the computer play for them until they are back. After 45 seconds, or when they leave, their place is given up and the other plays the match out against the computer. Nothing of a match is kept.

`node --test tools/football/online.test.mjs` plays whole matches over pretend lines, good and poor. `tools/football/online.mjs` plays one in two real browsers.

## Run it

`npm install && npm run together` in the main folder builds the game and serves it with the shared London on http://localhost:8080. Other computers on the same network can open it at that computer's address.

The `Dockerfile` in the main folder makes one image of both. It listens on `PORT` (8080). Its health path is `/healthz`: `ok`, or 503 if `SITE` has no `index.html`. While it closes nothing answers there.

On `SIGTERM` it takes no new lines and sends the riders away at once. Whoever is still fetching the game gets the rest, for 8 seconds at most, so give it the usual 10 before it is killed.

It logs when it opens and closes, and once a minute at most that London is full or that a file cannot be opened. If `SITE` has no game it says so at the start. The log never says anything about a rider.

**Run exactly one copy of it.** Two copies are two separate Londons, whose riders cannot see each other. The host must pass WebSockets through, on `/world`. If the line drops, as it does when a new version goes out, games connect again by themselves. Many hosts also cut every line after five minutes, so each game moves to a new one after about four, and the other riders notice nothing.

| Setting | What it does |
|---|---|
| `PORT` | 8080 unless set |
| `TFL_KEY` | A free TfL app key for `/live`, the real roads ([docs/LIVE.md](../docs/LIVE.md)), and `/tube`, the real trains ([docs/UNDERGROUND.md](../docs/UNDERGROUND.md)). Works without |
| `LIVE` | `off` leaves out the real roads |
| `SITE` | Folder of the built game to serve. Without it only the WebSocket is there |
| `MAX_RIDERS` | 300 unless set (70 in the `Dockerfile`, because some hosts pass on only 80 requests at a time, and each rider holds one). More are turned away and ride alone |
| `IDLE` | 180 unless set: seconds after which a rider who sends no place, such as a tab left in the background, makes room for somebody else. The game comes back when somebody looks at that tab |
| `HASTE` | 1 unless set. For the tests: makes the pauses and rounds of tag that many times shorter |
| `FOOTBALL_SECONDS` | 180 unless set: how long a match lasts. For the tests |
| `ORIGINS` | Addresses whose pages may connect, separated by commas. Unless set, only pages from the server's own address |

There is no limit for each address. Behind a proxy every line comes from the proxy, `X-Forwarded-For` can be forged unless you know how many proxies add to it, and a school shares one address: a wrong limit would lock out real riders. If somebody takes all the places, limit them at the proxy, which knows who they are. Connections that say nothing hold a place too, for 10 to 15 seconds; a stricter rule for them would not help, as saying hello costs nothing.

If the game is hosted elsewhere, build it with `WORLD_URL=wss://your-server/world` and put the game's address in `ORIGINS`. Without `WORLD_URL` the game is built for riding alone.

While developing: `ORIGINS=http://localhost:5199 node world/server.mjs`, `npm run dev`, then open http://localhost:5199/?world=ws://localhost:8080/world in two windows.

## Test it

`npm test` here plays the server with pretend riders. `node test.mjs load 300` puts 300 riders in one crowd, which is the worst case, and prints the cost: about 25% of one processor, 150 MB, and 23 kB/s to each rider, most of it pedestrians.

`node tools/ram.mjs` in the main folder plays the real game against a pretend rider: ramming, being rammed, tag, and "Leave me be". With a folder as its argument it also takes pictures, which without a graphics card is so slow that the round may run out in between.

`node tools/shared.mjs` in the main folder opens the real game twice and checks that both riders see the same people and the same falls. It needs a game built with `WORLD_URL=/world`, and Chrome.

## Messages

Places are binary (`wire.mjs`); the rest is JSON. A place also says whether the rider has come off, is running back, and where the bike lies; the server adds whether they can be run into and whether they are it.

| From | Message | Meaning |
|---|---|---|
| game | `hello` `{key, name, coat, with}` | `key` is a secret of this tab, `with` the word from an invitation link. `people: 1` says that this game understands pedestrians |
| server | `welcome` `{id, code, at, friend, online}` | `code` goes in your own invitation link, `at` is where to start |
| server | `meet` `{id, name, coat}`, `part` `{id}` | somebody came near, or went |
| game | `name` `{name}` | a new name. The server passes it on with the rider's `id` |
| game | `map` | asks where everybody is; the answer is `map` `{all: [[id, name, x, z, off the bike]]}` |
| game | `ears` `{on}` | whether this rider wants to hear voices, and be heard |
| both | voice (binary) | a few pieces of Opus, 512 bytes at most. Passed on to at most 40 m, and nobody hears more than six at once |
| both | pedestrians (binary, first byte 254) | where the people are that this rider's game moves, five times a second, and now and then what they look like. Passed on to everybody who can see the rider, without the people more than 150 m from them |
| both | `fall` `{id, turn, x, z, yaw, v, ph, bx, bz, bh, bv, hl, hw, gx, gz}` | this rider has knocked somebody over: who, where, and where the bike was, or the car that slid into them. The server adds `by`, and drops what cannot be, such as a car of less than no length |
| game | `calm` `{on}` | this rider cannot be run into just now, or does not want to be |
| game | `knock` `{id, nx, nz}` | this rider has run into another, in that direction |
| server | `knock` `{by, id, vx, vz, nx, nz}` | it counts: `id` comes off. Sent to the two of them |
| server | `miss` `{id}` | it does not count |
| server | `tag` `{it, name, left, n}` | who is it, seconds to go, how many play. `it: 0` ends it, with `lost` (whose number) if time ran out or `alone` if nobody was left |
| game | `pitch` `{do, side}` | `wait` for somebody to play, `stop` waiting or leave the match, play `again`, or ask for the `whole` match |
| server | `pitch` `{wait, name, side}` | who is waiting; `wait: 0` is nobody |
| server | `pitch` `{go: {side, seed, seconds, names, back}, whole}` | a match begins, or with `back` one goes on for somebody whose line was down |
| server | `pitch` `{whole}`, `{gone}`, `{again}` | the match as it stands; the other has left; the other wants to play again |
| both | football (binary, first byte 252) | buttons, see `src/polystation/football/net/wire.js` |
| both | `bell`, `sorry` | rung or said, and heard by those nearby |

A rider can still send false places if they set out to. They could turn up in odd spots, and could knock over riders close to where they claim to be, though no faster than twice a second and never somebody who is left alone. In the same way they could send false pedestrians near themselves, or knock over people within 70 m.
