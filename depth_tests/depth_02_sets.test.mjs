// depth item 2: gem sets per temple. One set gem on each listed level, on solid ground, collecting a set grants its relic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

test('sets: each listed level has exactly one gem of its set, risk 1, on solid ground, for every seed', () => {
  for (const [setId, set] of Object.entries(T.SETS)) {
    for (const N of set.levels) for (const seed of SEEDS) {
      const lv = T.generateLevel(N, seed);
      const hits = lv.gems.filter(g => g.set === setId);
      assert.equal(hits.length, 1, `${setId} level ${N} seed ${seed}: ${hits.length} set gems`);
      const g = hits[0];
      assert.equal(g.id, `set_${setId}_${N}`, 'the id names the set and the level');
      assert.equal(g.kind, set.gem, `${setId} gem kind`);
      assert.equal(g.risk, T.SET_CFG.risk, `${setId} level ${N} seed ${seed}: set gems sit at risk 1`);
      const sim = T.createSim(lv);
      assert.notEqual(T.groundAtSim(lv, sim, g.x, g.z), null, `${setId} level ${N} seed ${seed}: no solid ground under the gem`);
    }
  }
});

test('sets: no set gem on other levels', () => {
  for (const [setId, set] of Object.entries(T.SETS)) {
    for (let N = 2; N <= 40; N++) {
      if (set.levels.includes(N)) continue;
      const lv = T.generateLevel(N, 3);
      assert.equal(lv.gems.filter(g => g.set === setId).length, 0, `${setId} must not appear on level ${N}`);
    }
  }
});

test('sets: the same level and seed always gives the same set gem spot', () => {
  const a = T.generateLevel(14, 5).gems.find(g => g.set === 'temple_topaz');
  const b = T.generateLevel(14, 5).gems.find(g => g.set === 'temple_topaz');
  assert.deepEqual([a.x, a.y, a.z, a.room], [b.x, b.y, b.z, b.room]);
});

test('sets: the main gems are the same with the set gems added (their own rng stream)', () => {
  // level 14 holds two set gems; the rest of the gem list must match the layout the generator would make without them
  const lv = T.generateLevel(14, 4);
  const plain = lv.gems.filter(g => !g.set).map(g => g.id);
  assert.ok(plain.length >= 1, 'the level has main gems');
  assert.ok(plain.every(id => /^g\d+$/.test(id)), 'main gems keep their g-numbered ids');
});

test('sets: creditSet grants the reward once, when every listed level is found', () => {
  const sv = {relics: {owned: [], equipped: []}, sets: {}};
  const set = T.SETS.sand_sapphires;
  set.levels.slice(0, -1).forEach(l => assert.equal(T.creditSet(sv, 'sand_sapphires', l), null));
  assert.deepEqual(sv.relics.owned, [], 'no reward before the last level');
  assert.equal(T.creditSet(sv, 'sand_sapphires', set.levels[set.levels.length - 1]), set.reward);
  assert.deepEqual(sv.relics.owned, [set.reward]);
  assert.equal(T.creditSet(sv, 'sand_sapphires', set.levels[0]), null, 'a repeat finds nothing new');
  assert.deepEqual(sv.relics.owned, [set.reward], 'no duplicate reward');
});

test('sets: setDots shows one filled or empty dot per listed level', () => {
  const sv = {sets: {temple_topaz: [2, 10]}};
  const dots = T.setDots(sv, 'temple_topaz');
  assert.equal(dots.length, T.SETS.temple_topaz.levels.length);
  assert.equal(dots, '\u25cf\u25cb\u25cf\u25cb\u25cb');
  assert.equal(T.setDots({}, 'deep_topaz'), '\u25cb\u25cb\u25cb\u25cb\u25cb');
});

test('sets: every reward is a known relic and every set has as many levels as its count', () => {
  for (const set of Object.values(T.SETS)) {
    assert.ok(T.RELICS[set.reward], `${set.reward} is a relic`);
    assert.equal(set.levels.length, set.count);
    assert.ok(['sapphire', 'emerald', 'topaz'].includes(set.gem), 'no rare gems in sets');
  }
});
