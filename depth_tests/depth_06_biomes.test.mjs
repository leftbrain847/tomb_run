// depth item 6 (PR a): temple biomes. Config, generator weights and decor are tested in Node;
// the palette and decor wiring on the render side is checked in source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('depth 6: biomeOf covers every N from 1 to 80 with a known biome', () => {
  for (let N = 1; N <= 80; N++){
    const id = T.biomeOf(N);
    assert.ok(T.BIOMES[id], `N ${N} -> ${id}`);
    const [a, b] = T.BIOMES[id].levels;
    assert.ok(N >= a && N <= b || N > 60, `N ${N} outside ${id} range ${a}-${b}`);
  }
  assert.equal(T.biomeOf(1), 'sand');
  assert.equal(T.biomeOf(10), 'sand');
  assert.equal(T.biomeOf(11), 'jungle');
  assert.equal(T.biomeOf(21), 'ice');
  assert.equal(T.biomeOf(31), 'flooded');
  assert.equal(T.biomeOf(41), 'volcano');
  assert.equal(T.biomeOf(60), 'volcano');
  assert.equal(T.biomeOf(75), 'volcano');
});

test('depth 6: every biome weight names a real obstacle kind and weight 0 is never picked', () => {
  for (const [id, b] of Object.entries(T.BIOMES)){
    for (const kind of Object.keys(b.weights)) assert.ok(T.OBSTACLES[kind], `${id} weights unknown kind ${kind}`);
  }
  assert.equal(T.biomeWeight('flooded', 'lava'), 0);
  assert.equal(T.biomeWeight('sand', 'stones'), 1);
  assert.equal(T.biomeWeight('nope', 'stones'), 1, 'unknown biome falls back to weight 1');
});

test('depth 6: generated levels 1-60 are tagged with their biome and still pass routeOK', () => {
  for (let N = 1; N <= 60; N++) for (let seed = 1; seed <= 2; seed++){
    const lv = T.generateLevel(N, seed);
    assert.equal(lv.biome, T.biomeOf(N), `N ${N} seed ${seed}`);
    assert.ok(T.routeOK(lv), `route N ${N} seed ${seed}`);
  }
});

test('depth 6: a kind with weight 0 never appears in its biome (flooded has no lava)', () => {
  for (let N = 31; N <= 40; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed);
    assert.ok(!lv.hazards.some(h => h.kind === 'lava'), `lava at N ${N} seed ${seed}`);
  }
});

test('depth 6: the hand-built level 1 has no biome and no decor', () => {
  assert.equal(T.HANDMADE.biome, undefined);
  assert.deepEqual(T.biomeDecor(T.HANDMADE, 1), []);
});

test('depth 6: biomeDecor is deterministic, uses only its biome kinds, and sits inside rooms', () => {
  for (const N of [2, 15, 25, 35, 45]){
    const lv = T.generateLevel(N, 3);
    const a = T.biomeDecor(lv, 3), b = T.biomeDecor(lv, 3);
    assert.deepEqual(a, b, `deterministic N ${N}`);
    assert.ok(a.length > 0, `some decor N ${N}`);
    const allowed = T.BIOME_DECOR[T.biomeOf(N)];
    const rooms = lv.rooms.filter(R => R.type !== 'plaza');
    for (const d of a){
      assert.ok(allowed.includes(d.kind), `kind ${d.kind} in ${T.biomeOf(N)}`);
      const R = lv.rooms[d.room];
      const r = T.worldRect(R, 0, R.l, -R.w/2, R.w/2);
      assert.ok(d.x >= r.x0 - 0.01 && d.x <= r.x1 + 0.01 && d.z >= r.z0 - 0.01 && d.z <= r.z1 + 0.01, `decor inside room ${d.room}`);
    }
    assert.ok(rooms.length > 0);
  }
});

test('depth 6: the pearl gem exists and is never placed at random (rarity 0)', () => {
  assert.equal(T.GEMS.kinds.pearl.rarity, 0);
  assert.equal(T.BIOMES.flooded.gem, 'pearl');
});

test('depth 6: render side applies the palette and decor by biome (source checks)', () => {
  assert.match(HTML, /const BIOME = level\.biome && BIOMES\[level\.biome\]/);
  assert.match(HTML, /if \(BIOME\) scene\.fog\.color\.set\(BIOME\.palette\.fog\)/);
  assert.match(HTML, /if \(BIOME\) ambLight\.color\.set\(BIOME\.palette\.ambient\)/);
  for (const [id, b] of Object.entries(T.BIOMES)) {
    for (const key of ['floor', 'wall', 'fog', 'ambient']) assert.equal(typeof b.palette[key], 'number', `${id} palette.${key}`);
  }
  assert.match(HTML, /const stoneMat = toon\(\{color: BIOME \? BIOME\.palette\.wall/);
  assert.match(HTML, /new THREE\.Color\(BIOME\.palette\.floor\)/);
  assert.match(HTML, /document\.body\.dataset\.biome = level\.biome \|\| 'none'/);
  assert.match(HTML, /for \(const d of biomeDecor\(level, SEED\)\)/);
  // every decor kind a biome can produce has a look
  const kinds = new Set(Object.values(T.BIOME_DECOR).flat());
  for (const k of kinds) assert.match(HTML, new RegExp(`\\n  ${k}:\\s*\\{y:`), `look for ${k}`);
});
