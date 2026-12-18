// depth 31: walls (J's UAT 2026-12-18). (c) the hero's body circle never overlaps a wall segment; (b) the camera pull-in and
// (a) the occluder selection are pure functions loaded from the CAMERA CFG block. Generated levels N 2..20, seeds 1..5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
const names = 'WALLCAM_CFG wallRayT cameraPullIn cameraPullStep wallOccluders wallCutTarget wallCutEase cameraDesired'.split(' ');
const C = new Function('const document = undefined, window = undefined, localStorage = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const DT = 0.05, R = T.PHYS.BODY_R;
assert.equal(R, 0.3, 'body radius is pinned by docs/obstacle_rules.md');

const lcg = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
const nearest = (lv, sim, x, z) => T.wallNearestSim(lv, sim, x, z, 5);

// the level with its hazards taken out, so the walk is not cut short by a death; walls, bounds, slabs and anchors are the real ones
function calm(lv){ return {...lv, hazards: [], attacker: {...lv.attacker, alive: false}}; }
function runFrom(lv, x, z, rnd, steps, moves, mode, tag){
  const sim = T.createSim(lv, {moves});
  const g = T.groundAtSim(lv, sim, x, z);
  if (g === null || nearest(lv, sim, x, z) < R) return 0;   // not a standable, wall-clear spot
  sim.p.x = x; sim.p.z = z; sim.p.y = g; sim.p.grounded = true; sim.p.vy = 0;
  const ang = rnd() * Math.PI * 2;
  let mx = Math.cos(ang), mz = Math.sin(ang), n = 0;
  const hasAlc = true;
  for (let i = 0; i < steps && !sim.dead && !sim.won; i++){
    if (i % 12 === 0 && rnd() < 0.5){ const t = rnd() * Math.PI * 2; mx = Math.cos(t); mz = Math.sin(t); }
    const input = {mx, mz, jump: mode !== 'walk' && rnd() < 0.12, slide: mode !== 'walk' && rnd() < 0.1, whip: mode === 'all' && rnd() < 0.05};
    if (mode === 'all' && rnd() < 0.04) sim.kick = {x: (rnd() - 0.5) * 12, z: (rnd() - 0.5) * 12, t: 0.3};   // a knockback push
    T.simStep(lv, sim, input, DT);
    const d = nearest(lv, sim, sim.p.x, sim.p.z);
    if (hasAlc){
      let dAll = Infinity; for (const w of lv.walls) if (!(sim.opened.size && T.wallSecretPieceSim(lv, w))) dAll = Math.min(dAll, T.wallDistSim(w, sim.p.x, sim.p.z));   // an opened cracked wall is a way through
      if (dAll < R - 1e-6) assert.ok(lv.bounds.some(b => b.name === 'alcove' && sim.p.x > b.x0 - 1.5 && sim.p.x < b.x1 + 1.5 && sim.p.z > b.z0 - 1.5 && sim.p.z < b.z1 + 1.5), `${tag}: on a wall away from every alcove`);
    }
    assert.ok(d >= R - 1e-6, `${tag}: body ${d.toFixed(3)} from a wall at step ${i} (x ${sim.p.x.toFixed(2)}, z ${sim.p.z.toFixed(2)})`);
    n++;
  }
  return n;
}

test('hero vs wall: walk, slide, jump, wall-jump, whip and knockback never put the body circle on a wall (levels 2..20, seeds 1..5)', () => {
  const moves = ['slide', 'ledge', 'whip', 'walljump'];
  let frames = 0;
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = calm(T.generateLevel(N, seed)), rnd = lcg(N * 100 + seed);
    const spots = lv.bounds.filter(bd => bd.name !== 'secret').map(bd => [(bd.x0 + bd.x1)/2, (bd.z0 + bd.z1)/2]);
    // plus spots right beside walls: a point 0.31..0.6 from the middle of a piece, on the room side
    for (let k = 0; k < 24; k++){
      const w = lv.walls[Math.floor(rnd() * lv.walls.length)];
      const mx = (w[0] + w[2])/2, mz = (w[1] + w[3])/2, L = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, off = (0.31 + rnd()*0.3) * (rnd() < 0.5 ? 1 : -1);
      spots.push([mx - (w[3] - w[1])/L*off, mz + (w[2] - w[0])/L*off]);
    }
    const mode = ['walk', 'jump', 'all'];
    spots.forEach(([x, z], i) => { frames += runFrom(lv, x, z, rnd, 70, moves, mode[i % 3], `N${N} s${seed} spot${i}`); });
  }
  assert.ok(frames > 100000, 'frames walked: ' + frames);
});

