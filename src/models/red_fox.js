// Urban red fox. Lofted body with a painted fur texture, ragged tufts on the outline, and legs solved from where the paws are.
export const meta = {
  id: 'red_fox', name: 'Red fox',
  about: 'Foxes have lived in London since the 1930s. At a trot the hind paw lands in the print the front paw has just left.',
  kind: 'animal',
  demo: { speed: 1.8 },
};

// leg geometry at rest, in the fox's own space (front is -z). P pivot, K lower joint, F paw on the ground: [y, z]
const FRONT = { P: [.285, -.150], K: [.100, -.152], F: [.012, -.160], x: .040 };
const HIND = { P: [.300, .150], K: [.196, .104], F: [.012, .176], x: .040 };
const ang = (y, z) => Math.atan2(-z, -y);
for (const L of [FRONT, HIND]) { const [p, k, f] = [L.P, L.K, L.F]; L.a = Math.hypot(k[0] - p[0], k[1] - p[1]); L.b = Math.hypot(f[0] - k[0], f[1] - k[1]); L.t1 = ang(k[0] - p[0], k[1] - p[1]); L.t2 = ang(f[0] - k[0], f[1] - k[1]); L.t0 = ang(f[0] - p[0], f[1] - p[1]); }
const LEGS = [['fl', FRONT, -1, 0, -.012], ['fr', FRONT, 1, .5, .014], ['hl', HIND, -1, .5, .030], ['hr', HIND, 1, 0, -.012]];
const TAIL = [.332, .212], HEAD = [.408, -.268];

