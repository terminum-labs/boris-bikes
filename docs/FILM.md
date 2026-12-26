# The launch film

A 64.8 second film shot inside the real game. Rosie takes a hire bike from its dock, and we ride London with her from midday to night. Everything is written down as data and drawn frame by frame, so the same files give the same film: only raindrops, and passers-by after another shot on the same page, may differ.

## Make it again

    node tools/film.mjs all          the soundtrack, then the final film: work/film/film.mp4 (1920x1080, 60 fps, motion blur)
    node tools/film.mjs preview      the whole film small and fast: work/film/preview.mp4 and work/film/sheet.png, one picture a second

Finished shots are kept in `work/film/final` (or `preview`). If the job stops, run it again: only missing or changed shots are drawn. Any change to the game (code or data files) counts, so after a merge every shot is drawn again. `node tools/film.mjs plan` lists what is still to do; naming a shot always films it again.

| Also | |
|---|---|
| `still opening@10.5 soho@1` | large single pictures in `work/film/stills`; `--final` for full quality |
| `preview mall soho` / `final mall` | only these shots |
| `sheet opening 5` | five pictures a second of one shot |
| `check` | cameras or riders through walls, posts and trees |
| `look name "x,y,z>x,y,z@35" --time gold` | try a camera anywhere |
| `python3 tools/score.py` | music and city sound: `work/film/score.wav`, spectrogram in `score.png` |

In a browser, `?film` plays the film, `?film=soho` one shot, `?film&standin` uses the old rider instead of Rosie. No film code is loaded without `?film` (but for 1 KB in `src/people/pose.js`: how somebody sits on a bike), and the soundtrack stays out of `public/`. `node tools/test.mjs film` checks the riders and the player.

## A shot

`src/film/shots/index.js` lists the shots in order. The music runs at 100 beats a minute (one beat is 0.6 s) and each shot lasts a whole number of beats. Shot by shot:

| Field | Meaning |
|---|---|
| `beats`, `take`, `warm`, `clock` | length; a number that picks other traffic and people; unseen seconds of town life before the first frame |
| `time: [[0, 'gold'], [3, 'dusk']]` | hours, blended smoothly: two, afternoon, late, gold, sunset, dusk, blue, dark. `sun: { az, el }` moves the sun |
| `wet`, `ev`, `haze`, `warmth`, `fade`, `title` | rain, exposure in stops, air, colour; a number or `[[t, value], ...]` |
| `cam.keys: { t, p, look, mm, on }` | place, target and lens. `on: 'lead'` or `'bars'` counts `[right, up, ahead]` from the bike; `lk: 1` stands still and looks at Rosie |
| `cam.f`, `hand`, `bank`, `log`, `leave` | depth of field, hand shake, leaning with the bike, falling evenly by height, when the camera leaves her eyes |
| `lead: { ride: { pts, speed, start }, hero, dock, how }` | her road and speed, and her own actions (`hire`, `go`, `wheelie`) with their times |
| `cues`, `crowd`, `pigeons`, `traffic`, `gap`, `empty` | vehicles on cue, people in a square, birds and when they rise, how busy, clear road ahead, places kept free |
| `build`, `dress`, `free`, `cloud`, `lights` | film props (`src/film/props.js`), any game model, the dock she empties, cloud to fall through, city lights from the air |

## How it works

- `src/film.js` stages a shot and draws it. `src/film/track.js`: curves and roads. `camera.js`: the lens. `look.js`: hours and the print. `lead.js`: Rosie. `town.js`: a settled, detailed town. `actors.js`: extras.
- The game steps at exactly 1/60 s. Camera, Rosie and extras are plain functions of time, and traffic is read between two steps, so each final frame is the average of 12 moments with the shutter open for half the frame. The same 12 pictures give smooth edges and a real lens blur.
- `Star` in `lead.js` is the only place that knows `src/hero.js`.
- A shot does not depend on when it is filmed: no clock in it shows London's own hour, `?film` never asks for live roads or weather, and `Town.reset` winds back what ran on while the game was loading.

## The riders of the landing page

`src/film/riders.js` has six more shots (`r-soho` ...) and pictures of six places (`s-soho` ...), made by `tools/riders.mjs` and shown in a browser by name: `?film=r-soho`. They are not part of the launch film. `lead.who` puts one of the crowd on the bike (`src/film/cyclist.js`): `who` and `pal` from `src/people/cast.js`, `seed` for a manner of their own, `tall` for legs that do not reach the pedals, `hem` to take up a coat too long to pedal in. `lead.gear` is how fast they pedal, `snug` below 1 starts shadows right at the tyres, and `halo` is the red glow round lamps. After changing a rider, a place or the pose, film them again.
- `tools/score.py` reads the cut, so music and street sound follow when a shot changes length. Every shot opens a bar, so any whole number of beats works. Voices: put a recording at `work/film/voices/<id>.wav`; the ids and lines are in `VOICES` there.

## Extras with a part, and the film stock
`build` also takes these (`src/film/folk.js`, `src/film/props.js`):
- `['folk', [{ who, at: [x, z], yaw, L, R, has, wear, see, v, y }, ...]]`: people of the crowd posed for the shot. `L`/`R` are arms from `HOLD` in `src/people/pose.js` or from `ARMS` in `folk.js` (point, up, call, offer, arm, film, wide, clap, cheer, wave, toss, shoo); `has` also knows `tulips`, `tulipsL`, `pinks`; `wear` changes colours by slot; `see` is a place or a function of time; `y: 0` stands on the road.
- `['gulls', [[x, y, z, heading, speed, bank], ...]]`, `['board', x, z, yaw, [big word, lines...]]`, `['prune', [[x, z, radius], ...]]` (street trees out of the camera's way).
- `['grade', { con, sat, cool, warm, bloom, key }]`: the look of this shot, and an eye that settles at once, so that exposure does not depend on how fast the machine draws. `sun: { az, el, si, exp }` also sets the sun's strength and the exposure.

## Voices: credit
The film's 29 spoken lines are machine-made with **Kokoro-82M** by hexgrad (Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M), run locally. They are not recordings of real people. The voices are only in the film, not in the game, so the game's credits do not list them.
