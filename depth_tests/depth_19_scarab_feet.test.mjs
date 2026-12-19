// Scarabs bite only while the hero's feet are on the floor (J, 2026-12-17, question 24 option a).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';
const T = loadTomb();

// a generated level whose attacker is a scarab swarm
function scarabLevel(){
  for (let N = 12; N <= 40; N++) for (let seed = 1; seed <= 20; seed++){
    const lv = T.generateLevel(N, seed);
    if (lv.attacker && lv.attacker.kind === 'scarabs') return lv;
  }
  throw new Error('no scarab level found');
}

// a sim with the swarm awake and every scarab sitting on the hero
function swarmOnHero(lv, state){
  const sim = T.createSim(lv, {respawn: false});
  const a = sim.attacker;
  a.aggro = true;
  Object.assign(sim.p, state);
  for (const s of a.swarm){ s.x = sim.p.x; s.z = sim.p.z; s.touch = false; }
  return sim;
}

test('depth 19 scarabs: the config says they bite only with feet on the floor', () => {
  assert.equal(T.ATTACKERS.scarabs.feetOnFloor, true);
});

test('depth 19 scarabs: a grounded hero is bitten, and the swarm kills after hitsToKill touches', () => {
  const lv = scarabLevel();
  const sim = swarmOnHero(lv, {grounded: true});
  T.attackerStepSim(lv, sim, 1/60);
  assert.ok(sim.attacker.hits.length >= 1, 'a grounded hero takes a touch');
  assert.ok(sim.pendingKill && sim.pendingKill.kind === 'scarabs', 'twelve scarabs on a grounded hero queue the kill');
});

test('depth 19 scarabs: an airborne hero is not bitten', () => {
  const lv = scarabLevel();
  const sim = swarmOnHero(lv, {grounded: false, y: sim0Y(lv) + 1});
  for (let i = 0; i < 10; i++) T.attackerStepSim(lv, sim, 1/60);
  assert.equal(sim.attacker.hits.length, 0);
  assert.ok(!sim.pendingKill);
});

test('depth 19 scarabs: a hero on a whip swing is not bitten, even at floor height', () => {
  const lv = scarabLevel();
  const sim = swarmOnHero(lv, {grounded: true});
  sim.swing = {t0: 0};
  for (let i = 0; i < 10; i++) T.attackerStepSim(lv, sim, 1/60);
  assert.equal(sim.attacker.hits.length, 0);
  assert.ok(!sim.pendingKill);
});

test('depth 19 scarabs: landing among the swarm counts the touches then', () => {
  const lv = scarabLevel();
  const sim = swarmOnHero(lv, {grounded: false});
  T.attackerStepSim(lv, sim, 1/60);
  assert.equal(sim.attacker.hits.length, 0, 'no touch in the air');
  sim.p.grounded = true;
  T.attackerStepSim(lv, sim, 1/60);
  assert.ok(sim.attacker.hits.length >= 1, 'the touch counts on landing');
});

function sim0Y(lv){ return T.createSim(lv, {respawn: false}).p.y; }