export function build(k, detail) {
  const { THREE, hash, clamp, lerp } = k, far = detail > 0, C = h => new THREE.Color(h);
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const RUST = C(0xb0683a), BACK = C(0x8c4c28), SAND = C(0xbd9064), WHITE = C(0xf2ebdf), GREY = C(0xc9bba6), BLACK = C(0x1e1814), SMOKE = C(0x6b4a34);
  const c = new THREE.Color();

  // ---------- fur: one small repeating texture of hairs, multiplied by the colour of each vertex
  const hairs = (g, w, h) => {
    g.fillStyle = '#d6d6d6'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 1500; i++) { const x = hash(i, 1) * w, y = hash(i, 2) * h, l = 16 + hash(i, 3) * 34, b = (hash(i, 4) - .5) * 9, v = hash(i, 5), q = Math.round(v < .4 ? 150 + v * 130 : 205 + v * 50); g.strokeStyle = `rgba(${q},${q},${q},.55)`; g.lineWidth = .8 + hash(i, 6) * 1.5; for (const X of [x - w, x, x + w]) for (const Y of [y - h, y]) { g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X, Y + l * .6, X + b, Y + l); g.stroke(); } }
  };
  const fur = list => { const d = k.decal(k.merge(list.flat(3).filter(Boolean)), 256, 256, hairs, { key: 'red_fox-fur', rough: .92 }), m = d.mat; m.vertexColors = true; m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.bumpMap = m.map; m.bumpScale = 1.2; m.polygonOffset = false; m.userData.noShadow = false; m.name = 'fur'; return d; };

  // ---------- loft: keys [y, z, half width, up, down, x] along a path in the yz plane. ref 'y' (back is up) or 'z' (front is up)
  const cr = (a, b, d, e, t) => .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t);
  function loft(keys, n, seg, color, { ref = 'y', sq = 1, flow = 1, around = 4, tile = .13 } = {}) {
    if (far) { n = Math.max(3, Math.round(n * .42)); seg = Math.max(5, Math.round(seg * .42)); }
    const K = i => keys[clamp(i, 0, keys.length - 1)], at = t => { const s = clamp(t, 0, 1) * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(s)), f = s - i; return [0, 1, 2, 3, 4, 5].map(q => { const v = [K(i - 1), K(i), K(i + 1), K(i + 2)].map(r => r[q] ?? 0), o = cr(...v, f); return q > 1 && q < 5 ? Math.max(.0005, o) : o; }); };
    const ev = (t, a) => { const p = at(t), u = at(t - .02), v = at(t + .02); let ty = v[0] - u[0], tz = v[1] - u[1]; const l = Math.hypot(ty, tz) || 1; ty /= l; tz /= l; let ny = tz, nz = -ty; if ((ref === 'y' ? ny : -nz) < 0) { ny = -ny; nz = -nz; } const cs = Math.cos(a), sn = Math.sin(a), e = r => Math.sign(r) * Math.abs(r) ** sq, r = (sn > 0 ? p[3] : p[4]) * e(sn); return { x: p[5] + p[2] * e(cs), y: p[0] + ny * r, z: p[1] + nz * r, cs, sn, t, T: [0, ty, tz], N: [0, ny, nz], cy: p[0], cz: p[1], cx: p[5] }; };
    const R = []; for (let i = 0; i <= n; i++) { const r = []; for (let j = 0; j < seg; j++) r.push(ev(i / n, (j + (i % 2) * .5) / seg * Math.PI * 2)); R.push(r); }
    // capped ends
    for (const e of [0, n]) { const q = ev(e / n, 0); R[e === 0 ? 'a' : 'b'] = Array.from({ length: seg }, (_, j) => ({ ...R[e][j], x: q.cx, y: q.cy, z: q.cz })); }
    const rows = [R.a, ...R, R.b], N = rows.map(r => r.map(() => new THREE.Vector3())), F = [], A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(); let vol = 0;
    const tri = (...q) => { const [a, b, d] = q.map(([i, j]) => rows[i][j % seg]); A.set(b.x - a.x, b.y - a.y, b.z - a.z); B.set(d.x - a.x, d.y - a.y, d.z - a.z); D.crossVectors(A, B); if (D.lengthSq() < 1e-16) return; vol += D.x * (a.x - a.cx) + D.y * (a.y - a.cy) + D.z * (a.z - a.cz); for (const [i, j] of q) N[i][j % seg].add(D); F.push(q); };
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const odd = i > 0 && i % 2 === 0; if (odd) { tri([i, j], [i, j + 1], [i + 1, j + 1]); tri([i, j], [i + 1, j + 1], [i + 1, j]); } else { tri([i, j], [i, j + 1], [i + 1, j]); tri([i, j + 1], [i + 1, j + 1], [i + 1, j]); } }
    const sg = vol < 0 ? -1 : 1, pos = [], nor = [], uv = [], col = [];
    let len = 0; for (let i = 1; i <= n; i++) len += Math.hypot(R[i][0].cy - R[i - 1][0].cy, R[i][0].cz - R[i - 1][0].cz); const vs = Math.max(1, len / tile) * flow;
    const push = (p, m, u, v) => { pos.push(p.x, p.y, p.z); nor.push(m.x, m.y, m.z); uv.push(u, v); color(c, p); c.toArray(col, col.length); };
    for (const r of N) for (const m of r) m.multiplyScalar(sg).normalize();
    for (const f of F) for (const [i, j] of sg < 0 ? [f[0], f[2], f[1]] : f) { const p = rows[i][j % seg]; push(p, N[i][j % seg], (j + ((i - 1) % 2 ? .5 : 0)) / seg * around, -p.t * vs); }
    const pack = () => { const g = new THREE.BufferGeometry(); for (const [name, a, s] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, s)); return g; };
    /** ragged locks of hair lying along the coat. t0..t1 along, a0..a1 round, len, half width, lift */
    const tufts = (count, t0, t1, a0, a1, ln, wd, lift, seed = 0) => { if (far) return; const V = o => new THREE.Vector3(...o); for (let i = 0; i < count; i++) {
      const t = lerp(t0, t1, (i + hash(i, seed + 11)) / count), a = lerp(a0, a1, hash(i, seed + 12)), p = ev(t, a), e = 1e-2, q = ev(t, a + e), P = V([p.x, p.y, p.z]), s = V([q.x, q.y, q.z]).sub(P).normalize(), w = ev(clamp(t + .01 * flow, 0, 1), a), dir = V([w.x, w.y, w.z]).sub(P); if (dir.lengthSq() < 1e-12) dir.set(...p.T).multiplyScalar(flow); dir.normalize();
      const n0 = s.clone().cross(dir).normalize(); if (n0.dot(V([p.x - p.cx, p.y - p.cy, p.z - p.cz])) < 0) n0.negate(); const L = ln * (.65 + .7 * hash(i, seed + 13)), W = wd * (.7 + .6 * hash(i, seed + 14)), base = P.clone().addScaledVector(n0, -.003).addScaledVector(dir, -L * .15), tip = P.clone().addScaledVector(dir, L).addScaledVector(n0, L * lift * (.5 + hash(i, seed + 15))).addScaledVector(s, (hash(i, seed + 16) - .5) * L * .5), l = base.clone().addScaledVector(s, -W), r = base.clone().addScaledVector(s, W), m = base.clone().addScaledVector(n0, W * .55 + .003).addScaledVector(dir, L * .25);
      const put3 = (x, y, z) => { const nn = y.clone().sub(x).cross(z.clone().sub(x)); const f = nn.dot(n0) < 0 ? [x, z, y] : [x, y, z]; for (const h of f) { pos.push(h.x, h.y, h.z); nor.push(n0.x, n0.y, n0.z); uv.push(hash(i, 3) + (h === l ? 0 : h === r ? .2 : .1), h === tip ? 0 : L / tile); color(c, p); c.multiplyScalar(h === tip ? 1.12 : .97).toArray(col, col.length); } };
      put3(l, m, tip); put3(m, r, tip); } };
    return { get geo() { return pack(); }, tufts };
  }
  const P2 = Math.PI * 2, jit = p => hash(Math.round(p.x * 900), Math.round(p.y * 900) * 7 + Math.round(p.z * 900) * 131) - .5;

  // ---------- coat, by position on the standing fox
  const coat = (o, x, y, z, down, j) => {
    o.copy(RUST).lerp(BACK, ss(.30, .372, y + j * .02) * .85).lerp(SAND, ss(.27, .18, y + j * .02) * .5);
    o.lerp(SMOKE, ss(.10, 0, Math.abs(z + .10)) * ss(.30, .37, y) * .25);                    // darker saddle over the shoulders
    o.lerp(GREY, ss(.55, .9, down + j * .25) * ss(-.24, -.12, z)); o.lerp(WHITE, ss(.12, .5, down + j * .22) * ss(-.13, -.19, z)); return o.multiplyScalar(1 + j * .14);
  };
  const trunk = loft([
    [.318, .243, .010, .012, .014], [.316, .228, .038, .036, .044], [.306, .190, .056, .060, .066], [.300, .135, .060, .070, .062], [.298, .070, .058, .070, .064], [.295, .000, .061, .073, .074], [.290, -.070, .065, .081, .088], [.292, -.130, .064, .086, .092], [.308, -.180, .058, .080, .086], [.340, -.220, .050, .066, .074], [.374, -.248, .046, .056, .062], [.404, -.278, .040, .038, .048],
  ], 18, 14, (o, p) => coat(o, p.x, p.y, p.z, -p.sn, jit(p)), { flow: -1, around: 4 });
  trunk.tufts(56, .70, .97, Math.PI * 1.12, Math.PI * 1.88, .034, .008, .30, 1); trunk.tufts(34, .06, .66, Math.PI * 1.25, Math.PI * 1.75, .024, .006, .25, 2); trunk.tufts(34, .05, .95, .5, Math.PI - .5, .024, .006, .06, 3); trunk.tufts(18, .02, .16, 0, P2, .030, .007, .3, 4); trunk.tufts(26, .1, .95, -.5, .6, .022, .006, .12, 5); trunk.tufts(26, .1, .95, Math.PI - .6, Math.PI + .5, .022, .006, .12, 6);

  // ---------- legs
  const sock = (o, y, top, j) => o.lerp(BLACK, ss(top + .022, top - .012, y + j * .034));
  const legs = {};
  for (const [name, L, s] of LEGS) {
    const F = L === FRONT, [py, pz] = L.P, [ky, kz] = L.K, x0 = s * L.x;
    const col = oy => (o, p) => { const y = p.y + oy[0], z = p.z + oy[1], j = jit(p); coat(o, p.x + x0, y, z, y < .2 && -p.cs * s > .3 ? .75 : 0, j); F ? sock(o, y, .150 + .035 * p.sn, j) : sock(o, y, .098 + .075 * clamp(p.sn, -.4, 1), j); };
    const rel = (q, o) => q.map(r => [r[0] - o[0], r[1] - o[1], r[2], r[3], r[4], (r[5] ?? 0) * s]);
    const up = loft(rel(F ? [[.340, -.146, .009, .020, .024, -.012], [.312, -.146, .017, .032, .040, -.006], [.272, -.148, .0230, .037, .040, .000], [.228, -.146, .0225, .033, .030, .001], [.190, -.146, .0165, .0205, .021], [.150, -.149, .0130, .0150, .0155], [.115, -.151, .0125, .0140, .0140], [.092, -.153, .0110, .0120, .0120]]
      : [[.338, .150, .008, .030, .030, -.014], [.318, .150, .018, .052, .048, -.007], [.282, .142, .0265, .060, .055, .001], [.240, .130, .0275, .053, .050, .003], [.205, .120, .0215, .036, .042, .001], [.180, .122, .0150, .022, .028]], L.P), 8, 8, col(L.P), { ref: 'z', flow: 1, around: 2 });
    if (F) up.tufts(16, .45, .8, Math.PI * 1.2, Math.PI * 1.8, .022, .006, .2, 21); else up.tufts(34, .3, .95, Math.PI * 1.15, Math.PI * 1.85, .032, .007, .25, 22);
    const low = loft(rel(F ? [[.122, -.151, .0105, .0115, .0115], [.100, -.152, .0128, .0145, .0140], [.075, -.152, .0118, .0125, .0128], [.045, -.153, .0115, .0120, .0125], [.026, -.156, .0125, .0140, .0135], [.012, -.158, .0120, .0140, .0140]]
      : [[.226, .112, .0130, .018, .022], [.196, .116, .0190, .030, .036], [.165, .140, .0150, .022, .025], [.135, .170, .0118, .0150, .0150], [.112, .190, .0118, .0145, .0165], [.090, .192, .0110, .0125, .0125], [.055, .184, .0108, .0120, .0118], [.026, .177, .0125, .0140, .0130], [.012, .175, .0120, .0140, .0135]], L.K), F ? 6 : 9, 8, col(L.K), { ref: 'z', flow: 1, around: 2 });
    const fz = L.F[1], paw = loft(rel([[.012, fz + .020, .008, .007, .009], [.014, fz + .010, .0145, .012, .0125], [.015, fz - .006, .0170, .014, .0140], [.013, fz - .020, .0160, .0115, .0125], [.011, fz - .028, .011, .007, .0090]], L.K), 4, 8, (o, p) => o.copy(BLACK).multiplyScalar(1 + jit(p) * .2), { around: 2 });
    const toes = far ? [] : [[-.0115, -.022, .0062], [-.0042, -.029, .0066], [.0042, -.029, .0066], [.0115, -.022, .0062]].map(([x, z, r]) => k.put(k.paint(new THREE.SphereGeometry(r, 5, 3), 0x231c17), { at: [x, .0098 - L.K[0], fz + z - L.K[1]], scale: [.95, 1.25, 1.5] }));
    legs[name] = [up.geo, low.geo, paw.geo, toes];
  }

  // ---------- tail: the brush, in two pieces
  const brush = tip => (o, p) => { const j = jit(p), z = p.z + (tip ? .15 : 0); o.copy(RUST).lerp(SAND, .35 * clamp(-p.sn, 0, 1)).lerp(SMOKE, (.18 + .45 * ss(-.2, .9, p.sn)) * ss(.04, .16, z)); o.lerp(BLACK, .55 * ss(.24, .30, z + j * .04) * ss(.36, .32, z)); o.lerp(WHITE, ss(.318, .338, z + j * .035)); o.multiplyScalar(1 + j * .2); };
  const t1 = loft([[.004, -.030, .014, .014, .014], [.002, .0, .022, .021, .022], [-.004, .045, .029, .028, .031], [-.014, .095, .038, .037, .042], [-.026, .145, .044, .042, .048], [-.034, .180, .036, .034, .038]], 7, 10, brush(0), { around: 3 });
  t1.tufts(56, .2, .85, 0, P2, .036, .008, .22, 31);
  const t2 = loft([[.006, -.030, .034, .032, .036], [0, .000, .0445, .042, .049], [-.010, .050, .050, .047, .055], [-.022, .110, .050, .046, .054], [-.033, .165, .041, .038, .044], [-.041, .210, .026, .024, .028], [-.045, .245, .010, .010, .011], [-.046, .262, .002, .002, .002]], 10, 10, brush(1), { around: 3 });
  t2.tufts(128, .06, .93, 0, P2, .042, .0085, .22, 32);

  // ---------- head, pivot where it meets the neck
  const face = (o, p) => {
    const { z, sn } = p, j = jit(p), ax = Math.abs(p.x); o.copy(RUST).lerp(BACK, .30 * ss(.3, .9, sn) * ss(.02, -.01, z) + .8 * ss(.0, .035, z)); o.lerp(SAND, .35 * ss(-.115, -.06, z) * ss(-.02, -.05, z) * ss(.5, .9, sn));
    o.lerp(SMOKE, .85 * ss(.028, .012, Math.abs(z + .086)) * ss(.0, .3, sn) * ss(.92, .6, sn));                                       // smudge from eye to whiskers
    const line = lerp(.34, -.14, ss(-.115, -.06, z)) + .22 * ss(-.045, -.01, z) - 1.3 * ss(.012, .040, z); o.lerp(WHITE, ss(line + .12, line - .10, sn + j * .16)); return o.multiplyScalar(1 + j * .10);
  };
  const H = loft([[-.006, .066, .024, .016, .024], [-.002, .042, .044, .030, .040], [.003, .015, .0555, .037, .045], [.003, -.012, .0570, .039, .043], [-.001, -.036, .0495, .0365, .036], [-.008, -.058, .0365, .0290, .0265], [-.0165, -.080, .0250, .0205, .0195], [-.0215, -.103, .0185, .0150, .0150], [-.0245, -.126, .0150, .0120, .0125], [-.0255, -.143, .0115, .0095, .0095], [-.0255, -.151, .0060, .0050, .0050]], 17, 14, face, { flow: -1, around: 4, tile: .10, sq: .94 });
  H.tufts(28, .12, .36, -.95, -.05, .032, .0075, .38, 41); H.tufts(28, .12, .36, Math.PI + .05, Math.PI + .95, .032, .0075, .38, 41); H.tufts(26, .02, .3, Math.PI * 1.25, Math.PI * 1.75, .028, .007, .25, 43); H.tufts(24, .04, .3, .5, Math.PI - .5, .020, .006, .15, 44);
  const ear = s => { // a cupped leaf: black outside, pale inside
    const rows = far ? 3 : 5, cols = far ? 2 : 4, out = []; for (const inner of [0, 1]) { const R = []; for (let i = 0; i <= rows; i++) { const v = i / rows, w = .0290 * (1 - v ** 1.5) ** .85 * (1 - .12 * Math.sin(v * 3)) + .0008, r = []; for (let j = 0; j <= cols; j++) { const u = j / cols * 2 - 1; r.push([u * w, v * .078, (inner ? .0035 : .017) * (1 - u * u) * (1 - v * .75) + (1 - v) * .002 + (inner ? -.0012 : 0)]); } R.push(r); }
      let g = k.skin(inner ? R.map(r => r.slice().reverse()) : R, 0xffffff); k.shade(g, (x, y, z, o) => { const v = y / .078, e = Math.abs(x) / (.0290 * (1 - Math.min(.98, v) ** 1.5) ** .85 + .001); inner ? o.copy(WHITE).lerp(C(0x9a6f55), .6 * ss(.7, .1, e) * ss(.15, .5, v)).lerp(BLACK, ss(.72, .98, e) * .55 * ss(.2, .6, v) + ss(.86, 1, v) * .6) : o.copy(BLACK).lerp(BACK, ss(.34, .12, v)); }); const q = g.attributes, uv = new Float32Array(q.position.count * 2); for (let i = 0; i < q.position.count; i++) { uv[i * 2] = q.position.getX(i) / .05; uv[i * 2 + 1] = q.position.getY(i) / .1; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.push(g); }
    return k.put(out, { at: [s * .0300, .024, .000], rot: [-.06, -s * .40, -s * .26] }); };
  const headFur = [H.geo, ear(-1), ear(1)], shiny = [];
  if (!far) {
    const flat = (g, hex) => k.paint(g, hex);
    for (const s of [-1, 1]) {
      const eye = [s * .0335, .0085, -.0555], rot = [.10, s * 1.02, s * -.30], E = (r, hex, sc, off, a = 8, b = 6) => k.put(k.put(flat(new THREE.SphereGeometry(r, a, b), hex), { at: [0, 0, off], scale: sc }), { at: eye, rot: [rot[0], -rot[1], rot[2]] });
      headFur.push(E(.0118, 0x17100c, [1.25, .72, .45], .0005, 8, 4)); shiny.push(E(.0080, 0x96601c, [1.06, .74, .62], -.0021, 8, 5), E(.0036, 0x050404, [.72, 1.35, .7], -.0050, 5, 4));
      headFur.push(k.tube([[s * .0055, -.0325, -.1450], [s * .0118, -.0320, -.130], [s * .0162, -.0292, -.106], [s * .0212, -.0240, -.086]], .0009, 0x2a1c15, 5, 3));   // mouth
      for (let i = 0; i < 3; i++) headFur.push(k.rod([s * .0145, -.024 - (i % 2) * .004, -.121 + i * .006], [s * (.055 + .006 * i), -.030 - i * .009 + (i === 0 ? .018 : 0), -.098 + i * .012], .00055, 0x1a1512, .0002, 3));
    }
    shiny.push(k.put(flat(new THREE.SphereGeometry(.0088, 8, 5), 0x0e0c0c), { at: [0, -.0205, -.1510], scale: [1.05, .82, .80] }));
  } else headFur.push(...[-1, 1].map(s => k.box(.007, .009, .016, 0x120d0a, s * .032, .009, -.056)), k.box(.013, .011, .010, 0x0e0c0c, 0, -.021, -.151));

  // ---------- put together
  const joints = { body: { at: [0, 0, 0], extra: [fur([trunk.geo])] }, head: { at: [0, ...HEAD], parent: 'body', extra: [fur(headFur)], parts: { glow: shiny } } };
  for (const [name, L, s] of LEGS) {
    const [up, low, paw, toes] = legs[name], d = [0, L.K[0] - L.P[0], L.K[1] - L.P[1]], at = [s * L.x, ...L.P];
    if (far) joints[name] = { at, parent: 'body', extra: [fur([up, ...k.put([low, paw], { at: d })])] };
    else { joints[name] = { at, parent: 'body', extra: [fur([up])] }; joints[name + '2'] = { at: d, parent: name, extra: [fur([low, paw, toes])] }; }
  }
  const T2 = [0, -.026, .150];
  if (far) joints.tail = { at: [0, ...TAIL], parent: 'body', extra: [fur([t1.geo, k.put(t2.geo, { at: T2 })])] };
  else { joints.tail = { at: [0, ...TAIL], parent: 'body', extra: [fur([t1.geo])] }; joints.tail2 = { at: T2, parent: 'tail', extra: [fur([t2.geo])] }; }
  return { joints, animate };
}

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const frac = v => v - Math.floor(v), rnd = i => frac(Math.sin(i * 127.1 + 3.7) * 43758.5453);
/** Strides a second. g: 0 trot, 1 gallop. */
export const strides = (v, g = 0) => mix(2.7 * Math.max(1, Math.min(1.8, v / 1.9)), 3.7, g);
/** Where in the stride each paw comes down at a gallop: the front pair almost together, then the hind pair. */
const BOUND = { fl: 0, fr: .13, hl: .52, hr: .64 };
/** s.speed in metres a second. Under 0.05 it stands and looks about; 1 to 3 is a trot. Paws stay put on the ground up to about 3 m/s.
 *  s.gallop, 0 to 1: a bounding run. s.stride: strides taken so far, for a fox whose speed keeps changing; without it they are counted from t. */
