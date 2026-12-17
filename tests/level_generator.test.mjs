// Regression test for the level generator in live/tomb_run.html: every generated level must
// have an opening into each room and a route from the start to the ruby the player can walk.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../live/tomb_run.html', import.meta.url), 'utf8');
const a = html.indexOf('const HANDMADE = {'), b = html.indexOf('const level = LEVEL_NO');
assert.ok(a > 0 && b > a, 'generator block found');
const body = html.slice(a, b).replace(/const LEVEL_NO = [^\n]*/, 'const LEVEL_NO = 1;');
const G = new Function(body + '\nreturn {generateLevel, routeOK, HANDMADE};')();

const opens = (p, q) => {
  const g = 0.35;
  const ix = Math.min(p.x1 + g, q.x1) - Math.max(p.x0 - g, q.x0);
  const iz = Math.min(p.z1 + g, q.z1) - Math.max(p.z0 - g, q.z0);
  return ix > 0 && iz > 0 && Math.max(ix, iz) >= 1.5 && Math.min(ix, iz) <= 1.0;
};

test('every generated level opens every room and reaches the ruby', () => {
  for (let N = 2; N <= 30; N++) {
    for (let t = 0; t < 10; t++) {
      const lv = G.generateLevel(N);
      assert.notEqual(lv, G.HANDMADE, `level ${N} fell back to the hand-built level`);
      const B = lv.bounds;
      for (let i = 1; i < B.length; i++) {
        assert.ok(B.some((r, j) => j !== i && opens(B[i], r)), `level ${N} room ${i} has no opening`);
      }
      // the route check must pass: the ruby is reachable over slabs and room air
      assert.ok(G.routeOK(lv), `level ${N} has no walkable route to the ruby`);
      const rp = lv.ruby;
      assert.ok(lv.slabs.some(s => rp.x >= s.x0 && rp.x <= s.x1 && rp.z >= s.z0 && rp.z <= s.z1), `level ${N} ruby off the floor`);
    }
  }
});