test('hero vs wall: a hero pressing straight into a wall of every generated room stops at the body radius, not on the line', () => {
  let reached = 0, stuck = 0;
  for (let N = 2; N <= 20; N += 3){
    const lv = T.generateLevel(N, 1), sim0 = T.createSim(lv, {});
    for (const w of lv.walls){
      const L = Math.hypot(w[2] - w[0], w[3] - w[1]);
      if (L < 0.5) continue;
      const tx = (w[2] - w[0])/L, tz = (w[3] - w[1])/L, mx = (w[0] + w[2])/2, mz = (w[1] + w[3])/2;
      for (const s of [-1, 1]){
        const sx = mx - tz*s*1.0, sz = mz + tx*s*1.0;   // one unit off the wall, then walk into it
        if (T.groundAtSim(lv, sim0, sx, sz) === null || nearest(lv, sim0, sx, sz) < 0.9) continue;
        const sim = T.createSim({...lv, hazards: []}, {});
        sim.p.x = sx; sim.p.z = sz; sim.p.y = T.groundAtSim(lv, sim, sx, sz); sim.p.grounded = true;
        for (let i = 0; i < 30 && !sim.dead; i++) T.simStep({...lv, hazards: []}, sim, {mx: tz*s, mz: -tx*s}, DT);
        const dEnd = nearest(lv, sim, sim.p.x, sim.p.z), dW = T.wallDistSim(w, sim.p.x, sim.p.z);
        assert.ok(dEnd >= R - 1e-6);
        if (!sim.dead && dW < 0.95) { reached++; assert.ok(dEnd < R + 0.08 || dW > dEnd + 0.01 && dEnd < 0.7, `stopped ${dW.toFixed(3)} from the wall (nearest ${dEnd.toFixed(3)}), not at ${R}`); } else stuck++;   // stuck: something else (a block, a ledge) stopped it first
      }
    }
  }
  assert.ok(reached > 200 && reached > 3*stuck, `walls pressed into: ${reached} reached, ${stuck} stopped elsewhere`);
});

test('hero vs wall: wallClearSim lets the body move away from a wall it starts too close to, and never across one', () => {
  const lv = {walls: [[0, 0, 4, 0, 0, 4]]};
  assert.equal(T.wallClearSim(lv, null, 2, 0.5, 2, 1), true);      // free, near
  assert.equal(T.wallClearSim(lv, null, 2, 0.2, 2, 0.5), false);   // into the band
  assert.equal(T.wallClearSim(lv, null, 2, 0.2, 2, 0.1), true);    // away from a wall it is already inside the band of... (0.1 -> 0.2 is away)
  assert.equal(T.wallClearSim(lv, null, 2, -0.5, 2, 0.5), false);  // across the wall
  assert.equal(T.wallClearSim(lv, null, 9, 0.1, 9, 0.2), true);    // beyond the end by more than the radius
});

