// J's UAT (2026-12-17): the hat was too big on the walter model. The hat meshes are sized for the box explorer's head, so
// on the model the hat is scaled down to his head; the fit lives in one config object.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('depth 5 hat fit: one config holds the hat scale and height for the model, the no-bone fallback and the box rig', () => {
  const m = /const HAT_FIT = \{model: \{scale: ([\d.]+), y: ([\d.]+)\}, noBone: \{scale: ([\d.]+), y: ([\d.]+)\}, box: \{scale: ([\d.]+), y: ([\d.]+)\}\};/.exec(HTML);
  assert.ok(m, 'HAT_FIT is declared');
  const [, ms, , ns, , bs] = m.map(Number);
  assert.ok(ms > 0.3 && ms < 0.8, `the model's hat is scaled down to his head (${ms})`);
  assert.ok(ns > 0.3 && ns < 0.8, `the no-bone fallback uses the model's size too (${ns})`);
  assert.equal(bs, 1, 'the box explorer keeps the hat at its built size');
});

test('depth 5 hat fit: the model and box rig read HAT_FIT, with no hat position or scale hard-coded', () => {
  assert.match(HTML, /const fit = headBone \? HAT_FIT\.model : HAT_FIT\.noBone;/);
  assert.match(HTML, /hatGroup\.position\.set\(0, fit\.y, 0\); hatGroup\.scale\.setScalar\(fit\.scale\);/);
  assert.match(HTML, /hatGroup\.position\.set\(0, HAT_FIT\.box\.y, 0\); hatGroup\.scale\.setScalar\(HAT_FIT\.box\.scale\);/);
  assert.doesNotMatch(HTML, /hatGroup\.position\.set\(0, [\d.]+, 0\)/, 'no hard-coded hat height');
});
