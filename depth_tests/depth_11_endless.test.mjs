// depth item 11: endless descent. Levels chain from one seed; lives start at 3 and gain one every 5 levels; the same
// seed always gives the same 30 levels, and each one passes the route check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();

test('depth 11 endless: lives start at 3 and gain one every 5 levels', () => {
  assert.equal(T.ENDLESS.startN, 2);
  assert.equal(T.endlessLivesAt(2), 3);
  assert.equal(T.endlessLivesAt(6), 3);
  assert.equal(T.endlessLivesAt(7), 4);
  assert.equal(T.endlessLivesAt(12), 5);
});

test('depth 11 endless: the next depth is N+1 and its seed is a uint32 from the current stream', () => {
  for (const seed of [1, 2, 99, 4000000000]) {
    const a = T.endlessNext(5, seed), b = T.endlessNext(5, seed);
    assert.equal(a.N, 6);
    assert.deepEqual(a, b, `seed ${seed} is not deterministic`);
    assert.ok(Number.isInteger(a.seed) && a.seed >= 0 && a.seed < 2 ** 32, `seed ${seed} -> ${a.seed}`);
  }
});

test('depth 11 endless: 30 chained levels from one seed are deterministic and all pass the route check', () => {
  const chain = (start) => {
    const out = [];
    let N = T.ENDLESS.startN, seed = start;
    for (let i = 0; i < 30; i++) {
      out.push({N, seed});
      ({N, seed} = T.endlessNext(N, seed));
    }
    return out;
  };
  const first = chain(12345), second = chain(12345);
  assert.deepEqual(first, second);
  for (const step of first) {
    const lv = T.generateLevel(step.N, step.seed);
    assert.ok(T.routeOK(lv), `depth ${step.N} seed ${step.seed} fails the route check`);
  }
});
