// depth 32: whole wall lines cut away between the camera and the hero (J's UAT 2026-12-18 12:10, replacing #75's piece
// picking), and the drawn walls kept off the hero's body ("player still clips through walls").
// Pure functions: wallLines / wallLinesCut / wallCamInside / cameraPullIn from the CAMERA CFG block, wallSidesSim /
// wallBoxesSim / wallPadSim from the generator block. Generated levels N 2..20, seeds 1..5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== CAMERA CFG BEGIN ===='), b = HTML.indexOf('// ==== CAMERA CFG END ====');
const names = 'CAMERA_CFG WALLCAM_CFG wallLines wallLinesCut wallCamInside cameraPullIn cameraPullStep cameraDesired ptSegD wallHeightStep wallCutHold cameraClearHero wallCameraStep wallCutTarget'.split(' ');
const C = new Function('const document = undefined, window = undefined, localStorage = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const W = C.WALLCAM_CFG, R = T.PHYS.BODY_R, DT = 0.05;
assert.equal(R, 0.3, 'body radius is pinned by docs/obstacle_rules.md');

const lcg = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
// a plain one-sided box from a wall [x1, z1, x2, z2, base, h], centred (enough for the synthetic cases)
const box = (w, half = 0.08) => ({x1: w[0], z1: w[1], x2: w[2], z2: w[3], half, base: w[4], h: w[5]});
// a room 10 x 10 with each side in 1 m pieces: lines 0..3 = south (z 0), north (z 10), west (x 0), east (x 10)
function room(){
  const walls = [];
  for (let k = 0; k < 10; k++) walls.push([k, 0, k + 1, 0, 0, 4]);
  for (let k = 0; k < 10; k++) walls.push([k, 10, k + 1, 10, 0, 4]);
  for (let k = 0; k < 10; k++) walls.push([0, k, 0, k + 1, 0, 4]);
  for (let k = 0; k < 10; k++) walls.push([10, k, 10, k + 1, 0, 4]);
  return {walls, boxes: walls.map(w => box(w)), L: C.wallLines(walls)};
}
const side = (Rm, k) => Rm.walls.map((w, i) => i).filter(i => Math.floor(i / 10) === k);
const lineOfSide = (Rm, k) => Rm.L.lineOf[k*10];
// distance from (x, z) to a drawn box's rectangle in x/z (0 inside): along the centre line [0, len], across [-half, half]
function rectDist(b, x, z){
  const L = Math.hypot(b.x2 - b.x1, b.z2 - b.z1) || 1, ux = (b.x2 - b.x1)/L, uz = (b.z2 - b.z1)/L;
  const s = (x - b.x1)*ux + (z - b.z1)*uz, n = -(x - b.x1)*uz + (z - b.z1)*ux;
  const ds = s < 0 ? -s : s > L ? s - L : 0, dn = Math.max(0, Math.abs(n) - b.half);
  return Math.hypot(ds, dn);
}
const cut = (Rm, from, to, skip) => C.wallLinesCut(Rm.boxes, Rm.L, from, to, W, skip);

// ---- wall lines
test('wall lines: collinear touching pieces are one line, a gap splits a line, every piece is in exactly one line', () => {
  const Rm = room();
  assert.equal(Rm.L.lines.length, 4);
  for (let k = 0; k < 4; k++) assert.deepEqual([...Rm.L.lines[lineOfSide(Rm, k)].pieces].sort((p, q) => p - q), side(Rm, k));
  // a doorway (1 m gap) in the south side splits it
  const walls = [[0, 0, 1, 0, 0, 4], [1, 0, 2, 0, 0, 4], [3, 0, 4, 0, 0, 4], [2, 0.5, 3, 0.5, 0, 4]];
  const L = C.wallLines(walls);
  assert.equal(L.lines.length, 3, 'two runs on z 0 and one parallel line at z 0.5');
  assert.equal(L.lineOf[0], L.lineOf[1]); assert.notEqual(L.lineOf[1], L.lineOf[2]); assert.notEqual(L.lineOf[3], L.lineOf[0]);
  // corners: the four room lines meet at their ends
  for (const ln of Rm.L.lines) assert.equal(ln.ends[0].length + ln.ends[1].length, 2, 'two corners per side');
  // pieces given in reverse direction still group
  assert.equal(C.wallLines([[1, 0, 0, 0, 0, 4], [1, 0, 2, 0, 0, 4]]).lines.length, 1);
});
test('wall lines on real levels (2..20 x seeds 1..5): every piece in one line, pieces collinear and touching, far fewer lines than pieces', () => {
  let pieces = 0, lines = 0, corners = 0;
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed), L = C.wallLines(lv.walls);
    const seen = new Array(lv.walls.length).fill(0);
    L.lines.forEach((ln, id) => {
      for (const i of ln.pieces){
        seen[i]++;
        assert.equal(L.lineOf[i], id);
        const w = lv.walls[i];
        for (const [x, z] of [[w[0], w[1]], [w[2], w[3]]]) assert.ok(C.ptSegD(x, z, ln.ax, ln.az, ln.bx, ln.bz) < 1e-6, `N${N} s${seed}: piece ${i} off its line`);
      }
      // touching: the pieces sorted along the line leave no gap wider than lineTol
      const span = ln.pieces.map(i => { const w = lv.walls[i], t0 = w[0]*ln.dx + w[1]*ln.dz, t1 = w[2]*ln.dx + w[3]*ln.dz; return [Math.min(t0, t1), Math.max(t0, t1)]; }).sort((p, q) => p[0] - q[0]);
      for (let k = 1; k < span.length; k++) assert.ok(span[k][0] <= Math.max(...span.slice(0, k).map(s => s[1])) + W.cut.lineTol + 1e-9, `N${N} s${seed}: gap inside line ${id}`);
      corners += ln.ends[0].length + ln.ends[1].length;
    });
    assert.ok(seen.every(c => c === 1), `N${N} s${seed}: a piece is in ${Math.max(...seen)} lines`);
    pieces += lv.walls.length; lines += L.lines.length;
  }
  assert.ok(pieces > 4 * lines, `pieces ${pieces}, lines ${lines}`);
  assert.ok(corners > lines, 'corners found: ' + corners);
});

