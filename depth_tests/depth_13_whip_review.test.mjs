// depth item 13, PR c, review round 1: the whip swing must respect walls and bounds. A swing may cross into another
// room over open space (no wall in between), but it never crosses a wall, leaves lv.bounds or enters a pillar.
// Runs on the real generator and sim (tests/helpers/tomb.mjs). Wall segments are lv.walls: [x1, z1, x2, z2, base, h].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;
const MAX_SWING_STEPS = 40;   // swingT 0.9 s at 0.05 s a step is 18 steps; the margin covers an aborted swing's fall
const PILLAR_PAD = 0.3;       // the pad canMoveSim uses

const segCross = (ax, az, bx, bz, cx, cz, dx, dz) => {
  const side = (px, pz, qx, qz, rx, rz) => (qx - px)*(rz - pz) - (qz - pz)*(rx - px);
  const d1 = side(cx, cz, dx, dz, ax, az), d2 = side(cx, cz, dx, dz, bx, bz);
  const d3 = side(ax, az, bx, bz, cx, cz), d4 = side(ax, az, bx, bz, dx, dz);
  return d1*d2 <= 0 && d3*d4 <= 0;
};
const crossesWall = (lv, ax, az, bx, bz) => lv.walls.some(w => segCross(ax, az, bx, bz, w[0], w[1], w[2], w[3]));
const inBounds = (lv, x, z) => lv.bounds.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
const nearPillar = (lv, x, z) => lv.pillars.some(c => Math.hypot(x - c.x, z - c.z) < c.r + PILLAR_PAD);
const onFloorAt = (lv, x, z, y) => lv.slabs.some(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && Math.abs(s.y - y) < 1e-6);

// standable points spread across every room's footprint (not just pit edges)
function sampleStarts(lv, sim) {
  const out = [];
  for (const b of lv.bounds) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = b.x0 + (b.x1 - b.x0) * (0.15 + 0.7 * i / 3), z = b.z0 + (b.z1 - b.z0) * (0.15 + 0.7 * j / 3);
      if (!inBounds(lv, x, z) || nearPillar(lv, x, z)) continue;
      const g = T.groundAtSim(lv, sim, x, z);
      if (g !== null) out.push({x, y: g, z});
    }
  }
  return out;
}

