// depth item 28: photo mode. Render-side only, so these check the wiring in src/index.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('photo: config holds the zoom range and the game distance', () => {
  assert.match(HTML, /const PHOTO_CFG = \{minDist: 3, maxDist: 18, gameDist: 10\.5/);
  assert.match(HTML, /const photo = \{on: false, dist: PHOTO_CFG\.gameDist, saved: null\};/);
});

test('photo: the zoom stays inside the configured range', () => {
  assert.match(HTML, /photo\.dist = clamp\(photo\.dist - z \* PHOTO_CFG\.zoomRate \* dt, PHOTO_CFG\.minDist, PHOTO_CFG\.maxDist\);/);
});

test('photo: the world is frozen while on, and the camera still turns', () => {
  assert.match(HTML, /const dt = photo\.on \? 0 : realDt;/);
  assert.match(HTML, /theta -= cxIn \* 1\.2 \* realDt;/);
  assert.match(HTML, /if \(photo\.on\) photoZoom\(realDt\);/);
  assert.match(HTML, /if \(!photo\.on\)\{/);
  assert.match(HTML, /simStep\(level, SIM, unpackInput\(pk\), GHOST_CFG\.step\);/);
});

test('photo: the frame loop still calls simStep before scheduling the next frame', () => {
  const a = HTML.indexOf('function frame(');
  const b = HTML.indexOf('requestAnimationFrame(frame)', a);
  assert.ok(a > 0 && b > a);
  assert.ok(HTML.slice(a, b).includes('simStep('));
});

test('photo: the camera distance follows photo mode and exit restores the view', () => {
  assert.match(HTML, /const R = photo\.on \? photo\.dist : PHOTO_CFG\.gameDist/);
  assert.match(HTML, /if \(on\) \{ photo\.saved = \{theta, pitch\}; photo\.dist = PHOTO_CFG\.gameDist; \}/);
  assert.match(HTML, /else if \(photo\.saved\) \{ theta = photo\.saved\.theta; pitch = photo\.saved\.pitch; photo\.saved = null; \}/);
});

test('photo: the shutter renders then reads the canvas, and the HUD hides while on', () => {
  assert.match(HTML, /renderer\.render\(scene, cam\);[^\n]*\n\s*const url = renderer\.domElement\.toDataURL\('image\/png'\);/);
  assert.match(HTML, /body\.photo > \*:not\(canvas\):not\(#photobar\):not\(#camstick\):not\(#movestick\)\{visibility:hidden !important\}/);
});

test('photo: boomerang throws are blocked while photo mode is on', () => {
  assert.match(HTML, /if \(!photo\.on\) throwBoomerang\(e\.clientX, e\.clientY\);/);
});