function animate(J, t, s) {
  const v = Math.max(0, s.speed ?? 0), m = ease(v / .6), g = s.gallop ?? 0, hz = strides(v, g), duty = mix(.42, .3, g), reach = Math.min(mix(.15, .19, g), v * duty / hz / 2), ph = frac(s.stride ?? t * hz);
  const bob = m * (.006 * Math.cos(ph * 2 * TAU - 2.6 * duty * Math.PI) - .006) * (1 - g) + (1 - m) * .0015 * Math.sin(t * 2.6) + g * .026 * Math.sin(ph * TAU - .9);
  J.body.position.set(0, bob, 0); const nose = g * .085 * Math.sin(ph * TAU + .5), cn = Math.cos(nose), sn = Math.sin(nose); J.body.rotation.x = nose;
  for (const [name, L, side, off, idle] of LEGS) {
    const p = frac(ph + mix(off, BOUND[name], g)), front = L === FRONT; let fz, fy = L.F[0];
    if (p < duty) fz = mix(-reach, reach, p / duty); else { const q = (p - duty) / (1 - duty); fz = mix(reach, -reach, ease(q)); fy += m * ((front ? .052 : .044) + g * .03) * Math.sin(Math.PI * q ** .8); }
    const z = L.F[1] + fz + (1 - m) * idle, Fz = z * cn - (fy - bob) * sn, Fy = (fy - bob) * cn + z * sn /* the ground stays level under a body that rocks */, max = (L.a + L.b) * .9985; let Py = L.P[0], Pz = L.P[1], dy = Fy - Py, dz = Fz - Pz, d = Math.hypot(dy, dz);
    if (d > max) { const u = (d - max) / d; Py += dy * u; Pz += dz * u; dy = Fy - Py; dz = Fz - Pz; d = max; }     // the shoulder gives a little at full stretch
    const o = J[name], lo = J[name + '2']; o.position.set(side * L.x, Py, Pz); const th = ang(dy, dz), yaw = -side * .075 * m;                       // paws close to one line
    if (lo) { const a = Math.acos(Math.min(1, Math.max(-1, (L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d)))), A = th + a, ky = -Math.cos(A) * L.a, kz = -Math.sin(A) * L.a, B = ang(dy - ky, dz - kz); o.rotation.set(A - L.t1, 0, yaw); lo.rotation.set(B - L.t2 - (A - L.t1), 0, 0); }
    else o.rotation.set(th - L.t0, 0, yaw);
  }
  // standing: hold a look for a couple of seconds, then turn to the next
  const n = t / 2.3, i = Math.floor(n), e = ease((n - i) * 3.2), pose = j => [(rnd(j) - .5) * 2.0, (rnd(j + 50) - .62) * .55, (rnd(j + 90) - .5) * .34], a = pose(i - 1), b = pose(i), look = a.map((x, q) => mix(x, b[q], e) * (1 - m));
  J.head.rotation.set(look[1] + m * (-.04 + .025 * Math.sin(ph * 2 * TAU + .6)), look[0] + m * .10 * Math.sin(t * .7), look[2]);
  const sway = Math.sin(ph * TAU), slow = Math.sin(t * 1.1);
  J.tail.rotation.set(mix(.62, .06, m) + m * .035 * Math.sin(ph * 2 * TAU + 1.5), mix(.10 * slow, .05 * sway, m), 0);
  if (J.tail2) J.tail2.rotation.set(mix(-.20, -.02, m) + m * .06 * Math.sin(ph * 2 * TAU + .4) + g * .1 * Math.sin(ph * TAU - .6), mix(.16 * Math.sin(t * 1.1 - .7), .09 * Math.sin(ph * TAU - .9), m), 0);
}
