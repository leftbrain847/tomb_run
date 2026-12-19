// depth item 6 review fixes: the Full Collection badge and journal ignore the unfindable pearl,
// and the biome weighted pick matches the old uniform pick when every weight is 1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, genBlock } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const ORIGINAL5 = ['topaz', 'emerald', 'sapphire', 'diamond', 'ruby_shard'];
const fullCollection = T.BADGES.find(b => b.id === 'every_gem_kind');

test('review: Full Collection is earned with the five original kinds and no pearl', () => {
  const gems = Object.fromEntries(ORIGINAL5.map(k => [k, 1]));
  assert.equal(fullCollection.test({}, {gems}), true);
  assert.equal(fullCollection.test({}, {gems: {}}), false, 'an empty save earns nothing');
  for (const k of ORIGINAL5){
    const missing = {...gems}; delete missing[k];
    assert.equal(fullCollection.test({}, {gems: missing}), false, `still needs ${k}`);
  }
  assert.equal(fullCollection.test({}, {gems: {...gems, pearl: 1}}), true, 'owning pearl too is still earned');
});

test('review: only findable kinds (rarity > 0) count toward the badge, and they are the five originals', () => {
  assert.deepEqual(T.FINDABLE_GEM_KINDS, ORIGINAL5);
  assert.ok(!T.FINDABLE_GEM_KINDS.includes('pearl'));
});

test('review: the journal kind list excludes pearl when none is owned', () => {
  assert.deepEqual(T.journalGemKinds({gems: {}}), ORIGINAL5);
  assert.deepEqual(T.journalGemKinds({gems: {topaz: 2, pearl: 0}}), ORIGINAL5, 'a zero count is not owned');
  assert.match(HTML, /for \(const k of journalGemKinds\(sv\)\)/);
});

test('review: the journal lists pearl once the player owns one', () => {
  const kinds = T.journalGemKinds({gems: {pearl: 1}});
  assert.ok(kinds.includes('pearl'));
  assert.deepEqual(kinds, [...ORIGINAL5, 'pearl'], 'pearl keeps its place in GEM_KINDS order');
});

// Builds a copy of the generator block for comparison. Every BIOMES weight is blanked (so each
// kind weighs 1), and optionally the weighted pick is swapped for the old uniform pick.
const shadow = 'const document = undefined, window = undefined, location = undefined, localStorage = undefined, THREE = undefined, performance = undefined;\n';
function variant({uniform}){
  let src = genBlock();
  const weights = src.match(/weights:\{[^}]*\}/g) || [];
  assert.equal(weights.length, 5, 'five biome weight maps');
  src = src.replace(/weights:\{[^}]*\}/g, 'weights:{}');
  if (uniform){
    const a = src.indexOf('        let chosen = t;');
    const b = src.indexOf('        kinds.push(chosen);');
    assert.ok(a >= 0 && b > a, 'weighted pick block found');
    src = src.slice(0, a) + '        let chosen = t;\n        if (!chosen) chosen = pick(fit);\n' + src.slice(b);
  }
  return new Function(shadow + src + '\nreturn TOMB;')();
}
const shape = lv => JSON.stringify({rooms: lv.rooms.length, hazards: lv.hazards.map(h => [h.kind, h.room, h.u0, h.v0])});

test('review: with every biome weight at 1, the weighted pick gives the same levels as the old uniform pick', () => {
  const weighted = variant({uniform: false});
  const uniform = variant({uniform: true});
  for (let N = 2; N <= 5; N++) for (let seed = 1; seed <= 6; seed++){
    assert.equal(shape(weighted.generateLevel(N, seed)), shape(uniform.generateLevel(N, seed)), `N ${N} seed ${seed}`);
  }
});

test('review: a weight above 1 raises that kind across many levels', () => {
  const W = T.BIOMES.sand.weights;
  const saved = W.blades;
  const count = w => {
    W.blades = w;
    let n = 0;
    for (let N = 2; N <= 10; N++) for (let seed = 1; seed <= 10; seed++)
      n += T.generateLevel(N, seed).hazards.filter(h => h.kind === 'blades').length;
    return n;
  };
  try {
    const low = count(1), high = count(4);
    assert.ok(high > low, `blades at weight 4 (${high}) should exceed weight 1 (${low})`);
  } finally {
    W.blades = saved;
  }
});
