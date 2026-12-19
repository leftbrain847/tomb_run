// depth item 13, PR b: the ledge grab (snap onto a slab edge) and coyote time (a jump for MOVES.ledge.grace
// seconds after leaving the ground). Tested on small synthetic levels so the geometry is exact.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;

// one slab from x 0 to x1 at height 0; the void lies beyond x1
function makeLV(x1 = 10){
  return {
    slabs: [{x0: 0, x1, z0: 0, z1: 10, y: 0}],
    bounds: [{x0: -20, x1: 60, z0: -20, z1: 30}],
    pillars: [], hazards: [], walls: [],
    checkpoints: [{x: 5, y: 0, z: 5}],
    ruby: {x: -100, y: 0, z: -100}
  };
}
test('depth 13 ledge: MOVES.ledge holds the step file numbers and the band', () => {
  assert.deepEqual(T.MOVES.ledge, {unlock: {level: 10}, grace: 0.25, reach: 0.45, band: 0.6});
});

test('depth 13 ledge: coyote time lets a jump work just past an edge (0.2 units off)', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {moves: ['ledge']});
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);            // standing on the slab: the window opens
  assert.ok(sim.coyoteT > 0, 'the grace window is open while grounded');
  Object.assign(sim.p, {x: 10.2, y: 0, vy: 0, grounded: false});   // 0.2 past the edge, no longer on the slab
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.ok(sim.p.vy > 0, 'the jump still leaves the ground');
});

test('depth 13 ledge: without the ledge move the same jump past the edge does nothing', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {});
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  Object.assign(sim.p, {x: 10.2, y: 0, vy: 0, grounded: false});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.ok(sim.p.vy < 0, 'no coyote time without the move');
});

test('depth 13 ledge: the grace window closes after MOVES.ledge.grace seconds in the air', () => {
  const lv = makeLV(40);   // a wide slab, so the body stays over it while it falls
  const sim = T.createSim(lv, {moves: ['ledge']});
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  Object.assign(sim.p, {y: 3, vy: 0, grounded: false});
  for (let i = 0; i < Math.ceil(T.MOVES.ledge.grace / DT) + 1; i++) T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.coyoteT, 0, 'the window has closed');
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.ok(sim.p.vy < 0, 'a late jump in the air does nothing: the body is still falling');
});

test('depth 13 ledge: a body falling past the slab top within reach is pulled onto the slab', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {moves: ['ledge']});
  Object.assign(sim.p, {x: 10.3, y: 0.01, vy: -4, grounded: false});   // 0.3 past the edge, just above the top
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.dead, null, 'the body survives the drop');
  assert.equal(sim.p.grounded, true, 'the grab holds');
  assert.equal(sim.p.x, 10, 'pulled to the edge of the slab');
  assert.equal(sim.p.y, 0, 'at the slab top');
  assert.equal(sim.p.vy, 0);
});

test('depth 13 ledge: without the move the same falling body is not caught', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {});
  Object.assign(sim.p, {x: 10.3, y: 0.01, vy: -4, grounded: false});
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.p.grounded, false, 'no grab without the move');
  assert.equal(sim.p.x, 10.3);
});

test('depth 13 ledge: the grab does not reach past MOVES.ledge.reach', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {moves: ['ledge']});
  Object.assign(sim.p, {x: 10 + T.MOVES.ledge.reach + 0.15, y: 0.01, vy: -4, grounded: false});
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.p.grounded, false, 'too far from the edge to grab');
});

test('depth 13 ledge: a fall faster than the band is not caught', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {moves: ['ledge']});
  Object.assign(sim.p, {x: 10.3, y: 0.01, vy: -12, grounded: false});   // the top ends up more than 0.6 above the feet
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.p.grounded, false, 'the top sits more than band below the feet');
});

test('depth 13 ledge: a body that leaves a ledge at its own height is not grabbed back', () => {
  const lv = makeLV(10);
  const sim = T.createSim(lv, {moves: ['ledge']});
  Object.assign(sim.p, {x: 10.3, y: 0, vy: 0, grounded: false});   // level with the top, not above it
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.p.grounded, false, 'no snap back up onto the slab');
  assert.ok(sim.p.y < 0, 'the body starts to fall');
});
