// depth 32: auto camera. Pure functions come from the CAMERA CFG block; real levels come from the generator block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
const names = 'CAMERA_CFG AUTO_CAM_CFG cameraSanitize cameraLoad cameraApplyPreset cameraPresetOf cameraRoute cameraRouteBuild cameraRouteReversed cameraRouteNearest cameraRouteAt cameraAutoYaw cameraWrapAngle cameraEaseAngle cameraAutoUpdate cameraAutoState cameraAutoSnapNext cameraHeld cameraStale cameraDesired'.split(' ');
const C = new Function('const document = undefined, window = undefined, localStorage = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const T = loadTomb();
const AC = C.AUTO_CAM_CFG;
const fwd = th => ({ x: -Math.sin(th), z: -Math.cos(th) });
const levels = [...[[2, 3], [3, 5], [6, 2], [9, 7], [12, 4]].map(([n, s]) => T.generateLevel(n, s)), T.HANDMADE];   // HANDMADE is level 1: no rooms

test('route: checkpoints then the ruby, on every level including HANDMADE', () => {
  for (const lv of levels) {
    const r = C.cameraRoute(lv);
    assert.ok(r.pts.length >= 2 && r.total > 10);
    assert.deepEqual(r.pts[0], { x: lv.checkpoints[0].x, z: lv.checkpoints[0].z });
    assert.deepEqual(r.pts[r.pts.length - 1], { x: lv.ruby.x, z: lv.ruby.z });
    for (let i = 1; i < r.dist.length; i++) assert.ok(r.dist[i] > r.dist[i - 1]);
  }
});

test('nearest point and look-ahead on real levels', () => {
  for (const lv of levels) {
    const r = C.cameraRoute(lv);
    for (const cp of lv.checkpoints) {
      const n = C.cameraRouteNearest(r, cp.x, cp.z);
      assert.ok(Math.hypot(n.x - cp.x, n.z - cp.z) < 3, 'checkpoints sit on the route');
      const ahead = C.cameraRouteAt(r, n.arc + AC.lookAheadDist);
      const nn = C.cameraRouteNearest(r, ahead.x, ahead.z);
      assert.ok(nn.arc >= n.arc - 1e-6, 'look-ahead is further along');
    }
    assert.deepEqual(C.cameraRouteAt(r, 1e9), r.pts[r.pts.length - 1]);
    assert.deepEqual(C.cameraRouteAt(r, -5), r.pts[0]);
  }
});

test('yaw follows the route: the view faces along it at every checkpoint', () => {
  for (const lv of levels) {
    const r = C.cameraRoute(lv);
    for (const cp of lv.checkpoints) {
      const th = C.cameraAutoYaw(r, cp.x, cp.z);
      if (th === null) continue;
      const n = C.cameraRouteNearest(r, cp.x, cp.z), ah = C.cameraRouteAt(r, n.arc + AC.lookAheadDist);
      const f = fwd(th), d = { x: ah.x - cp.x, z: ah.z - cp.z }, L = Math.hypot(d.x, d.z);
      assert.ok((f.x * d.x + f.z * d.z) / L > 0.999);
    }
  }
});

test('escape return half: the reversed route turns the view around, and the escape path is the game\'s own return line', () => {
  const lv = levels[1], r = C.cameraRoute(lv), rb = C.cameraRouteReversed(r);
  assert.deepEqual(rb.pts[0], r.pts[r.pts.length - 1]); assert.ok(Math.abs(rb.total - r.total) < 1e-9);
  const mid = C.cameraRouteAt(r, r.total / 2);
  const f1 = fwd(C.cameraAutoYaw(r, mid.x, mid.z)), f2 = fwd(C.cameraAutoYaw(rb, mid.x, mid.z));
  assert.ok(f1.x * f2.x + f1.z * f2.z < 0, 'forward and back point opposite ways');
  assert.match(HTML, /SIM\.phase === 'escape' \? CAM_ROUTE_BACK : CAM_ROUTE/);
});

test('easing: wraps the short way, is frame-rate independent, never overshoots', () => {
  assert.ok(Math.abs(C.cameraWrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(C.cameraWrapAngle(3 * Math.PI) + Math.PI) < 1e-9);
  const t = C.cameraEaseAngle(3.0, -3.0, 0.1, 0.45);   // across the +-pi seam: moves up, not down through zero
  assert.ok(t > 3.0);
  let one = 0, two = 0;
  one = C.cameraEaseAngle(0, 1, 0.1, AC.tauS);
  two = C.cameraEaseAngle(C.cameraEaseAngle(0, 1, 0.05, AC.tauS), 1, 0.05, AC.tauS);
  assert.ok(Math.abs(one - two) < 1e-9);
  assert.ok(one > 0 && one < 1);
});

test('swipe overrides auto, auto returns after idleReturnS with no input', () => {
  assert.equal(AC.idleReturnS, 2);
  const lv = levels[0], r = C.cameraRoute(lv), cp = lv.checkpoints[0], st = C.cameraAutoState();
  const inp = (touched, dt = 1 / 60) => ({ route: r, px: cp.x, pz: cp.z, dt, touched, enabled: true, tilt: 0.95 });
  let cur = { theta: 0, pitch: 0.95 };
  cur = C.cameraAutoUpdate(st, cur, inp(false));
  const target = C.cameraAutoYaw(r, cp.x, cp.z);
  assert.ok(Math.abs(C.cameraWrapAngle(cur.theta - target)) < 1e-9, 'first frame snaps to the route');
  cur = { theta: cur.theta + 1, pitch: 0.5 };   // the player swipes
  const swiped = cur.theta;
  cur = C.cameraAutoUpdate(st, cur, inp(true));
  for (let i = 0; i < 100; i++) cur = C.cameraAutoUpdate(st, cur, inp(false));   // ~1.7 s idle
  assert.equal(cur.theta, swiped, 'auto stays off before idleReturnS');
  for (let i = 0; i < 40; i++) cur = C.cameraAutoUpdate(st, cur, inp(false));   // past 2 s
  assert.notEqual(cur.theta, swiped, 'auto has started easing back');
  for (let i = 0; i < 300; i++) cur = C.cameraAutoUpdate(st, cur, inp(false));
  assert.ok(Math.abs(C.cameraWrapAngle(cur.theta - target)) < 1e-3);
  assert.ok(Math.abs(cur.pitch - 0.95) < 1e-3, 'tilt eases back to the setting');
  // switched off: never moves
  const off = C.cameraAutoState(), c0 = { theta: 2, pitch: 0.3 };
  assert.deepEqual(C.cameraAutoUpdate(off, c0, { ...inp(false), enabled: false }), c0);
});

test('settings: auto is saved with the camera key, old saves load with auto on, presets keep working', () => {
  assert.equal(C.CAMERA_CFG.defaults.auto, true);
  const m = {}; const st = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } };
  m[C.CAMERA_CFG.storageKey] = JSON.stringify({ distance: 8, fov: 60 });   // a save from before auto
  assert.equal(C.cameraLoad(st).auto, true);
  assert.equal(C.cameraSanitize({ auto: false }).auto, false);
  assert.equal(C.cameraSanitize({ auto: 'no' }).auto, true);
  for (const p of C.CAMERA_CFG.presets) {
    const s = C.cameraApplyPreset(C.cameraSanitize({ auto: false }), p.id);
    assert.equal(C.cameraPresetOf(s), p.id); assert.equal(s.auto, false);
  }
  const w = C.cameraDesired({ x: 0, y: 0, z: 0 }, 0, -1, 10, 0.9, 1);
  assert.ok(w.pos.z > 0, 'distance and tilt still apply behind the hero');
  assert.match(HTML, /cameraApply\(cameraDesired\(p, fx, fz, R, pitch, camSet\.height\)\)/);
});

