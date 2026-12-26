# The crowd

About 60 to 220 people are out around the rider. There are 26 different bodies, each with three to five sets of colours, and things to carry. All of them are drawn by one mesh with one shader (one draw call for the picture and one for the shadow, whatever the crowd).

| File | What it does |
|---|---|
| `tools/people/cast/<id>.mjs` | **One person**: shape of the body, face, skin, and what they wear. Read only by the build tool |
| `public/data/people/<id>.json` | The finished person (about 215 KB): one set of points, three lists of triangles (about 8,200, 1,950 and 340), a colour picture and a relief picture of 512 pixels |
| `src/people/cast.js` | Who can appear, how fast they walk, what they may carry, and their colours |
| `src/people/things.js` | Things to hold: umbrella, coffee, phone, bags, stick, camera, pushchair |
| `src/people/pose.js` | Walking, running, standing, sitting, cycling (`cycle`, only for the films) and arm positions (`HOLD`) |
| `src/people/crowd.js` | Loads the files; draws everyone |
| `src/people.js` | Where people go: pavements, crossings, bus stops, pubs, cafes, benches, friends, the bell |
| `src/ragdoll/` | People the bike runs into: they stumble, fall and get up. See [RAGDOLL.md](RAGDOLL.md) |
| `src/people/statue.js` | One person as an ordinary still model, for the album or for your own model |

## Add a person

1. Write `tools/people/cast/<id>.mjs`. Copy the one closest to what you want. It needs `as` (which of `ped_man`, `ped_woman`, `ped_city`, `ped_young` the photo album should count), `seed`, `body`, `skin`, `hairC`, `eyes`, and `wear(p, k)`, which returns the pieces from the skin outwards.
2. Add one entry with the same id to `CAST` in `src/people/cast.js`.
3. `node tools/people/build.mjs <id>` makes the file (40 seconds on a quiet machine). `DEBUG=1` also writes the two pictures to `work/people/`.
4. `node tools/people.mjs <id>` photographs it. Open the pictures.

The build needs the MakeHuman data (CC0, not shipped): clone `https://github.com/makehumancommunity/mpfb2` into `work/`, or anywhere else and set `MH` to its `src/mpfb/data`.

`body`: `male` 0 or 1, `age` in years, `muscle` and `weight` 0 to 1 (.5 is average), `height` -1 to 1, `race` shares, `face` any MakeHuman face target by name with an amount.

`skin`: `tone` (colour as seen), `red` blood in the cheeks, `age` 0 to 1 lines, `stubble`, `freckles`, `lips`, `lash`, `brow`, `shadow`, `tired`.

`k` has the tailor's tools. Put things on in order: every piece lies on what is already there.

| Maker | Gives |
|---|---|
| `k.shoes(p, { kind })` | `shoe`, `trainer` or `boot` (`high`: metres above the ankle) |
| `k.trousers(p, o)` | `fit` (.14 is tights, .45 skinny, 1 straight), `wide`, `crop`, `short`, `crease`, `jeans`, `cargo`, `stripe` |
| `k.top(p, o)` | shirts, jumpers, jackets and coats: `fit`, `layer` (metres over what is under it), `open`, `buttons` (heights that are done up), `long` (height of the hem, for coats), `hemAt`, `flare`, `lapel` and `vfront`, `zip`, `puff`, `ribhem`, `belt`, `double`, `pockets`, `hivis`, `sleeveless`, `fab` (`wool`, `tweed`, `denim`, `knit`, `chunky`, `rib`, `leather`), `pat` (`hoops`, `check`, `stripe`, `flower`, `spots`) |
| `k.skirt(p, o)` | `long`, `flare` |
| `k.collar(p, top, o)`, `k.hood(p, top, o)`, `k.tie(p)`, `k.scarf(p, o)` | `stand`, `fall`, and `gap` (how far it is open at the front, radians) |
| `k.cap`, `k.long`, `k.tail`, `k.bun`, `k.beard` | hair: `thick`, `side`, `quiff`, `part`, `curl`, `clump`, `recede`, `to` (length below the eyes) |
| `k.hat(p, kind)`, `k.hijab(p)`, `k.glasses`, `k.headphones` | `beanie`, `cap`, `flat`, `hard` |
| `k.backpack`, `k.bag`, `k.hung` | bags with straps; a camera round the neck |

Every piece has a `slot` (`top`, `jacket`, `bottom`, `shoes`, `hair`, `acc`, `acc2`, `fix`). Cloth is painted pale and the game multiplies it by the colour of its slot, so one file gives many people. `fix` is never tinted.

New sets of colours need no build: add them to `pal` in `src/people/cast.js`. A new pattern or fabric goes in `tools/people/paint.mjs`.

