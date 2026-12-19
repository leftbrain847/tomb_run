// depth item 12 (PR a): base camp. A hand-built 30 x 20 courtyard with five stations (museum, workshop, map, wardrobe,
// exit). Every station is inside the courtyard and reachable by a straight walk from the spawn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const C = T.CAMP, B = C.bounds[0];
const IDS = ['museum', 'workshop', 'map', 'wardrobe', 'exit'];

test('depth 12 camp: five stations with the expected ids, all distinct', () => {
  assert.deepEqual(C.stations.map(s => s.id).sort(), [...IDS].sort());
  assert.equal(new Set(C.stations.map(s => s.id)).size, C.stations.length);
});

test('depth 12 camp: every station and its reach lies inside the courtyard', () => {
  for (const s of C.stations) {
    assert.ok(s.r > 0, `${s.id} reach`);
    assert.ok(s.x - s.r >= B.x0 && s.x + s.r <= B.x1, `${s.id} x`);
    assert.ok(s.z - s.r >= B.z0 && s.z + s.r <= B.z1, `${s.id} z`);
  }
});

test('depth 12 camp: every station is reachable by a straight walk from the spawn', () => {
  const sp = T.CAMP_CFG.spawn;
  assert.deepEqual(C.checkpoints[0].x, sp.x);
  assert.deepEqual(C.checkpoints[0].z, sp.z);
  for (const s of C.stations) {
    for (let t = 0; t <= 1; t += 0.01) {
      const x = sp.x + (s.x - sp.x) * t, z = sp.z + (s.z - sp.z) * t;
      assert.ok(x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1, `${s.id} path leaves the courtyard at t=${t.toFixed(2)}`);
    }
  }
});

test('depth 12 camp: the courtyard has no gems and no hazards', () => {
  assert.deepEqual(C.gems, []);
  assert.deepEqual(C.hazards, []);
});

test('depth 12 camp: a hero walking to the museum reaches its reach and is never hurt', () => {
  const sim = T.createSim(C);
  const st = C.stations.find(s => s.id === 'museum'), sp = T.CAMP_CFG.spawn;
  const dx = st.x - sp.x, dz = st.z - sp.z, n = Math.hypot(dx, dz);
  let reached = false;
  for (let i = 0; i < 60 * 12 && !reached; i++) {
    const near = Math.hypot(st.x - sim.p.x, st.z - sim.p.z) < st.r;
    if (near) reached = true;
    else T.simStep(C, sim, {mx: dx / n, mz: dz / n, jump: false}, 1 / 60);
  }
  assert.ok(reached, 'the hero did not reach the museum');
  assert.ok(!sim.dead, "the hero died on the way");
});
