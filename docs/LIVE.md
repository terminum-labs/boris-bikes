# London as it is now

If the game has a server (`world/`), its roads follow the real ones. Closed streets have no cars, and a barrier at each way in where there is room for one. Road works stand on the pavement near where TfL reports them, cars queue where TfL reports queues, and the hire docks hold about as many bikes as they really do. Barriers and road works are solid, and stand where a bike has a way round them.

The sky is London's too. Every visit begins at London's hour, with the sun where it really stands, in the weather London has.

**Files.** `world/live.mjs` asks TfL and the airports and answers `GET /live`. `src/now.js` works out the sun, mixes the light and sets the sky. `src/live.js` finds the game's streets that TfL means and puts up the barriers. `Traffic.follow()` in `src/traffic.js` makes the cars obey.

| What | Where it comes from | Real or a guess |
|---|---|---|
| Closed streets | TfL `/Road/all/Street/Disruption` | Real |
| Road works and queues | TfL `/Road/all/Disruption` | The place is real. How much slower the cars go is our guess from TfL's word for it (minimal, moderate, serious, severe) |
| Bikes at the docks | TfL `/BikePoint` | Real, in proportion: our docks are often shorter. One space always stays free, so that every ride can end |
| How busy it is | Tables in `world/live.mjs`, by London's hour and weekday | **A guess.** TfL's open feeds do not count cars |
| No buses on Christmas Day | The calendar | Real |
| The hour, sunrise and sunset, where the sun stands | Worked out in `src/now.js` | Real, to the minute. Needs no server |
| Rain, cloud, fog, wind, warmth | Half-hourly weather reports (METAR) of London City Airport, or of Heathrow if that is missing or older than two hours, by way of the US Aviation Weather Center | Real, but measured 11 km east of Trafalgar Square. Showers can differ |
| How the light looks at each height of the sun | `LIGHT` in `src/now.js` | Mixed from the game's own four hours |
| The moon | | Not real: always in the same place |

**How it behaves**

- TfL is asked only when somebody plays: at most every three minutes for roads and every minute for docks, however many are riding, and again after 30 seconds if it did not answer. Games ask the server every five minutes or so, and after a minute if something was missing.
- Nobody waits for TfL: the ride starts without it, and the server answers after three seconds at most, with TfL's last word or without that part. If TfL does not answer, its last word counts for half an hour, in which a closure still begins and ends at its hour. If the server does not, neither does its last answer count for longer. Without a server nothing changes at all.
- No barrier stands on a crossing, in a parked car, in the mouth of a street that is still open or where oncoming cars need the room. It then stands a little further in, or not at all.
- Barriers and road works appear, and bikes at the docks come and go, only out of the rider's sight (also when she looks back) or at least 95 m away, unless she has just arrived, and never within 6 m of her. What is done in reality is taken away at once.
- Cars that are inside a street when it closes drive out of it. No others go in.
- Everybody sees the same closures, but the single cars are still each player's own.
- Under Menu, Traffic, "As in London now" switches it on or off. Whoever had chosen less traffic before keeps that.

**The sky**

- Big Ben and Fortnum's clock show London's time, wherever the player is. Big Ben strikes the real hour, for all riders at the same moment, and a short notice says which.
- The sun is moved about once a minute at dawn and dusk, and less often by day. Sun, clouds and weather go to their next state over five seconds (`Sky.leave` in `src/sky.js`), so nothing jumps while riding. What the rider chooses in the menu or with T comes at once, and so does a sun that shines and has moved more than 3 degrees, as after hours in a hidden tab.
- Under a closed cloud, in rain and in fog (less than 1000 m to see) there is no sun: no disc, no shadows, no glare on a wet road.
- If the server falls silent, `src/live.js` drops its last answer after a while and the weather goes back to dry.
- From the air fog is thin, or the city map could not be read.
- After rain the road stays wet for a while if the report says so. Umbrellas and the sound of rain go with falling rain, not with a wet road. Fog is as thick as the airport can see. Snow is said in words, but falls as rain.
- Without a server, or without a report, the hour and the sun are still real and it stays dry.
- Menu and the T key can choose another hour or weather, for this visit only.
- Tools and tests ride on a dry morning, unless `play({ now: true })`. `node tools/test.mjs sky` goes through the other states. In the console, `LDN.now.fixed = Date.parse('2026-06-21T20:00Z'); LDN.A.weather()` shows any moment.

**Settings of the server.** `TFL_KEY`: a free app key from https://api-portal.tfl.gov.uk, for more questions a minute. It works without one. `LIVE=off` switches it all off. `LIVE_FROM` is another address than TfL's, for tests.

**Trying it.** `npm run dev` asks TfL by itself. `?live=off` in the address leaves it out. In the console, `LDN.real.data` is the last answer; change it and call `LDN.real.apply()`. `node tools/test.mjs roads` checks all this with pretended closures.
