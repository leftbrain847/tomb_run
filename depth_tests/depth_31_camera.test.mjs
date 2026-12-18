// depth 31: camera. The pure block between the CAMERA CFG markers is loaded without a browser; the wiring is checked on the page source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
assert.ok(a > 0 && b > a, 'camera block markers found');
const names = 'CAMERA_CFG cameraSanitize cameraLoad cameraSave cameraAxis cameraDragDelta cameraPitchClamp cameraPinchDistance cameraWheelDistance cameraApplyPreset cameraPresetOf cameraDesired cameraIsDrag cameraIsTap cameraCanPinch cameraStale'.split(' ');
const C = new Function('const document = undefined, window = undefined, localStorage = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const CFG = C.CAMERA_CFG, D = CFG.defaults;
const mem = (init = {}) => { const m = {...init}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m }; };
const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };

test('defaults sit inside their ranges, and a settings object is full and valid', () => {
  for (const k of Object.keys(CFG.ranges)) { const r = CFG.ranges[k]; assert.ok(r.min < r.max && D[k] >= r.min && D[k] <= r.max, k); }
  assert.deepEqual(C.cameraSanitize(null), D);
  assert.equal(D.invertX, false); assert.equal(D.invertY, false);
});

test('load: missing, throwing, junk and out-of-range storage all give valid settings', () => {
  assert.deepEqual(C.cameraLoad(thrower), D);
  assert.deepEqual(C.cameraLoad(undefined), D);
  assert.deepEqual(C.cameraLoad(null), D);
  assert.deepEqual(C.cameraLoad(mem()), D);
  assert.deepEqual(C.cameraLoad(mem({ [CFG.storageKey]: '{not json' })), D);
  assert.deepEqual(C.cameraLoad(mem({ [CFG.storageKey]: '[1,2]' })), D);
  const s = C.cameraLoad(mem({ [CFG.storageKey]: JSON.stringify({ distance: 999, height: -5, tilt: 'x', fov: null, sensitivity: 2, invertY: true, invertX: 'yes', extra: 1 }) }));
  assert.equal(s.distance, CFG.ranges.distance.max); assert.equal(s.height, CFG.ranges.height.min);
  assert.equal(s.tilt, D.tilt); assert.equal(s.fov, D.fov); assert.equal(s.sensitivity, 2);
  assert.equal(s.invertY, true); assert.equal(s.invertX, false); assert.ok(!('extra' in s));
  assert.equal(C.cameraSanitize({ distance: NaN }).distance, D.distance);
  assert.equal(C.cameraSanitize({ distance: Infinity }).distance, D.distance);
});

test('save: one key, round trips, clamps, and a throwing store returns false', () => {
  const st = mem();
  assert.equal(C.cameraSave(st, { ...D, distance: 7, fov: 500, invertY: true }), true);
  assert.deepEqual(Object.keys(st.m), [CFG.storageKey]);
  const back = C.cameraLoad(st);
  assert.equal(back.distance, 7); assert.equal(back.fov, CFG.ranges.fov.max); assert.equal(back.invertY, true);
  assert.equal(C.cameraSave(thrower, D), false);
  assert.equal(C.cameraSave(undefined, D), false);
});

test('stick: right = positive, deadzone, curve, sensitivity and invert', () => {
  const s = { ...D, sensitivity: 1 };
  assert.equal(C.cameraAxis(0, false, s), 0);
  assert.equal(C.cameraAxis(CFG.stick.deadzone, false, s), 0);
  assert.ok(C.cameraAxis(1, false, s) > 0 && C.cameraAxis(-1, false, s) < 0);
  assert.equal(C.cameraAxis(1, false, s), 1);
  assert.equal(C.cameraAxis(1, true, s), -1);
  assert.ok(C.cameraAxis(0.5, false, s) < 0.5, 'half push turns slower than half rate (fine control)');
  assert.equal(C.cameraAxis(1, false, { ...s, sensitivity: 2 }), 2);
  assert.equal(C.cameraAxis(5, false, s), 1, 'out-of-range input is clamped');
  assert.equal(C.cameraAxis(NaN, false, s), 0);
});

test('stick yaw rate in the frame loop equals the config (depth_28 pins the literal 1.2)', () => {
  assert.equal(CFG.stick.yawRate, 1.2);
  assert.match(HTML, /theta -= cxIn \* 1\.2 \* realDt;/);
});

