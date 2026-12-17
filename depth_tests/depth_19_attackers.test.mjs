// depth item 19 (rest): the mummy lunge, the scarab swarm and the rival race, all stepped in the sim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 1/60;
const HAND = T.HANDMADE;
const withKind = (kind) => ({...HAND, attacker: {...HAND.attacker, kind}});

// a ground point inside the attacker's trigger box, so the attacker turns on
function triggerSpot(lv, sim){
  const A = lv.attacker.trig;
  for (let x = A.x0 + 0.5; x < A.x1; x += 0.5) for (let z = A.z0 + 0.5; z < A.z1; z += 0.5){
    if (T.groundAtSim(lv, sim, x, z) !== null) return {x, z};
  }
  return null;
}
function startAt(lv){
  const sim = T.createSim(lv, {respawn: true});
  const spot = triggerSpot(lv, sim);
  assert.ok(spot, 'the trigger box has a ground point');
  sim.p.x = spot.x; sim.p.z = spot.z;
  return sim;
}

test('depth 19 kinds: the biome picks the attacker; HANDMADE and test levels stay classic', () => {
  assert.equal(T.attackerKindOf(HAND), 'classic');
  assert.deepEqual(T.ATTACKERS.biomeKind, {sand: 'mummy', jungle: 'scarabs'});
  const seen = {};
  for (let N = 2; N <= 40; N++){
    const lv = T.generateLevel(N, 3);
    const want = T.ATTACKERS.biomeKind[lv.biome] || 'classic';
    assert.equal(T.attackerKindOf(lv), want, 'kind for depth ' + N);
    seen[want] = true;
  }
  assert.ok(seen.mummy && seen.scarabs && seen.classic, 'all three kinds appear in depths 2-40');
});

test('depth 19 kinds: the same level and inputs give the same attacker state', () => {
  const run = () => {
    const lv = withKind('scarabs');
    const sim = startAt(lv);
    const out = [];
    for (let i = 0; i < 300; i++){
      T.simStep(lv, sim, {mx: Math.sin(i*0.1)*0.4, mz: Math.cos(i*0.05)*0.4, jump: false}, DT);
      out.push(sim.attacker.swarm.map(s => (s.x*1e6|0) + ',' + (s.z*1e6|0)).join(';'));
    }
    return out.join('|') + ' deaths ' + sim.deaths;
  };
  assert.equal(run(), run());
});

test('depth 19 scarabs: one touch never kills, it slows the hero', () => {
  const lv = withKind('scarabs');
  const sim = startAt(lv);
  sim.p.y = T.groundAtSim(lv, sim, sim.p.x, sim.p.z);   // stand on the floor at the trigger spot (J, 2026-12-17: scarabs bite feet on the floor)
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);   // turn the swarm on
  const a = sim.attacker;
  for (const s of a.swarm){ s.x = sim.p.x + 50; s.z = sim.p.z + 50; }
  a.swarm[0].x = sim.p.x + 0.1; a.swarm[0].z = sim.p.z;
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.deaths, 0, 'a single touch does not kill');
  assert.equal(a.hits.length, 1, 'one touch is counted');
  assert.ok(a.slowT > 0, 'the touch slows the hero');
});

test('depth 19 scarabs: three touches inside the window kill, spread out they do not', () => {
  const lv = withKind('scarabs');
  const sim = startAt(lv);
  sim.p.y = T.groundAtSim(lv, sim, sim.p.x, sim.p.z);   // stand on the floor at the trigger spot (J, 2026-12-17: scarabs bite feet on the floor)
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  const a = sim.attacker;
  const touch = () => {
    for (const s of a.swarm){ s.x = sim.p.x + 50; s.z = sim.p.z + 50; s.touch = false; }
    a.swarm[0].x = sim.p.x + 0.1; a.swarm[0].z = sim.p.z;
    T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  };
  a.hits = [sim.t - 1.5, sim.t - 1.0];
  touch();
  assert.equal(sim.deaths, 1, 'a third touch within 2 s kills');
  assert.equal(sim.lastKill, 'scarabs');

  const sim2 = startAt(lv);
  sim2.p.y = T.groundAtSim(lv, sim2, sim2.p.x, sim2.p.z);   // stand on the floor at the trigger spot (J, 2026-12-17: scarabs bite feet on the floor)
  T.simStep(lv, sim2, {mx: 0, mz: 0, jump: false}, DT);
  const b = sim2.attacker;
  b.hits = [sim2.t - 2.5, sim2.t - 2.2];
  for (const s of b.swarm){ s.x = sim2.p.x + 50; s.z = sim2.p.z + 50; s.touch = false; }
  b.swarm[0].x = sim2.p.x + 0.1; b.swarm[0].z = sim2.p.z;
  T.simStep(lv, sim2, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim2.deaths, 0, 'touches older than 2 s do not count');
  assert.equal(b.hits.length, 1);
});

