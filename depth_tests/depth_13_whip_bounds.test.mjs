// depth item 13, PR c, review round 2: the whip swing's start check must cover lv.bounds along the straight body->landing
// path. A swing that starts over a bounds gap used to stop mid-air. Runs the real generator and sim (tests/helpers/tomb.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;
const MAX_SWING_STEPS = 60;   // swingT 0.9 s at 0.05 s a step is 18 steps; the margin covers a fall after a death
const LEVELS = [15, 16, 17, 18, 19, 20, 21, 22];
const SEEDS = [1, 2, 3];

const inBounds = (lv, x, z) => lv.bounds.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);

// standable points on a coarse grid across every room's footprint
function coarseStarts(lv, sim) {
  const out = [];
  for (const b of lv.bounds) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = b.x0 + (b.x1 - b.x0) * (0.15 + 0.7 * i / 2), z = b.z0 + (b.z1 - b.z0) * (0.15 + 0.7 * j / 2);
      if (!inBounds(lv, x, z)) continue;
      if (lv.pillars.some(c => Math.hypot(x - c.x, z - c.z) < c.r + 0.3)) continue;
      const g = T.groundAtSim(lv, sim, x, z);
      if (g !== null) out.push({x, y: g, z});
    }
  }
  return out;
}

// press whip at a start with one aim, then step until the swing ends. Returns the swing's target and how it ended.
function runSwing(lv, start, aim) {
  const sim = T.createSim(lv, {moves: ['whip']});
  Object.assign(sim.p, {x: start.x, y: start.y, z: start.z, vy: 0, grounded: true});
  sim.whipReq = true;
  T.simStep(lv, sim, aim, DT);
  if (!sim.swing) return null;
  const to = sim.swing.to;
  let steps = 0;
  while (sim.swing && steps < MAX_SWING_STEPS && !sim.dead) {
    T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
    steps++;
  }
  const landed = Math.hypot(sim.p.x - to.x, sim.p.z - to.z) < 1e-6;
  return {to, landed, dead: !!sim.dead, sim};
}

// a level with a hand-made geometry: body at (0,0), anchor (3,3), landing near (-1,0) and far (10,0); no walls or pillars
function handLevel(bounds) {
  const base = T.generateLevel(15, 2);
  return {
    ...base,
    walls: [],
    anchors: [{x: 3, y: 6, z: 3, room: 0, zs: 0, u: 0, land: [{x: -1, y: 0, z: 0}, {x: 10, y: 0, z: 0}]}],
    bounds,
    pillars: [],
    slabs: [],
  };
}

test('depth 13 whip bounds: no swing stops early on a wall or bounds failure, levels 15-22', () => {
  let swings = 0;
  const problems = [];
  for (const N of LEVELS) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    const starts = coarseStarts(lv, T.createSim(lv, {moves: ['whip']}));
    for (const start of starts) {
      // aim with no input, then at each anchor in range: both kinds of press reach the sim
      const aims = [{mx: 0, mz: 0}];
      for (const a of lv.anchors) {
        const d = Math.hypot(a.x - start.x, a.z - start.z);
        if (d > T.MOVES.whip.range || d < 1e-9) continue;
        aims.push({mx: (a.x - start.x) / d, mz: (a.z - start.z) / d});
      }
      for (const aim of aims) {
        const run = runSwing(lv, start, aim);
        if (!run) continue;
        swings++;
        // a swing that started must land, unless the body dies on the way
        if (!run.landed && !run.dead) {
          problems.push(`N=${N} seed=${seed} from (${start.x.toFixed(2)}, ${start.z.toFixed(2)}): stopped before (${run.to.x}, ${run.to.z})`);
        }
      }
    }
  }
  assert.ok(swings > 100, `the scan must cover real swings (got ${swings})`);
  assert.deepEqual(problems.slice(0, 10), [], `${problems.length} swings stopped early`);
});

test('depth 13 whip bounds: a straight body->landing path that leaves bounds is refused', () => {
  // two rooms with a gap at 4 < x < 6: the body->landing line crosses the gap at z = 0
  const gap = handLevel([{x0: -2, x1: 4, z0: -6, z1: 6}, {x0: 6, x1: 22, z0: -6, z1: 6}]);
  const sim = T.createSim(gap, {moves: ['whip']});
  Object.assign(sim.p, {x: 0, y: 0, z: 0, vy: 0, grounded: true});
  sim.whipReq = true;
  T.simStep(gap, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.swing, null, 'no swing starts: the straight path to the far landing leaves bounds');
});

test('depth 13 whip bounds: the same geometry with bounds that cover the straight path starts a swing', () => {
  const open = handLevel([{x0: -2, x1: 22, z0: -6, z1: 6}]);
  const run = runSwing(open, {x: 0, y: 0, z: 0}, {mx: 0, mz: 0});
  assert.ok(run, 'the swing starts over open floor');
  assert.ok(run.landed, 'and lands on the far floor');
});