test('wall lines split where the floor height changes (J, 2026-12-18 2:13 pm); the split is not a corner; corners need one height', () => {
  // one straight run at z 0: x 0..4 in a room at floor 0, x 4..8 in a room at floor 2.5
  const walls = [[0, 0, 2, 0, 0, 4], [2, 0, 4, 0, 0, 4], [4, 0, 6, 0, 2.5, 4], [6, 0, 8, 0, 2.5, 4], [4, 0, 4, 3, 2.5, 4], [0, 0, 0, 3, 0, 4]];
  const L = C.wallLines(walls);
  assert.equal(L.lineOf[0], L.lineOf[1]); assert.equal(L.lineOf[2], L.lineOf[3]);
  assert.notEqual(L.lineOf[1], L.lineOf[2], 'split at the height change');
  const low = L.lines[L.lineOf[0]], high = L.lines[L.lineOf[2]];
  assert.ok(!low.ends.flat().includes(L.lineOf[2]) && !high.ends.flat().includes(L.lineOf[0]), 'the split point is not a corner');
  assert.ok(high.ends.flat().includes(L.lineOf[4]), 'a corner at the same height');
  assert.ok(!low.ends.flat().includes(L.lineOf[4]), 'a perpendicular line at another height is no corner');
  assert.ok(low.ends.flat().includes(L.lineOf[5]));
  // a capsule through the low run drops only the low run
  const boxes = walls.map(w => box(w)), r = C.wallLinesCut(boxes, L, {x: 3, y: 1.2, z: 2}, {x: 3.4, y: 3, z: -6}, W);
  assert.deepEqual([...r.pieces].sort(), [0, 1]);
});
test('wall lines on real levels: no line spans pieces whose open-side floors differ (stairs rooms excepted: their own floor steps)', () => {
  let lines = 0, splitRuns = 0;
  for (let N = 2; N <= 40; N++) for (let seed = 1; seed <= 3; seed++){
    const lv = T.generateLevel(N, seed), L = C.wallLines(lv.walls), sim = T.createSim(lv, {}), sd = T.wallSidesSim(lv);
    const stairs = lv.rooms.filter(R => R.type === 'stairs').map(R => lv.bounds.find(b => b.name === 'room_' + lv.rooms.indexOf(R))).filter(Boolean);
    const inStairs = (x, z) => stairs.some(b => x >= b.x0 - 0.01 && x <= b.x1 + 0.01 && z >= b.z0 - 0.01 && z <= b.z1 + 0.01);
    // the floor height just inside the open side of a piece (both sides for a two-sided piece: the higher floor found)
    const floorOf = i => {
      const w = lv.walls[i], Lw = Math.hypot(w[2] - w[0], w[3] - w[1]), nx = -(w[3] - w[1])/Lw, nz = (w[2] - w[0])/Lw, mx = (w[0] + w[2])/2, mz = (w[1] + w[3])/2;
      const sides = sd[i] ? [sd[i]] : [1, -1], hs = [];
      for (const sg of sides){ const x = mx + nx*sg*0.35, z = mz + nz*sg*0.35; if (inStairs(x, z)) return null; const g = T.groundAtSim(lv, sim, x, z); if (g !== null) hs.push(g); }
      return hs.length ? Math.max(...hs) : null;
    };
    for (const ln of L.lines){
      lines++;
      const fs = ln.pieces.map(floorOf).filter(v => v !== null);
      // a pit can drop the floor under a piece (the room's floor is still its base): compare with the base, the room's floor
      for (const i of ln.pieces) assert.ok(Math.abs(lv.walls[i][4] - ln.base) < 1e-6, `N${N} s${seed}: a line mixes floor heights`);
      if (fs.length >= 2) assert.ok(Math.max(...fs) - Math.min(...fs) < 0.01 || fs.some(f => f < ln.base - 0.01), `N${N} s${seed}: open-side floors ${Math.min(...fs)}..${Math.max(...fs)}`);
    }
    // count places where a straight run continues at another height (the split now applies)
    const L0 = C.wallLines(lv.walls, {...W, cut: {...W.cut, baseTol: 1e9}});
    splitRuns += L.lines.length - L0.lines.length;
  }
  assert.ok(splitRuns > 20, 'runs split by height: ' + splitRuns);
});
test('a look through a wall never drops a wall in a room at another floor height (real levels 2..20 x seeds 1..5)', () => {
  let cuts = 0;
  const noCorner = {...W, cut: {...W.cut, cornerPad: -1e9}};
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed), boxes = T.wallBoxesSim(lv), L = C.wallLines(lv.walls), sim = T.createSim(lv, {}), rnd = lcg(N*7 + seed*3);
    const secret = lv.walls.map(w => T.wallSecretPieceSim(lv, w)), skip = i => secret[i];
    for (let k = 0; k < 80; k++){
      const w = lv.walls[Math.floor(rnd()*lv.walls.length)], Lw = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, off = (0.35 + rnd()*1.5) * (rnd() < 0.5 ? 1 : -1);
      const x = (w[0] + w[2])/2 - (w[3] - w[1])/Lw*off, z = (w[1] + w[3])/2 + (w[2] - w[0])/Lw*off, g = T.groundAtSim(lv, sim, x, z);
      if (g === null || !T.wallClearSim(lv, sim, x, z)) continue;
      const pr = C.CAMERA_CFG.presets[k % 4], yaw = rnd()*Math.PI*2, d = C.cameraDesired({x, y: g, z}, Math.cos(yaw), Math.sin(yaw), pr.distance, pr.tilt, pr.height);
      const head = {x, y: g + pr.height, z}, c = C.wallLinesCut(boxes, L, head, d.pos, W, skip), touched = C.wallLinesCut(boxes, L, head, d.pos, noCorner, skip);
      const bases = new Set([...touched.lines].map(id => L.lines[id].base));
      for (const id of c.lines){ cuts++; assert.ok(bases.has(L.lines[id].base), `N${N} s${seed}: a corner dropped a line at floor ${L.lines[id].base}, touched floors ${[...bases]}`); }
      for (const id of touched.lines) for (const i of L.lines[id].pieces) assert.equal(lv.walls[i][4], L.lines[id].base);
    }
  }
  assert.ok(cuts > 500, 'lines cut: ' + cuts);
});