test('depth 19 mummy: crouches in range (no movement), then a lunge that kills a still hero', () => {
  const lv = withKind('mummy');
  const sim = startAt(lv);
  const a = sim.attacker;
  // the mummy stands 1.5 from the hero, inside the lunge range
  a.x = sim.p.x + 1.5; a.z = sim.p.z;
  a.aggro = true;
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(a.mummy.state, 'crouch', 'in range and ready, the mummy crouches');
  const x0 = a.x, z0 = a.z;
  const crouchSteps = Math.ceil(T.ATTACKERS.mummy.lunge.crouch / DT) - 2;
  for (let i = 0; i < crouchSteps; i++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(a.mummy.state, 'crouch', 'still crouching during the telegraph');
  assert.ok(Math.abs(a.x - x0) < 1e-9 && Math.abs(a.z - z0) < 1e-9, 'no movement while crouching');
  for (let i = 0; i < 60 && sim.deaths === 0; i++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.deaths, 1, 'the lunge reaches a still hero');
  assert.equal(sim.lastKill, 'mummy');
});

test('depth 19 mummy: no lunge out of range, and the cooldown holds it back', () => {
  const lv = withKind('mummy');
  const sim = startAt(lv);
  const a = sim.attacker;
  a.x = sim.p.x + 6; a.z = sim.p.z; a.aggro = true;
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(a.mummy.state, 'chase', 'out of range, the mummy only chases');
  a.mummy.cool = 2;
  a.x = sim.p.x + 1; a.z = sim.p.z;
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(a.mummy.state, 'chase', 'the cooldown stops a new crouch');
});

test('depth 19 mummy: the chase runs at speedMult of the classic speed', () => {
  const classic = withKind('classic'), mummy = withKind('mummy');
  const pair = (lv) => {
    const sim = startAt(lv);
    const a = sim.attacker;
    a.x = sim.p.x + 5; a.z = sim.p.z; a.aggro = true; a.mummy.cool = 999;   // far enough to chase, cooldown holds the lunge
    const x0 = a.x;
    T.attackerStepSim(lv, sim, 0.1);
    return Math.abs(a.x - x0);
  };
  const c = pair(classic), m = pair(mummy);
  assert.ok(c > 0, 'the classic chase moves');
  assert.ok(Math.abs(m - c * T.ATTACKERS.mummy.speedMult) < 1e-9, 'the mummy moves speedMult times as far');
});

test('depth 19 rival: the race takes the rivalTime to the ruby, within 10 percent', () => {
  const lv = {...HAND, rival: {on: true}};
  const want = 60;
  const r = T.rivalInitSim(lv, want);
  assert.ok(r && r.len > 0, 'the route has a length');
  const fake = {rival: r, won: false, lost: false, got: new Set(), bank: new Set()};
  let t = 0;
  while (!r.done && t < want * 2){ T.rivalStepSim(lv, fake, DT); t += DT; }
  assert.ok(r.done, 'the rival reaches the ruby');
  assert.ok(Math.abs(r.t - want) <= want * 0.1, 'arrival ' + r.t.toFixed(2) + ' s, want ' + want);
});

test('depth 19 rival: reaching the ruby first loses the level and keeps the gems', () => {
  const lv = {...HAND, rival: {on: true}};
  const sim = T.createSim(lv, {rivalTime: 20});
  sim.bank.add('keep-me');
  for (let i = 0; i < 25 * 60 && !sim.lost; i++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, DT);
  assert.equal(sim.lost, true, 'the rival took the ruby');
  assert.equal(sim.rivalWon, true);
  assert.equal(sim.won, false, 'the hero did not win');
  assert.ok(sim.bank.has('keep-me'), 'the banked gems stay');
});

test('depth 19 rival: no race without a rival or without a best time', () => {
  assert.equal(T.rivalInitSim(HAND, 60), null, 'a level without a rival has no race');
  assert.equal(T.rivalInitSim({...HAND, rival: {on: true}}, null), null, 'no best time, no race');
  assert.equal(T.rivalFor(11, 1), null, 'no rival below depth 12');
  let n = 0, total = 0;
  for (let N = 12; N <= 40; N++) for (let s = 1; s <= 10; s++){ total++; if (T.rivalFor(N, s)) n++; }
  assert.ok(n > 0 && n < total, 'some levels have a rival (' + n + ' of ' + total + ')');
});