// ---- (b) the camera pull-in
const head = {x: 0, y: 1.2, z: 0};
test('pull-in: no wall in the way leaves the desired place unchanged', () => {
  const r = C.cameraPullIn(head, {x: 0, y: 9, z: -6}, [[-5, 4, 5, 4, 0, 4]]);
  assert.deepEqual(r.pos, {x: 0, y: 9, z: -6}); assert.equal(r.hit, -1);
  assert.deepEqual(C.cameraPullIn(head, {x: 0, y: 9, z: -6}, []).pos, {x: 0, y: 9, z: -6});
  assert.deepEqual(C.cameraPullIn(head, {x: 0, y: 9, z: -6}, undefined).pos, {x: 0, y: 9, z: -6});
});
test('pull-in: a wall behind the hero puts the camera in front of its face, margin included', () => {
  const walls = [[-5, -2, 5, -2, 0, 4]], P = C.WALLCAM_CFG.pullIn;
  const r = C.cameraPullIn({x: 0, y: 1.2, z: 0}, {x: 0, y: 1.2, z: -6}, walls);   // level ray at head height: hits at 2
  assert.equal(r.hit, 0);
  assert.ok(Math.abs(r.pos.z - -(2 - P.wallHalf - P.margin)) < 1e-9, 'z ' + r.pos.z);
  assert.ok(r.pos.z > -2 + P.wallHalf, 'in front of the wall face');
  // the camera is above the wall top at the crossing: the ray goes over it
  assert.equal(C.cameraPullIn({x: 0, y: 3, z: 0}, {x: 0, y: 30, z: -6}, [[-5, -0.5, 5, -0.5, 0, 4]]).hit, -1, 'the ray is at 5.25 when it crosses a 4 m wall');
});
test('pull-in: height check, nearest wall wins, minDist holds, opened walls are skipped', () => {
  const walls = [[-5, -3, 5, -3, 0, 4], [-5, -1.5, 5, -1.5, 0, 4]];
  const P = C.WALLCAM_CFG.pullIn;
  assert.equal(C.cameraPullIn(head, {x: 0, y: 1.2, z: -6}, walls).hit, 1, 'the nearer wall is the first hit');
  assert.equal(C.cameraPullIn(head, {x: 0, y: 1.2, z: -6}, walls, undefined, i => i === 1).hit, 0, 'skip drops the near one');
  // over the top: wall 0..2 tall, the ray is at 8 when it crosses
  assert.equal(C.cameraPullIn({x: 0, y: 6, z: 0}, {x: 0, y: 12, z: -6}, [[-5, -2, 5, -2, 0, 2]]).hit, -1);
  // under a floating wall piece
  assert.equal(C.cameraPullIn({x: 0, y: 0.2, z: 0}, {x: 0, y: 0.2, z: -6}, [[-5, -2, 5, -2, 1, 2]]).hit, -1);
  // a wall closer than minDist: the camera is no nearer the head than minDist
  const near = C.cameraPullIn(head, {x: 0, y: 1.2, z: -6}, [[-5, -0.4, 5, -0.4, 0, 4]]);
  assert.ok(Math.abs(near.dist - P.minDist) < 1e-9);
  assert.ok(Math.abs(Math.hypot(near.pos.x - head.x, near.pos.y - head.y, near.pos.z - head.z) - P.minDist) < 1e-9);
  // a wall off to the side of the ray, and one that does not reach it
  assert.equal(C.cameraPullIn(head, {x: 0, y: 1.2, z: -6}, [[2, -2, 5, -2, 0, 4]]).hit, -1);
  // off: unchanged
  const off = {...C.WALLCAM_CFG, pullIn: {...P, on: false}};
  assert.equal(C.cameraPullIn(head, {x: 0, y: 1.2, z: -6}, walls, off).hit, -1);
  // zero-length ray
  assert.deepEqual(C.cameraPullIn(head, {...head}, walls).pos, head);
});
test('pull-in step: snaps in at once, glides out, and never leaves the camera past the wall', () => {
  const walls = [[-5, -2, 5, -2, 0, 4]], want = {x: 0, y: 1.2, z: -6};
  let r = C.cameraPullStep(null, {x: 0, y: 1.2, z: 0}, want, walls, 0.016);
  const inZ = r.pos.z; assert.ok(inZ > -2);
  // the wall is gone: the camera eases back out, monotone, ends at the desired place
  let prev = inZ, st = r.st;
  for (let i = 0; i < 400; i++){
    r = C.cameraPullStep(st, {x: 0, y: 1.2, z: 0}, want, [], 0.016); st = r.st;
    assert.ok(r.pos.z <= prev + 1e-12); prev = r.pos.z;
  }
  assert.ok(Math.abs(r.pos.z - -6) < 1e-6);
  assert.ok(prev < inZ - 1, 'it moved out');
  // a wall appears at the eased place: in at once
  r = C.cameraPullStep({dist: 6}, {x: 0, y: 1.2, z: 0}, want, walls, 0.016);
  assert.ok(r.pos.z > -2);
  // a huge dt does not overshoot
  assert.ok(C.cameraPullStep({dist: 1}, {x: 0, y: 1.2, z: 0}, want, [], 99).pos.z >= -6 - 1e-9);
});