test('drag: right turns the view right, up looks up, invert flags flip, sensitivity scales, frame rate does not matter', () => {
  const s = { ...D };
  const r = C.cameraDragDelta(100, 0, s), l = C.cameraDragDelta(-100, 0, s);
  assert.ok(r.dTheta < 0 && l.dTheta > 0, 'theta falls when turning right, as the stick does');
  assert.equal(r.dPitch, 0);
  assert.ok(C.cameraDragDelta(0, -100, s).dPitch < 0, 'drag up lowers pitch = looks up');
  assert.ok(C.cameraDragDelta(0, 100, s).dPitch > 0);
  assert.ok(C.cameraDragDelta(100, 0, { ...s, invertX: true }).dTheta > 0);
  assert.ok(C.cameraDragDelta(0, -100, { ...s, invertY: true }).dPitch > 0);
  const half = C.cameraDragDelta(100, 0, { ...s, sensitivity: D.sensitivity / 2 }).dTheta;
  assert.ok(Math.abs(half - r.dTheta / 2) < 1e-12);
  // pure function of pixels: one 100px drag equals ten 10px drags
  let sum = 0; for (let i = 0; i < 10; i++) sum += C.cameraDragDelta(10, 0, s).dTheta;
  assert.ok(Math.abs(sum - r.dTheta) < 1e-12);
  assert.ok(Math.abs(r.dTheta) * 180 / Math.PI > 25 && Math.abs(r.dTheta) * 180 / Math.PI < 90, '100 px is a moderate turn');
});

test('pitch clamps to the tilt range', () => {
  assert.equal(C.cameraPitchClamp(-3), CFG.ranges.tilt.min);
  assert.equal(C.cameraPitchClamp(9), CFG.ranges.tilt.max);
  assert.equal(C.cameraPitchClamp(0.5), 0.5);
});

test('pinch: spreading zooms in, pinching pulls back, always inside min/max', () => {
  assert.ok(C.cameraPinchDistance(10, 100, 200) < 10);
  assert.ok(C.cameraPinchDistance(10, 100, 50) > 10);
  assert.equal(C.cameraPinchDistance(10, 100, 100), 10);
  assert.equal(C.cameraPinchDistance(10, 100, 100000), CFG.ranges.distance.min);
  assert.equal(C.cameraPinchDistance(10, 100, 0.001), CFG.ranges.distance.max);
  assert.equal(C.cameraPinchDistance(10, 0, 50), 10, 'a zero starting span changes nothing');
  assert.equal(C.cameraPinchDistance(10, 100, 0), 10);
});

test('wheel: down pulls back, up zooms in, clamped, same relative step near and far', () => {
  assert.ok(C.cameraWheelDistance(10, 100) > 10 && C.cameraWheelDistance(10, -100) < 10);
  assert.equal(C.cameraWheelDistance(CFG.ranges.distance.max, 100), CFG.ranges.distance.max);
  assert.equal(C.cameraWheelDistance(CFG.ranges.distance.min, -100), CFG.ranges.distance.min);
  assert.equal(C.cameraWheelDistance(10, NaN), 10);
  assert.ok(Math.abs(C.cameraWheelDistance(8, 50) / 8 - C.cameraWheelDistance(16, 50) / 16) < 1e-12);
});

test('presets: 3-4, unique, inside every range, apply keeps sensitivity and invert, and are recognised', () => {
  assert.ok(CFG.presets.length >= 3 && CFG.presets.length <= 4);
  assert.equal(new Set(CFG.presets.map(p => p.id)).size, CFG.presets.length);
  for (const p of CFG.presets) {
    for (const k of ['distance', 'height', 'tilt', 'fov']) assert.ok(p[k] >= CFG.ranges[k].min && p[k] <= CFG.ranges[k].max, p.id + ' ' + k);
    const s = C.cameraApplyPreset({ ...D, sensitivity: 2.2, invertY: true }, p.id);
    assert.equal(s.distance, p.distance); assert.equal(s.tilt, p.tilt); assert.equal(s.sensitivity, 2.2); assert.equal(s.invertY, true);
    assert.equal(C.cameraPresetOf(s), p.id);
  }
  assert.equal(C.cameraPresetOf({ ...D, distance: 4.4 }), null);
  assert.equal(C.cameraPresetOf(D), 'classic', 'the default is the Classic preset');
  assert.deepEqual(C.cameraApplyPreset(D, 'nope'), D);
});

test('desired camera: behind the heading at the distance, unchanged from the pre-settings camera at defaults', () => {
  const p = { x: 3, y: 2, z: -4 }, fx = 0, fz = -1;
  const w = C.cameraDesired(p, fx, fz, D.distance, D.tilt, D.height);
  assert.ok(Math.abs(w.pos.x - 3) < 1e-9);
  assert.ok(Math.abs(w.pos.z - (-4 + D.distance * Math.cos(D.tilt))) < 1e-9, 'behind the player');
  assert.ok(Math.abs(w.pos.y - (2 + 1.2 + D.distance * Math.sin(D.tilt))) < 1e-9);
  assert.deepEqual(w.look, { x: 3, y: 3.2, z: -4 + fz * 1.5 });
  const far = C.cameraDesired(p, fx, fz, 15, D.tilt, D.height);
  assert.ok(Math.hypot(far.pos.x - p.x, far.pos.y - p.y - D.height, far.pos.z - p.z) > Math.hypot(w.pos.x - p.x, w.pos.y - p.y - D.height, w.pos.z - p.z));
});

