// depth item 13 review fixes (PR a): the bot test on a blades level, the slide-jump distance check,
// and source checks for the Shift repeat guard and the slide button re-check on restart and win.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, W } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 0.05;

// the function body of `function NAME(` up to its closing brace at column 0
function fnBody(name){
  const a = HTML.indexOf(`function ${name}(`);
  assert.ok(a >= 0, `${name} exists`);
  const b = HTML.indexOf('\n}\n', a);
  return HTML.slice(a, b);
}

// a walk along the room's direction from the entry; a slide press at local u `pressU` (null: none)
function walkRun(lv, R, delay, pressU, moves){
  const sim = T.createSim(lv, {respawn: false, moves});
  const e = W(R, 0.6, 0);
  Object.assign(sim.p, {x: e.x, y: R.base, z: e.z, vy: 0, grounded: true});
  let sawLow = false, pressed = false;
  for (let i = 0; i < Math.round(delay / DT); i++) T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  for (let i = 0; i < 200 && !sim.dead; i++){
    const u = (sim.p.x - R.O.x) * R.dir.x + (sim.p.z - R.O.z) * R.dir.z;
    const press = pressU !== null && !pressed && u >= pressU;
    if (press) pressed = true;
    T.simStep(lv, sim, {mx: R.dir.x, mz: R.dir.z, slide: press}, DT);
    if (sim.p.h < T.PHYS.BODY_H) sawLow = true;
    if (u > R.l - 0.3) break;
  }
  return {dead: sim.dead, kill: sim.lastKill, sawLow};
}

test('depth 13 review: a slide bot survives a blade gate at the timing where a walker dies (real sim)', () => {
  const lv = T.buildTestLevel('blades', 6, 3);
  const R = lv.rooms[lv.hazards[0].room];
  let pair = null, walkerDeaths = 0;
  for (let d = 0; d <= 3 + 1e-9 && !pair; d += DT){
    const walker = walkRun(lv, R, d, null, ['slide']);
    if (!walker.dead) continue;
    walkerDeaths++;
    assert.equal(walker.kill, 'blades', 'the walker is killed by a blade');
    for (let pu = 0; pu <= 7 && !pair; pu += 0.1){
      const slider = walkRun(lv, R, d, pu, ['slide']);
      if (!slider.dead && slider.sawLow) pair = {d, pu, slider};
    }
  }
  assert.ok(walkerDeaths > 0, 'some timing kills a walker');
  assert.ok(pair, 'a slide press at some point survives the timing that kills a walker');
});

// J, 2026-12-17 (question 31, option a): speed tech stays, so a slide jump may go farther than a walking jump, but only by
// the momentum carry (depth item 14): at most slideJumpCarry x (slide speedMult - 1) x SPEED per second of air time.
// The intent is kept: no unbounded gain from a slide jump.
test('depth 13 review: a slide then a jump gains at most the momentum carry over a walking jump from the same spot', () => {
  // a blade-free room so only the jump is tested; the room is flat
  const lv = T.buildTestLevel('blades', 6, 3);
  const R = lv.rooms[lv.hazards[0].room];
  lv.hazards = [];
  const e = W(R, 0.6, 0);
  const A = T.createSim(lv, {respawn: false, moves: ['slide']});
  Object.assign(A.p, {x: e.x, y: R.base, z: e.z, vy: 0, grounded: true});
  // slide for 0.2 s (slideT is still running at the jump)
  for (let i = 0; i < 4; i++) T.simStep(lv, A, {mx: R.dir.x, mz: R.dir.z, slide: i === 0}, DT);
  assert.ok(A.slideT > 0, 'the slide is still running when the jump starts');
  // the jump frame: the slide ends, full height and walking speed, cooldown starts as at a slide end
  const spot = {x: A.p.x, y: A.p.y, z: A.p.z};
  const x0A = A.p.x, z0A = A.p.z;
  T.simStep(lv, A, {mx: R.dir.x, mz: R.dir.z, jump: true}, DT);
  assert.equal(A.slideT, 0, 'the jump ended the slide');
  assert.equal(A.p.h, T.PHYS.BODY_H, 'full height after the jump');
  assert.ok(Math.abs(A.slideCool - T.MOVES.slide.cooldown) < 1e-9, 'cooldown starts at the jump');
  assert.ok(!A.p.grounded, 'airborne');
  for (let i = 0; i < 200 && !A.p.grounded; i++) T.simStep(lv, A, {mx: R.dir.x, mz: R.dir.z}, DT);
  const dA = Math.hypot(A.p.x - x0A, A.p.z - z0A);

  // the walking jump from the same spot, same timing
  const B = T.createSim(lv, {respawn: false, moves: ['slide']});
  Object.assign(B.p, {x: spot.x, y: spot.y, z: spot.z, vy: 0, grounded: true});
  T.simStep(lv, B, {mx: R.dir.x, mz: R.dir.z, jump: true}, DT);
  let airSteps = 0;   // the steps after the jump step until landing: the only steps the carry can act on before the test stops
  for (let i = 0; i < 200 && !B.p.grounded; i++){ T.simStep(lv, B, {mx: R.dir.x, mz: R.dir.z}, DT); airSteps++; }
  const dB = Math.hypot(B.p.x - spot.x, B.p.z - spot.z);

  assert.ok(dB > 2.5, `a walking jump covers real distance: ${dB}`);
  const bound = T.MOMENTUM.slideJumpCarry * (T.MOVES.slide.speedMult - 1) * T.PHYS.SPEED * airSteps * DT;   // the carry's extra speed over the measured air time
  assert.ok(dA > dB, `the carry adds ground: slide-jump ${dA} vs walking jump ${dB}`);
  assert.ok(dA <= dB + bound + 0.01, `slide-jump ${dA} gains at most the carry over walking jump ${dB} (bound ${bound.toFixed(3)}, ${airSteps} air steps)`);
});

test('depth 13 review: Shift keydown ignores auto-repeat (e.repeat guard in source)', () => {
  assert.match(HTML, /addEventListener\('keydown', e => \{ if\(e\.repeat && e\.code==='ShiftLeft'\) return;/);
  // the Shift branch itself is unchanged: the guard sits in front of it
  assert.match(HTML, /if\(e\.code==='ShiftLeft'\)\{ input\.slide=true; \}/);
});

test('depth 13 review: the slide button is re-checked on restart and after a win (source)', () => {
  assert.match(HTML, /function syncSlideButton\(\)\{ document\.getElementById\('slide'\)\.hidden = !startMoves\(\)\.includes\('slide'\); \}/);
  assert.match(fnBody('restart'), /syncSlideButton\(\);/, 'restart re-checks');
  assert.match(fnBody('onWin'), /syncSlideButton\(\);/, 'a win re-checks');
  assert.match(fnBody('onWin'), /saveWinGems\(\);[\s\S]*syncSlideButton\(\);/, 'the check runs after the win is saved');
});
