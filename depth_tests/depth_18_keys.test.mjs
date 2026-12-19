// depth item 18: keys and locked doors. From level 8 a generated level may have one door across the passage between
// room k and room k+1, and its key in an earlier room (j < k). The door blocks until the key is held.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const doorLevels = () => {
  const out = [];
  for (let N = 8; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    if (lv.doors.length) out.push({N, seed, lv});
  }
  return out;
};

test('depth 18 keys: the config matches the step file numbers', () => {
  assert.equal(T.KEYS.minLevel, 8);
  assert.equal(T.KEYS.chance, 0.4);
});

test('depth 18 keys: levels below minLevel have no door and no key', () => {
  for (let N = 1; N <= 7; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    assert.deepEqual(lv.doors, [], `N=${N} seed=${seed}`);
    assert.deepEqual(lv.keys, [], `N=${N} seed=${seed}`);
  }
});

test('depth 18 keys: some levels from 8 have a door, each with exactly one key', () => {
  const levels = doorLevels();
  assert.ok(levels.length > 20, `expected many levels with a door, got ${levels.length}`);
  for (const {lv} of levels) {
    assert.equal(lv.doors.length, 1);
    assert.equal(lv.keys.length, 1);
    assert.equal(lv.doors[0].key, lv.keys[0].id);
  }
});

test('depth 18 keys: the key is always in an earlier room than its door, and the route is still finishable', () => {
  for (const {N, seed, lv} of doorLevels()) {
    const d = lv.doors[0], key = lv.keys[0];
    assert.ok(key.room < d.room, `N=${N} seed=${seed}: key room ${key.room} is not before door room ${d.room}`);
    assert.ok(T.routeOKKeys(lv), `N=${N} seed=${seed}: routeOKKeys fails`);
    assert.ok(T.routeOK(lv), `N=${N} seed=${seed}: routeOK fails`);
  }
});

test('depth 18 keys: the key stands on a floor slab in its room', () => {
  for (const {N, seed, lv} of doorLevels()) {
    const key = lv.keys[0], y0 = key.y - T.KEYS.keyY;
    const onFloor = lv.slabs.some(s => key.x >= s.x0 && key.x <= s.x1 && key.z >= s.z0 && key.z <= s.z1 && Math.abs(s.y - y0) < 1e-6);
    assert.ok(onFloor, `N=${N} seed=${seed}: key is not over a floor`);
  }
});

test('depth 18 keys: the door sits at the junction, with room k+1 beyond it', () => {
  for (const {N, seed, lv} of doorLevels()) {
    const d = lv.doors[0];
    const beyond = {x: d.c.x + d.n.x*0.5, z: d.c.z + d.n.z*0.5};
    const next = lv.bounds.find(b => b.name === 'room_' + (d.room + 1));
    assert.ok(next, `N=${N} seed=${seed}: room ${d.room + 1} is missing`);
    assert.ok(beyond.x >= next.x0 && beyond.x <= next.x1 && beyond.z >= next.z0 && beyond.z <= next.z1,
      `N=${N} seed=${seed}: the point past the door is not in room ${d.room + 1}`);
  }
});

test('depth 18 keys: a closed door blocks the hero; once the key is held the hero walks through', () => {
  for (const {N, seed, lv} of doorLevels().slice(0, 8)) {
    const d = lv.doors[0];
    const beyond = {x: d.c.x + d.n.x*0.2, z: d.c.z + d.n.z*0.2};
    const sim = T.createSim(lv);
    assert.equal(T.canMoveSim(lv, sim, beyond.x, beyond.z, true), false, `N=${N} seed=${seed}: closed door must block`);
    sim.keys.add(lv.keys[0].id);
    assert.equal(T.canMoveSim(lv, sim, beyond.x, beyond.z, true), true, `N=${N} seed=${seed}: held key must open the door`);
  }
});

test('depth 18 keys: walking over the key picks it up, and a hero far from it does not', () => {
  for (const {N, seed, lv} of doorLevels().slice(0, 8)) {
    const key = lv.keys[0];
    const far = T.createSim(lv);
    far.p = {x: key.x + 3, y: key.y, z: key.z, vy: 0, grounded: true};
    T.keyStepSim(lv, far);
    assert.equal(far.keys.has(key.id), false, `N=${N} seed=${seed}: picked up from 3 units away`);
    const near = T.createSim(lv);
    near.p = {x: key.x, y: key.y, z: key.z, vy: 0, grounded: true};
    T.keyStepSim(lv, near);
    assert.equal(near.keys.has(key.id), true, `N=${N} seed=${seed}: not picked up on the key`);
  }
});

test('depth 18 keys: a level without a door is unchanged by the key rules', () => {
  const lv = T.generateLevel(5, 3);
  assert.deepEqual(lv.doors, []);
  assert.equal(T.routeOKKeys(lv), true);
  const sim = T.createSim(lv);
  T.keyStepSim(lv, sim);
  assert.equal(sim.keys.size, 0);
});
