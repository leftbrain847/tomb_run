// depth item 5: cosmetics. The buy/wear logic runs in Node; the render side is checked for load order and for never touching sim mods.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('cosmetics: the free defaults are owned from the start', () => {
  const s = {wallet: 0};
  assert.equal(T.cosmeticOwned(s, 'hat', 'fedora'), true);
  assert.equal(T.cosmeticOwned(s, 'outfit', 'explorer'), true);
  assert.equal(T.cosmeticOwned(s, 'trail', 'none'), true);
  assert.equal(T.cosmeticOwned(s, 'hat', 'crown'), false);
  assert.equal(T.wornCosmetic(s, 'hat'), 'fedora');
});

test('cosmetics: buying takes the price from the wallet and records the item', () => {
  const s = {wallet: 100};
  const r = T.buyCosmetic(s, 'hat', 'pith');
  assert.deepEqual(r, {ok: true, cost: 40});
  assert.equal(s.wallet, 60);
  assert.equal(T.cosmeticOwned(s, 'hat', 'pith'), true);
  assert.deepEqual(s.cosmetics.owned, ['hat.pith']);
});

test('cosmetics: a purchase the wallet cannot cover changes nothing', () => {
  const s = {wallet: 39};
  assert.deepEqual(T.buyCosmetic(s, 'hat', 'pith'), {ok: false, why: 'wallet'});
  assert.equal(s.wallet, 39);
  assert.equal(T.cosmeticOwned(s, 'hat', 'pith'), false);
});

test('cosmetics: an owned item cannot be bought twice, and unknown ids are refused', () => {
  const s = {wallet: 1000};
  T.buyCosmetic(s, 'trail', 'dust');
  assert.deepEqual(T.buyCosmetic(s, 'trail', 'dust'), {ok: false, why: 'owned'});
  assert.equal(s.wallet, 970);
  assert.deepEqual(T.buyCosmetic(s, 'hat', 'nope'), {ok: false, why: 'unknown'});
});

test('cosmetics: only owned items can be worn, and the worn choice is kept', () => {
  const s = {wallet: 500};
  assert.equal(T.wearCosmetic(s, 'hat', 'crown'), false);
  assert.equal(T.wornCosmetic(s, 'hat'), 'fedora');
  T.buyCosmetic(s, 'hat', 'crown');
  assert.equal(T.wearCosmetic(s, 'hat', 'crown'), true);
  assert.equal(T.wornCosmetic(s, 'hat'), 'crown');
  assert.equal(T.wornCosmetic(s, 'outfit'), 'explorer');
});

test('cosmetics: every item has a non-negative cost and the defaults are free', () => {
  for (const slot of Object.keys(T.COSMETICS)) {
    for (const [id, it] of Object.entries(T.COSMETICS[slot])) {
      assert.ok(Number.isFinite(it.cost) && it.cost >= 0, `${slot}.${id} cost`);
    }
  }
  for (const [slot, id] of Object.entries(T.COSMETIC_DEFAULTS)) assert.equal(T.COSMETICS[slot][id].cost, 0);
});

test('cosmetics: buying and wearing leave the save shape alone apart from wallet and cosmetics', () => {
  const s = {wallet: 500, levels: {1: {}}, relics: {owned: [], equipped: []}};
  const before = Object.keys(s).sort();
  T.buyCosmetic(s, 'outfit', 'desert');
  T.wearCosmetic(s, 'outfit', 'desert');
  assert.deepEqual(Object.keys(s).sort(), [...before, 'cosmetics'].sort());
  assert.deepEqual(s.relics, {owned: [], equipped: []});
});

test('cosmetics: the render side never reads or writes sim mods', () => {
  const a = HTML.indexOf('// ---- cosmetics (depth item 5), render side');
  const b = HTML.indexOf('function openWardrobe()');
  assert.ok(a > 0 && b > a, 'render block not found');
  const block = HTML.slice(a, b);
  assert.doesNotMatch(block, /\.mods\b/);
});

test('cosmetics: the saved wardrobe is read at page load, after SAVE_KEY is declared', () => {
  const key = HTML.indexOf('const SAVE_KEY =');
  const boot = HTML.indexOf('refreshCosmetics();   // after SAVE_KEY');
  assert.ok(key > 0 && boot > key, 'boot call must come after SAVE_KEY');
});
