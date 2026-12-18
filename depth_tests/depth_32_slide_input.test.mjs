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

// the real handler line and the real frame-loop lines are cut out of the page source and run against stubs
const line = re => { const m = HTML.match(re); assert.ok(m, 'source line found: ' + re); return m[0]; };

test('the real #slide handler and frame-loop lines start a slide in the sim (slideT > 0, body 0.9)', () => {
  const handler = line(/document\.getElementById\('slide'\)\.addEventListener\('pointerdown'.*$/m);
  let fn = null;
  new Function('document', 'input', handler)({ getElementById: id => { assert.equal(id, 'slide'); return { addEventListener: (ev, f) => { assert.equal(ev, 'pointerdown'); fn = f; } }; } }, input = { slide: false });
  let prevented = false;
  fn({ preventDefault() { prevented = true; } });
  assert.equal(input.slide, true); assert.ok(prevented);
  const sim = T.createSim(T.HANDMADE, { moves: ['slide'] });
  const loop = line(/const slide = input\.slide; input\.slide = false;/) + '\n' + line(/if \(slide && !photo\.on\) SIM\.slideReq = true;.*$/m);
  new Function('input', 'photo', 'SIM', loop)(input, { on: false }, sim);
  assert.equal(input.slide, false, 'the loop clears the press');
  assert.equal(sim.slideReq, true, 'and hands it to the sim');
  const pk = T.packInput({ mx: 0, mz: 0, jump: false, slide: sim.slideReq, whip: false });
  assert.ok(/slide: SIM\.slideReq/.test(HTML), 'the loop packs SIM.slideReq');
  T.simStep(T.HANDMADE, sim, T.unpackInput(pk), DT);
  assert.ok(sim.slideT > 0.5, 'slide running');
  assert.equal(sim.p.h, T.MOVES.slide.height);
});
let input;

test('Shift also forwards a slide press (source)', () => {
  assert.match(HTML, /if\(e\.code==='ShiftLeft'\)\{ input\.slide=true; \}/);
});

const body = name => { const k = HTML.indexOf('function ' + name + '('); assert.ok(k > 0, name); return HTML.slice(k, HTML.indexOf('\n}\n', k)); };

test('the slide is drawn: updateHero applies the look, win/respawn/restart reset it, camera gestures stay on the canvas', () => {
  assert.ok(a > 0 && b > a, 'SLIDE LOOK markers');
  assert.ok(body('updateHero').includes('applySlideLook(dt, false)'), 'updateHero calls applySlideLook');
  const al = body('applySlideLook');
  assert.ok(al.includes('SIM.slideT') && al.includes('SIM.slideCool'), 'reads the sim');
  assert.ok(!/\.style\./.test(al), 'no inline styles: the button uses classes');
  assert.ok(/classList/.test(al) && /slideBtnKey/.test(al), 'class toggles, set only on change');
  assert.match(HTML, /SIM\.event = null; applySlideLook\(0, true\); recordDeath/, 'a death resets the pose before respawn');
  assert.ok(body('restart').includes('applySlideLook(0, true)'), 'restart resets the pose');
  assert.match(HTML, /won = true; applySlideLook\(0, true\);/, 'a win resets the pose');
  assert.match(HTML, /#slide\.sliding\{/); assert.match(HTML, /#slide\.cooling\{/);
  assert.match(HTML, /const camEl = renderer\.domElement;/);
});

const L = new Function( (a > 0 && b > a ? HTML.slice(a, b) : '') + '\nreturn {SLIDE_LOOK, slideAmount, slidePose, slideButtonState};')();

test('slide pose: eases toward the lean and back to standing', () => {
  let v = 0;
  v = L.slideAmount(true, v, 0.016); assert.ok(v > 0 && v < 1);
  for (let i = 0; i < 60; i++) v = L.slideAmount(true, v, 0.016);
  assert.equal(v, 1);
  const pose = L.slidePose(1);
  assert.equal(pose.leanX, -L.SLIDE_LOOK.lean); assert.equal(pose.liftY, L.SLIDE_LOOK.lift);
  for (let i = 0; i < 60; i++) v = L.slideAmount(false, v, 0.016);
  assert.equal(v, 0);
  assert.equal(L.slidePose(0).liftY, 0);
  assert.equal(L.slideAmount(true, 0, 0), 0, 'no time, no change');
});

test('slide pose keeps the body on the floor and drops the head to about the sim slide height', () => {
  const C = L.SLIDE_LOOK, pose = L.slidePose(1), a = -pose.leanX;
  // a point at standing height h, d behind the pivot (feet), after leaning back by a and lifting
  const y = (h, d) => h * Math.cos(a) - d * Math.sin(a) + pose.liftY;
  for (let h = 0; h <= T.PHYS.BODY_H + 1e-9; h += 0.1) assert.ok(y(h, C.backThick) >= -0.03, `point at ${h.toFixed(1)} stays on the floor: ${y(h, C.backThick)}`);
  const head = y(T.PHYS.BODY_H, 0);
  assert.ok(head < T.PHYS.BODY_H * 0.6, `head drops well under standing height: ${head}`);
  assert.ok(Math.abs(head - T.MOVES.slide.height) < 0.1, `head near the sim slide height: ${head}`);
  assert.ok(y(0.94, 0) > 0.3, 'hips (0.94) stay clearly above the floor');
});

test('slide button state: pressed while sliding, cooling after, plain otherwise', () => {
  assert.deepEqual(L.slideButtonState(0.4, 0.4), { active: true, cooling: false });
  assert.deepEqual(L.slideButtonState(0, 0.2), { active: false, cooling: true });
  assert.deepEqual(L.slideButtonState(0, 0), { active: false, cooling: false });
});