`tools/people/finish.mjs` is the last step of the build (it needs only the finished file and MakeHuman's finger weights, 3 seconds a person): it gives each hand two finger bones (`fing` in the file; bones 24 to 27 in `pose.js`; the build itself ties the eyeballs to bones 28 and 29), takes away the shirt inside a coat, and ties the skirt of a coat to the legs. Run it alone on everyone after changing it, and raise `DONE` in it.

## How they are made to look real

- **Folds** (`tools/people/folds.mjs`): `foldAt()` creases every garment along its normals after it has been sewn and hung: rings on sleeves and shins, a fan inside the elbow, pulls from the armpit, long falls in a coat. Keep creases wider than 2 cm: finer ones break up in a 512 pixel picture and look drawn. `hollow()` gives the shade that sits in them.
- **Loose locks** (`tools/people/wisps.mjs`): some 60 to 160 strips with single strands lie on every head of hair, along `way()`. None may cross the face.
- **Faces**: `features()` in `garments.mjs` draws head, nose, jaw and lips from the seed. Nobody is modelled on a real person.
- **Weave, skin, hair** (`crowd.js`): one small tiling picture adds yarn to cloth and unevenness to skin; light wraps softly round skin and hair. A roughness above 2 in a palette means woven cloth; `SMOOTH` in `cast.js` names what is not woven. `palette()` greys most colours and leaves about one person in ten bright.
- **Walk** (`pose.js`): the arm goes with the leg of the other side, the hip goes forward with its own leg, the shoulders answer, the body is lowest just after a foot lands. `seed` changes swing, sway, toes and bounce a little for each person. Bones 28 and 29 are the eyes (`eye`, `eyeUp`); `gest` lets free hands talk, `up` lowers a phone.
- **Look at them in the street**: `node tools/people/street.mjs work/s/x morning night --set two,five,far,side,face,back` puts the same people 2, 5 and 15 m away in the real light (`--of ../other` does it in another copy).

## Who is seen where

`AREAS` in `src/people/cast.js` lists places (City, sights, students, shops, homes, parks) and `MIX` how much likelier each person is there. `who()` in `src/people.js` adds two rules: nobody like anyone within 16 m if it can be helped, and `look()` takes the colours worn furthest away. Builders exist only beside `road_works`, `skip` and `scaffold`; there is at most one sweeper within 60 m.

## Use our bodies elsewhere

```js
import { statue } from '../people/statue.js';
export async function build(k, detail) { return { extra: await statue('suit_man', { detail, pal: 2, pose: { go: 0, L: 'pocket' }, hide: slot => slot === 2 }) }; }
```

`hide(2)` drops the hair so that you can put a helmet on. `pose` takes everything `solve()` in `src/people/pose.js` takes.

## Photograph

`node tools/people.mjs` writes to `work/people/`: `line.png` (everyone, at 3 to 5 m, front and back), `faces.png`, and `walk.png` (eight steps of the walk). With ids it does only those. `--colours`, `--thin` (the three levels) and `--hold` (every arm position) give more.

## Rules that keep it honest

- Feet must not slide. `draw()` measures how far and which way a body really moved, and the steps go that way (`skew` in `solve()`), so people can step sideways or back. The step cycle advances by distance walked divided by `stride(speed)`, and the foot on the ground moves back at exactly the walking speed. Never change `ph` by time.
- `this.crowd.place` moves people every frame; bones are worked out every frame up close and every second or fourth frame far off.
- The bell (`bell()`) makes people within 22 m look round and those in the way step aside, 7 m ahead and more at speed. Where people wait at a crossing is chosen in `kerbside()`.
- How far the fingers close for each arm position is `GRIP` in `pose.js`.
- Nothing here uses `Math.random`. Use `hash` or `this.rnd()`.
- Keep the four `walkers` of `src/people.js`: the photo album finds people through them.
- Cars brake for `people.walkingOver`. A zebra closes for 11 seconds after 6 seconds of people, so that traffic keeps moving.

## Second pass (review of the night work)
- **Walls and pavements.** `room()` ends the pavement at the first wall, also a wall right on the kerb; behind it is a yard nobody gets out of. The point a walker steers to always stays ahead along the street. `blocked()`/`aside()` remember a wall that crosses the pavement, and people change sides or turn round before it. The two directions keep mostly to the kerb and to the walls (`lane(w, way)`); friends fall in behind one another when somebody comes the other way (`p.fold`).
- **Contact shade.** `Crowd.under` is one instanced draw of soft dark ovals; `stand()` puts one under each foot, fading as the foot lifts. Anything that poses people after `draw0` must call it again (see `street.mjs`).
- **Walk.** The foot lands a little nearer to the body (`reachZ`), so the knee is nearly straight when it carries the weight.
- **Tailoring.** The points of a shirt collar stand apart, a tie has a knot, a buttoned coat has a strip behind its edges (`underlap()`, carried as `m.extra`), a rucksack strap stays by the ribs. Long hair is painted with little contrast (`soft`), or it looks like ropes.
- **Detail.** At most 10 people within 9 m have the finest mesh at high quality; whoever has it keeps it a little longer.

## Shared between riders

With a server (`world/`), riders near each other see the same people. `src/people/shared.js` does this; without a server it is never started, and everything above is unchanged.

- **Each person is moved by one game**, that of the rider in whose street they first appeared. It tells the others five times a second where they are. There they are guests (`p.from` is the rider who moves them): `walk()` leaves them alone, and `guide()` puts them where they were 0.42 s ago.
- **They change hands** when that rider gets too far away, goes silent for 3 s, or leaves: the nearest rider goes on with them. Whoever knocks somebody over takes them at once. `p.turn` counts the changes; if two games claim the same person, the higher count wins, then the lower rider's number.
- **A fall is not sent as a film.** The message says who, where, and where the bike was. Every game works out the fall itself, from the same step, with the same shove, once the other rider is seen to get there. They land a little differently, often a metre or two apart, and walk to the same place once they are up.
- A car that slides into somebody is not on the other riders' screens, so they see that person flung by nothing: `ghosts` gives them the same shove.
- **Whoever has only just come** gives up the crowd they started with and takes the one that is there. Where two crowds meet, those far from every rider go, until there are as many as usual.
- Nobody appears within 45 m of another rider. People look out for whichever rider is nearest.
- The crossing lights keep the server's time (`main.js`), because people who cross must have the same green everywhere. Cars are not shared: somebody may wait for a car that only one rider sees.
- A slow machine or a low crowd setting shows at most 90 people, the nearest first.
