// depth item 13, PR a: the slide move. Config, unlocks and sim are tested in Node;
// the blades and arrows hit tests are checked by scanning a built room for a body that a
// standing hero meets and a sliding hero misses; the HUD wiring is checked in source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 0.05;

test('depth 13: MOVES.slide holds the step file numbers and unlocks at 8 stars', () => {
  assert.deepEqual(T.MOVES.slide, {unlock: {stars: 8}, dur: 0.6, height: 0.9, speedMult: 1.25, cooldown: 0.4});
  assert.equal(T.MOVES.ledge.unlock.level, 10);
  assert.equal(T.MOVES.whip.unlock.level, 15);
  assert.equal(T.MOVES.walljump.unlock.level, 25);
});

test('depth 13: unlockedMoves follows stars and the cleared level', () => {
  assert.ok(!T.unlockedMoves(7, 20).includes('slide'));
  assert.ok(T.unlockedMoves(8, 0).includes('slide'));
  assert.ok(!T.unlockedMoves(0, 8).includes('ledge'));
  assert.ok(T.unlockedMoves(0, 9).includes('ledge'), 'level 10 is reached once level 9 is cleared');
  assert.deepEqual(T.unlockedMoves(0, 0), []);
});

test('depth 13: a press slides only with the move unlocked and on the ground', () => {
  const off = T.createSim(T.HANDMADE, {});
  T.simStep(T.HANDMADE, off, {mx: 0, mz: 0, slide: true}, DT);
  assert.equal(off.slideT, 0, 'no slide without the unlock');
  assert.equal(off.p.h, T.PHYS.BODY_H);

  const on = T.createSim(T.HANDMADE, {moves: ['slide']});
  T.simStep(T.HANDMADE, on, {mx: 0, mz: 0, slide: true}, DT);
  assert.ok(on.slideT > 0.5, 'slide running');
  assert.equal(on.p.h, T.MOVES.slide.height, 'body lowered while sliding');

  const air = T.createSim(T.HANDMADE, {moves: ['slide']});
  air.p.grounded = false; air.p.y += 3;
  T.simStep(T.HANDMADE, air, {mx: 0, mz: 0, slide: true}, DT);
  assert.equal(air.slideT, 0, 'no slide in the air');
});

test('depth 13: a slide moves faster than a walk over the same step', () => {
  const walk = T.createSim(T.HANDMADE, {moves: ['slide']});
  const slide = T.createSim(T.HANDMADE, {moves: ['slide']});
  const x0w = walk.p.x, x0s = slide.p.x;
  T.simStep(T.HANDMADE, walk, {mx: 1, mz: 0}, DT);
  T.simStep(T.HANDMADE, slide, {mx: 1, mz: 0, slide: true}, DT);
  const dw = walk.p.x - x0w, ds = slide.p.x - x0s;
  assert.ok(dw > 0 && ds > 0, 'both moved');
  assert.ok(Math.abs(ds / dw - T.MOVES.slide.speedMult) < 1e-6, `ratio ${ds / dw}`);
});

test('depth 13: a second press inside the slide does not restart it; the cooldown holds after it ends', () => {
  const sim = T.createSim(T.HANDMADE, {moves: ['slide']});
  T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0, slide: true}, DT);
  for (let i = 0; i < 6; i++) T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0}, DT);   // 0.3 s later
  T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0, slide: true}, DT);
  assert.ok(sim.slideT < 0.4, `press did not restart: slideT ${sim.slideT}`);
  // the slide ends after its 0.6 s and the 0.4 s cooldown starts then
  for (let i = 0; i < 5; i++) T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0}, DT);
  assert.equal(sim.slideT, 0, 'slide ended');
  assert.ok(Math.abs(sim.slideCool - T.MOVES.slide.cooldown) < 1e-9, `cooldown set ${sim.slideCool}`);
  T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0, slide: true}, DT);
  assert.equal(sim.slideT, 0, 'press inside the cooldown is ignored');
  for (let i = 0; i < 9; i++) T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0}, DT);   // 0.45 s: cooldown over
  T.simStep(T.HANDMADE, sim, {mx: 0, mz: 0, slide: true}, DT);
  assert.ok(sim.slideT > 0.5, 'cooldown over, slide starts again');
});

test('depth 13: blades and arrows miss a sliding body that a standing body meets', () => {
  // scan built rooms for a spot, height and time where a standing hero is hit and a sliding one is not
  const found = {blades: 0, arrows: 0};
  for (const kind of ['blades', 'arrows']){
    for (const N of [6, 8, 10]){
      const lv = T.buildTestLevel(kind, N, 3);
      const hz = lv.hazards.filter(h => h.kind === kind);
      for (const h of hz){
        for (let t = 0; t < 4 && !found[kind]; t += 0.1){
          for (const r of lv.bounds) for (let x = r.x0; x <= r.x1 && !found[kind]; x += 0.25) for (let z = r.z0; z <= r.z1 && !found[kind]; z += 0.25) for (let y = 0; y <= 1.6 && !found[kind]; y += 0.1){
            const stand = T.OBSTACLES[kind].hit(h, {x, y, z, h: T.PHYS.BODY_H}, t);
            const slide = T.OBSTACLES[kind].hit(h, {x, y, z, h: T.MOVES.slide.height}, t);
            if (stand && !slide) found[kind]++;
          }
        }
      }
    }
    assert.ok(found[kind] > 0, `no spot where a slide misses a standing ${kind} hit`);
  }
});

test('depth 13: the render side wires the slide button, Shift key and unlock check (source checks)', () => {
  assert.match(HTML, /<button id="slide" hidden>Slide<\/button>/);
  assert.match(HTML, /if\(e\.code==='ShiftLeft'\)\{ input\.slide=true; \}/);
  assert.match(HTML, /const slide = input\.slide; input\.slide = false;/);
  assert.match(HTML, /if \(slide && !photo\.on\) SIM\.slideReq = true;/);
  assert.match(HTML, /simStep\(level, SIM, unpackInput\(pk\), GHOST_CFG\.step\)/, 'the fixed-step simStep call (depth item 22)');
  assert.equal((HTML.match(/SIM\.moves = new Set\(startMoves\(\)\)/g) || []).length, 3, 'both sims get the unlocked moves, and the unlock toggle re-reads them (depth 32)');
  assert.match(HTML, /document\.getElementById\('slide'\)\.hidden = !SIM\.moves\.has\('slide'\)/);
});