test('the camera stick is gone from the page and the script', () => {
  assert.doesNotMatch(HTML, /camstick/);
  assert.doesNotMatch(HTML, /input\.cx|input\.cy|cx:0, cy:0/);
  assert.match(HTML, /makeStick\(document\.getElementById\('movestick'\)/);
  assert.equal((HTML.match(/makeStick\(document/g) || []).length, 1);
  assert.match(HTML, /camEl\.addEventListener\('pointermove'/);   // the swipe stays
  assert.match(HTML, /'auto', 'Auto camera/);
});

// ---- the real check: the camera's route direction against the way a player must really walk (grid shortest path around the walls)
const CELL = 0.2;
function truthPath(lv, from, to) {
  const bs = lv.bounds.filter(q => q.name !== 'secret'), g = 0.4;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const q of bs) { x0 = Math.min(x0, q.x0 - 1); x1 = Math.max(x1, q.x1 + 1); z0 = Math.min(z0, q.z0 - 1); z1 = Math.max(z1, q.z1 + 1); }
  const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), N = nx * nz, free = new Uint8Array(N);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * CELL, z = z0 + (j + .5) * CELL; if (bs.some(q => x >= q.x0 - g && x <= q.x1 + g && z >= q.z0 - g && z <= q.z1 + g)) free[j * nx + i] = 1; }
  for (const w of lv.walls) {
    const [ax, az, bx, bz] = w, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.05));
    for (let k = 0; k <= n; k++) {
      const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, ci = Math.floor((x - x0) / CELL), cj = Math.floor((z - z0) / CELL);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ii = ci + di, jj = cj + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; if (Math.hypot(x0 + (ii + .5) * CELL - x, z0 + (jj + .5) * CELL - z) < 0.18) free[jj * nx + ii] = 0; }
    }
  }
  const idx = p => Math.floor((p.z - z0) / CELL) * nx + Math.floor((p.x - x0) / CELL);
  const snap = k => { if (free[k]) return k; let best = -1, bd = 1e9; const i = k % nx, j = (k - i) / nx; for (let dj = -10; dj <= 10; dj++) for (let di = -10; di <= 10; di++) { const kk = (j + dj) * nx + i + di; if (kk >= 0 && kk < N && free[kk] && di * di + dj * dj < bd) { bd = di * di + dj * dj; best = kk; } } return best; };
  const s0 = snap(idx(from)), t = snap(idx(to)); if (s0 < 0 || t < 0) return null;
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), H = [];
  const push = (d, k) => { H.push([d, k]); let i = H.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
  dist[s0] = 0; push(0, s0);
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (H.length) {
    const [d, k] = pop(); if (d > dist[k]) continue; if (k === t) break; const i = k % nx, j = (k - i) / nx;
    for (const [di, dj, c] of D8) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const kk = jj * nx + ii; if (!free[kk]) continue; if (di && dj && (!free[j * nx + ii] || !free[jj * nx + i])) continue; const nd = d + c * CELL; if (nd < dist[kk]) { dist[kk] = nd; prev[kk] = k; push(nd, kk); } }
  }
  if (!isFinite(dist[t])) return null;
  const path = []; for (let k = t; k >= 0; k = prev[k]) { const i = k % nx, j = (k - i) / nx; path.push({ x: x0 + (i + .5) * CELL, z: z0 + (j + .5) * CELL }); if (k === s0) break; }
  return path.reverse();
}

