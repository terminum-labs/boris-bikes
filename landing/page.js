// The page before the ride. A film of six riders, with a bus to hide each change; a ride across the map by scrolling; and a map to pick a dock from. Runs before the game's own code, which waits for self.RIDE.
addEventListener('popstate', () => location.reload()); // Back from the ride comes to this page, also after a reload. Out here it keeps nothing of the page alive
self.RIDE = new Promise(ride => {
  const html = document.documentElement, land = document.getElementById('land');
  if (!html.classList.contains('land')) { land.remove(); self.FROM = history.state?.from; return ride(); } // a friend's link, ?ride and the like go straight in, and a reload to where the ride began. Every picture of the page is lazy, so that nothing is fetched for them
  const DAY = /*DAY*/null, $ = s => land.querySelector(s), $$ = s => [...land.querySelectorAll(s)], clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData, small = matchMedia('(max-width: 860px)'), slim = matchMedia('(max-width: 560px)') /* gets the films cut upright */, phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  if (!still) land.classList.add('moving'); const off = new AbortController(), on = (what, name, f, o) => what.addEventListener(name, f, { ...o, signal: off.signal }); // everything that would outlive the page goes through here, or the ride would carry the page along
  const ends = []; // and whatever watches what is in view

  // ---------- the film
  const film = $('.film'), bus = $('.bus'), poster = $('.film picture img'), faces = $$('.day button'), hold = $('.hold'), from = $('.go .from'), src = i => `./landing/ride-${DAY[i].id}${slim.matches ? '-s' : ''}`, next = () => (now + 1) % DAY.length;
  let [front, back] = $$('.film video'), now = 0, busy = false, want = null, held = false, seen = true, gone = false, chosen = null, picked = null /* the rider somebody clicked: the films may move on, but the ride starts there */, av1 = !!front.canPlayType('video/mp4; codecs="av01.0.09M.10"'), over = Infinity /* when a still picture has been up for long enough */;

  const tell = () => { from.innerHTML = 'You set off from <b></b>, in London’s real light and weather.'; from.firstElementChild.textContent = chosen ? chosen[0].split(',')[0] : DAY[picked ?? now].place; faces.forEach((b, k) => b.setAttribute('aria-pressed', k === (picked ?? now))); };
  const mark = i => { now = i; faces.forEach((b, k) => b.style.setProperty('--ran', k < i ? 1 : 0)); tell(); };
  const file = i => src(i) + (DAY[i].fine && av1 ? '-av1' : '') + '.mp4', playing = () => front.classList.contains('on');
  /** Gets a film ready behind the one that is playing. Resolves to false if it cannot be had, or if another one is wanted before it is there. */
  const load = i => {
    const v = back; if (v.i === i && v.ready && !v.error) return v.ready; v.end?.(false); v.i = i; v.preload = 'auto';
    return v.ready = new Promise(ok => {
      const end = v.end = r => { clearTimeout(late); v.oncanplaythrough = v.onerror = v.end = null; if (!r) v.ready = null; ok(r); }, late = setTimeout(() => end(v.readyState > 2), 12000);
      v.oncanplaythrough = () => end(true); v.onerror = () => { if (!v.src.endsWith('-av1.mp4')) return end(false); av1 = false; v.src = file(i); v.load(); }; v.src = file(i); v.load();
    });
  };
  let raf = 0, ran = 0; const go = () => { if (held || !seen || document.hidden || gone) return; if (playing()) front.play().catch(() => {}); raf ||= requestAnimationFrame(tick); };
  const swap = i => { back.classList.add('on'); front.classList.remove('on'); front.onerror = null; front.pause(); [front, back] = [back, front]; back.ready = poster.next = null; hold.hidden = false; front.onerror = () => { if (front.src.endsWith('-av1.mp4')) av1 = false; const i = now; picture(i).then(ok => { if (!ok && !gone && !busy && now === i) change(next()); /* unless somebody is on the way already */ }); }; mark(i); go(); if (front.error) front.onerror(); }; // it may have broken while the bus was coming
  /** Without a film a rider is shown as a picture for a while. False if that is missing as well, as the old files are after a new version. */
  const picture = async i => { const p = new Image(); poster.next = p.src = src(i) + '.webp'; try { await Promise.race([p.decode(), new Promise((_, no) => setTimeout(no, 12000))]); } catch { return false; } if (gone || poster.next !== p.getAttribute('src')) return true; poster.previousElementSibling?.remove(); poster.src = poster.next; poster.alt = `Somebody rides a hire bike: ${DAY[i].place}`; front.classList.remove('on'); front.pause(); over = performance.now() + 8000; mark(i); return true; };
  /** The bus goes by, and behind it somebody else is riding. */
  const pass = async i => { back.currentTime = 0; const W = film.clientWidth, B = bus.offsetWidth, ms = 1900; bus.style.visibility = 'visible'; const run = bus.animate([{ transform: `translateX(${W}px)` }, { transform: `translateX(${-B}px)` }], { duration: ms, easing: 'cubic-bezier(.35, .3, .65, .7)' }); await Promise.all([run.finished.catch(() => {}), new Promise(ok => setTimeout(() => { if (!gone) swap(i); ok(); }, ms / 2))]); bus.style.visibility = 'hidden'; };
  async function change(i) {
    if (busy) { want = i; return; } if (i === now && playing()) return; busy = true; want = null; faces[i].classList.add('wait'); const ok = await load(i); faces[i].classList.remove('wait'); if (gone) return;
    if (want === null || want === i) { if (ok) await pass(i); else if (!await picture(i)) { over = Infinity; /* nothing of that rider is there: whoever is seen now stays, until somebody clicks */ if (playing()) { front.currentTime = 0; go(); } } } if (gone) return;
    busy = false; const w = want; want = null; if (w !== null && w !== now) return change(w); load(next());
  }
  const tick = () => { // only while there is something to see
    raf = 0; if (gone || held || !seen) return; raf = requestAnimationFrame(tick); if (!playing()) { if (performance.now() > over && !busy) change(next()); return; } if (!front.duration) return;
    const r = Math.round(clamp(front.currentTime / (front.duration - .3)) * 200) / 200; if (r !== ran) faces[now].style.setProperty('--ran', ran = r); /* half a pixel at a time */ if (front.duration - front.currentTime < 1.05 && !busy) change(next());
  };
  faces.forEach((b, i) => b.onclick = () => { picked = i; drop(); tell(); if (still) return picture(i); if (held) hold.click(); change(i); });
  let begun = new Promise(ok => document.readyState === 'complete' ? ok() : on(self, 'load', ok, { once: true })).then(() => document.hidden && new Promise(ok => on(document, 'visibilitychange', ok, { once: true }))); // a tab opened in the background waits until somebody looks
  if (!still) {
    const first = async () => { const ok = await load(0); if (gone || busy) return; if (ok) swap(0); else { over = performance.now() + 8000; go(); } setTimeout(() => { if (!busy && !gone) load(next()); }, 2500); };
    begun = begun.then(first);
    hold.onclick = () => { held = !held; hold.textContent = held ? 'Play' : 'Pause'; held ? front.pause() : go(); }; const care = () => seen && !document.hidden ? go() : front.pause(); on(document, 'visibilitychange', care);
    const watch = new IntersectionObserver(L => { seen = L.at(-1).isIntersecting; care(); }, { threshold: .15 }); watch.observe(film); ends.push(watch);
  }


  /** Resolves whenever no film is on its way: START (vite.config.js) fetches the game's code and map in between. A film that could play through may still need all of a slow line, so this waits for its last byte. Not for those who save data, and not on phones. */
  if (!phone && !navigator.connection?.saveData && !matchMedia('(prefers-reduced-data: reduce)').matches) self.LULL = async () => { await begun; while (!gone && $$('video').some(v => v.networkState === v.NETWORK_LOADING)) await new Promise(ok => setTimeout(ok, 100)); };

  // ---------- across the map. Units are ten metres, as in map.json; the picture is drawn anew for every step of the scroll
  const across = $('.across'), stage = $('.stage'), town = $('.town'), stops = $$('.stops li'), km = $('.km b'), plate = $('.stage .tag'), head = $('.head'), input = $('#dock'), parked = $('.parked'), road = $('.road');
  let step = () => {}, size = step, again = step, wait = 0; // these do something once the map is here
  let find = () => { if (!input.value.trim()) return true; input.setCustomValidity('The docks are still on their way. Try again in a moment'); input.reportValidity(); return false; };
  const valid = () => input.setCustomValidity(''), drop = () => { chosen = null; input.value = ''; valid(); plate.hidden = true; again(); }, ask = () => { wait ||= requestAnimationFrame(scrolled); }; input.oninput = valid;
  const chart = ({ docks: DOCKS, more /* those of East London, past the edge of this map: by name only */, river, route, parks }) => {
    const g = town.getContext('2d'), RIVER = new Path2D(river), PARKS = new Path2D(parks.parks), LAKES = new Path2D(parks.lakes), HYDE = new Path2D('M-213-57L-203-20V42H-425V-31Z') /* the part of the park that lies outside the game */, ROADS = new Path2D(), L = route.line, at = [0];
    for (const c of route.roads) { let x = c[0], y = c[1]; ROADS.moveTo(x, y); for (let i = 2; i < c.length; i += 2) ROADS.lineTo(x += c[i], y += c[i + 1]); } for (let i = 1; i < L.length; i++) at.push(at[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const LEN = at.at(-1);
    const point = k => { const s = clamp(k) * LEN; let i = 1; while (i < L.length - 1 && at[i] < s) i++; const f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); return [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * f, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * f, i]; };
    // the light of the map: share of the way, then ground, river, streets, words, parks
    const LIGHTS = [[0, 0xdfe8ea, 0xa9c8d8, 0xffffff, 0x15222c, 0xc3dcbf], [.3, 0xe6ead9, 0x97bfd4, 0xffffff, 0x18222a, 0xbdd8a0], [.56, 0xf6dcb4, 0xd9b48a, 0xfff3dc, 0x2e1a0a, 0xd3c383], [.78, 0xb06a62, 0x5d4a72, 0xd08f7c, 0xfff4e6, 0x8a6355], [1, 0x131b2e, 0x273a61, 0x34415f, 0xf2f4fa, 0x15302f]], hex = v => [v >> 16, v >> 8 & 255, v & 255], tint = k => { let i = 0; while (i < LIGHTS.length - 2 && LIGHTS[i + 1][0] < k) i++; const a = LIGHTS[i], b = LIGHTS[i + 1], f = clamp((k - a[0]) / (b[0] - a[0])); return [1, 2, 3, 4, 5].map(n => { const p = hex(a[n]), q = hex(b[n]); return `rgb(${p.map((v, j) => Math.round(v + (q[j] - v) * f))})`; }); };
    const PARTS = [['Hyde Park', -252, 2], ['Chelsea', -281, 222], ['Belgravia', -180, 111], ['Mayfair', -134, -22], ['Soho', -41, -66], ['Covent Garden', 32, -42], ['South Bank', 91, 28], ['The City', 264, -72], ['Bankside', 202, 17], ['Pimlico', -62, 211], ['St James’s', -41, 58], ['Battersea Park', -200, 322], ['Kensington', -350, 106], ['Lambeth', 84, 150], ['Holborn', 70, -109]];
    let W = 0, H = 0, R = 1, view = { x: 0, y: 0, k: 1 }, p = -1, near = null, wide = 0, K = 0, O = 0, turning = false; // K, O: what is drawn now; turning: the little rider still leans into the new direction
    size = () => { p = -1; const r = Math.min(2, devicePixelRatio || 1), w = town.clientWidth, h = town.clientHeight; if (r === R && w === W && h === H) return; R = r; W = w; H = h; town.width = W * R; town.height = H * R; };
    const line = (n, to) => { g.beginPath(); g.moveTo(...L[0]); for (let i = 1; i < n; i++) g.lineTo(...L[i]); g.lineTo(to[0], to[1]); };
    function draw(k, out) { // k: share of the way; out: 0 beside the rider, 1 the whole town
      K = k; O = out; const [x, y, i] = point(k), all = small.matches ? Math.min(W / 800, H * .56 / 400) : Math.min(W / 850, H / 520), close = Math.max(W, 700) / (small.matches ? 230 : 330), s = close * (all / close) ** out, fx = W * (small.matches ? .5 : .7) * (1 - out) + W / 2 * out, fy = H * (small.matches ? .34 : .5) * (1 - out) + H * (small.matches ? .3 : .41) * out, cx = x + (18 - x) * out, cy = y + (62 - y) * out; view = { x: fx - cx * s, y: fy - cy * s, k: s }; const [ground, water, streets, ink, grass] = tint(k);
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = ground; g.fillRect(0, 0, town.width, town.height); g.setTransform(s * R, 0, 0, s * R, view.x * R, view.y * R); g.lineJoin = g.lineCap = 'round'; g.fillStyle = grass; g.fill(PARKS, 'evenodd'); g.fill(HYDE); g.fillStyle = water; g.fill(LAKES, 'evenodd'); g.fill(RIVER); g.strokeStyle = streets; g.lineWidth = Math.max(1.6, .9 / s); g.stroke(ROADS);
      if (!small.matches || out < .5) { g.fillStyle = ink; g.globalAlpha = .62; g.textAlign = 'center'; g.font = `700 ${(small.matches ? 18 : 28 - 9 * out) / s}px 'Archivo Narrow', 'Arial Narrow', sans-serif`; for (const [n, a, b] of PARTS) g.fillText(n, a, b); g.globalAlpha = 1; }
      g.strokeStyle = ink; g.globalAlpha = .5; g.lineWidth = 2.4 / s; g.setLineDash([.1, 8 / s]); line(L.length - 1, L.at(-1)); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; // the way still to go
      g.fillStyle = k > .7 ? '#ffca5c' : '#c8102e'; const r = (small.matches ? 2.4 : 3.2) / s * (1 + .5 * (1 - out)); g.beginPath(); for (const d of DOCKS) { g.moveTo(d[1] / 10 + r, d[2] / 10); g.arc(d[1] / 10, d[2] / 10, r, 0, 7); } g.fill();
      g.strokeStyle = '#f7f5ee'; g.lineWidth = 11 / s; line(i, [x, y]); g.stroke(); g.strokeStyle = '#c8102e'; g.lineWidth = 6.5 / s; g.stroke();
      const q = near || chosen; if (q && out > .9) { g.beginPath(); g.arc(q[1] / 10, q[2] / 10, 10 / s, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 5 / s; g.strokeStyle = '#c8102e'; g.stroke(); }
      turning = out < .98 && rider(x, y, i, s, 1 - out); stage.style.setProperty('--ink2', ink); across.style.background = ground;
    }
    /** The bike from above: two wheels, bars and a yellow coat. True while it has not turned all the way. */
    function rider(x, y, i, s, a) { const u = L[Math.max(0, i - 2)], v = L[Math.min(L.length - 1, i + 1)], turn = Math.atan2(v[1] - u[1], v[0] - u[0]), left = rider.a === undefined ? 0 : Math.atan2(Math.sin(turn - rider.a), Math.cos(turn - rider.a)) * .82, rest = Math.abs(left) < .01 ? 0 : left; g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(1.25 / s, 1.25 / s); g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fillStyle = '#c8102e'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#f7f5ee'; g.stroke(); g.rotate(rider.a = turn - rest); g.strokeStyle = '#14161a'; g.lineWidth = 4; g.beginPath(); g.moveTo(-18, 0); g.lineTo(18, 0); g.stroke(); g.strokeStyle = '#f7f5ee'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, -9); g.lineTo(10, 9); g.stroke(); g.fillStyle = '#f0a21c'; g.beginPath(); g.ellipse(-3, 0, 7, 9.5, 0, 0, 7); g.fill(); g.fillStyle = '#e9c98a'; g.beginPath(); g.arc(0, 0, 4.6, 0, 7); g.fill(); g.restore(); return rest !== 0; }
    const SPAN = [.06, .8], CARD = .055; // which part of the scrolling is the ride, and how long a picture stays
    step = () => { // where the page is
      const r = across.getBoundingClientRect(), o = clamp(-r.top / Math.max(1, r.height - innerHeight)); if (still) { if (p < 0) { p = 1; draw(1, 1); if (chosen) show(chosen); } return; } if (r.top > innerHeight || r.bottom < 0) return; if (o === p && !turning) return; const same = o === p, fresh = p < 0; p = o;
      // slower at each stop, so that there is time to look
      const t = clamp((o - SPAN[0]) / (SPAN[1] - SPAN[0])), n = route.stops.length - 1, u = Math.min(n - 1, Math.floor(t * n)), f = ease(clamp((t * n - u - .16) / .68)), k = route.stops[u][1] + (route.stops[u + 1][1] - route.stops[u][1]) * f, out = wide = ease((o - .84) / .1); if (fresh || turning || k !== K || out !== O) draw(k, out); /* not while the ride waits at a stop */ if (turning) ask(); if (same) return;
      km.textContent = (route.km * k).toFixed(1); $('.km').style.opacity = 1 - out; head.style.opacity = 1 - ease((o - .02) / .05); head.style.transform = `translateY(${-60 * ease((o - .02) / .06)}px)`; stage.classList.toggle('free', out > .9); if (out < .9) { near = null; plate.hidden = true; } else if (near || chosen) show(near || chosen);
      stops.forEach((li, i) => { const c = SPAN[0] + (SPAN[1] - SPAN[0]) * i / n, a = ease((o - (c - CARD)) / .03), b = ease((o - (c + CARD * (i === n ? .75 : .7))) / .03), on = a * (1 - b); li.style.visibility = on > .01 ? 'visible' : 'hidden'; if (on <= .01) return; li.style.opacity = on; li.style.transform = `translateY(${(1 - a) * 90 - b * 70}px)`; li.firstChild.style.clipPath = `inset(${(1 - a) * 100}% 0 0)`; });
    };
    // ---------- the docks
    const show = d => { plate.hidden = false; const [a, ...b] = d[0].split(', '); plate.textContent = a; if (b.length) plate.append(Object.assign(document.createElement('small'), { textContent: b.join(', ') })); const x = view.x + d[1] / 10 * view.k, y = view.y + d[2] / 10 * view.k + (still ? town.offsetTop : 0), w = plate.offsetWidth, h = plate.offsetHeight; plate.style.transform = `translate(${clamp(x - w / 2, 10, stage.clientWidth - w - 10)}px, ${y - h - 20 < 10 ? y + 20 : y - h - 20}px)`; };
    const closest = e => { const r = town.getBoundingClientRect(), x = (e.clientX - r.left - view.x) / view.k * 10, y = (e.clientY - r.top - view.y) / view.k * 10; let b = null, bd = 34 / view.k * 10; for (const d of DOCKS) { const q = Math.hypot(d[1] - x, d[2] - y); if (q < bd) { bd = q; b = d; } } return b; }, open = () => still || wide > .9;
    again = () => draw(K, O);
    const choose = d => { chosen = d; picked = near = null; input.value = d[0]; valid(); show(d); again(); tell(); }, LIST = [...DOCKS, ...more].sort((a, b) => a[0] < b[0] ? -1 : 1), plain = t => t.toLowerCase().replace(/[.,'’]/g, '').trim(); $('#docks').append(...LIST.map(d => Object.assign(document.createElement('option'), { value: d[0] })));
    input.oninput = () => { valid(); const v = plain(input.value), d = LIST.find(d => plain(d[0]) === v); if (d) choose(d); else if (chosen) { chosen = null; plate.hidden = true; again(); tell(); } };
    find = () => { const v = plain(input.value); if (!v || chosen) return true; const N = LIST.map(d => plain(d[0])), i = N.findIndex(n => n.startsWith(v)), d = LIST[i < 0 ? N.findIndex(n => n.includes(v)) : i]; if (d) choose(d); else { input.setCustomValidity('There is no dock with that name'); input.reportValidity(); } return !!d; }; // part of a name will do
    town.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || !open()) return; const d = closest(e); if (d === near) return; near = d; const q = d || chosen; q ? show(q) : plate.hidden = true; again(); }); town.addEventListener('pointerleave', () => { if (!near) return; near = null; chosen ? show(chosen) : plate.hidden = true; again(); }); town.addEventListener('click', e => { const d = open() && closest(e); if (d) choose(d); });
    $('.pick').addEventListener('focusin', () => { if (!open()) scrollTo(0, scrollY + across.getBoundingClientRect().bottom - innerHeight); }); /* reached with the Tab key: ride on to the whole map */ size(); scrolled(); input.oninput(); // a name may be there already
  };

  // ---------- everything that answers to scrolling
  const scrolled = () => { wait = 0; if (gone) return; step(); if (!still) { const r = road.getBoundingClientRect(), k = clamp((innerHeight - r.top) / (Math.min(innerHeight * .75, r.height + 60))); if (r.top < innerHeight) parked.style.transform = `translateX(${(1 - (1 - (1 - k) ** 3)) * 100}vw)`; } };
  on(self, 'scroll', ask, { passive: true }); on(self, 'resize', () => { size(); ask(); }); scrolled(); document.fonts?.ready.then(() => { size(); ask(); });
  const chartAt = './landing/map.json', get = () => fetch(chartAt, { priority: 'low', signal: off.signal }).then(r => { if (!r.ok) throw r.status; return r.json(); }); get().catch(get).then(D => gone || chart(D)).catch(e => { if (gone) return; console.warn('no map', e); land.classList.remove('moving'); town.hidden = $('.pick').hidden = true; }); // without it the page is a plain one, all of it below one another
  const eyes = new IntersectionObserver(L => { for (const e of L) { if (e.isIntersecting) e.target.classList.add('seen'); const v = e.target.querySelector('video'); if (still) continue; if (e.isIntersecting) { if (!v.src) { v.onplaying = () => v.classList.add('on'); v.src = v.dataset.src; } v.play().catch(() => {}); } else v.pause(); } }, { threshold: .2 }); for (const f of $$('.shots figure')) eyes.observe(f); ends.push(eyes);

  // ---------- off we go
  const start = () => {
    if (gone) return; gone = true; self.LULL = null; off.abort(); for (const e of ends) e.disconnect(); self.SINCE = performance.now(); const [x, z, to] = DAY[picked ?? now].at; self.FROM = chosen ? [chosen[1], chosen[2], undefined, true] : [x, z, to, picked !== null]; // the last says that somebody asked for this very place
    const q = new URLSearchParams(location.search); q.set('ride', ''); history.pushState({ from: self.FROM }, '', '?' + q.toString().replace(/\bride=(?=&|$)/, 'ride')); // so that a reload goes back to the ride
    for (const v of $$('video')) { v.onerror = null; v.end?.(false); v.pause(); v.removeAttribute('src'); v.load(); } html.classList.remove('land'); land.remove(); scrollTo(0, 0); document.getElementById('view').focus({ preventScroll: true }); ride();
  };
  for (const b of $$('.ride[type=button]')) b.onclick = start; $('.find').onsubmit = e => { e.preventDefault(); if (find()) start(); }; tell();
  if (phone) { // for now the city needs more memory than most phones have
    const link = location.origin + location.pathname, note = $('.note'); note.hidden = false; note.textContent = 'Made for a computer for now. You can try it here, but many phones run out of memory.'; from.hidden = true;
    const b = $('.go .ride'), a = Object.assign(document.createElement('a'), { textContent: 'Try it on this phone', href: '?ride' }); a.onclick = e => { e.preventDefault(); start(); }; $('.go').append(a); b.textContent = 'Send it to my computer'; b.onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Boris Bikes', url: link }); else { await navigator.clipboard.writeText(link); b.textContent = 'Link copied'; } } catch (e) { if (e.name !== 'AbortError') note.textContent = 'Open this on a computer: ' + link; } }; for (const q of $$('main .ride')) q.textContent = 'Try it on this phone';
  }
});
