// depth item 13, PR c, review nit: the whip's line-of-sight check must cover the straight body->landing path, the path the
// swing actually travels. A wall corner between the body and the landing refuses the swing even when body->anchor and
// anchor->landing are both clear. An open swing over the same geometry, with no wall, still starts.
// Runs the real sim (tests/helpers/tomb.mjs) on a synthetic level: walls, anchors and bounds are set by hand.
// Wall segments are lv.walls: [x1, z1, x2, z2, base, h].
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;

// body at (0, 0); the anchor (3, 3) is 4.2 away (inside MOVES.whip.range 5.5) and above the body. land is [near, far]:
// the near floor at (-1, 0) and the far floor at (10, 0). The swing goes to the far floor. The body->anchor and
// anchor->landing segments both pass x = 5 outside z in [-1, 1]; the straight body->far segment crosses x = 5 at z = 0.
const BODY = {x: 0, y: 0, z: 0};
const ANCHOR = {x: 3, y: 6, z: 3, room: 0, zs: 0, u: 0};
const LAND = [{x: -1, y: 0, z: 0}, {x: 10, y: 0, z: 0}];
const FAR = LAND[1];
const CORNER_WALL = [5, -1, 5, 1, 0, 3];

// a synthetic level from a real generated one, with the geometry above; no slabs, so only the swing rules decide
function level(walls) {
  const base = T.generateLevel(15, 2);
  return {
    ...base,
    walls,
    anchors: [{...ANCHOR, land: LAND}],
    bounds: [{x0: -2, x1: 22, z0: -6, z1: 6}],
    pillars: [],
    slabs: [],
  };
}

// press whip at the body with no move input; returns the sim after one step
function press(lv) {
  const sim = T.createSim(lv, {moves: ['whip']});
  Object.assign(sim.p, {x: BODY.x, y: BODY.y, z: BODY.z, vy: 0, grounded: true});
  sim.whipReq = true;
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  return sim;
}

test('depth 13 whip straight: a wall corner on the body->landing path refuses the swing', () => {
  const sim = press(level([CORNER_WALL]));
  assert.equal(sim.swing, null, 'no swing starts: the straight floor path to the landing crosses the wall');
});

test('depth 13 whip straight: the same geometry with no wall is an open swing to the near landing', () => {
  const lv = level([]);
  const sim = press(lv);
  assert.ok(sim.swing, 'the swing starts over open floor');
  assert.equal(sim.swing.anchor, lv.anchors[0], 'the swing targets the anchor');
  assert.equal(sim.swing.to, FAR, 'the swing lands on the far floor');
  assert.equal(sim.swing.from.x, BODY.x, 'the swing starts at the body');
});

test('depth 13 whip straight: a wall that clips only the anchor->landing path still refuses the swing', () => {
  // x = 7 is crossed by anchor->landing, (3, 3) to (10, 0), at z about 1.3, and missed by body->anchor and body->landing
  const wall = [7, 1, 7, 2.5, 0, 3];
  const sim = press(level([wall]));
  assert.equal(sim.swing, null, 'the anchor->landing check still refuses');
});
