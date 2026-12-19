// depth item 13, PR d: the wall jump. A jump in the air against a wall pushes the body off it (MOVES.walljump.push)
// and up (MOVES.walljump.up). Tested on a synthetic vertical shaft: two walls 2.4 apart and a floor at the bottom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 0.05;
const HALF = 1.2;   // shaft walls at x = -1.2 and x = 1.2

function shaft(){
  return {
    slabs: [{x0: -HALF, x1: HALF, z0: -2, z1: 2, y: 0}],
    bounds: [{x0: -HALF, x1: HALF, z0: -2, z1: 2}],
    pillars: [], hazards: [], walls: [],
    checkpoints: [{x: 0, y: 0, z: 0}],
    ruby: {x: -100, y: 0, z: -100}
  };
}
const touchingLeft = p => p.x - T.MOVES.walljump.probe <= -HALF;
const touchingRight = p => p.x + T.MOVES.walljump.probe >= HALF;

// the bot: walk toward the opposite wall, and jump on the step a wall is first touched in the air
// the bot keeps its target wall: after touching one it walks at the opposite wall until it touches that one
function climb(lv, sim, steps, bot = {target: 1, was: false}){
  for (let i = 0; i < steps && !sim.dead; i++){
    const p = sim.p, touch = !p.grounded && (touchingLeft(p) || touchingRight(p));
    if (touchingLeft(p)) bot.target = 1;
    if (touchingRight(p)) bot.target = -1;
    T.simStep(lv, sim, {mx: bot.target, mz: 0, jump: p.grounded || (touch && !bot.was)}, DT);   // a hop from the floor, then wall jumps
    bot.was = touch;
  }
  return bot;
}

test('depth 13 walljump: MOVES.walljump holds the step file numbers and the kick settings', () => {
  assert.deepEqual(T.MOVES.walljump, {unlock: {level: 25}, push: 6, up: 8.5, kickT: 0.3, probe: 0.35});
  assert.ok(!T.unlockedMoves(0, 23).includes('walljump'));
  assert.ok(T.unlockedMoves(0, 24).includes('walljump'), 'level 25 is reached once level 24 is cleared');
});

test('depth 13 walljump: a wall jump pushes off the wall and up', () => {
  const lv = shaft();
  const sim = T.createSim(lv, {moves: ['walljump']});
  Object.assign(sim.p, {x: -0.9, y: 2, vy: -1, grounded: false});   // touching the left wall, falling
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.ok(sim.p.vy > 0, 'the body is pushed up');
  assert.ok(Math.abs(sim.p.vy - (T.MOVES.walljump.up - T.PHYS.G*DT)) < 1e-9, 'up speed is MOVES.walljump.up');
  assert.ok(sim.kick && sim.kick.x > 0, 'the kick points away from the left wall, into the room');
  assert.equal(sim.kick.x, T.MOVES.walljump.push);
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.ok(sim.p.x > -0.9, 'the kick moves the body off the wall on the next step');
});

test('depth 13 walljump: a bot climbs the shaft by jumping off alternate walls', () => {
  const lv = shaft();
  const sim = T.createSim(lv, {moves: ['walljump']});
  Object.assign(sim.p, {x: -0.9, y: 0, grounded: true});
  climb(lv, sim, 600);
  assert.equal(sim.dead, null, 'the bot survives the climb');
  assert.ok(sim.p.y >= 6, `the bot climbs at least 6 units (reached ${sim.p.y.toFixed(2)})`);
});

test('depth 13 walljump: without the move the same bot never climbs above one normal jump', () => {
  const lv = shaft();
  const sim = T.createSim(lv, {});
  Object.assign(sim.p, {x: -0.9, y: 0, grounded: true});
  let top = 0, bot = {target: 1, was: false};
  for (let i = 0; i < 600; i++){
    bot = climb(lv, sim, 1, bot); top = Math.max(top, sim.p.y);
  }
  const oneJump = T.PHYS.JUMP*T.PHYS.JUMP/(2*T.PHYS.G);
  assert.ok(top <= oneJump + 0.05, `no wall jump without the move (top ${top.toFixed(2)}, one jump ${oneJump.toFixed(2)})`);
});

test('depth 13 walljump: a jump in the air away from any wall does not kick', () => {
  const lv = shaft();
  const sim = T.createSim(lv, {moves: ['walljump']});
  Object.assign(sim.p, {x: 0, y: 2, vy: -1, grounded: false});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: true}, DT);
  assert.equal(sim.kick, null, 'no kick in the middle of the shaft');
  assert.ok(sim.p.vy < 0, 'and no jump either');
});