// ---- (a) the occluder selection
test('occluders: walls crossing the hero->camera line are chosen, with a height check', () => {
  const walls = [[-2, -2, 2, -2, 0, 4], [-2, 3, 2, 3, 0, 4], [3, -2, 6, -2, 0, 4], [-2, -1, 2, -1, 0, 4]];
  const from = {x: 0, y: 1.2, z: 0}, to = {x: 0, y: 1.2, z: -6};
  assert.deepEqual(C.wallOccluders(walls, from, to).sort(), [0, 3]);
  assert.deepEqual(C.wallOccluders(walls, from, to, undefined, i => i === 3), [0]);
  assert.deepEqual(C.wallOccluders([], from, to), []);
  assert.deepEqual(C.wallOccluders(walls, from, to, {...C.WALLCAM_CFG, cut: {...C.WALLCAM_CFG.cut, on: false}}), []);
  // the camera far above and the wall low: a crossing wall whose top is far under the line is not chosen
  assert.deepEqual(C.wallOccluders([[-2, -5, 2, -5, 0, 2]], {x: 0, y: 1.2, z: 0}, {x: 0, y: 30, z: -6}), []);
  // a neighbour piece beside the line, face to the line, within pad: chosen; edge-on: not; far: not
  const pad = C.WALLCAM_CFG.cut.pad;
  assert.deepEqual(C.wallOccluders([[0.3, -2, 2, -2, 0, 4]], from, to), [0], 'crossing is not needed when the piece is a neighbour of the ray: it ends at x 0.3, within pad');
  assert.deepEqual(C.wallOccluders([[pad + 0.5, -2, pad + 2, -2, 0, 4]], from, to), []);
  assert.deepEqual(C.wallOccluders([[0.4, -1, 0.4, -5, 0, 4]], from, to), [], 'a wall running along the line is edge-on');
});
test('occluders: a generated level wall between the hero and a camera behind it is chosen as a whole run, not one piece', () => {
  const lv = T.generateLevel(5, 2);
  const w = lv.walls[0], L = Math.hypot(w[2] - w[0], w[3] - w[1]), tx = (w[2] - w[0])/L, tz = (w[3] - w[1])/L;
  const mx = (w[0] + w[2])/2, mz = (w[1] + w[3])/2;
  const from = {x: mx - tz*1.5, y: 1.2, z: mz + tx*1.5}, to = {x: mx + tz*4, y: 3, z: mz - tx*4};
  const hit = C.wallOccluders(lv.walls, from, to);
  assert.ok(hit.includes(0));
  assert.ok(hit.length >= 2, 'neighbours of the crossed piece are chosen too: ' + hit.length);
});
test('cutaway: target heights and the ease', () => {
  const c = C.WALLCAM_CFG.cut;
  assert.equal(C.wallCutTarget(4, true), c.skirt); assert.equal(C.wallCutTarget(4, false), 4); assert.equal(C.wallCutTarget(0.2, true), 0.2);
  let h = 4; for (let i = 0; i < 200; i++) h = C.wallCutEase(h, c.skirt, 0.016);
  assert.equal(h, c.skirt);
  assert.ok(C.wallCutEase(4, 0.4, 0.016) < 4 && C.wallCutEase(4, 0.4, 0.016) > 0.4);
});
test('wiring: the page uses the pull-in between cameraDesired and cameraApply and the wall cutaway in updateOcclusion', () => {
  assert.ok(/function cameraApply\(w\)\{[\s\S]{0,300}cameraPullStep\(camPull/.test(HTML));
  assert.ok(HTML.includes('adapted from leftbrain847/3D_engine src/lot_cutaway.js'));
  assert.ok(/wallOccluders\(level\.walls/.test(HTML));
});

// ---- review fixes
test('occluders: a wall ahead of or beside the hero is never chosen; one on the camera side is', () => {
  const from = {x: 0, y: 1.2, z: 0}, to = {x: 0, y: 9, z: -5};
  for (const z of [0.3, 0.5, 0.85, 1.2, 2]) assert.deepEqual(C.wallOccluders([[-2, z, 2, z, 0, 4]], from, to), [], 'wall ahead at z ' + z);
  for (const z of [0.3, 0.85, 2]) assert.deepEqual(C.wallOccluders([[0.3, z, 3, z, 0, 4]], from, to), [], 'padded wall ahead at z ' + z);
  assert.deepEqual(C.wallOccluders([[-2, 0.1, 2, 0.1, 0, 4]], from, to), [], 'a wall at the hero is not behind them');
  assert.deepEqual(C.wallOccluders([[0.3, -2, 3, -2, 0, 4]], from, to), [0], 'a padded wall on the camera side');
  assert.deepEqual(C.wallOccluders([[-2, -2, 2, -2, 0, 4]], from, {x: 0, y: 3, z: -5}), [0], 'a wall the line crosses');
  assert.ok(C.WALLCAM_CFG.cut.heroPad > 0);
  assert.ok(/C\.heroPad/.test(HTML));
});
test('cracked-wall pieces are identified (the page never lowers them before they open)', () => {
  let found = 0;
  for (let N = 3; N <= 40; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed);
    if (!lv.secrets || !lv.secrets.length) continue;
    const idx = lv.walls.map((w, i) => T.wallSecretPieceSim(lv, w) ? i : -1).filter(i => i >= 0);
    assert.ok(idx.length >= 1, `N${N} s${seed}: the cracked wall has pieces`);
    found += idx.length;
    const s = lv.secrets[0];
    const from = {x: s.a.x - s.n.x*2, y: 1.2, z: s.a.z - s.n.z*2}, to = {x: s.a.x + s.n.x*0.01 + (s.b.x - s.a.x)/2, y: 3, z: s.a.z + (s.b.z - s.a.z)/2 + s.n.z*3};
    const skip = i => idx.includes(i);
    assert.ok(!C.wallOccluders(lv.walls, from, to, undefined, skip).some(i => idx.includes(i)));
  }
  assert.ok(found > 0);
  assert.ok(/wallSkipCut = i => wallSkipOpen\(i\) \|\| wallSecret\[i\]/.test(HTML));
});
test("every 'alcove'-flagged wall piece touches an alcove (levels 2..40 x seeds 1..10)", () => {
  let flagged = 0;
  for (let N = 2; N <= 40; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed), alc = lv.bounds.filter(b => b.name === 'alcove');
    for (const w of lv.walls){
      if (w[6] !== 'alcove') continue;
      flagged++;
      const near = (x, z) => alc.some(b => x >= b.x0 - 1e-6 && x <= b.x1 + 1e-6 && z >= b.z0 - 1e-6 && z <= b.z1 + 1e-6);
      assert.ok(near(w[0], w[1]) || near(w[2], w[3]), `N${N} s${seed}: flagged piece touches no alcove`);
    }
  }
  assert.ok(flagged > 0);
});
