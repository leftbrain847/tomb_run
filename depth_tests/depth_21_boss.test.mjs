// depth item 21: boss chambers. Every 10th level from 10 ends in an arena with a guardian. Its phases are registry
// obstacles; the referee bot must find a standing spot that no hazard of a phase reaches for the phase's whole dur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 1/60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const BOSS_LEVELS = [10, 20, 30, 40, 50];

test('depth 21 boss: every 10th level from 10 has a boss, the others do not', () => {
  assert.equal(T.bossLevel(9), 0);
  assert.equal(T.bossLevel(10), 10);
  assert.equal(T.bossLevel(15), 0);
  assert.equal(T.bossLevel(60), 60);
  assert.equal(T.bossKey(60), 10, 'past 50 the table cycles');
  for (const N of [9, 11]) assert.equal(T.generateLevel(N, 1).boss, null, 'depth ' + N + ' has no boss');
});

test('depth 21 boss: each boss has three phases of registry kinds, all live in the arena', () => {
  for (const N of BOSS_LEVELS) for (const seed of [1, 2]) {
    const lv = T.generateLevel(N, seed);
    assert.ok(lv.boss, 'boss at depth ' + N);
    assert.equal(lv.boss.phases.length, 3);
    assert.equal(lv.boss.name, T.BOSS.table[N].name);
    for (let i = 0; i < 3; i++) {
      assert.ok(T.OBSTACLES[lv.boss.phases[i].kind], 'known kind');
      assert.ok(lv.boss.hazards.some(h => h.phase === i), `phase ${i} has hazards at depth ${N}`);
    }
    const box = lv.boss.box;
    const floor = lv.rooms[lv.rooms.length - 1].base;
    assert.ok(lv.checkpoints.some(c => c.name === 'the arena' && c.y === floor), 'the arena has its own checkpoint');
    assert.ok(Math.hypot(lv.ruby.x - (box.x0 + box.x1)/2, lv.ruby.z - (box.z0 + box.z1)/2) < 8, 'the ruby is in the arena');
  }
});

test('depth 21 boss: the survival bot has a safe spot for every phase, for every boss and seed', () => {
  const failures = [];
  for (const N of BOSS_LEVELS) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    const floor = lv.rooms[lv.rooms.length - 1].base;
    const box = lv.boss.box;
    for (let i = 0; i < lv.boss.phases.length; i++) {
      const dur = lv.boss.phases[i].dur;
      const hz = lv.boss.hazards.filter(h => h.phase === i);
      let found = null;
      // the phase can start at any point in a period, so check a few start times as well as the window
      for (let x = box.x0 + 0.5; x < box.x1 && !found; x += 0.5) for (let z = box.z0 + 0.5; z < box.z1 && !found; z += 0.5) {
        const body = {x, y: floor, z, h: T.PHYS.BODY_H, grounded: true};
        let safe = true;
        for (const s of [0, 1.3, 2.6]) {
          for (let t = s; t <= s + dur && safe; t += 0.1) {
            for (const h of hz) if (T.OBSTACLES[h.kind].hit(h, body, t)) { safe = false; break; }
          }
          if (!safe) break;
        }
        if (safe) found = {x, z};
      }
      if (!found) failures.push(`N=${N} seed=${seed} phase ${i} (${lv.boss.phases[i].kind})`);
    }
  }
  assert.deepEqual(failures, [], 'phases with no safe spot: the phase design is wrong, fix the config');
});

test('depth 21 boss: the phase clock runs from the arena entry and the last phase beats the boss', () => {
  const lv = T.generateLevel(10, 1);
  const sim = T.createSim(lv, {respawn: true});
  assert.equal(sim.boss.started, false);
  // outside the arena the clock does not run
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.boss.started, false, 'the clock waits for the arena');
  // walk the sim state into the arena, then run the phases
  Object.assign(sim.p, {x: (lv.boss.box.x0 + lv.boss.box.x1)/2, z: lv.boss.box.z0 + 1.5, y: lv.rooms[lv.rooms.length-1].base, grounded: true});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.boss.started, true, 'entering the arena starts the phase clock');
  const total = lv.boss.phases.reduce((a, p) => a + p.dur, 0);
  sim.boss.t = 0;
  // fast-forward phase by phase (the hazards are not the point of this test)
  for (let i = 0; i < lv.boss.phases.length; i++) {
    assert.equal(sim.boss.phase, i);
    sim.boss.t = lv.boss.phases[i].dur - DT/2;
    sim.boss.beaten = false;
    T.bossStepSim(lv, sim, DT);
  }
  assert.equal(sim.boss.beaten, true, 'the last phase beats the boss (total ' + total + ' s)');
});

test('depth 21 boss: a death restarts the current phase, not the fight', () => {
  const lv = T.generateLevel(10, 1);
  const sim = T.createSim(lv, {respawn: true});
  sim.boss.started = true; sim.boss.phase = 1; sim.boss.t = 7;
  T.dieSim(lv, sim, 'test', 'test');
  assert.equal(sim.boss.phase, 1, 'the phase stays');
  assert.equal(sim.boss.t, 0, 'the phase clock restarts');
  assert.equal(sim.boss.beaten, false);
});

test('depth 21 boss: the ruby opens only when the boss is beaten', () => {
  const lv = T.generateLevel(10, 1);
  lv.boss.hazards = [];   // the ruby sits in a phase's line of fire; this test is only about the win gate
  const sim = T.createSim(lv, {respawn: true});
  sim.boss.started = true; sim.boss.phase = 0;
  Object.assign(sim.p, {x: lv.ruby.x, z: lv.ruby.z, y: lv.ruby.top, grounded: true});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.won, false, 'a live boss blocks the win');
  sim.boss.beaten = true;
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.won, true, 'a beaten boss lets the hero win');
});
