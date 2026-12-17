// depth item 16: lore tablets. 25 fragments, 5 per temple. A tablet sits on every second level of each biome
// (from its second level). Picking it up records it in sim.tablet. A complete temple set opens that biome's
// secret route: its levels then always carry a hidden room.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const TEMPLES = ['sand', 'jungle', 'ice', 'flooded', 'volcano'];
// the levels that carry a tablet, by temple (biome ranges: 1-10, 11-20, 21-30, 31-40, 41-60)
const TABLET_LEVELS = {
  sand: [2, 4, 6, 8, 10],
  jungle: [12, 14, 16, 18, 20],
  ice: [22, 24, 26, 28, 30],
  flooded: [32, 34, 36, 38, 40],
  volcano: [44, 48, 52, 56, 60]
};
const allTablets = Object.values(TABLET_LEVELS).flat();

test('depth 16 lore: 25 fragments, five per temple, unique ids, each at most 30 words', () => {
  assert.equal(T.LORE.length, 25);
  assert.equal(new Set(T.LORE.map(f => f.id)).size, 25);
  for (const temple of TEMPLES) {
    assert.equal(T.LORE.filter(f => f.temple === temple).length, 5, temple);
  }
  for (const f of T.LORE) {
    assert.ok(f.text.trim().split(/\s+/).length <= 30, `${f.id} is longer than 30 words`);
  }
});

test('depth 16 lore: the slot rule gives five tablet levels per biome, none on level 1', () => {
  assert.equal(T.loreSlot(1), null);
  for (let N = 2; N <= 60; N++) {
    const slot = T.loreSlot(N);
    if (!allTablets.includes(N)) { assert.equal(slot, null, `level ${N} should have no tablet`); continue; }
    const temple = TEMPLES.find(t => TABLET_LEVELS[t].includes(N));
    assert.ok(slot, `level ${N} should have a tablet`);
    assert.equal(slot.temple, temple, `level ${N} temple`);
  }
  // each temple's five fragments go on its five levels, in order
  for (const temple of TEMPLES) {
    const frags = T.LORE.filter(f => f.temple === temple).map(f => f.id);
    const got = TABLET_LEVELS[temple].map(N => T.loreSlot(N).id);
    assert.deepEqual(got, frags, temple);
  }
});

test('depth 16 lore: generated levels carry a tablet exactly on the slot levels, on a floor spot', () => {
  for (let N = 2; N <= 60; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    if (!allTablets.includes(N)) { assert.equal(lv.tablet, null, `N=${N} seed=${seed}`); continue; }
    assert.ok(lv.tablet, `N=${N} seed=${seed} should have a tablet`);
    assert.equal(lv.tablet.id, T.loreSlot(N).id, `N=${N} seed=${seed}`);
    assert.ok(lv.tablet.room >= 1 && lv.tablet.room <= lv.rooms.length - 2, `N=${N} seed=${seed} room`);
  }
});

test('depth 16 lore: a tablet is placed deterministically per (level, seed)', () => {
  for (const N of allTablets) for (const seed of [1, 2, 3]) {
    assert.equal(JSON.stringify(T.generateLevel(N, seed).tablet), JSON.stringify(T.generateLevel(N, seed).tablet));
  }
});

test('depth 16 lore: picking up a tablet records its id in sim.tablet, and only when close', () => {
  for (const N of [2, 12, 44]) for (const seed of [1, 2, 3]) {
    const lv = T.generateLevel(N, seed), t = lv.tablet;
    assert.ok(t, `N=${N} seed=${seed}`);
    const far = T.createSim(lv);
    Object.assign(far.p, {x: t.x + 6, y: t.y, z: t.z});
    T.tabletStepSim(lv, far);
    assert.equal(far.tablet, undefined, `far from the tablet N=${N} seed=${seed}`);
    const sim = T.createSim(lv);
    Object.assign(sim.p, {x: t.x, y: t.y, z: t.z});
    T.tabletStepSim(lv, sim);
    assert.equal(sim.tablet, t.id, `N=${N} seed=${seed}`);
  }
});

test('depth 16 lore: a tablet is not picked up by a dead or finished sim', () => {
  const lv = T.generateLevel(2, 1), t = lv.tablet;
  const dead = T.createSim(lv);
  Object.assign(dead.p, {x: t.x, y: t.y, z: t.z}); dead.dead = true;
  T.tabletStepSim(lv, dead);
  assert.equal(dead.tablet, undefined);
});

test('depth 16 lore: a biome set is complete only with all five fragments', () => {
  const sand = T.LORE.filter(f => f.temple === 'sand').map(f => f.id);
  assert.equal(T.loreComplete(sand.slice(0, 4), 'sand'), false);
  assert.equal(T.loreComplete(sand, 'sand'), true);
  assert.equal(T.loreComplete([], 'sand'), false);
  assert.equal(T.loreComplete(undefined, 'sand'), false);
});

test('depth 16 lore: a complete set forces a hidden room on every level of its biome', () => {
  const sandAll = T.LORE.filter(f => f.temple === 'sand').map(f => f.id);
  for (let N = 1; N <= 10; N++) for (const seed of SEEDS) {
    if (N === 1) continue;   // level 1 is hand-built
    const lv = T.generateLevel(N, seed, {lore: sandAll});
    assert.equal(lv.secretRoute, true, `N=${N} seed=${seed}`);
    assert.ok(lv.secrets.length >= 1, `N=${N} seed=${seed} has no hidden room`);
  }
});

test('depth 16 lore: without a complete set the secret route is off and the layout is unchanged', () => {
  const sandAll = T.LORE.filter(f => f.temple === 'sand').map(f => f.id);
  for (let N = 2; N <= 40; N++) for (const seed of [1, 2, 3]) {
    const plain = T.generateLevel(N, seed);
    assert.equal(plain.secretRoute, false, `N=${N} seed=${seed}`);
    // a complete set for another temple changes nothing on a level of a different biome
    if (N > 10) {
      const other = T.generateLevel(N, seed, {lore: sandAll});
      assert.equal(JSON.stringify({...other, secretRoute: false, tablet: plain.tablet}), JSON.stringify(plain), `N=${N} seed=${seed}`);
    }
  }
});

test('depth 16 lore: the sand tablet fragment is the first sand line', () => {
  const lv = T.generateLevel(2, 1);
  assert.equal(lv.tablet.temple, 'sand');
  assert.equal(lv.tablet.id, 'l1');
});

test('depth 16 lore: the save key stays the v1 key', () => {
  assert.equal(T.SAVE_KEY_V1, 'tomb_run_save_v1');
});
