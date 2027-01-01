# Boris Bikes: a ride through London

A 3D cycling game set in London, in the browser. Take a hire bike from one of 407 real docking stations and ride from Chelsea to Canary Wharf.

- Real streets, buildings, trees, docks and plaques, with modelled landmarks
- Deliveries, a photo album of London symbols, golden bells and a tour of startup offices
- Other people riding the same streets, if you run the shared London
- London's real hour, sunlight and weather, every time you open it: see [docs/LIVE.md](docs/LIVE.md)
- A pub you can walk into: the Dog and Duck in Soho, and the ride home afterwards: see [docs/PUB.md](docs/PUB.md)
- Five-a-side at Blackfriars, against the computer or another rider: see [docs/FOOTBALL.md](docs/FOOTBALL.md)
- East London, from Shoreditch to Canary Wharf, which loads as you ride towards it: see [docs/PIECES.md](docs/PIECES.md)
- Today's real road closures, road works and queues, and the bikes really at each dock: see [docs/LIVE.md](docs/LIVE.md)
- The Tube: ride up to any of 53 real stations, choose another, and come up there: see [docs/TUBE.md](docs/TUBE.md)
- Real Tube entrances you can walk down, onto Victoria line trains that are really running: see [docs/UNDERGROUND.md](docs/UNDERGROUND.md)
- Morning, noon, golden hour and night, dry or in the rain
- Pedal for real with a smart trainer, smart bike or power meter, see your heart rate, steer with Zwift Play and keep the ride as a .fit file: see [docs/DEVICES.md](docs/DEVICES.md)

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5199. `npm run build` writes the finished site to `dist/`.

## Put it online

It is a static site: install with `npm ci`, build with `npm run build`, publish `dist/`. It needs Node 22.12 or newer. Set `SITE_URL` to the site's full address when building (such as `https://example.com`): shared links then show the preview picture, and search engines get the page's address, a sitemap and a robots file that names it. To count visits, run your own copy of [`counter/`](counter/README.md) and set `COUNT_URL` to its address (such as `https://counter.example.com/count`); without it nothing is counted.

Let browsers revalidate `index.html` on each visit. The files in `assets/` and in the `data-*` and `landing-*` folders have versioned paths and can be cached long term. Publish them before the new page. Keep the previous build available for open tabs and roll back by restoring its page. The `Dockerfile` carries one build only: there a landing page left open reloads by itself when somebody starts to ride, but a ride in an open tab needs a reload after a new version.

To let people see each other ride, use the `Dockerfile` instead: it serves the site and the shared London from one small service. See [`world/`](world/README.md).

The build zips the map, models and code because some hosts serve files as they are. The map packer (`tools/zip.mjs`) stores steps between neighbouring values. It uses integer grid steps for coordinates that convert back to the exact original float. A point of the ground that was there before is named, not repeated. The game (`src/data.js`) restores the original bits. The data folder changes as a unit when the data, the packer or its settings in `src/data.js` change. After adding something that loads at the start, run `node tools/first.mjs` with the dev server going: it refreshes the list of models and textures fetched while the town is built. `SITE=dist node tools/test.mjs keys` tests the built copy.

The built site opens on a landing page (`landing/`, put in by `tools/landing.mjs`); the dev server starts the game at once. `?ride` in the address skips the page, and so does a friend's link. Its words are in `landing/words.mjs`, which also feeds search engines (structured data) and AI assistants (`llms.txt`), so change them there. `landing/map.json` (the river and the docks; no script makes it), `route.json` (`tools/route.mjs`) and `parks.json` (`tools/parks.mjs`) hold its map. The riders are filmed in the game: `node tools/riders.mjs film` films them (`src/film/riders.js` says who, where and in which light; it needs ffmpeg and a graphics card), `node tools/riders.mjs pictures` cuts the portraits and posters, and `node tools/bus.mjs` photographs the bus.

`W` pedals, `Shift` sprints, `A` and `D` steer, `S` brakes, `M` opens the map. The rest is under Keys in the menu.

## Test it

The tests play the real game in headless Chrome.

```bash
node tools/test.mjs docks 1/2
node tools/test.mjs report
```