test('wiring: two-step update, pinch routed to the camera while page zoom stays blocked, wheel, settings panel', () => {
  assert.match(HTML, /cameraApply\(cameraDesired\(p, fx, fz, R, pitch, camSet\.height\)\);/);
  assert.match(HTML, /document\.addEventListener\('touchmove', e => \{ if \(e\.touches\.length > 1\) e\.preventDefault\(\); \}, \{passive:false\}\);/);
  assert.match(HTML, /cameraPinchDistance\(camPinch\.dist0/);
  assert.match(HTML, /camEl\.addEventListener\('wheel'/);
  assert.match(HTML, /id = 'cambtn'/); assert.match(HTML, /Reset to default/);
  assert.match(HTML, /cameraSave\(localStorage, camSet\)/);
  const blk = HTML.slice(a, b);
  assert.ok(!/googleapis|https?:\/\//.test(blk), 'no external loads');
});

const ptr = (o = {}) => ({ x: 100, y: 100, x0: 100, y0: 100, t0: 1000, drag: false, dead: false, ...o });

test('gesture: a short still touch is a tap; a drag, a long press, a cancel or a pinch finger is not', () => {
  assert.equal(C.cameraIsTap(ptr(), 1100), true);
  assert.equal(C.cameraIsTap(ptr({ x: 100 + CFG.drag.thresholdPx }), 1100), true);
  assert.equal(C.cameraIsTap(ptr({ x: 100 + CFG.drag.thresholdPx + 1 }), 1100), false, 'moved past the threshold');
  assert.equal(C.cameraIsTap(ptr({ drag: true }), 1100), false);
  assert.equal(C.cameraIsTap(ptr(), 1000 + CFG.drag.tapMs), false, 'held too long');
  assert.equal(C.cameraIsTap(ptr({ dead: true }), 1100), false, 'was part of a pinch');
  assert.equal(C.cameraIsTap(ptr(), 1100, false), false, 'a cancelled pointer never throws');
  assert.equal(C.cameraIsDrag(ptr({ y: 150 })), true);
});

test('gesture: two fingers close in time pinch; a late second finger or a mid-drag first does not', () => {
  const w = CFG.gesture.pinchWindowMs;
  assert.equal(C.cameraCanPinch(ptr(), ptr({ t0: 1000 + w })), true);
  assert.equal(C.cameraCanPinch(ptr(), ptr({ t0: 1000 + w + 1 })), false);
  assert.equal(C.cameraCanPinch(ptr({ drag: true }), ptr({ t0: 1010 })), false);
  assert.equal(C.cameraCanPinch(ptr({ x: 200 }), ptr({ t0: 1010 })), false, 'first finger already moved past the threshold');
  assert.equal(C.cameraCanPinch(ptr({ dead: true }), ptr({ t0: 1010 })), false);
});

test('gesture: stale pointers are dropped after the configured time', () => {
  assert.equal(C.cameraStale(ptr(), 1000 + CFG.gesture.staleMs), false);
  assert.equal(C.cameraStale(ptr(), 1000 + CFG.gesture.staleMs + 1), true);
});

test('buttons: positions are config values and sit in the top row, clear of the sticks', () => {
  for (const k of ['gear', 'view']) assert.ok(CFG.ui[k].top < 60 && CFG.ui[k].right > 14 && CFG.ui[k].right < 200);
  assert.match(HTML, /gear\.style\.top = CAMERA_CFG\.ui\.gear\.top/);
});

test('wiring: frame loop uses invertY, pitchRate, the drag delta, fov from settings; lostpointercapture and won drain', () => {
  assert.match(HTML, /cameraAxis\(clamp\(\(keys\.ArrowUp[^\n]*camSet\.invertY, camSet\)/);
  assert.match(HTML, /pitch - cyIn \* CAMERA_CFG\.stick\.pitchRate \* realDt/);
  assert.match(HTML, /cameraDragDelta\(camDrag\.dx, camDrag\.dy, camSet\)/);
  assert.match(HTML, /cam\.fov = camSet\.fov; cam\.updateProjectionMatrix\(\)/);
  assert.match(HTML, /new THREE\.PerspectiveCamera\(camSet\.fov/);
  assert.match(HTML, /'lostpointercapture', camUp/);
  assert.match(HTML, /if \(won\) camDrag\.dx = camDrag\.dy = 0;/);
  assert.match(HTML, /CAMERA_CFG\.gesture\.wheelSaveMs/);
});