// every generated level 2..40 at seeds 1, 7 and 42, plus HANDMADE, walked both ways (the escape's return half uses the reversed route)
const WALK_SET = [['HANDMADE', T.HANDMADE], ...Array.from({ length: 39 }, (_, i) => i + 2).flatMap(n => [1, 7, 42].map(sd => [n + '/' + sd, T.generateLevel(n, sd)]))];
function walkAngles(back) {
  const angles = [], bad = [], all = [];
  for (const [name, lv] of WALK_SET) {
    let P = truthPath(lv, lv.checkpoints[0], lv.ruby); if (!P) continue;
    let r = C.cameraRoute(lv);
    if (back) { P = P.slice().reverse(); r = C.cameraRouteReversed(r); }
    for (let i = 0; i < P.length - 1; i += 5) {
      const p = P[i], th = C.cameraAutoYaw(r, p.x, p.z); if (th === null) continue;
      let j = i; while (j < P.length - 1 && Math.hypot(P[j].x - p.x, P[j].z - p.z) < 3) j++;   // where the walker really heads next
      if (j === i) continue;
      const w = Math.atan2(-(P[j].x - p.x), -(P[j].z - p.z)), e = Math.abs(C.cameraWrapAngle(th - w)) * 180 / Math.PI;
      const tag = name + ' (' + p.x.toFixed(1) + ', ' + p.z.toFixed(1) + ') ' + e.toFixed(0);
      angles.push(e); all.push({ tag, e }); if (e > 90) bad.push(tag);
    }
  }
  return { angles: angles.sort((x, y) => x - y), bad, all };
}
const WALK = { fwd: walkAngles(false), back: walkAngles(true) };
if (process.env.CAM_STATS) for (const k of ['fwd', 'back']) { const A = WALK[k].angles, q = f => A[Math.floor(A.length * f)].toFixed(1); console.log(k, 'n', A.length, 'p50', q(.5), 'p90', q(.9), 'p99', q(.99), 'max', A[A.length - 1].toFixed(1), 'gt90', WALK[k].bad.join('; ')); }

