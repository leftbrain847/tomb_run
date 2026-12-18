// depth 32: auto camera. Pure functions come from the CAMERA CFG block; real levels come from the generator block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
const names = 'CAMERA_CFG AUTO_CAM_CFG cameraSanitize cameraLoad cameraApplyPreset cameraPresetOf cameraRoute cameraRouteReversed cameraRouteNearest cameraRouteAt cameraAutoYaw cameraWrapAngle cameraEaseAngle cameraAutoUpdate cameraAutoState cameraDesired'.split(' ');
const C = new Function('const document = undefined, window = undefined, localStorage = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const T = loadTomb();
const AC = C.AUTO_CAM_CFG;
const fwd = th => ({ x: -Math.sin(th), z: -Math.cos(th) });
const levels = [[1, 3], [3, 5], [6, 2], [9, 7], [12, 4]].map(([n, s]) => T.generateLevel(n, s));

test('route: built from real levels, ordered, ends at the ruby', () => {
  for (const lv of levels) {
    const r = C.cameraRoute(lv);
    assert.ok(r.pts.length >= lv.rooms.length + 1 && r.total > 10);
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
    for (const cp of lv.checkpoints.slice(0, -0 || undefined)) {
      const th = C.cameraAutoYaw(r, cp.x, cp.z);
      if (th === null) continue;
      const n = C.cameraRouteNearest(r, cp.x, cp.z), ah = C.cameraRouteAt(r, n.arc + AC.lookAheadDist);
      const f = fwd(th), d = { x: ah.x - cp.x, z: ah.z - cp.z }, L = Math.hypot(d.x, d.z);
      assert.ok((f.x * d.x + f.z * d.z) / L > 0.999);
    }
  }
});

test('escape return half: the route is reversed and the view turns around', () => {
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
