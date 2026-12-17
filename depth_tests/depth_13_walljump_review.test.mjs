// depth item 13, PR d, review round 1: new tests for the wall jump review.
// Finding 1 (unlimited climbing) is kept by J's decision (2026-12-17 14:31 ET), so the single-wall climb is pinned here.
// Finding 3: a held Space key must not repeat jumps (keydown with e.repeat is ignored).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, SRC } from '../tests/helpers/tomb.mjs';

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
// one wall only: the room is open to the right (x up to 6), the left wall is at x = -1.2
function oneWall(){
  return {
    slabs: [{x0: -HALF, x1: 6, z0: -2, z1: 2, y: 0}],
    bounds: [{x0: -HALF, x1: 6, z0: -2, z1: 2}],
    pillars: [], hazards: [], walls: [],
    checkpoints: [{x: 0, y: 0, z: 0}],
    ruby: {x: -100, y: 0, z: -100}
  };
}
const touchingLeft = p => p.x - T.MOVES.walljump.probe <= -HALF;
const touchingRight = p => p.x + T.MOVES.walljump.probe >= HALF;
const oneJump = T.PHYS.JUMP*T.PHYS.JUMP/(2*T.PHYS.G);

test('depth 13 walljump review: hugging one wall and spamming jump still climbs (J keeps unlimited climbing)', () => {
  const lv = oneWall();
  const sim = T.createSim(lv, {moves: ['walljump']});
  Object.assign(sim.p, {x: -0.9, y: 0, grounded: true});
  let top = 0;
  for (let i = 0; i < 400 && !sim.dead; i++){
    // hold into the left wall and press jump every step
    T.simStep(lv, sim, {mx: -1, mz: 0, jump: true}, DT);
    top = Math.max(top, sim.p.y);
  }
  assert.equal(sim.dead, null, 'the bot survives');
  assert.ok(top > oneJump + 1, `a single wall gains height beyond one normal jump (top ${top.toFixed(2)}, one jump ${oneJump.toFixed(2)})`);
});

test('depth 13 walljump review: a two-wall shaft is still climbable by alternating walls', () => {
  const lv = shaft();
  const sim = T.createSim(lv, {moves: ['walljump']});
  Object.assign(sim.p, {x: -0.9, y: 0, grounded: true});
  let target = 1, was = false;
  for (let i = 0; i < 600 && !sim.dead; i++){
    const p = sim.p, touch = !p.grounded && (touchingLeft(p) || touchingRight(p));
    if (touchingLeft(p)) target = 1;
    if (touchingRight(p)) target = -1;
    T.simStep(lv, sim, {mx: target, mz: 0, jump: p.grounded || (touch && !was)}, DT);
    was = touch;
  }
  assert.equal(sim.dead, null, 'the bot survives the climb');
  assert.ok(sim.p.y >= 6, `the shaft is climbable (reached ${sim.p.y.toFixed(2)})`);
});

test('depth 13 walljump review: jump keydown ignores e.repeat (a held Space does not repeat wall jumps)', () => {
  const src = readFileSync(SRC, 'utf8');
  const line = src.split('\n').find(l => l.includes("addEventListener('keydown'"));
  assert.ok(line, 'the keydown handler is in the page');
  assert.match(line, /e\.code==='Space'\)\{\s*if\(!e\.repeat\)\s*input\.jump=true;/, 'a repeated keydown does not set input.jump');
  assert.match(line, /e\.preventDefault\(\)/, 'Space still prevents its default action');
});
