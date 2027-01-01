# The pub

Built: the front, both rooms, walking, the landlady, regulars, Orwell, the Thursday crowd, ordering, pouring, drinking, water and crisps, the drunk look and wobble, the STOP test, falls, the blackout, waking up around London, the tinsel streamers, the Soho poster, and the noise and light from the door. All in `src/polystation/pub/`; everything about drink is off, and costs nothing, when sober.

| File | What |
|---|---|
| `index.js` | The door, walking, and the hooks. `finished(kind)` runs the `onPint` list; `gate(then, back, cancel)` puts the STOP test in front of `then`; `busy` holds the player and the bike still |
| `drunk.js` | `level` (pints still at work) and `row` (pints since fully sober). `rise(level, table)` reads a strength between 0, 1, 3, 5, 6, 8 and 11 pints |
| `haze.js` | The picture, one pass after the finish. `haze.tip` 0 to 1 rolls the view over and blacks it out |
| `sway.js` | Steering that wanders, late brakes, a head that will not stay level, dull sound |
| `stop.js` | The phone with the STOP signs |
| `wake.js` | Falls, the blackout and the places: `SPOTS` after a crash, `RARE` after the twelfth pint |
| `streamers.js` | Tinsel for the handlebar ends |
| `street.js` | Noise and light at the door, and the poster |
| `pub.css` | Everything of the pub's on the screen, fetched by `index.js` |
| `lady-motion.js` | How the landlady moves |
| `barmaid.js` | The landlady: one of the game's own people (`mum`), drawn with hands that have fingers |
| `people.js` | Regulars, Orwell, the Thursday club, your own arm. The club is placed once, while the room loads, and never within 1.3 m along the counter of any pump, so that nobody stands in your view while you order |
| `rosie.js` | You in the mirrors: Rosie, the game's lead, with the shapes the street has already loaded, following the walkers' movements. Your own sleeve and hand take her colours |
| `bar.js`, `glass.js` | Ordering, pouring and sipping; the glass and the crisps |
| `room.js`, `room/` | The room and its painted walls and signs |
| `outlook.js` | The real street in the windows and the mirrors |

The landlady is the game's `mum` (any woman in `src/people/cast.js` works). She stands, walks and looks about as the walkers do (`src/people/pose.js`); `lady-motion.js` adds where she leans and where her hands go. Her hands are the customer's hand in her own skin colour: `public/data/hand.json`, made from Rosie's own sculpt by `node tools/pubhand.mjs`. The pub's murmur is `snug` in `src/sound/cook.js`.

**Place**
- The Dog and Duck, Soho. The front is corrected to the real one: black ground floor with gold lettering, black awnings, red geraniums, hanging signs, cream brick above with red bands.
- Inside: front bar and back room, in first person. Stairs are there but roped off.
- The look is the pub before its summer 2026 refurbishment. Sizes are worked out from the map outline (about 11.2 x 3.8 m).
- Pub Club shows only inside: a reserved table, two chalkboards, beer mats.
- A Pub Club regular is in every day, by the stairs. Pub Club's logo is printed on the chest and back of the hoodie (`pub/print.js`). Face the regular or a chalkboard and press E (on a phone, Follow) to open Pub Club's X page, x.com/pubclublondon, in a new tab. The address is `XPAGE` in `src/polystation/pub/index.js`.
- A bartender, five or six regulars who each say a line, and George Orwell in the corner. On real Thursdays it is packed with the club.
- On the city map with its own Pub Club marker. In the street, noise and light from the door, and one Pub Club poster in Soho, on the blind brick wall down Frith Street.
- Wood, floorboards, leather and brick use scanned materials, in `public/data/pub-pbr/`. If a file does not load, that surface stays a plain colour.
- The landlady looks at you, works the pumps with her own hand (the lever moves, and a glass comes from under the counter), says "Hello, love." when you come in and "Mind how you go." as you go to the door.