// ---- the cut
test('cut: a capsule that crosses a wall line drops every piece of that line, and only that line', () => {
  const Rm = room();
  // hero in the room near the south wall, camera outside to the south
  const r = cut(Rm, {x: 5, y: 1.2, z: 2}, {x: 5, y: 3, z: -6});
  assert.deepEqual([...r.pieces].sort((p, q) => p - q), side(Rm, 0));
  assert.deepEqual([...r.lines], [lineOfSide(Rm, 0)]);
  // nothing in the way: nothing cut
  assert.equal(cut(Rm, {x: 5, y: 1.2, z: 2}, {x: 5, y: 3, z: 7}).pieces.size, 0);
  // off: nothing
  assert.equal(C.wallLinesCut(Rm.boxes, Rm.L, {x: 5, y: 1.2, z: 2}, {x: 5, y: 3, z: -6}, {...W, cut: {...W.cut, on: false}}).pieces.size, 0);
});
test('cut: a capsule that only touches a line (passes within the radius of its box) drops it too', () => {
  const walls = [[0, 0, 4, 0, 0, 4], [4, 0, 8, 0, 0, 4]], boxes = walls.map(w => box(w)), L = C.wallLines(walls);
  const r0 = W.cut.radius + 0.08;
  // the capsule ends just short of the wall's box (camera right in front of it): within the radius, cut
  assert.equal(C.wallLinesCut(boxes, L, {x: 2, y: 1.2, z: 3}, {x: 2, y: 1.2, z: r0 - 0.05}, W).pieces.size, 2);
  // further than the radius: not cut
  assert.equal(C.wallLinesCut(boxes, L, {x: 2, y: 1.2, z: 3}, {x: 2, y: 1.2, z: r0 + 0.05}, W).pieces.size, 0);
});
test('cut: at a corner both walls drop; away from the corner only the crossed one', () => {
  const Rm = room();
  // camera out past the south-west corner, hero just inside it: the capsule passes the corner, so south and west both drop
  const near = cut(Rm, {x: 1.2, y: 1.2, z: 1.2}, {x: -4, y: 3, z: -4});
  assert.ok(near.lines.has(lineOfSide(Rm, 0)) && near.lines.has(lineOfSide(Rm, 2)), 'south and west');
  assert.equal(near.lines.size, 2);
  // the capsule crosses the south wall 0.5 from the corner but misses the west line: the corner pad drops the west wall too
  const pad = cut(Rm, {x: 0.7, y: 1.2, z: 2}, {x: 0.5, y: 3, z: -6});
  assert.ok(pad.lines.has(lineOfSide(Rm, 0)) && pad.lines.has(lineOfSide(Rm, 2)), 'corner pad');
  // crossing in the middle of the south wall: only the south wall
  const mid = cut(Rm, {x: 5, y: 1.2, z: 1}, {x: 4, y: 3, z: -6});
  assert.deepEqual([...mid.lines], [lineOfSide(Rm, 0)]);
});
test('cut: the wall at the hero\'s back stays up unless the camera is behind it; walls beside and ahead stay up', () => {
  const Rm = room(), y = 1.2;
  // hero with his back to the south wall: body centre 0.3 off the box face (box half 0.08)
  const hero = {x: 5, y, z: 0.08 + R};
  for (const cam of [{x: 5, y: 6, z: 7}, {x: 9, y: 6, z: 4}, {x: 1, y: 6, z: 4}, {x: 9.5, y: 6, z: 0.9}]){
    assert.ok(!cut(Rm, hero, cam).lines.has(lineOfSide(Rm, 0)), `camera at ${cam.x}, ${cam.z}: the back wall stayed up`);
  }
  // camera behind the back wall: the whole back wall drops (neighbour pieces beside the hero too), the others stay up
  const r = cut(Rm, hero, {x: 5, y: 3, z: -6});
  assert.deepEqual([...r.lines], [lineOfSide(Rm, 0)]);
  assert.ok(r.pieces.has(4) && r.pieces.has(5) && r.pieces.has(3) && r.pieces.has(6), 'the pieces beside the hero drop with the line');
  // hero beside the west wall, camera straight behind him along it: the west wall is not touched
  assert.equal(cut(Rm, {x: 0.08 + R, y, z: 5}, {x: 0.08 + R + 0.01, y: 3, z: 9.5}).pieces.size, 0);
  // walls ahead of the hero (north) never drop for a camera behind him (south, inside the room)
  assert.equal(cut(Rm, {x: 5, y, z: 8}, {x: 5, y: 6, z: 2}).pieces.size, 0);
});
test('cut: a diagonal camera drops the one line it crosses, not the parallel or the far ones', () => {
  const Rm = room();
  const r = cut(Rm, {x: 3, y: 1.2, z: 6}, {x: -4, y: 3, z: 9});
  assert.deepEqual([...r.lines], [lineOfSide(Rm, 2)], 'the west wall');
  const r2 = cut(Rm, {x: 6, y: 1.2, z: 3}, {x: 9, y: 3, z: -5});
  assert.deepEqual([...r2.lines], [lineOfSide(Rm, 0)], 'the south wall, not the east wall');
});
test('cut: height. A capsule over the top of a wall far from the hero does not cut it; one through it does', () => {
  const Rm = room();
  // a high camera far out: the line from the head climbs over the south wall (top 4) before reaching it
  assert.equal(cut(Rm, {x: 5, y: 1.2, z: 6}, {x: 5, y: 14, z: -2}).pieces.size, 0);
  assert.ok(cut(Rm, {x: 5, y: 1.2, z: 1}, {x: 5, y: 14, z: -2}).lines.has(lineOfSide(Rm, 0)));
});
test('cut: skipped pieces (cracked or opened walls) are never lowered and never make their line drop', () => {
  const Rm = room(), skip = i => i === 4 || i === 5;
  // crossing exactly the skipped pieces: nothing drops (the radius reaches pieces 3 and 6 only if the capsule passes near them)
  const r = cut(Rm, {x: 5, y: 1.2, z: 3}, {x: 5, y: 1.2, z: -0.5}, skip);
  for (const i of [4, 5]) assert.ok(!r.pieces.has(i));
  // crossing the line elsewhere: the line drops but the skipped pieces stay
  const r2 = cut(Rm, {x: 8, y: 1.2, z: 3}, {x: 8, y: 3, z: -6}, skip);
  assert.ok(r2.pieces.has(7) && r2.pieces.has(0) && !r2.pieces.has(4) && !r2.pieces.has(5));
});
test('cut: the capsule radius stays under the body clearance (so a wall at the hero\'s back is not touched from in front)', () => {
  assert.ok(W.cut.radius < T.WALL_CFG.radius, `${W.cut.radius} < ${T.WALL_CFG.radius}`);
  for (const k of ['radius', 'cornerPad', 'lineTol', 'camPad', 'skirt', 'ease']) assert.ok(W.cut[k] > 0, k);
});

