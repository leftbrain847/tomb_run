// depth 32: auto camera. Pure functions come from the CAMERA CFG block; real levels come from the generator block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
const names = 'CAMERA_CFG AUTO_CAM_CFG cameraSanitize cameraLoad cameraApplyPreset cameraPresetOf cameraRoute cameraRouteBuild cameraRouteReversed cameraRouteNearest cameraRouteAt cameraAutoYaw cameraWrapAngle cameraEaseAngle cameraAutoUpdate cameraAutoState cameraDesired'.split(' ');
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

test('route direction matches the real walking direction on real levels and HANDMADE', () => {
  const set = [T.HANDMADE, ...[2, 4, 7, 10, 15, 22, 30, 40].flatMap(n => [1, 7].map(sd => T.generateLevel(n, sd)))];
  const angles = [];
  for (const lv of set) {
    const P = truthPath(lv, lv.checkpoints[0], lv.ruby); if (!P) continue;
    const r = C.cameraRoute(lv);
    for (let i = 0; i < P.length - 1; i += 5) {
      const p = P[i], th = C.cameraAutoYaw(r, p.x, p.z); if (th === null) continue;
      let j = i; while (j < P.length - 1 && Math.hypot(P[j].x - p.x, P[j].z - p.z) < 3) j++;   // where the walker really heads next
      if (j === i) continue;
      const w = Math.atan2(-(P[j].x - p.x), -(P[j].z - p.z));
      angles.push(Math.abs(C.cameraWrapAngle(th - w)) * 180 / Math.PI);
    }
  }
  angles.sort((x, y) => x - y);
  assert.ok(angles.length > 200, 'enough samples: ' + angles.length);
  const p90 = angles[Math.floor(angles.length * 0.9)];
  assert.ok(p90 < 40, '90th percentile ' + p90.toFixed(1) + ' deg');
  // a few samples at one tight turn (level 10 seed 1 near (-2.4, 12): the checkpoint line cuts the corner of a stairs-to-puzzle turn) reach ~98 deg; the room-centre route had 446 of them
  const wrong = angles.filter(a => a > 90).length;
  assert.ok(wrong <= angles.length * 0.01 && angles[angles.length - 1] < 110, 'samples facing the wrong way: ' + wrong + ' of ' + angles.length + ', worst ' + angles[angles.length - 1].toFixed(0));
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
  assert.match(m[0], /touched: swiped \|\| cxIn !== 0 \|\| cyIn !== 0 \|\| \[\.\.\.camPtrs\.values\(\)\]\.some\(q => q\.drag \|\| q\.dead\)/);
  assert.match(m[0], /enabled: camSet\.auto/);
  assert.match(m[0], /dt: realDt/);
  assert.match(m[0], /CAM_ROUTE_BACK : CAM_ROUTE/);
  assert.match(m[0], /theta = au\.theta; pitch = au\.pitch/);
  assert.match(HTML, /const swiped = !!\(camDrag\.dx \|\| camDrag\.dy\);/);
});