for (const [k, label] of [['fwd', 'forward'], ['back', 'escape return half']]) test('route direction matches the real walking direction, ' + label + ', on every level 2..40 x seeds 1, 7, 42 and HANDMADE', () => {
  const { angles, bad } = WALK[k];
  assert.ok(angles.length > 3000, 'enough samples: ' + angles.length);
  const p90 = angles[Math.floor(angles.length * 0.9)];
  assert.ok(p90 < 40, '90th percentile ' + p90.toFixed(1) + ' deg');
  // strict budget: no sample faces the wrong way (> 90 deg) except the one named spot below. Before rooms limited the search a hero
  // beside an earlier leg's wall was matched to that leg (level 6 seed 1 room 3; level 6 seed 42 at (10.7, 12.9); levels 13..40
  // seed 42 at (26, -3.2)). The exception: level 6 seed 1, the hall's side opening at x 3.5..5, z 6.5..9.5, where room 2's lower
  // corner opens onto room 3, so the shortest walk cuts from the hall straight into room 3 while the route (and the camera) goes up
  // to room 2's entry first. That is a known generator layout class (rooms that are not neighbours on the route overlapping or
  // opening onto each other; about 0.4% of random seeds, e.g. 15/183173120, 38/1129530880), being fixed in a separate generator PR;
  // in this walk set it turns the view past 90 deg only at 6/1. At most 4 samples there, each direction; they reach
  // 144 deg forward and 118 deg back, so the 110 deg cap holds everywhere else.
  const named = s => /^6\/1 \(([\d.]+), ([\d.]+)\)/.exec(s), isHall = s => { const m = named(s); return !!m && +m[1] >= 3.5 && +m[1] <= 5 && +m[2] >= 6.5 && +m[2] <= 9.5; };
  assert.deepEqual(bad.filter(s => !isHall(s)), [], 'samples facing the wrong way');
  assert.ok(bad.length <= 4, 'level 6 seed 1 hall samples: ' + bad.join('; '));
  const rest = WALK[k].all.filter(q => !isHall(q.tag)).map(q => q.e);
  assert.ok(Math.max(...rest) < 110, 'worst outside the named spot ' + Math.max(...rest).toFixed(0) + ' deg');
});

test('rooms limit the nearest-point search: a hero beside an earlier leg is matched to its own room\'s leg', () => {
  // a U-turn: leg 0 runs north up x = 0, leg 1 crosses east, leg 2 runs back south up x = 3.5; the end room sits beside leg 0, so
  // a hero just inside its west wall is nearer leg 0 (1.2) than its own leg 2 (2.3)
  const lv = { checkpoints: [{ x: 0, z: 0 }, { x: 0, z: -10 }, { x: 3.5, z: -10 }], ruby: { x: 3.5, z: 0 },
    bounds: [{ name: 'start', x0: -1, x1: 0.9, z0: -9, z1: 1 }, { name: 'room_1', x0: -1, x1: 4.5, z0: -11, z1: -9 }, { name: 'end', x0: 1, x1: 4.5, z0: -9, z1: 1 }, { name: 'alcove', x0: 0.9, x1: 1, z0: -4, z1: -2 }] };
  const r = C.cameraRoute(lv);
  assert.deepEqual(r.rooms.map(q => q.segs), [[0, 1], [1, 2], [2]], 'start: legs 0-1, room_1: legs 1-2, end (the ruby, clamped): leg 2; the alcove is not a room');
  assert.equal(C.cameraRouteNearest(r, 1.2, -3).x, 3.5, 'inside the end room: its own leg');
  assert.equal(C.cameraRouteNearest({ ...r, rooms: [] }, 1.2, -3).x, 0, 'without rooms the whole route is searched and leg 0 wins');
  assert.equal(C.cameraRouteNearest(r, 0.95, -3).x, 0, 'in no room (the alcove): falls back to the whole route');
  assert.ok(fwd(C.cameraAutoYaw(r, 1.2, -3)).z > 0.7, 'the view faces south along leg 2, toward the ruby');
  assert.ok(fwd(C.cameraAutoYaw({ ...r, rooms: [] }, 1.2, -3)).z < -0.9, '(the whole-route search would face back north up leg 0)');
  const rb = C.cameraRouteReversed(r);
  assert.deepEqual(rb.rooms.map(q => q.segs), [[2], [0, 1, 2], [0]], 'walked back (legs numbered from the ruby): each room has the leg arriving at its points and the one leaving');
  assert.ok(fwd(C.cameraAutoYaw(rb, 1.2, -3)).z < -0.9, 'walked back, the same spot faces north');
});

