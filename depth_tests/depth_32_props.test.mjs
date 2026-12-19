// depth 32: props after J's UAT (2026-12-18): the blue metal oil drum (barrel_03) is dropped. The wooden barrels and both crates stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const HTML = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
const BUILD = readFileSync(join(ROOT, 'scripts/build_live.mjs'), 'utf8');
const CREDITS = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8');
const KEPT = ['wooden_barrels_01', 'wooden_crate_01', 'wooden_crate_02'];

const a = HTML.indexOf('// ==== PROPS PURE BEGIN ====');
const b = HTML.indexOf('// ==== PROPS PURE END ====');
assert.ok(a > 0 && b > a, 'props pure block markers');
const P = new Function('const document = undefined, window = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {PROPS_CFG};')();

test('barrel_03 is gone from the page and the build script', () => {
  assert.ok(!HTML.includes('barrel_03'), 'src/index.html has no barrel_03 reference');
  assert.ok(!BUILD.includes('barrel_03'), 'scripts/build_live.mjs has no barrel_03 reference');
});

test('barrel_03 folder is deleted from src/props', () => {
  assert.ok(!existsSync(join(ROOT, 'src/props/barrel_03')), 'src/props/barrel_03 is gone');
  assert.deepEqual(readdirSync(join(ROOT, 'src/props')).sort(), [...KEPT].sort());
});

test('the three remaining props are configured, have a loader and their glTF JSON exists', () => {
  assert.deepEqual(Object.keys(P.PROPS_CFG.kinds).sort(), [...KEPT].sort());
  for (const k of KEPT) {
    const K = P.PROPS_CFG.kinds[k];
    assert.ok(K.weight > 0, k + ' has a positive placement weight');
    assert.match(HTML, new RegExp(`${k}:\\s+\\(L, ok, bad\\) => L\\.load\\('props/${k}/${k}\\.json'`), k + ' has a loader in PROP_LOADERS');
    assert.ok(existsSync(join(ROOT, 'src/props', k, k + '.json')), k + ' glTF JSON exists');
  }
});

test('placement weights normalise over the three props', () => {
  const total = Object.values(P.PROPS_CFG.kinds).reduce((s, K) => s + K.weight, 0);
  const shares = Object.values(P.PROPS_CFG.kinds).map(K => K.weight / total);
  assert.ok(Math.abs(shares.reduce((s, x) => s + x, 0) - 1) < 1e-9, 'shares sum to 1');
});

test('build script PROP_NAMES lists exactly the shipped props', () => {
  const m = BUILD.match(/const PROP_NAMES = \[([^\]]*)\]/);
  assert.ok(m, 'PROP_NAMES found');
  const names = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  assert.deepEqual(names.sort(), [...KEPT].sort());
});

test('CREDITS lists exactly the shipped props and no barrel_03', () => {
  assert.ok(!CREDITS.includes('barrel_03'), 'CREDITS has no barrel_03');
  assert.ok(!CREDITS.includes('All four'), 'CREDITS wording matches three props');
  assert.ok(CREDITS.includes('All three'), 'CREDITS says All three');
  const listed = new Set([...CREDITS.matchAll(/src\/props\/([a-z0-9_]+)\//g)].map(x => x[1]));
  assert.deepEqual([...listed].sort(), [...KEPT].sort());
});
