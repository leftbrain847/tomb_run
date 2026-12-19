import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
T.ESCAPE.enabled = true;   // the escape is off in the game until J approves it; these tests turn it on
const DT = 1 / 60;

test('depth 20: no escape below the minimum level, and one from it', () => {
  assert.equal(T.ESCAPE.minLevel, 4);
  assert.equal(T.generateLevel(3, 1).escape, null);
  assert.equal(T.generateLevel(2, 1).escape, null);
  const lv = T.generateLevel(4, 1);
  assert.ok(lv.escape);
  assert.deepEqual(lv.escape.exit, {x: lv.checkpoints[0].x, z: lv.checkpoints[0].z});
  assert.equal(lv.escape.slabArc.length, lv.slabs.length);
  assert.ok(lv.escape.total > 0);
});

test('depth 20: the ruby starts the escape and is not a win', () => {
  const lv = T.generateLevel(6, 2);
  const sim = T.createSim(lv, {respawn: true});
  Object.assign(sim.p, {x: lv.ruby.x - 1.2, z: lv.ruby.z, y: lv.ruby.top - 0.8});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.phase, 'escape');
  assert.equal(sim.won, false);
});

test('depth 20: the front catches an idle hero and the respawn is at the ruby, with slabs restored', () => {
  const lv = T.generateLevel(6, 2);
  const sim = T.createSim(lv, {respawn: true});
  Object.assign(sim.p, {x: lv.ruby.x - 1.2, z: lv.ruby.z, y: lv.ruby.top - 0.8});
  let died = false;
  for (let k = 0; k < 60 * 8 && !died; k++) {
    T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
    if (sim.deaths > 0) died = true;
  }
  assert.ok(died, 'the collapse should catch an idle hero');
  assert.equal(sim.lastKill, 'collapse');
  assert.equal(sim.phase, 'escape');
  assert.equal(sim.escT, 0);
  assert.ok(Math.hypot(sim.p.x - sim.escAt.x, sim.p.z - sim.escAt.z) < 1e-9);
  assert.equal(sim.gone.some(Boolean), false);
});

test('depth 20: the front waits while the hero stands in a bypass room', () => {
  const lv = T.generateLevel(6, 2);
  const sim = T.createSim(lv, {respawn: true});
  Object.assign(sim.p, {x: lv.ruby.x - 1.2, z: lv.ruby.z, y: lv.ruby.top - 0.8});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  lv.escape.holdRects = [{x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9}];
  const before = sim.escT;
  for (let k = 0; k < 60; k++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.escT, before, 'the clock must not run while the hero is held');
  assert.equal(sim.front, 0);
});

test('depth 20: reaching the entrance inside the escape wins', () => {
  const lv = T.generateLevel(6, 2);
  const sim = T.createSim(lv, {respawn: true});
  sim.phase = 'escape';
  Object.assign(sim.p, {x: lv.escape.exit.x, z: lv.escape.exit.z, y: lv.checkpoints[0].y, grounded: true});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.won, true);
});