**Drinking**
- Park, press E at the door, step in. The bike waits outside. Pints stay in the pub.
- Pick a pump, watch the pour, tap E (or Sip) for a sip, or hold it to neck the pint in about four seconds; let go and what is left stays in the glass (`NECK` in `bar.js`, checked by `tools/pubneck.mjs`). A whole beer gone in under five seconds (`QUICK`) comes back up as a burp (`public/data/pub-sound/burp.mp3`, a public domain recording: [Burp.ogg](https://commons.wikimedia.org/wiki/File:Burp.ogg)), and the landlady has a word. Everything is free. Water and crisps come from the bar too.
- Pumps: Genius, Pub Club Pilsner, PolyStation Polygamy (IPA), London Ride (an amber bitter). All the same strength.

**Getting drunk**
- Each pint takes three minutes to wear off. Water takes one off at once. Crisps soften the next one.
- Pint 1 almost nothing, 3 wobble and drifting steering, 5 blur and late brakes, 6 and over double vision, lagging steering and a pull to one side.
- The haze builds with each pint. The latest pint sets the look. Genius: dark, heavy edges, slow trails. Pub Club Pilsner: golden and glowing. London Ride: star-shaped glints on lights. Polygamy: a slight purple haze from the first pint, two of everything, then three.
- No limit at the bar. Twelve without fully sobering up is a blackout: the screen tips, goes black, and you wake at a rarer spot: a sailing barge, HMS Belfast, or the top of Nelson's Column. Then you are set down beside the bike, with one pint left and no STOP test.

**Riding home**
- After drinking, unlocking the bike (at the pub, from a dock, or for a job) brings up the test, a phone in the style of Lime's: three STOP signs, about 0.6 seconds to tap each. The time never changes; sway and blur make it harder. After a fail, retry in five seconds. Pass and you ride, however drunk. The time is measured by the browser's own clock for the tap, so a slow frame never costs you.
- A crash counts from 11 mph into something solid or into traffic. Under four pints: fall, get up. Four or more: wake at one of eight set spots, bike beside you, one pint left. No spot comes twice until all have been seen (kept in the save as `woke` and `wokeRare`). A job on the clock is lost; the startup tour goes on from there.
- The eyes stay shut until everything near the spot is loaded and drawn. With reduced motion there is no rolling and no blinking, only a plain fade.

**Reward**
- The first pint unlocks tinsel streamers for the handlebar ends, Pub Club sky blue and cream, kept for good. On and off in Menu, Bike.

**Phones**
- The riding controls stay as they are: hold anywhere to pedal, slide to steer.
- The pub works the same way: hold anywhere to walk, slide to turn. Tap the hint at the door to go in, as on the street. Inside, the round buttons (Bell, Hop, View, Brake) become Order, Sip and Leave in the same style. Tap a pump to pick it. Tap the STOP sign in the test.
- A finished build opens on the landing page (`landing/`, put in by `tools/landing.mjs`). On a phone it offers "Send it to my computer" and "Try it on this phone"; the second starts the game with the touch controls. `?ride` in the address goes straight to the game, and `?thursday=1` is kept on the way through. The landing page's styles stay loaded during the game, so a class name used there (such as `.go`) can change our buttons in a build only.
- The touch checks have only been run in desktop Chrome set to phone size, never on a real phone.

**Speed**
- The room is made while you ride up, a few milliseconds a frame. A worker (`room/paint.js`) paints the walls and signs, and takes back the big arrays afterwards, so that sweeping up memory does not hold the game. `calm()` in `index.js` waits until the graphics card has worked off its queue: asking it anything sooner stops the page. Big pictures go up in strips (`hang()`).
- three.js makes a new, empty texture if `generateMipmaps` changes between two `initTexture` calls. Fill a texture in parts with `copyTextureToTexture`, from a source texture the card has not met.
- Going in and out, the screen stays black until two quick frames in a row, half a second at most (`steady()`). After a long stay the first street frame can take 200 ms.
- Quality steps down and up inside the pub as on the street (`keepUp` in `main.js`).
- Measure with `tools/pubspeed.mjs`, or `--doors 5 [--thursday]` for going in and out. The speaker is opened while loading (`ready()` in `src/audio.js`) and sleeps until the first key or tap, so that the first key is not a long task.
- The room is fetched within 300 m of the door, a little each frame so the street does not stutter. If somebody presses E first, `rush` drops all the pacing: about 1.2 seconds from cold on this Mac, behind the pub's name in gold.
- The windows show the real street. `outlook.js` draws the London scene onto a sheet just outside each run of panes, from the eye that looks through it, at most one sheet a frame; in between, a picture is slid to fit. As the screen goes dark on the way in, `survey()` asks the graphics card which things show in each window at all, and the rest is left out until you go: that is six tenths of the triangles. Traffic and people outside only move while a window is in sight. The bike is drawn without her on it.

**Tests**

For the pub (what the checks share is in `tools/pub.mjs`; `SITE=dist` in front plays the finished build):

| Command | What |
|---|---|
| `node tools/pubwalk.mjs [--touch] [--nophotos]` | in, round and out; `--nophotos` with none of the scanned materials |
| `node tools/pubbar.mjs [1-6] [--thursday] [--touch]` | orders and drinks (1, Genius, if no number is given) |
| `node tools/pubneck.mjs [--touch]` | sips and necks |
| `node tools/pubhome.mjs test\|touch\|crash\|fall\|out\|looks\|spots [part,part] [--phone] [--night] [--rain] [--reduced]` | the way home |
| `node tools/publate.mjs` | going in while a jump to East London still loads |
| `node tools/pubdrunk.mjs pub\|day\|night\|numbers\|speed` | the drunk look, and its numbers |

These do not notice a black or wrong picture: open the pictures too. `pubdrunk.mjs numbers` and `tools/test.mjs jobs` read the source files, so they only run without `SITE=dist`.