test('look-ahead closer than minAimDist (circling the ruby) holds the view', () => {
  assert.ok(AC.minAimDist >= 1.5);
  const r = C.cameraRoute({ checkpoints: [{ x: 0, z: 0 }], ruby: { x: 0, z: -20 } });
  assert.equal(C.cameraAutoYaw(r, 0.5, -19.5), null);
  assert.equal(C.cameraAutoYaw(r, 1.2, -19.6), null);
  assert.notEqual(C.cameraAutoYaw(r, 0, -10), null);
});

test('call site: the forward route is cameraRoute(level) and the escape route is its reverse, the game\'s own return line', () => {
  assert.match(HTML, /const CAM_ROUTE = cameraRoute\(level\), CAM_ROUTE_BACK = cameraRouteReversed\(CAM_ROUTE\),/);
  // the reversed route's points are makeEscape's path exactly (ruby, then the checkpoints back to the entrance) on every level from
  // ESCAPE.minLevel; the escape is switched off in the game for now, so it is switched on here only to build the path
  let n = 0;
  const was = T.ESCAPE.enabled; T.ESCAPE.enabled = true;
  try {
    for (const [, lv] of WALK_SET) {
      const E = T.makeEscape(lv); if (!E) continue; n++;
      const f = C.cameraRoute(lv), b = C.cameraRouteReversed(f);
      assert.deepEqual(f.pts[0], { x: lv.checkpoints[0].x, z: lv.checkpoints[0].z }, 'forward starts at the entrance');
      assert.deepEqual(b.pts, E.path.map(q => ({ x: q.x, z: q.z })), 'back is the escape path, ruby to entrance');
      assert.notDeepEqual(b.pts, f.pts);
    }
  } finally { T.ESCAPE.enabled = was; }
  assert.ok(n > 100, 'escape levels checked: ' + n);
});

test('no route (the camp, an empty level): no auto direction, no turning', () => {
  assert.equal(C.cameraAutoYaw(C.cameraRoute({ checkpoints: [{ x: 1, z: 1 }], ruby: { x: 1, z: 1 } }), 0, 0), null);
  assert.equal(C.cameraAutoYaw(C.cameraRoute({}), 0, 0), null);
  assert.match(HTML, /enabled: camSet\.auto && !CAMP_MODE/);
});

test('auto: turning it on later eases, a dt of 0 does not move, a swipe or setting off stops it', () => {
  const r = C.cameraRoute(levels[0]), cp = levels[0].checkpoints[0], target = C.cameraAutoYaw(r, cp.x, cp.z);
  const base = { route: r, px: cp.x, pz: cp.z, dt: 1 / 60, touched: false, tilt: 0.95 };
  const st = C.cameraAutoState();
  C.cameraAutoUpdate(st, { theta: 0, pitch: 0.95 }, { ...base, enabled: false });   // off on the first frame
  const on = C.cameraAutoUpdate(st, { theta: target + 1, pitch: 0.95 }, { ...base, enabled: true });
  assert.ok(Math.abs(C.cameraWrapAngle(on.theta - target)) > 0.5 && Math.abs(C.cameraWrapAngle(on.theta - target)) < 1, 'eased a little, did not snap');
  const still = C.cameraAutoUpdate(C.cameraAutoState(), { theta: target + 1, pitch: 0.95 }, { ...base, enabled: true });
  assert.ok(Math.abs(C.cameraWrapAngle(still.theta - target)) < 1e-9, 'a brand new camera snaps once');
  const z = C.cameraAutoUpdate({ idle: 9, fresh: false }, { theta: 2, pitch: 0.95 }, { ...base, dt: 0, enabled: true });
  assert.equal(z.theta, 2);
  const held = C.cameraAutoUpdate({ idle: 9, fresh: false }, { theta: 2, pitch: 0.95 }, { ...base, touched: true, enabled: true });
  assert.equal(held.theta, 2);
});

