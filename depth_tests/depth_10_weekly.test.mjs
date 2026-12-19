// depth item 10: weekly expedition. The same date always gives the same five levels and seeds; the levels follow the
// step file's formula; every level of 52 weeks passes the route check; the score adds 30 s per death.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const weekDate = w => new Date(Date.UTC(2026, 0, 5) + w * 7 * 86400000);   // 2026-01-05 is in ISO week 2

test('depth 10 weekly: ISO week numbers for known dates', () => {
  assert.deepEqual(T.isoWeek(new Date(Date.UTC(2026, 0, 1))), {year: 2026, week: 1});
  assert.deepEqual(T.isoWeek(new Date(Date.UTC(2026, 0, 5))), {year: 2026, week: 2});
  assert.deepEqual(T.isoWeek(new Date(Date.UTC(2027, 0, 1))), {year: 2026, week: 53});
});

test('depth 10 weekly: the five levels follow base + week % mod', () => {
  const spec = T.weeklySpec(weekDate(10));
  const w = spec.week;
  assert.deepEqual(spec.levels.map(l => l.N), [10 + w % 5, 14 + w % 7, 18 + w % 9, 22 + w % 11, 26 + w % 13]);
  assert.equal(spec.lives, 5);
});

test('depth 10 weekly: the same date always gives the same spec', () => {
  for (let w = 0; w < 52; w++) {
    assert.deepEqual(T.weeklySpec(weekDate(w)), T.weeklySpec(weekDate(w)), `week ${w}`);
  }
});

test('depth 10 weekly: every level of 52 weeks passes the route check', () => {
  for (let w = 0; w < 52; w++) {
    for (const lv of T.weeklySpec(weekDate(w)).levels) {
      const level = T.generateLevel(lv.N, lv.seed);
      assert.ok(T.routeOK(level), `week ${w} level ${lv.N} seed ${lv.seed} fails the route check`);
    }
  }
});

test('depth 10 weekly: the score adds 30 s per death, and the share line carries the week key', () => {
  assert.equal(T.weeklyScore(100, 0), 100);
  assert.equal(T.weeklyScore(100, 2), 160);
  assert.equal(T.weeklyShare('2026-W02', 160), 'Weekly expedition 2026-W02: 160.0 s');
});
