// depth item 19, PR a: the end-plaza attacker's chase and patrol moved from the render side into the sim.
// The parity test runs the old render logic (copied here as the reference, with sim time in place of the render
// clock) and the sim logic over the same scripted play, and checks they agree at every step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 1/60;
const LV = T.HANDMADE;

// the pre-refactor render code, step for step (t is the clock the patrol used)
function refStep(lv, ref, p, t, dt, mult){
  const inB = (x, z) => lv.bounds.some(b => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1);
  const pil = (x, z, pad) => lv.pillars.some(c => Math.hypot(x - c.x, z - c.z) < c.r + pad);
  const T2 = lv.attacker.trig;
  if (p.x > T2.x0 && p.x < T2.x1 && p.z > T2.z0 && p.z < T2.z1) ref.aggro = true;
  if (ref.aggro){
    const dx = p.x - ref.x, dz = p.z - ref.z, d = Math.hypot(dx, dz) || 1;
    const stepLen = lv.attacker.speed*mult*dt, nx = ref.x + dx/d*stepLen, nz = ref.z + dz/d*stepLen;
    const ok = (x, z) => inB(x, z) && !pil(x, z, 0.4);
    if (ok(nx, ref.z)) ref.x = nx;
    if (ok(ref.x, nz)) ref.z = nz;
  } else {
    const ph = (t*1.6/4) % 2, P = lv.attacker.patrol, f = ph < 1 ? ph : 2 - ph;
    ref.x = P.ax + (P.bx - P.ax)*f; ref.z = P.az + (P.bz - P.az)*f;
  }
}

// a ground point inside the attacker's trigger box, so the chase starts
function triggerSpot(lv, sim){
  const A = lv.attacker.trig;
  for (let x = A.x0 + 0.5; x < A.x1; x += 0.5) for (let z = A.z0 + 0.5; z < A.z1; z += 0.5){
    if (T.groundAtSim(lv, sim, x, z) !== null) return {x, z};
  }
  return null;
}

test('depth 19 attacker: the sim chase and patrol agree with the old render logic over 10 s of play', () => {
  const sim = T.createSim(LV, {respawn: true});
  const spot = triggerSpot(LV, sim);
  assert.ok(spot, 'the trigger box has a ground point');
  sim.p.x = spot.x; sim.p.z = spot.z;
  const ref = {x: LV.attacker.x, z: LV.attacker.z, aggro: false};
  let chased = false;
  for (let i = 0; i < 600; i++){
    T.simStep(LV, sim, {mx: Math.sin(i*0.1)*0.5, mz: Math.cos(i*0.07)*0.5, jump: i % 70 === 0}, DT);
    refStep(LV, ref, sim.p, sim.t, DT, sim.mods.attackerSpeedMult);
    assert.equal(sim.attacker.aggro, ref.aggro, 'aggro at step ' + i);
    assert.ok(Math.abs(sim.attacker.x - ref.x) < 1e-9 && Math.abs(sim.attacker.z - ref.z) < 1e-9, 'position at step ' + i);
    if (ref.aggro) chased = true;
  }
  assert.equal(sim.deaths, 0, 'the scripted play does not die, so the reference sees the same hero');
  assert.ok(chased, 'the chase ran at least once');
});

test('depth 19 attacker: the attacker state is deterministic for the same inputs', () => {
  const run = () => {
    const sim = T.createSim(LV, {respawn: true});
    const spot = triggerSpot(LV, sim); sim.p.x = spot.x; sim.p.z = spot.z;
    const out = [];
    for (let i = 0; i < 300; i++){ T.simStep(LV, sim, {mx: 0.3, mz: -0.2}, DT); out.push(sim.attacker.x + ',' + sim.attacker.z); }
    return out;
  };
  assert.deepEqual(run(), run());
});

test('depth 19 attacker: a death sends the attacker back to its start and drops its aggro', () => {
  const sim = T.createSim(LV, {respawn: true});
  sim.attacker.aggro = true; sim.attacker.x = 1; sim.attacker.z = 2;
  T.dieSim(LV, sim, 'test');
  assert.equal(sim.attacker.aggro, false);
  assert.equal(sim.attacker.x, LV.attacker.x);
  assert.equal(sim.attacker.z, LV.attacker.z);
});

test('depth 19 attacker: the patrol follows sim time and stays on its segment', () => {
  const sim = T.createSim(LV, {respawn: true});
  const P = LV.attacker.patrol;
  for (let i = 0; i < 400; i++){
    T.simStep(LV, sim, {mx: 0, mz: 0}, DT);
    if (sim.attacker.aggro) break;
    const minX = Math.min(P.ax, P.bx) - 1e-9, maxX = Math.max(P.ax, P.bx) + 1e-9;
    assert.ok(sim.attacker.x >= minX && sim.attacker.x <= maxX, 'x on the patrol at ' + i);
  }
});

test('depth 19 attacker: the render copies the sim state, and the sim steps the attacker', () => {
  const i = HTML.indexOf('function updateAttacker(dt){');
  assert.ok(i > 0);
  const body = HTML.slice(i, i + 400);
  assert.ok(body.includes('attacker.x = SIM.attacker.x'), 'render copies the position');
  assert.ok(!body.includes('pillarHit('), 'the chase is no longer in the render');
  assert.ok(HTML.includes('  attackerStepSim(lv, sim, dt);'), 'simStep steps the attacker');
});