Run `npm run build && node tools/check-map.mjs && node tools/check-crowds.mjs && node tools/smoke.mjs` for the game checks on every pull request. They compare every packed map section with the source data, check the bounds of moving and parked objects and start the built game through dock setup, checking for missing files and duplicate picture downloads. They need Chrome but no graphics card.

`node tools/page.mjs` plays the landing page of the build in `dist/`: its films, map and dock picker, a start from each, and what happens when files are slow or missing. It needs Chrome and `npm --prefix world ci`.

Suites: docks, sights, startups, starts, jobs, bells, plaques, photos, models, traffic, hours, keys, buttons, panels, touch, saves, speed, lanes, falls, devices, spill, crashes, stuck, roads, fox, foxlook, film, sky, pigeon, tube, steps. Large suites can be split in parts, such as `jobs 3/15`. The suites exit with an error for failed or empty runs and browser errors. The [test report](docs/TEST-REPORT.md) records a previous run.

To time the first ride, build the site and run `node tools/bench-load.mjs`. Each run opens a fresh Chrome profile at 1100 x 700 with 20 Mbps down and 35 ms latency. It reports milliseconds from navigation to Ready and the files requested from the data folder, including duplicates. Use `SITE=/path/to/other/dist` to test another build. Alternate builds on the same machine and compare medians.

## Find your way around

| Folder | What is there |
|---|---|
| `src/` | The game. `main.js` starts it; `models/` holds the London models |
| `src/film/` | The launch film, shot inside the game (`node tools/film.mjs`) |
| `public/data/` | The packed map, pictures and scans |
| `tools/` | Map building, tests and picture tools |
| `world/` | The shared London, a small service. `src/together.js` is its part in the game |
| `counter/` | The visitor counter, a separate small service. `tools/count.mjs` is its part in the page |
| `docs/` | How each part works. Read [MEMORY.md](docs/MEMORY.md) before adding shapes |

## Credits and licences

Map data, scans and textures come from many authors under open licences. Each is listed in `src/credits/`, `src/credits.js` and `src/facade/shopcredits.js`, and shown in the game under Credits. Keep those credits if you reuse anything here.

| What | Licence |
|---|---|
| Map data in `public/data/` (streets, buildings, ground, horizon and what is placed from them) | Made from © OpenStreetMap contributors and Overture Maps: [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Dock positions: Powered by TfL Open Data |
| Live closures, road works and dock bikes | Powered by TfL Open Data |
| Tube stations and lines (`src/tube/net-data.js`), live Victoria line trains, station depths and `public/data/tube/` | Powered by TfL Open Data. Contains OS data © Crown copyright and database rights and Geomni UK Map data © and database rights. Track: © OpenStreetMap contributors, ODbL 1.0 |
| Tube sounds (`public/data/tube/sound/`) | [Freesound 223836](https://freesound.org/s/223836/) by 3bagbrew, [808276](https://freesound.org/s/808276/) by JW Audio, [341269](https://freesound.org/s/341269/) by JoeDinesSound, all CC0 |
| Tube announcer (`public/data/tube/voice/`) | Ours, CC0, made with Kokoro-82M (Apache 2.0) |
| Live weather | Airport reports by way of the [Aviation Weather Center](https://aviationweather.gov) of the US National Weather Service |
| Scanned 3D models in `public/data/m/` | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) or CC0, as said in `src/credits/<id>.json` |
| Photographs of skies, surfaces and shop windows | CC0, from Poly Haven and ambientCG |
| Recordings of people getting up, in `public/data/getups.json` | From the [CMU motion capture database](http://mocap.cs.cmu.edu): free to use, also in products that are sold, but the data itself may not be resold |
| Typefaces in `src/fonts/`: Cabin and Archivo Narrow | SIL Open Font License 1.1, in the files beside them |
| Most of the football players' movements, in `public/data/football/` | [Apache License 2.0](src/polystation/football/movements-licence.txt) |
| Everything else, the game's own code included | [MIT](LICENSE) |

The build carries three.js, Jolt Physics and meshoptimizer, all MIT. `npm run build` writes their notices, and those of the typefaces and the football, to `dist/licences.txt`.

Pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

Company names in the startup tour belong to their owners, who are not connected with this project.
