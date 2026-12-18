// depth 32: slide input and look (J's UAT 2026-12-18 "slide doesn't work").
// Cause: #71 never touched the slide path. The press reached the sim (slideT, p.h) but nothing on the page drew it, so it looked dead.
// Node only: the sim chain button -> input.slide -> SIM.slideReq -> packInput -> simStep is run here, the page wiring is checked on the
// source, and the pure SLIDE LOOK block is loaded without a browser. The real-touch path was not run in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== SLIDE LOOK BEGIN ===='), b = HTML.indexOf('// ==== SLIDE LOOK END ====');
const DT = 0.05;

test('the slide button press, as the frame loop forwards it, starts a slide in the sim (slideT > 0, body 0.9)', () => {
  const sim = T.createSim(T.HANDMADE, { moves: ['slide'] });
  const input = { slide: false };
  input.slide = true;                                   // the #slide pointerdown handler
  const slide = input.slide; input.slide = false;       // the frame loop reads and clears it
  if (slide) sim.slideReq = true;                       // ... and hands it to the sim
  const pk = T.packInput({ mx: 0, mz: 0, jump: false, slide: sim.slideReq, whip: false });
  T.simStep(T.HANDMADE, sim, T.unpackInput(pk), DT);
  assert.ok(sim.slideT > 0.5, 'slide running');
  assert.equal(sim.p.h, T.MOVES.slide.height);
  assert.equal(sim.slideReq, false, 'the request is consumed');
});

test('page wiring: the button handler, Shift and the frame loop forward a slide press', () => {
  assert.match(HTML, /document\.getElementById\('slide'\)\.addEventListener\('pointerdown', e => \{ input\.slide = true; e\.preventDefault\(\); \}\);/);
  assert.match(HTML, /const slide = input\.slide; input\.slide = false;/);
  assert.match(HTML, /if \(slide && !photo\.on\) SIM\.slideReq = true;/);
  assert.match(HTML, /slide: SIM\.slideReq/);
});

test('the slide is drawn: updateHero applies the slide look, and the camera pointer handlers never sit on the button', () => {
  assert.ok(a > 0 && b > a, 'SLIDE LOOK markers');
  const uh = HTML.slice(HTML.indexOf('function updateHero('));
  assert.ok(uh.slice(0, uh.indexOf('\n}\n')).includes('applySlideLook(dt)'), 'updateHero calls applySlideLook');
  assert.match(HTML, /function applySlideLook\(dt\)[\s\S]*SIM\.slideT[\s\S]*SIM\.slideCool/);
  assert.match(HTML, /const camEl = renderer\.domElement;/, 'camera gestures listen on the canvas only');
});

const L = new Function('const SLIDE_LOOK_X = 0;\n' + (a > 0 && b > a ? HTML.slice(a, b) : '') + '\nreturn {SLIDE_LOOK, slideAmount, slidePose, slideButtonState};')();

test('slide pose: eases toward the lean and sink while sliding, and back to standing after', () => {
  const C = L.SLIDE_LOOK;
  let v = 0;
  v = L.slideAmount(true, v, 0.016); assert.ok(v > 0 && v < 1);
  for (let i = 0; i < 60; i++) v = L.slideAmount(true, v, 0.016);
  assert.equal(v, 1);
  const pose = L.slidePose(1);
  assert.equal(pose.leanX, -C.lean); assert.equal(pose.dropY, -C.sink);
  assert.ok(pose.leanX < 0 && pose.dropY < 0, 'leans back and sinks');
  for (let i = 0; i < 60; i++) v = L.slideAmount(false, v, 0.016);
  assert.equal(v, 0);
  assert.deepEqual(L.slidePose(0), { leanX: -0, dropY: -0 });
  assert.equal(L.slideAmount(true, 0, 0), 0, 'no time, no change');
});

test('slide button: pressed while sliding, dimmed during the cooldown, plain otherwise', () => {
  const C = L.SLIDE_LOOK;
  const on = L.slideButtonState(0.4, 0.4), cool = L.slideButtonState(0, 0.2), idle = L.slideButtonState(0, 0);
  assert.equal(on.active, true); assert.equal(on.bg, C.activeBg); assert.equal(on.scale, C.activeScale); assert.equal(on.opacity, 1);
  assert.equal(cool.cooling, true); assert.equal(cool.opacity, C.coolOpacity); assert.equal(cool.bg, C.idleBg);
  assert.equal(idle.active, false); assert.equal(idle.cooling, false); assert.equal(idle.opacity, 1); assert.equal(idle.scale, 1);
});
