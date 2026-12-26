# The map in pieces
The centre loads before the first ride, as it always has. Every other part of London is a **piece**: files of its own in `public/data/<id>/`, loaded behind the ride once the rider is 1.5 km from it, or first thing if they land there from the map. East London (`east`) is the first.

The loading is in `src/pieces.js`. A piece is built next to the running game in small steps, a few milliseconds a frame, in a scene, a `World`, `Streets` and `Props` of its own. Then it joins the city in one go: every system that holds something of the whole map has a `widen()`, and `Pieces.build` calls them one after the other without a pause. Until that moment the city has not changed and the edge of the map stays where it was. If a load fails, what was built is thrown away, the ride goes on and it is tried again a minute later. Pieces load one at a time.

## Rules
- The centre knows nothing about the pieces. Building one must leave the centre's files as they are.
- A piece fits round the centre: nothing is in both. Houses that stand on the border belong to the centre, and `streets.json` lists the corners the two share (`join`).
- Long work in a piece is a generator (`src/step.js`), so that the ride never waits for it. What the walls look out on is worked out in a worker (`src/facade/survey-worker.js`).
- Whatever can fail or takes long comes before the join. A `widen()` only puts lists together: all of them have to fit in one frame. What follows from the streets of both (which way past parked cars, the paint at shared corners) is worked out before the join too, on the network that `Streets.joined()` makes beside ours.
- What a load works out stays with that load, counters too, until a `widen()` takes it: a second try must give the same city as a first.
- Landmarks of a piece have `meta.piece: '<id>'`, and the building ids in `meta.replaces` are those of the piece.
- Starts and sights go in `src/places.js` with the rest. Landing on one loads its piece first.

## Making one
1. Give it an outline in `src/outline.json` (south, west, north, east; the tools, the game and the horizon all read it), and a name and its number of docks in `src/pieces.js`. If it reaches past `BOX` in `world/live.mjs`, make that larger too, or the live roads leave it out.
2. Get the data: a Greater London extract from Geofabrik, and `tools/overture.py`. Keep both out of the repository. The scripts need Python with `osmium`, `shapely`, `duckdb`, `mapbox_earcut` and `numpy`.
3. From the root, with `PIECE=<id>` set for all of them:
```
python tools/extract.py london.osm.pbf osm.pkl
python tools/build_map.py osm.pkl overture.parquet docks.json public/data/<id> public/data
python tools/features.py osm.pkl
python tools/extras.py
node tools/kerb-ease.mjs
node tools/lane-ease.mjs
```
4. Bake what stands in the streets, in this order, and again after any change to the landmarks, starts, sights or `src/placing.js`:
```
node tools/piece-bake.mjs <id> layout
node tools/piece-bake.mjs <id> green
node tools/piece-open.mjs <id> 5
```
5. Check it. `node tools/test.mjs pieces` rides over the border, `node tools/test.mjs` loads every piece for the docks, sights, starts, lanes and plaques suites, and after a build `node tools/check-map.mjs` compares every packed file with its source, the outlines with the maps, and each layout with itself packed again. `landing/map.json` lists the docks of the pieces under `more`; `node tools/page.mjs` says if one is missing.

## What the East has
21 square kilometres in two boxes: Whitechapel, Wapping, Limehouse, Poplar and Canary Wharf, and north of them Shoreditch and Bethnal Green. 104 docks, six places to start, ten sights and four modelled landmarks: One Canada Square, Canary Wharf station, the Traffic Light Tree and St Anne's Limehouse. Other buildings have the same fronts as in the centre, chosen by what the map says of them and where they stand.