// ---- pull-in (only for walls that are never cut) and the camera never inside a raised wall
test('pull-in: a wall that is not cut puts the camera before its box; cut walls are skipped; no minimum distance', () => {
  const boxes = [box([-5, -2, 5, -2, 0, 4], 0.2)], head = {x: 0, y: 1.2, z: 0}, want = {x: 0, y: 1.2, z: -6};
  const r = C.cameraPullIn(head, want, boxes);
  assert.equal(r.hit, 0);
  assert.ok(r.pos.z > -2 + 0.2 + W.pullIn.margin - 0.01 && r.pos.z < -2 + 0.2 + W.pullIn.margin + 0.01, 'z ' + r.pos.z);
  assert.equal(C.cameraPullIn(head, want, boxes, W, () => true).hit, -1, 'a cut wall is skipped');
  // a wall right at the head: the camera stays in front of it, nearer than any old minimum
  const near = C.cameraPullIn(head, want, [box([-5, -0.4, 5, -0.4, 0, 4], 0.08)]);
  assert.ok(near.pos.z > -0.4 + 0.08 && near.dist < 0.3, 'dist ' + near.dist);
  // over the top and under a floating piece
  assert.equal(C.cameraPullIn({x: 0, y: 6, z: 0}, {x: 0, y: 12, z: -6}, [box([-5, -2, 5, -2, 0, 2])]).hit, -1);
  assert.equal(C.cameraPullIn({x: 0, y: 0.2, z: 0}, {x: 0, y: 0.2, z: -6}, [box([-5, -2, 5, -2, 1, 2])]).hit, -1);
  // a grazing ray that only passes the end of a wall within its thickness is still stopped (not just a line crossing)
  const graze = C.cameraPullIn(head, {x: 6, y: 1.2, z: -0.1}, [box([3, -0.3, 3, -5, 0, 4], 0.2)]);
  assert.equal(graze.hit, 0);
  assert.ok(rectDist(box([3, -0.3, 3, -5, 0, 4], 0.2), graze.pos.x, graze.pos.z) > 0.05, 'the camera stays off the box');
  // the step: in at once, out eased
  let st = C.cameraPullStep(null, head, want, boxes, 0.016);
  assert.ok(st.pos.z > -2);
  st = C.cameraPullStep(st.st, head, want, [], 0.016);
  assert.ok(st.pos.z < -1.5 && st.pos.z > -6, 'eases out');
});
test('camera: wallCamInside names the cut lines whose box holds the camera (they drop at once)', () => {
  const Rm = room(), r = cut(Rm, {x: 5, y: 1.2, z: 2}, {x: 5, y: 2, z: 0.02});
  assert.ok(r.lines.has(lineOfSide(Rm, 0)));
  assert.deepEqual([...C.wallCamInside(Rm.boxes, Rm.L, r.lines, {x: 5, y: 2, z: 0.02})], [lineOfSide(Rm, 0)]);
  assert.equal(C.wallCamInside(Rm.boxes, Rm.L, r.lines, {x: 5, y: 2, z: 3}).size, 0);
  // already lowered below the camera: not inside
  assert.equal(C.wallCamInside(Rm.boxes, Rm.L, r.lines, {x: 5, y: 2, z: 0.02}, () => 0.4).size, 0);
});
test('camera on real levels (2..20 x seeds 1..5, every preset, turning yaw, walking): never inside a raised wall or the hero, no raised wall between it and the head', () => {
  let n = 0, cutN = 0, pulled = 0, lifted = 0;
  const H = W.hero;
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv0 = T.generateLevel(N, seed), lv = {...lv0, hazards: [], attacker: {...lv0.attacker, alive: false}};
    const boxes = T.wallBoxesSim(lv), L = C.wallLines(lv.walls), rnd = lcg(N*31 + seed);
    const secret = lv.walls.map(w => T.wallSecretPieceSim(lv, w)), skipCut = i => secret[i];
    const inSecret = (x, z) => lv.bounds.some(bd => bd.name === 'secret' && x >= bd.x0 && x <= bd.x1 && z >= bd.z0 && z <= bd.z1);
    for (let k = 0; k < 12; k++){
      // a spot near a random wall (0.3 to 1.8 off it), standable and wall-clear, not behind an unopened cracked wall
      const w = lv.walls[Math.floor(rnd()*lv.walls.length)], Lw = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, off = (0.3 + rnd()*1.5) * (rnd() < 0.5 ? 1 : -1);
      const x = (w[0] + w[2])/2 - (w[3] - w[1])/Lw*off, z = (w[1] + w[3])/2 + (w[2] - w[0])/Lw*off;
      const sim = T.createSim(lv, {}), g = T.groundAtSim(lv, sim, x, z);
      if (g === null || inSecret(x, z) || !T.wallClearSim(lv, sim, x, z) || T.wallNearestSim(lv, sim, x, z, 5) < R) continue;
      Object.assign(sim.p, {x, z, y: g, grounded: true, vy: 0});
      const pr = C.CAMERA_CFG.presets[k % C.CAMERA_CFG.presets.length];
      let yaw = rnd()*Math.PI*2, yawV = 0, ang = rnd()*Math.PI*2, st = null;
      for (let f = 0; f < 40 && !sim.dead && !sim.won; f++){
        if (f % 10 === 0) { ang = rnd()*Math.PI*2; yawV = (rnd() - 0.5)*4; }
        yaw += yawV*DT;
        T.simStep(lv, sim, {mx: Math.cos(ang), mz: Math.sin(ang)}, DT);
        const p = sim.p, d = C.cameraDesired(p, Math.cos(yaw), Math.sin(yaw), pr.distance, pr.tilt, pr.height);
        const head = {x: p.x, y: p.y + pr.height, z: p.z};
        const r = C.wallCameraStep(st, head, {x: p.x, y: p.y, z: p.z}, d.pos, boxes, L, DT, W, null, skipCut);
        st = r.st;
        const c = r.cut, cam = r.pos;
        n++; cutN += c.lines.size; if (r.st.pull.dist < Math.hypot(d.pos.x - head.x, d.pos.y - head.y, d.pos.z - head.z) - 1e-6) pulled++;
        if (cam.y > p.y + W.hero.top && Math.hypot(cam.x - p.x, cam.z - p.z) < W.hero.r + W.hero.pad) lifted++;
        const raised = (q, i) => !c.pieces.has(i) && rectDist(boxes[i], q.x, q.z) === 0 && q.y >= boxes[i].base && q.y <= boxes[i].base + boxes[i].h;
        for (let i = 0; i < boxes.length; i++) assert.ok(!raised(cam, i), `N${N} s${seed} k${k} f${f}: the camera is inside raised wall ${i}`);
        assert.ok(Math.hypot(cam.x - p.x, cam.z - p.z) >= H.r || cam.y > p.y + H.top, `N${N} s${seed} k${k} f${f}: the camera is inside the hero`);
        for (let t = 0.02; t <= 1; t += 0.02){
          const q = {x: head.x + (cam.x - head.x)*t, y: head.y + (cam.y - head.y)*t, z: head.z + (cam.z - head.z)*t};
          for (let i = 0; i < boxes.length; i++) assert.ok(!raised(q, i), `N${N} s${seed} k${k} f${f}: raised wall ${i} between camera and head at ${t.toFixed(2)}`);
        }
      }
    }
  }
  assert.ok(n > 15000, 'camera frames: ' + n);
  assert.ok(cutN > n * 0.2, 'lines cut: ' + cutN);
  assert.ok(pulled < n * 0.03, 'pulled-in frames (cracked walls only): ' + pulled);
  assert.ok(lifted <= pulled, `lifted over the hero ${lifted} (only after a pull-in)`);
});
test('camera: the hero clearance lifts a camera inside the body over the head, and leaves others alone', () => {
  const H = W.hero, hero = {x: 0, y: 2, z: 0};
  assert.equal(H.r, T.PHYS.BODY_R); assert.equal(H.top, T.PHYS.BODY_H);
  assert.deepEqual(C.cameraClearHero({x: 0.1, y: 3.2, z: 0}, hero), {x: 0.1, y: 2 + H.top + H.pad, z: 0});
  assert.deepEqual(C.cameraClearHero({x: 0.2, y: 2.5, z: 0.2}, hero), {x: 0.2, y: 2 + H.top + H.pad, z: 0.2});
  const far = {x: H.r + H.pad + 0.01, y: 3, z: 0}; assert.deepEqual(C.cameraClearHero(far, hero), far);
  const over = {x: 0, y: 2 + H.top + H.pad + 0.1, z: 0}; assert.deepEqual(C.cameraClearHero(over, hero), over);
});
test('camera: a pull-in at a cracked wall right behind the hero never leaves the camera in the hero (reviewer case: 0.22 m)', () => {
  // cracked wall (skipped: never cut) 0.3 behind the body, camera desired far behind it at head height
  const walls = [[-3, -0.38, 3, -0.38, 0, 4]], boxes = [{x1: -3, z1: -0.58, x2: 3, z2: -0.58, half: 0.2, base: 0, h: 4}], L = C.wallLines(walls);
  const hero = {x: 0, y: 0, z: 0}, head = {x: 0, y: 1.2, z: 0};
  for (const want of [{x: 0, y: 1.2, z: -6}, {x: 0.5, y: 1.0, z: -6}, {x: -1, y: 4, z: -6}]){
    const r = C.wallCameraStep(null, head, hero, want, boxes, L, DT, W, null, () => true);
    assert.ok(Math.hypot(r.pos.x, r.pos.z) >= W.hero.r || r.pos.y > W.hero.top, `camera at ${JSON.stringify(r.pos)}`);
    assert.ok(rectDist(boxes[0], r.pos.x, r.pos.z) > 0, 'and not in the cracked wall');
    assert.equal(r.cut.pieces.size, 0, 'a cracked wall is never lowered');
  }
});
test('camera: lines beyond a cracked wall stay up once the camera is pulled in front of it', () => {
  // the hero, then a cracked wall (z -1), then an ordinary wall line (z -3) the desired camera is behind
  const walls = [[-3, -1, 3, -1, 0, 4], [-3, -3, 3, -3, 0, 4]], boxes = walls.map(w => box(w)), L = C.wallLines(walls);
  const head = {x: 0, y: 1.2, z: 0}, want = {x: 0, y: 2, z: -6};
  assert.ok(C.wallLinesCut(boxes, L, head, want, W, i => i === 0).pieces.has(1), 'the desired camera alone would cut the far line');
  const r = C.wallCameraStep(null, head, {x: 0, y: 0, z: 0}, want, boxes, L, DT, W, null, i => i === 0);
  assert.ok(r.pos.z > -1, 'pulled in front of the cracked wall');
  assert.equal(r.cut.pieces.size, 0, 'the far line stays up');
});
test('cut hold: a line stays cut for cut.hold after its last touch, then rises; a fresh touch renews it', () => {
  let h = C.wallCutHold(null, new Set([3]), DT);
  assert.deepEqual([...h.lines], [3]);
  let t = 0;
  for (let k = 0; k < 1000 && h.lines.has(3); k++) { h = C.wallCutHold(h.hold, new Set(), DT); t += DT; }   // bounded: never hangs, whatever cut.hold is
  assert.ok(!h.lines.has(3), 'the line rises again');
  assert.ok(t >= W.cut.hold - DT - 1e-9 && t <= W.cut.hold + DT + 1e-9, 'held ' + t);
  // a hold of 0 cuts only while touched
  const z = {...W, cut: {...W.cut, hold: 0}}, h0 = C.wallCutHold(null, new Set([3]), DT, z);
  assert.ok(h0.lines.has(3)); assert.equal(C.wallCutHold(h0.hold, new Set(), DT, z).lines.size, 0);
  h = C.wallCutHold(C.wallCutHold(null, new Set([1]), DT).hold, new Set([1, 2]), DT);
  assert.deepEqual([...h.lines].sort(), [1, 2]);
  assert.ok(W.cut.hold > 0 && W.cut.hold < 0.5);
});
test('snap: a cut piece whose line holds the camera goes straight to the skirt; otherwise it eases; uncut pieces rise eased', () => {
  const sk = W.cut.skirt;
  assert.equal(C.wallHeightStep(4, 4, true, true, 0.016), sk);
  const e = C.wallHeightStep(4, 4, true, false, 0.016); assert.ok(e < 4 && e > sk);
  const up = C.wallHeightStep(sk, 4, false, true, 0.016); assert.ok(up > sk && up < 4, 'snap never raises at once');
  assert.ok(/w\.cur = wallHeightStep\(w\.cur, w\.h, cutNow, snap\.has\(wallL\.lineOf\[i\]\), dt\)/.test(HTML), 'updateOcclusion uses the snap');
  assert.ok(/const snap = wallCamInside\(wallBoxes, wallL, camCut\.lines, cam\.position/.test(HTML));
});

// ---- the drawn walls vs the hero's body
test('drawn walls: one-sided walls sit beyond the line (inner face on it); two-sided ones are thin and centred and padded', () => {
  let one = 0, two = 0;
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed), sd = T.wallSidesSim(lv), bx = T.wallBoxesSim(lv);
    assert.equal(sd.length, lv.walls.length); assert.equal(bx.length, lv.walls.length);
    lv.walls.forEach((w, i) => {
      const b = bx[i];
      if (sd[i]){
        one++;
        assert.equal(b.half, T.WALL_CFG.thick/2);
        // the box's centre line is thick/2 off the wall line, on the side without floor
        const L = Math.hypot(w[2] - w[0], w[3] - w[1]), nx = -(w[3] - w[1])/L, nz = (w[2] - w[0])/L, mx = (b.x1 + b.x2)/2 - (w[0] + w[2])/2, mz = (b.z1 + b.z2)/2 - (w[1] + w[3])/2;
        const across = mx*nx + mz*nz;
        assert.ok(Math.abs(Math.abs(across) - T.WALL_CFG.thick/2) < 1e-9 && Math.sign(across) === -sd[i], `N${N} s${seed}: piece ${i} box placement`);
        assert.equal(T.wallPadSim(lv, i), 0);
      } else {
        two++;
        assert.equal(b.half, T.WALL_CFG.thickMid/2);
        assert.equal(T.wallPadSim(lv, i), T.WALL_CFG.thickMid/2);
      }
    });
    if (lv.puzzle || lv.beams) assert.ok(sd.some(v => v === 0), `N${N} s${seed}: the puzzle or beam far face is two-sided`);
  }
  assert.ok(one > 30 * two, `one-sided ${one}, two-sided ${two}`);
});
test('drawn walls: a piece with floor on both sides along only part of its length is two-sided (the whole length is probed)', () => {
  // a 2 m piece on z 0, room on z > 0; on z < 0 another floor under only its last 0.3 m (x 1.7..2)
  const lv = {walls: [[0, 0, 2, 0, 0, 4]], bounds: [{name: 'room_1', x0: -1, x1: 3, z0: 0, z1: 3}, {name: 'room_2', x0: 1.7, x1: 3, z0: -2, z1: 0}]};
  assert.deepEqual(T.wallSidesSim(lv), [0]);
  const lv1 = {walls: [[0, 0, 2, 0, 0, 4]], bounds: [{name: 'room_1', x0: -1, x1: 3, z0: 0, z1: 3}]};
  assert.deepEqual(T.wallSidesSim(lv1), [1], 'floor on one side only');
  // a hidden room past the end of a piece, closer than the body radius to where its far-side box would be: two-sided
  const lv2 = {walls: [[0, 0, 2, 0, 0, 4]], bounds: [{name: 'room_1', x0: -1, x1: 3, z0: 0, z1: 3}, {name: 'secret', x0: 2.15, x1: 4, z0: -3, z1: 0}]};
  assert.deepEqual(T.wallSidesSim(lv2), [0]);
  const lv3 = {walls: [[0, 0, 2, 0, 0, 4]], bounds: [{name: 'room_1', x0: -1, x1: 3, z0: 0, z1: 3}, {name: 'secret', x0: 2.4, x1: 4, z0: -3, z1: 0}]};
  assert.deepEqual(T.wallSidesSim(lv3), [1], 'a hidden room further than the body radius from the box');
});
test('drawn walls: a convex outer corner is closed (one box is made longer over the corner square)', () => {
  const t = T.WALL_CFG.thick;
  const lv = {walls: [[0, 0, 4, 0, 0, 4], [4, 0, 4, 4, 0, 4], [4, 4, 0, 4, 0, 4], [0, 4, 0, 0, 0, 4]], bounds: [{name: 'room_1', x0: 0, x1: 4, z0: 0, z1: 4}]};
  const bx = T.wallBoxesSim(lv);
  for (const [cx, cz] of [[-t/2, -t/2], [4 + t/2, -t/2], [4 + t/2, 4 + t/2], [-t/2, 4 + t/2]])
    assert.ok(bx.some(b => rectDist(b, cx, cz) === 0), `corner square at ${cx}, ${cz} is covered`);
  // on real levels: every corner of two one-sided pieces whose far sides meet is covered
  let corners = 0;
  for (let N = 2; N <= 12; N++) for (let seed = 1; seed <= 3; seed++){
    const L = T.generateLevel(N, seed), sd = T.wallSidesSim(L), B = T.wallBoxesSim(L);
    L.walls.forEach((w, i) => L.walls.forEach((v, j) => {
      if (j <= i || !sd[i] || !sd[j]) return;
      const ui = [w[2] - w[0], w[3] - w[1]], uj = [v[2] - v[0], v[3] - v[1]];
      if (Math.abs(ui[0]*uj[1] - ui[1]*uj[0]) < 1e-6) return;
      for (const [ex, ez, ei] of [[w[0], w[1], 0], [w[2], w[3], 1]]) for (const [fx, fz, ej] of [[v[0], v[1], 0], [v[2], v[3], 1]]){
        if (Math.abs(ex - fx) > 0.02 || Math.abs(ez - fz) > 0.02) continue;
        const li = Math.hypot(...ui), lj = Math.hypot(...uj);
        const di = [ui[0]/li*(ei ? 1 : -1), ui[1]/li*(ei ? 1 : -1)], dj = [uj[0]/lj*(ej ? 1 : -1), uj[1]/lj*(ej ? 1 : -1)];
        const ni = [uj[1]/lj*sd[j], -uj[0]/lj*sd[j]];   // j's far side
        if (di[0]*ni[0] + di[1]*ni[1] < 0.5) continue;    // not a convex outer corner
        const nfi = [ui[1]/li*sd[i], -ui[0]/li*sd[i]], cx = ex + (nfi[0] + ni[0])*t/2, cz = ez + (nfi[1] + ni[1])*t/2;
        assert.ok(B.some(b => rectDist(b, cx, cz) === 0), `N${N} s${seed}: corner of ${i} and ${j} open`);
        corners++;
      }
    }));
  }
  assert.ok(corners > 50, 'convex corners checked: ' + corners);
});
test('drawn walls: inside every opened hidden room no legal body point overlaps a drawn wall box (grid scan, levels 2..40 x seeds 1..5)', () => {
  let rooms = 0, pts = 0;
  for (let N = 2; N <= 40; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed);
    if (!lv.secrets || !lv.secrets.length) continue;
    const sim = T.createSim(lv, {}); lv.secrets.forEach(sc => sim.opened.add(sc.id));
    const boxes = T.wallBoxesSim(lv);
    for (const bd of lv.bounds.filter(b => b.name === 'secret')){
      rooms++;
      for (let x = bd.x0; x <= bd.x1; x += 0.08) for (let z = bd.z0; z <= bd.z1; z += 0.08){
        if (!T.wallClearSim(lv, sim, x, z) || T.groundAtSim(lv, sim, x, z) === null) continue;
        pts++;
        boxes.forEach((b, i) => {
          const w = lv.walls[i];
          if (w[6] === 'alcove' || T.wallOpenSim(lv, sim, w)) return;
          assert.ok(rectDist(b, x, z) >= R - 1e-3, `N${N} s${seed}: legal point (${x.toFixed(2)}, ${z.toFixed(2)}) in the hidden room is ${rectDist(b, x, z).toFixed(3)} from box ${i}`);
        });
      }
    }
  }
  assert.ok(rooms > 50 && pts > 50000, `hidden rooms ${rooms}, points ${pts}`);
});
test('drawn walls: a bot that opens the hidden room and walks around inside it never overlaps a drawn wall box', () => {
  let frames = 0;
  for (let N = 3; N <= 40; N++) for (let seed = 1; seed <= 5; seed++){
    const lv0 = T.generateLevel(N, seed);
    if (!lv0.secrets || !lv0.secrets.length) continue;
    const lv = {...lv0, hazards: [], attacker: {...lv0.attacker, alive: false}}, boxes = T.wallBoxesSim(lv), rnd = lcg(N*13 + seed);
    const sc = lv.secrets[0], sim = T.createSim(lv, {}); sim.opened.add(sc.id);
    // start just inside the opened mouth, walk at random
    const x = (sc.a.x + sc.b.x)/2 + sc.n.x*0.6, z = (sc.a.z + sc.b.z)/2 + sc.n.z*0.6, g = T.groundAtSim(lv, sim, x, z);
    if (g === null || !T.wallClearSim(lv, sim, x, z)) continue;
    Object.assign(sim.p, {x, z, y: g, grounded: true, vy: 0});
    let ang = rnd()*Math.PI*2;
    for (let i = 0; i < 200 && !sim.dead && !sim.won; i++){
      if (i % 8 === 0) ang = rnd()*Math.PI*2;
      T.simStep(lv, sim, {mx: Math.cos(ang), mz: Math.sin(ang), jump: rnd() < 0.05}, DT);
      boxes.forEach((b, j) => {
        const w = lv.walls[j];
        if (w[6] === 'alcove' || T.wallOpenSim(lv, sim, w)) return;
        assert.ok(rectDist(b, sim.p.x, sim.p.z) >= R - 1e-6, `N${N} s${seed} step ${i}: body ${rectDist(b, sim.p.x, sim.p.z).toFixed(3)} from box ${j}`);
      });
      frames++;
    }
  }
  assert.ok(frames > 10000, 'frames: ' + frames);
});
// distance from the body centre to the nearest drawn box (its surface), over boxes that count
// A body that the 'alcove' exemption lets sink into an alcove side wall (it is within the body radius of an 'alcove'-flagged
// piece) is exempt too: the neighbouring hall piece's box corner sits just behind that side wall. Both go once J changes the doc.
function faceGap(lv, sim, boxes, x, z){
  let best = Infinity, which = -1;
  if (lv.walls.some(w => w[6] === 'alcove' && C.ptSegD(x, z, w[0], w[1], w[2], w[3]) < R)) return {d: Infinity, i: -1};
  boxes.forEach((b, i) => {
    const w = lv.walls[i];
    if (w[6] === 'alcove') return;   // exempt until J changes docs/obstacle_rules.md (see #75 / this PR)
    if (sim.opened && sim.opened.size && T.wallSecretPieceSim(lv, w)) return;   // an opened cracked wall is gone
    const d = rectDist(b, x, z);
    if (d < best) { best = d; which = i; }
  });
  return {d: best, i: which};
}
test('drawn walls: the hero\'s body never overlaps a drawn wall box while walking, sliding, jumping, whipping, knocked back (levels 2..20, seeds 1..5)', () => {
  const moves = ['slide', 'ledge', 'whip', 'walljump'];
  let frames = 0;
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv0 = T.generateLevel(N, seed), lv = {...lv0, hazards: [], attacker: {...lv0.attacker, alive: false}}, rnd = lcg(N*100 + seed + 7);
    const boxes = T.wallBoxesSim(lv);
    const spots = lv.bounds.filter(bd => bd.name !== 'secret').map(bd => [(bd.x0 + bd.x1)/2, (bd.z0 + bd.z1)/2]);
    for (let k = 0; k < 24; k++){
      const w = lv.walls[Math.floor(rnd()*lv.walls.length)];
      const mx = (w[0] + w[2])/2, mz = (w[1] + w[3])/2, L = Math.hypot(w[2] - w[0], w[3] - w[1]) || 1, off = (0.4 + rnd()*0.3) * (rnd() < 0.5 ? 1 : -1);
      spots.push([mx - (w[3] - w[1])/L*off, mz + (w[2] - w[0])/L*off]);
    }
    spots.forEach(([x, z], s) => {
      const sim = T.createSim(lv, {moves}), g = T.groundAtSim(lv, sim, x, z);
      if (g === null || lv.bounds.some(bd => bd.name === 'secret' && x >= bd.x0 && x <= bd.x1 && z >= bd.z0 && z <= bd.z1)) return;
      if (faceGap(lv, sim, boxes, x, z).d < R || T.wallNearestSim(lv, sim, x, z, 5) < R) return;
      sim.p.x = x; sim.p.z = z; sim.p.y = g; sim.p.grounded = true; sim.p.vy = 0;
      let ang = rnd()*Math.PI*2;
      for (let i = 0; i < 70 && !sim.dead && !sim.won; i++){
        if (i % 12 === 0 && rnd() < 0.5) ang = rnd()*Math.PI*2;
        const mode = s % 3, input = {mx: Math.cos(ang), mz: Math.sin(ang), jump: mode && rnd() < 0.12, slide: mode && rnd() < 0.1, whip: mode === 2 && rnd() < 0.05};
        if (mode === 2 && rnd() < 0.04) sim.kick = {x: (rnd() - 0.5)*12, z: (rnd() - 0.5)*12, t: 0.3};
        T.simStep(lv, sim, input, DT);
        const f = faceGap(lv, sim, boxes, sim.p.x, sim.p.z);
        assert.ok(f.d >= R - 1e-6, `N${N} s${seed} spot${s} step ${i}: body ${f.d.toFixed(3)} from drawn box ${f.i} (x ${sim.p.x.toFixed(2)}, z ${sim.p.z.toFixed(2)})`);
        frames++;
      }
    });
  }
  assert.ok(frames > 50000, 'frames: ' + frames);
});

