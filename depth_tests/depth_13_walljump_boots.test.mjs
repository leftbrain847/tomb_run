// depth item 13, review fix (spring boots at a wall): in the air beside a wall, the first jump press is the
// spring boots double jump, not a wall kick. Without spring boots the wall jump is unchanged.
// Synthetic level: a wall at x = -1.2 (the edge of the bounds) and an open floor to the right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;
const HALF = 1.2;   // the left wall is at x = -1.2
const START_X = -0.9;   // the body centre, close enough to the wall to be felt (probe 0.35)

function wallRoom(){
  return {
    slabs: [{x0: -HALF, x1: 6, z0: -2, z1: 2, y: 0}],
    bounds: [{x0: -HALF, x1: 6, z0: -2, z1: 2}],
    pillars: [], hazards: [], walls: [],
    checkpoints: [{x: 0, y: 0, z: 0}],
    ruby: {x: -100, y: 0, z: -100}
  };
}

// a body beside the wall, in the air, with the first grounded step already run (so jumpsLeft is set as in play)
function airborneAtWall(relics){
  const lv = wallRoom();
  const sim = T.createSim(lv, {relics, moves: ['walljump']});
  Object.assign(sim.p, {x: START_X, y: 0, grounded: true});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  Object.assign(sim.p, {y: 3, vy: 0, grounded: false});
  return {lv, sim};
}

test('depth 13 walljump boots: spring boots, beside a wall, in the air: the first press spends the double jump', () => {
  const {lv, sim} = airborneAtWall(['spring_boots']);
  assert.equal(sim.jumpsLeft, 1, 'spring boots give one extra jump');
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.equal(sim.jumpsLeft, 0, 'the double jump is used');
  assert.equal(sim.kick, null, 'no sideways wall kick is started');
  assert.equal(sim.p.x, START_X, 'the x position is unchanged (no kick pushed it)');
  const expectedVy = T.PHYS.JUMP - T.PHYS.G * sim.mods.gravityMult * DT;
  assert.ok(Math.abs(sim.p.vy - expectedVy) < 1e-9, `the body gets the normal jump, not the wall lift (vy ${sim.p.vy.toFixed(3)}, expected ${expectedVy.toFixed(3)})`);
  assert.ok(sim.p.vy < T.MOVES.walljump.up, 'the lift is smaller than the wall jump lift');
});

test('depth 13 walljump boots: without spring boots the wall jump still fires (climbing unchanged)', () => {
  const {lv, sim} = airborneAtWall([]);
  assert.equal(sim.jumpsLeft, 0, 'no extra jump without spring boots');
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  const W = T.MOVES.walljump;
  assert.ok(sim.kick, 'the wall kick starts');
  assert.equal(sim.kick.x, W.push, 'the kick pushes away from the wall at the configured push');
  assert.equal(sim.kick.t, W.kickT, 'the kick lasts the configured time');
  const expectedVy = W.up - T.PHYS.G * sim.mods.gravityMult * DT;
  assert.ok(Math.abs(sim.p.vy - expectedVy) < 1e-9, `the wall lift is applied (vy ${sim.p.vy.toFixed(3)}, expected ${expectedVy.toFixed(3)})`);
});

test('depth 13 walljump boots: after the double jump is used, a press beside a wall fires the wall jump', () => {
  const {lv, sim} = airborneAtWall(['spring_boots']);
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);   // the double jump
  assert.equal(sim.jumpsLeft, 0);
  for (let i = 0; i < 2; i++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.p.grounded, false, 'the body is still in the air');
  assert.equal(sim.p.x, START_X, 'the body is still beside the wall');
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);   // the second press
  const W = T.MOVES.walljump;
  assert.ok(sim.kick, 'the wall jump fires on the second press');
  assert.equal(sim.kick.x, W.push, 'the kick pushes away from the wall');
  const expectedVy = W.up - T.PHYS.G * sim.mods.gravityMult * DT;
  assert.ok(Math.abs(sim.p.vy - expectedVy) < 1e-9, 'the wall lift is applied on the second press');
});