test('wiring in the frame loop: swipe, held finger, setting, real dt, photo mode', () => {
  const m = HTML.match(/if \(!photo\.on\) \{\n\s*const au = cameraAutoUpdate\([^\n]*\n[^\n]*\n\s*\}/);
  assert.ok(m, 'auto runs only when photo mode is off');
  assert.match(m[0], /touched: swiped \|\| cxIn !== 0 \|\| cyIn !== 0 \|\| cameraHeld\(camPtrs, performance\.now\(\)\), enabled/);
  assert.match(m[0], /enabled: camSet\.auto/);
  assert.match(m[0], /dt: realDt/);
  assert.match(m[0], /CAM_ROUTE_BACK : CAM_ROUTE/);
  assert.match(m[0], /theta = au\.theta; pitch = au\.pitch/);
  assert.match(HTML, /const swiped = !!\(camDrag\.dx \|\| camDrag\.dy\);/);
});

test('respawn and restart snap the view along the route at the checkpoint, even right after a swipe', () => {
  const r = C.cameraRoute(levels[0]), cp = levels[0].checkpoints[0], target = C.cameraAutoYaw(r, cp.x, cp.z);
  const st = C.cameraAutoState(), base = { route: r, px: cp.x, pz: cp.z, dt: 1 / 60, tilt: 0.95, enabled: true };
  C.cameraAutoUpdate(st, { theta: 0, pitch: 0.95 }, { ...base, touched: false });
  C.cameraAutoUpdate(st, { theta: 1, pitch: 0.5 }, { ...base, touched: true });   // a swipe: auto is off for idleReturnS
  C.cameraAutoSnapNext(st);
  const cur = C.cameraAutoUpdate(st, { theta: target + 2, pitch: 0.5 }, { ...base, touched: false });
  assert.ok(Math.abs(C.cameraWrapAngle(cur.theta - target)) < 1e-9 && cur.pitch === 0.95, 'snapped in one frame');
  const resp = HTML.slice(HTML.indexOf('function respawn(reason){'), HTML.indexOf('function updateAttacker('));
  assert.match(resp, /cameraAutoSnapNext\(camAuto\)/);
  const rs = HTML.slice(HTML.indexOf('function restart(){'), HTML.indexOf('function restart(){') + 1200);
  assert.match(rs, /permadeath\) \{[^\n]*\n\s*cameraAutoSnapNext\(camAuto\);/, 'hardcore restart (no respawn call) snaps too');
});

test('a camera finger silent for heldStaleS stops holding auto off but is kept, and its next move holds again', () => {
  const ms = AC.heldStaleS * 1000, ptrs = new Map([[1, { t0: 0, tl: 0, drag: true }]]);
  assert.equal(C.cameraHeld(ptrs, ms), true, 'a drag heard from within heldStaleS holds the view');
  assert.equal(C.cameraHeld(ptrs, ms + 1), false, 'silent past heldStaleS (a missed pointerup, or a finger held still): auto may come back');
  assert.equal(ptrs.size, 1, 'the pointer is not deleted');
  ptrs.get(1).tl = ms + 50;   // its next pointermove
  assert.equal(C.cameraHeld(ptrs, ms + 60), true, 'moving again holds the view again');
  assert.equal(C.cameraHeld(new Map([[2, { t0: 0, tl: 0, dead: true }]]), 5), true, 'a pinch finger holds too');
  assert.equal(C.cameraHeld(new Map([[3, { t0: 0, tl: 0 }]]), 5), false, 'a plain touch (not yet a drag) does not');
  assert.match(HTML, /t0: now, tl: now, drag: false, dead: false/);
  assert.match(HTML, /q\.x = e\.clientX; q\.y = e\.clientY; q\.tl = performance\.now\(\);\n\s*if \(camPinch && camPtrs\.size === 2\)/, 'every move, pinch moves included, refreshes tl');
  assert.doesNotMatch(HTML, /cameraPruneHeld/);
  // nothing outside camUp clears camPinch, so a pinch released after a long still hold still saves its distance
  assert.equal((HTML.match(/\n\s+(if \([^\n]*\) )?camPinch = null;/g) || []).length, 1, 'only camUp clears the pinch');
  assert.match(HTML, /if \(wasPinch && !camPinch && !photo\.on\) applyCamSet\(\{tilt: false\}\);/);
});

test('cameraStale counts from the last event: a drag held over staleMs is not dropped when a second finger lands', () => {
  const st = C.CAMERA_CFG.gesture.staleMs;
  assert.equal(C.cameraStale({ t0: 0, tl: st + 100 }, st + 200), false);
  assert.equal(C.cameraStale({ t0: 0, tl: 100 }, st + 101), true);
  assert.equal(C.cameraStale({ t0: 1000 }, 1000 + st + 1), true, 'a pointer without tl falls back to t0');
});
