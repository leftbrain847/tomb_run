// depth item 26: lighting bands by level. Level 1 must stay as it was (ambient 1, default fog, no torch).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();

test('depth 26: level 1 band is the original look', () => {
  const b = T.LIGHTING.at(1);
  assert.equal(b.ambient, 1);
  assert.equal(b.fogFar, 40);
  assert.equal(b.torchR, 0);
});

test('depth 26: band boundaries pick the right band', () => {
  const expect = { 5: 1, 6: 6, 11: 6, 12: 12, 19: 12, 20: 20 };
  for (const [N, from] of Object.entries(expect)) {
    assert.equal(T.LIGHTING.at(Number(N)).from, from, `level ${N}`);
  }
});

test('depth 26: ambient never increases as the level number grows', () => {
  let prev = Infinity;
  for (let N = 1; N <= 40; N++) {
    const a = T.LIGHTING.at(N).ambient;
    assert.ok(a <= prev, `ambient rose at level ${N}`);
    prev = a;
  }
});

test('depth 26: fog distance never grows, so fog only thickens with depth', () => {
  let prev = Infinity;
  for (let N = 1; N <= 40; N++) {
    const f = T.LIGHTING.at(N).fogFar;
    assert.ok(f <= prev, `fogFar grew at level ${N}`);
    prev = f;
  }
});

test('depth 26: torch values follow the band (off on level 1, on deeper)', () => {
  const off = T.LIGHTING.torchFor(T.LIGHTING.at(1), 0.5);
  assert.equal(off.intensity, 0);
  const on = T.LIGHTING.torchFor(T.LIGHTING.at(20), 0.5);
  assert.equal(on.distance, 6);
  assert.ok(on.intensity > 0.5, 'torch should be lit deep down');
});

test('depth 26: generated levels carry their band', () => {
  for (const N of [2, 6, 12, 20, 33]) {
    for (const seed of [1, 7]) {
      const lv = T.generateLevel(N, seed);
      assert.deepEqual(lv.lighting, T.LIGHTING.at(N), `level ${N} seed ${seed}`);
    }
  }
});

// the render must use the band: these read the wiring in src/index.html, so deleting a line fails a test
import { readFileSync } from 'node:fs';
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('depth 26: render sets fog from the band (not a fixed value)', () => {
  assert.match(HTML, /scene\.fog = new THREE\.Fog\(0x120e0b, 18, LB\.fogFar\);/);
});

test('depth 26: render drives the hero torch from torchFor each frame', () => {
  assert.match(HTML, /const tch = LIGHTING\.torchFor\(LB, t\);/);
  assert.match(HTML, /heroTorch\.distance = tch\.distance;/);
  assert.match(HTML, /heroTorch\.intensity = tch\.intensity;/);
});

test('depth 26: render keeps its frame loop scheduled', () => {
  assert.match(HTML, /^requestAnimationFrame\(frame\);$/m);
});
