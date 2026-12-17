// depth item 26: lighting bands by level. Level 1 must stay as it was (ambient 1, no fog, no torch).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();

test('depth 26: level 1 band is the original look', () => {
  const b = T.LIGHTING.at(1);
  assert.equal(b.ambient, 1);
  assert.equal(b.fog, 0);
  assert.equal(b.torchR, 0);
});

test('depth 26: ambient never increases as the level number grows', () => {
  let prev = Infinity;
  for (let N = 1; N <= 40; N++) {
    const a = T.LIGHTING.at(N).ambient;
    assert.ok(a <= prev, `ambient rose at level ${N}`);
    prev = a;
  }
});

test('depth 26: generated levels carry their band', () => {
  for (const N of [2, 6, 12, 20, 33]) {
    for (const seed of [1, 7]) {
      const lv = T.generateLevel(N, seed);
      assert.deepEqual(lv.lighting, T.LIGHTING.at(N), `level ${N} seed ${seed}`);
    }
  }
});