// press whip at a start (optionally aimed), then step until the swing ends. Returns {steps, sim}; steps is -1 when no swing
// starts. Each step that was swinging before it is checked against bounds, pillars and walls.
function runSwing(lv, start, aim, problems) {
  const sim = T.createSim(lv, {moves: ['whip']});
  Object.assign(sim.p, {x: start.x, y: start.y, z: start.z, vy: 0, grounded: true});
  sim.whipReq = true;
  T.simStep(lv, sim, aim, DT);
  if (!sim.swing) return {steps: -1, sim};
  let steps = 0;
  while (sim.swing && steps < MAX_SWING_STEPS && !sim.dead) {
    const before = {x: sim.p.x, z: sim.p.z};
    T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
    steps++;
    const {x, z} = sim.p;
    if (!inBounds(lv, x, z)) problems.push(`left bounds at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    if (nearPillar(lv, x, z)) problems.push(`in a pillar at (${x.toFixed(2)}, ${z.toFixed(2)})`);
    if (crossesWall(lv, before.x, before.z, x, z)) problems.push(`crossed a wall at (${x.toFixed(2)}, ${z.toFixed(2)})`);
  }
  return {steps, sim};
}

test('depth 13 whip review: swing starts across levels 15-40, seeds 1-6 never leave bounds, enter pillars or cross walls', () => {
  let swings = 0, starts = 0;
  const problems = [];
  for (let N = 15; N <= 40; N++) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const lv = T.generateLevel(N, seed);
    const probe = T.createSim(lv, {moves: ['whip']});
    for (const start of sampleStarts(lv, probe)) {
      starts++;
      // aim with no input, then aim at each anchor in range: both kinds of press reach the sim
      const aims = [{mx: 0, mz: 0}];
      for (const a of lv.anchors) {
        const d = Math.hypot(a.x - start.x, a.z - start.z);
        if (d > T.MOVES.whip.range || d < 1e-9) continue;
        aims.push({mx: (a.x - start.x)/d, mz: (a.z - start.z)/d});
      }
      for (const aim of aims) {
        const local = [];
        const {steps} = runSwing(lv, start, aim, local);
        if (steps >= 0) swings++;
        for (const p of local) problems.push(`N=${N} seed=${seed} from (${start.x.toFixed(2)}, ${start.z.toFixed(2)}): ${p}`);
      }
    }
  }
  assert.ok(swings > 100, `the scan must cover real swings (got ${swings} from ${starts} starts)`);
  assert.deepEqual(problems.slice(0, 10), [], `${problems.length} bad swing steps`);
});

test('depth 13 whip review: level 15 seed 2 from (-4.4, 3.5): no anchor is targeted, or the swing stops at the first wall', () => {
  const lv = T.generateLevel(15, 2);
  const sim = T.createSim(lv, {moves: ['whip']});
  const y = T.groundAtSim(lv, sim, -4.4, 3.5);
  assert.notEqual(y, null, 'the start point is standable');
  const start = {x: -4.4, y, z: 3.5};
  const local = [];
  const {steps, sim: run} = runSwing(lv, start, {mx: 0, mz: 0}, local);
  assert.deepEqual(local, [], 'no swing step crosses a wall, leaves bounds or enters a pillar');
  if (steps < 0) return;   // no anchor had a clear line of sight: the press does nothing
  // a swing did start: the anchor it targets and the landing must both be in clear sight of the body
  const a = run.swing ? run.swing.anchor : lv.anchors.find(q => q.land);
  const to = run.swing ? run.swing.to : null;
  assert.ok(to, 'a started swing has a landing');
  assert.ok(!crossesWall(lv, start.x, start.z, a.x, a.z), 'the body sees the anchor');
  assert.ok(!crossesWall(lv, a.x, a.z, to.x, to.z), 'the anchor sees the landing');
});

test('depth 13 whip review: a pit-edge swing over a stones pit still lands safely on the far floor', () => {
  let stoneSwings = 0;
  for (let N = 15; N <= 40; N++) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const lv = T.generateLevel(N, seed);
    for (const a of lv.anchors) {
      const h = lv.hazards.find(q => q.room === a.room && q.zs === a.zs);
      if (!h || h.kind !== 'stones') continue;
      const [near, far] = a.land;
      const sim = T.createSim(lv, {moves: ['whip']});
      Object.assign(sim.p, {x: near.x, y: near.y, z: near.z, vy: 0, grounded: true});
      sim.whipReq = true;
      const dl = Math.hypot(a.x - near.x, a.z - near.z) || 1;
      T.simStep(lv, sim, {mx: (a.x - near.x)/dl, mz: (a.z - near.z)/dl}, DT);
      assert.ok(sim.swing, `N=${N} seed=${seed} room ${a.room}: the stones anchor is in sight from the near edge`);
      stoneSwings++;
      const local = [];
      let steps = 0;
      while (sim.swing && steps < MAX_SWING_STEPS) {
        const before = {x: sim.p.x, z: sim.p.z};
        T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
        steps++;
        if (crossesWall(lv, before.x, before.z, sim.p.x, sim.p.z)) local.push('crossed a wall');
        if (!inBounds(lv, sim.p.x, sim.p.z)) local.push('left bounds');
      }
      const tag = `N=${N} seed=${seed} room ${a.room}`;
      assert.deepEqual(local, [], `${tag}: the swing stays clear`);
      assert.equal(sim.swing, null, `${tag}: the swing ends`);
      assert.equal(sim.dead, null, `${tag}: the body survives`);
      assert.ok(sim.p.grounded, `${tag}: the body is grounded`);
      assert.ok(Math.hypot(sim.p.x - far.x, sim.p.z - far.z) < 1e-6, `${tag}: lands on the far side`);
      assert.ok(onFloorAt(lv, sim.p.x, sim.p.z, far.y), `${tag}: the landing is a floor slab`);
    }
  }
  assert.ok(stoneSwings > 0, 'the pit-edge case covers at least one stones pit');
});
