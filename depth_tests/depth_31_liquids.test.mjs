// depth 31: lava and water read as liquids. Render only; the pure part (LIQUID_CFG, liquidRect) is cut out of the page
// between its markers and loaded with no browser, like the generator block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, toLocal } from '../tests/helpers/tomb.mjs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== LIQUID PURE BEGIN ====');
const b = HTML.indexOf('// ==== LIQUID PURE END ====');
assert.ok(a > 0 && b > a, 'liquid pure block markers');
const L = new Function('const document = undefined, window = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {LIQUID_CFG, liquidRect};')();
const T = loadTomb();

test('liquids: config holds every tunable for both liquids', () => {
  for (const k of ['water', 'lava']) {
    const c = L.LIQUID_CFG[k];
    for (const f of ['color', 'roughness', 'metalness', 'opacity', 'emissive', 'emissiveIntensity', 'normalScale', 'scroll', 'envIntensity', 'repeat', 'lift'])
      assert.ok(f in c, `${k}.${f}`);
    assert.ok(c.roughness >= 0 && c.roughness <= 1 && c.opacity > 0 && c.opacity <= 1 && c.scroll.length === 2);
  }
  assert.ok(L.LIQUID_CFG.water.roughness <= 0.1 && L.LIQUID_CFG.water.opacity < 1, 'water is glossy and slightly transparent');
  assert.ok(L.LIQUID_CFG.lava.emissiveIntensity > 0.5, 'lava glows');
  assert.ok(L.LIQUID_CFG.tex.size <= 256 && L.LIQUID_CFG.env.w <= 256 && L.LIQUID_CFG.env.h <= 256, 'no texture over 256 px');
});

test('liquids: the drawn rect is exactly the lava hazard footprint (N 3..20, seeds 1..5)', () => {
  let seen = 0;
  for (let N = 3; N <= 20; N++) for (let seed = 1; seed <= 5; seed++) {
    for (const h of T.generateLevel(N, seed).hazards) {
      if (h.kind !== 'lava') continue;
      seen++;
      const r = L.liquidRect(h), c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      // plane axes after rotation.y = yaw: length along (cos,-sin), width along (sin,cos)
      const us = [], vs = [];
      for (const [p, q] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const x = r.cx + c*p*r.len/2 + s*q*r.wid/2, z = r.cz - s*p*r.len/2 + c*q*r.wid/2;
        const l = toLocal(h.frame, x, z); us.push(l.u); vs.push(l.v);
      }
      const eq = (x, y) => Math.abs(x - y) < 1e-9;
      assert.ok(eq(Math.min(...us), h.u0) && eq(Math.max(...us), h.u1), `u span N${N} seed${seed}`);
      assert.ok(eq(Math.min(...vs), h.v0) && eq(Math.max(...vs), h.v1), `v span N${N} seed${seed}`);
      assert.ok(Math.abs(r.y - (h.y + L.LIQUID_CFG.lava.lift)) < 1e-12);
    }
  }
  assert.ok(seen > 0, 'generated levels contain lava');
});

test('liquids: shared materials are driven by LIQUID_CFG, updated once per frame', () => {
  assert.match(HTML, /const water = mat\(LIQUID_CFG\.water,[^;]*lava = mat\(LIQUID_CFG\.lava,/);
  assert.match(HTML, /roughness: K\.roughness, metalness: K\.metalness/);
  assert.match(HTML, /envMapIntensity: K\.envIntensity, normalMap, normalScale: new THREE\.Vector2\(K\.normalScale, K\.normalScale\)/);
  assert.match(HTML, /lava\.emissiveIntensity = l\.emissiveIntensity \* \(1 \+ l\.pulseAmp\*Math\.sin\(time\*l\.pulseSpeed\)\)/);
  assert.equal(HTML.split('LIQUID.update(t);').length - 1, 1, 'one update call, in the frame loop');
  assert.ok(!/const lavaMat/.test(HTML), 'old flat lava material is gone');
  assert.match(HTML, /mat: LIQUID\.water\}/);
  assert.match(HTML, /reflective liquid adapted from leftbrain847\/world_builder web\/town\.js \(Boomtown water\)/);
});