// ---- wiring (source checks)
test('wiring: cameraApply runs wallCameraStep (cut against the desired camera, pull-in skipping cut walls, recut when pulled in, hold, hero lift); updateOcclusion lowers camCut and snaps', () => {
  const apply = HTML.slice(HTML.indexOf('function cameraApply(w){'), HTML.indexOf('\n}\n', HTML.indexOf('function cameraApply(w){')));
  assert.ok(/const r = wallCameraStep\(camWall, \{x: p\.x, y: p\.y \+ camSet\.height, z: p\.z\}, \{x: p\.x, y: p\.y, z: p\.z\}, w\.pos, wallBoxes, wallL, camCtx\.dt, WALLCAM_CFG, wallSkipOpen, wallSkipCut\)/.test(apply), 'cameraApply runs the wall step on the desired camera');
  assert.ok(/camWall = r\.st/.test(apply) && /camCut = r\.cut/.test(apply), 'keeps its state and the cut');
  assert.ok(/cam\.position\.set\(r\.pos\.x, r\.pos\.y, r\.pos\.z\)/.test(apply), 'places the camera where the step says');
  const fn = HTML.slice(HTML.indexOf('function wallCameraStep('), HTML.indexOf('// ==== CAMERA CFG END ===='));
  assert.ok(/const first = wallLinesCut\(boxes, L, head, want, cfg, skipCut\)/.test(fn));
  assert.ok(/cameraPullStep\(st && st\.pull, head, want, boxes, dt, cfg, i => \(skipOpen && skipOpen\(i\)\) \|\| first\.pieces\.has\(i\)\)/.test(fn));
  assert.ok(/cameraClearHero\(r\.pos, hero, cfg\)/.test(fn) && /wallCutHold\(/.test(fn));
  assert.ok(/const wallBoxes = wallBoxesSim\(level\), wallL = wallLines\(level\.walls\)/.test(HTML));
  assert.ok(/chosen = camCut\.pieces/.test(HTML));
  assert.ok(!/function wallOccluders/.test(HTML), "#75's piece picking is gone");
  assert.ok(/addBox\(len, h, 2\*half,/.test(HTML), 'wall meshes are drawn from the boxes');
});
