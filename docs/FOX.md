# Fox Mode

A red fox (*Vulpes vulpes*) as an alternative to the hire bike. No fares, no docking, no bell.

## Getting in and out
After dark, by a dock, ring the bell three times within five seconds. The prompt "Reject modernity. Return to fox." stays for fifteen seconds while she is by that dock; `E` (or a tap) accepts it, and riding on declines it. After that, Transport appears in the menu under Ride. `E` at any dock, or the menu, puts you back on the bike. A new visit always starts on the bike.

## How it fits in
- `src/fox/fox.js` moves the fox, draws it, holds the camera and keeps its progress. It takes over the bike's place in the world (`bike.pos`, `yaw`, `v`, `camYaw`), so the map, traffic, sights, plaques and sound follow it as they follow the bike. While the fox is out, `bike.update` and `bike.pose` are not called, and `bike.afoot` is true for the few places that need to know (`game.js`, `sound/ears.js`).
- The rider cannot be thrown off while the fox is out. A car that it runs into brakes and the fox bounces off; people step round it and do not fall. `traffic.fox` and `people.fox` say so to `crash.js` and `people.js`.
- Other riders are not told about the fox: they see a cyclist. Nothing knocks a fox off, so it knocks nobody off either and is not drawn into tag, like whoever chose "Leave me be". Whoever turns into a fox during a round is let go by the server after up to 12 seconds, the same as somebody who docks or looks at the map for that long, and can still lose if time runs out before. Its scream is heard by its own rider only, though people on the pavement step aside.
- On a smart trainer, pedalling makes it run. Sprinting takes `Shift`, or the button on a touchscreen.
- The bike's lamp goes dark but is moved to the scene, not hidden: one light fewer would rebuild every shader.
- The model is `src/models/red_fox.js`, the fox that already walks London at night. It has a gallop (`state.gallop`) and can count its own strides (`state.stride`), which a fox that keeps changing speed needs. The playable copy is painted a brighter orange and has more tail. It is built only when the offer is made, or after the opening for whoever has already unlocked it.
- `src/fox/feats.js` lists the achievements and what is in the bins.

| | |
|---|---|
| Run, sprint | 12 and 35 km/h |
| Camera | about 80 cm up, 1.7 m behind and a little to the right, so that the fox does not hide what it is after; 35 cm through its eyes (`V`) |
| Width against walls | 40 cm, so it fits where a bike does not |

## What there is to do
- **Chicken bones:** 60, placed by the same rule as the golden bells but in other lanes. Bells are put away while the fox is out, and bones while the bike is.
- **Deliveries:** the six food errands under Jobs. The food waits at the door and the fox starts about 320 m away. Medals and best times belong to the rider and are not touched.
- **Bins:** litter bins, wheelie bins and trade bins, `E` to scavenge. A bin stays empty until the next visit.
- **Achievements:** eight, in the menu under Fox.

Everything is saved under `fox` in the usual save, apart from the rider's progress. Sights, plaques and the startups' offices are collected for the rider, whoever runs past them. The scream is worked out in code like every other sound (`vixen0` to `vixen2` in `src/sound/cook.js`).

Test it with `node tools/test.mjs fox`, and how it stands, steps and is filmed with `node tools/test.mjs foxlook`.
