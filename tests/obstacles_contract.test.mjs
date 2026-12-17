// T0 lock, structure, constants, registry shape, T1 determinism, T6 difficulty (docs/obstacle_rules.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { ROOT, pageSource, genBlock, loadTomb, KINDS, MIN_LEVEL, TIMED } from './helpers/tomb.mjs';

const sha = p => createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex');
function walk(dir) {
  return readdirSync(join(ROOT, dir)).flatMap(n => {
    const p = join(dir, n);
    return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p];
  });
}

test('T0 the referee files are unchanged', () => {
  const lock = JSON.parse(readFileSync(join(ROOT, 'tests', 'referee.lock.json'), 'utf8'));
  const expected = [...walk('tests').filter(p => !p.endsWith('referee.lock.json')), 'docs/obstacle_rules.md', 'scripts/browser_check.mjs'].map(p => p.split('\\').join('/')).sort();
  assert.deepEqual(Object.keys(lock.files).sort(), expected, 'the lock must list exactly the referee files; a referee file was added or removed');
  for (const [p, h] of Object.entries(lock.files)) assert.equal(sha(p), h, `${p} changed; referee files change only with J's OK in their own PR`);
});

test('structure: generator block is browser-free and exports TOMB', () => {
  const block = genBlock();
  for (const name of ['document', 'window', 'location', 'localStorage', 'THREE', 'performance']) {
    assert.ok(!new RegExp('(^|[^.\\w$])' + name + '\\b').test(block.replace(/\/\/[^\n]*/g, '')), `the generator block uses ${name}`);
  }
  assert.ok(!/Math\.random/.test(block), 'the generator block uses Math.random; use makeRng');
  assert.match(block, /const TOMB = \{/, 'the block must define const TOMB');
  const T = loadTomb();
  for (const k of ['PHYS', 'FAIR', 'RULES', 'OBSTACLES', 'HANDMADE', 'makeRng', 'generateLevel', 'buildTestLevel', 'routeOK', 'createSim', 'simStep']) assert.ok(T[k] !== undefined, `TOMB.${k} missing`);
});

test('structure: the game frame moves the player with simStep', () => {
  const html = pageSource();
  const a = html.indexOf('function frame(');
  assert.ok(a > 0, 'function frame not found');
  const b = html.indexOf('requestAnimationFrame(frame)', a);
  assert.ok(b > a, 'frame loop not found');
  assert.ok(html.slice(a, b).includes('simStep('), 'frame must call simStep for the player');
});

test('structure: the living page is built from the current source', () => {
  const live = readFileSync(join(ROOT, 'live', 'tomb_run.html'), 'utf8');
  assert.ok(live.includes(genBlock()), 'live/tomb_run.html is stale: run node scripts/build_live.mjs then the snapshot --live command');
  assert.match(live, /<meta name="sprint-public" content="yes">/);
});

test('constants are the agreed values', () => {
  const T = loadTomb();
  assert.deepEqual({ ...T.PHYS }, { SPEED: 6.5, G: 28, JUMP: 9, BODY_H: 1.8, BODY_R: 0.3 });
  assert.deepEqual({ ...T.FAIR }, { SAFE_WINDOW: 0.6, TELEGRAPH: 0.5, SAFE_JUMP: 2.7, ZONE: 6, EDGE: 0.5 });
});

test('registry: every kind, unlock level and hook', () => {
  const T = loadTomb();
  assert.deepEqual(Object.keys(T.OBSTACLES).sort(), [...KINDS].sort());
  for (const k of KINDS) {
    const o = T.OBSTACLES[k];
    assert.equal(o.name, k);
    assert.equal(o.minLevel, MIN_LEVEL[k], `${k} minLevel`);
    assert.ok(Array.isArray(o.roomTypes) && o.roomTypes.length && !o.roomTypes.includes('stairs'), `${k} roomTypes`);
    for (const f of ['params', 'build', 'hit']) assert.equal(typeof o[f], 'function', `${k}.${f}`);
    if (TIMED.includes(k)) for (const f of ['active', 'warn']) assert.equal(typeof o[f], 'function', `${k}.${f}`);
    if (k === 'blocks' || k === 'sliding_wall') assert.equal(typeof o.blocks, 'function', `${k}.blocks`);
    if (k === 'boulder') assert.deepEqual(o.roomTypes, ['hall']);
    const keys = Object.keys(o.harder || {});
    assert.ok(keys.length > 0, `${k}.harder needs at least one key`);
    const p = o.params(10);
    for (const key of keys) {
      assert.equal(typeof p[key], 'number', `${k}.params().${key}`);
      assert.ok(o.harder[key] === 1 || o.harder[key] === -1, `${k}.harder.${key} must be +1 or -1`);
    }
  }
});

test('T6 difficulty never eases and is clamped', () => {
  const T = loadTomb();
  for (const k of KINDS) {
    const o = T.OBSTACLES[k];
    for (let N = 2; N < 60; N++) {
      const a = o.params(N), b = o.params(N + 1);
      for (const [key, dir] of Object.entries(o.harder)) assert.ok(dir * (b[key] - a[key]) >= -1e-9, `${k}.${key} gets easier from ${N} to ${N + 1}`);
    }
    assert.deepEqual(o.params(100), o.params(101), `${k} params are not clamped`);
  }
});

test('T1 determinism: same seed, same level; different seeds differ', () => {
  const T = loadTomb();
  const r = T.makeRng(7), xs = Array.from({ length: 1000 }, r);
  assert.ok(xs.every(x => x >= 0 && x < 1), 'makeRng range');
  assert.deepEqual(Array.from({ length: 5 }, T.makeRng(7)), Array.from({ length: 5 }, T.makeRng(7)));
  for (const N of [2, 5, 9, 20]) for (const s of [1, 2, 3]) {
    const a = T.generateLevel(N, s), b = T.generateLevel(N, s);
    assert.equal(JSON.stringify(a), JSON.stringify(b), `generateLevel(${N}, ${s}) differs between calls`);
    assert.equal(a.N, N); assert.equal(a.seed, s);
  }
  for (const k of KINDS) {
    const a = T.buildTestLevel(k, 12, 4, { orient: 1 }), b = T.buildTestLevel(k, 12, 4, { orient: 1 });
    assert.equal(JSON.stringify(a), JSON.stringify(b), `buildTestLevel(${k}) differs between calls`);
  }
  const seen = new Set(Array.from({ length: 20 }, (_, i) => JSON.stringify(T.generateLevel(10, 100 + i))));
  assert.ok(seen.size >= 18, 'different seeds should give different levels');
});
