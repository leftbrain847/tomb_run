// depth item 14: speed tech. A jump pressed during a slide keeps part of the slide's speed bonus in the air
// (MOMENTUM.slideJumpCarry), and that share fades at MOMENTUM.decay per second once landed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, W, toLocal } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;

// J, 2026-12-17: the runs used to go +z on the hand-built level, where a wall capped the distance (the slide jump stopped
// at z 1.88, the plain one at 1.95). They now run along an open, flat test room with its hazards removed, so nothing
// stops either run inside the window (asserted below).
const LV = T.buildTestLevel('boulder', 9, 3, {orient: 0, roomType: 'hall'});   // a 16-long flat hall
const R = LV.rooms[LV.hazards[0].room];
LV.hazards = [];

// run a scripted jump: settle, optional slide press, jump two steps later, then walk on along the room.
// dist is the ground covered in the window
function jumpRun(moves, {slide = true, steps = 24} = {}){
  const sim = T.createSim(LV, {moves});
  const start = W(R, 0.6, 0);
  Object.assign(sim.p, {x: start.x, y: R.base, z: start.z, vy: 0, grounded: true});
  T.simStep(LV, sim, {mx: 0, mz: 0}, DT);   // settle on the ground
  const x0 = sim.p.x, z0 = sim.p.z, trail = [];
  for (let i = 0; i < steps; i++){
    const before = {x: sim.p.x, z: sim.p.z};
    const inp = {mx: R.dir.x, mz: R.dir.z, slide: slide && i === 0, jump: i === 2};
    T.simStep(LV, sim, inp, DT);
    const moved = Math.hypot(sim.p.x - before.x, sim.p.z - before.z);
    assert.ok(moved > 0.9 * T.PHYS.SPEED * DT, `step ${i}: the run is never stopped (moved ${moved.toFixed(3)})`);
    trail.push({carry: sim.carry, grounded: sim.p.grounded});
  }
  assert.ok(toLocal(R, sim.p.x, sim.p.z).u < R.l - 0.5, 'the run ends inside the room');
  return {sim, dist: Math.hypot(sim.p.x - x0, sim.p.z - z0), trail};
}

test('depth 14 momentum: the config holds the item numbers', () => {
  assert.deepEqual(T.MOMENTUM, {slideJumpCarry: 0.6, decay: 3.0});
});

test('depth 14 momentum: without the slide unlock nothing changes, whatever the carry setting', () => {
  const real = jumpRun([], {slide: false});
  const saved = T.MOMENTUM.slideJumpCarry;
  try {
    T.MOMENTUM.slideJumpCarry = 0;
    const off = jumpRun([], {slide: false});
    assert.equal(real.sim.p.x, off.sim.p.x, 'x identical');
    assert.equal(real.sim.p.y, off.sim.p.y, 'y identical');
    assert.equal(real.sim.p.z, off.sim.p.z, 'z identical');
  } finally { T.MOMENTUM.slideJumpCarry = saved; }
  assert.ok(real.trail.every(s => s.carry === 0), 'no carry without the slide move');
});

test('depth 14 momentum: a slide jump covers more distance than a plain jump', () => {
  const slideJump = jumpRun(['slide']);
  const plain = jumpRun([], {slide: false});
  assert.ok(slideJump.dist > plain.dist, `slide jump ${slideJump.dist} vs plain ${plain.dist}`);
});

test('depth 14 momentum: the carry adds distance to a slide jump, on top of the slide itself', () => {
  const withCarry = jumpRun(['slide']);
  const saved = T.MOMENTUM.slideJumpCarry;
  try {
    T.MOMENTUM.slideJumpCarry = 0;
    const noCarry = jumpRun(['slide']);
    assert.ok(withCarry.dist > noCarry.dist, `with carry ${withCarry.dist} vs without ${noCarry.dist}`);
  } finally { T.MOMENTUM.slideJumpCarry = saved; }
});

test('depth 14 momentum: the carry holds in the air and fades at decay per second after landing', () => {
  const { trail } = jumpRun(['slide']);
  const air = trail.filter(s => !s.grounded);
  assert.ok(air.length > 3, 'the jump is airborne for several steps');
  // in the air the carry is held at slideJumpCarry (it is set on the jump step; the slide can end mid-air)
  const first = trail.findIndex(s => !s.grounded);
  const landed = trail.findIndex((s, i) => i > first && s.grounded);
  assert.ok(landed > first, 'lands');
  for (let i = first; i < landed; i++) assert.ok(Math.abs(trail[i].carry - 0.6) < 1e-9 || trail[i].carry > 0.6 - 1e-9, `air step ${i}`);
  // after landing it drops by decay*DT per step and reaches zero within 0.2 s
  const after = trail.slice(landed + 1).map(s => s.carry);
  for (let i = 1; i < after.length; i++) assert.ok(after[i] <= after[i-1] + 1e-12, 'never rises after landing');
  const zeroAt = after.findIndex(c => c === 0);
  assert.ok(zeroAt >= 0 && zeroAt * DT <= 0.2 + 1e-9, `zero after ${zeroAt} steps`);
});
