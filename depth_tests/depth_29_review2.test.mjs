// depth item 29, review round 2 (nit on PR #25): the end screen's star record. Normal shows the normal stars,
// assist shows its own stars (marked A), hardcore shows save.hc. A save missing those fields gives no stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const KEY = '6:4';
const ALL = {finish: true, allGems: true, noDeath: false, par: true};
const ONE = {finish: true, allGems: false, noDeath: false, par: false};

const save = {
  levels: {
    [KEY]: {stars: ONE, assistStars: ALL, bestGems: []}
  },
  hc: {
    [KEY]: {runs: 3, stars: {finish: false, allGems: false, noDeath: true, par: true}}
  }
};

test('normal: shows the normal stars, no A mark', () => {
  assert.deepEqual(T.endStarsFor('normal', save, KEY), {stars: ONE, assist: false});
});

test('assist: shows the assist stars and marks them A', () => {
  assert.deepEqual(T.endStarsFor('assist', save, KEY), {stars: ALL, assist: true});
});

test('hardcore: shows the hardcore record from save.hc, not the normal stars', () => {
  assert.deepEqual(T.endStarsFor('hardcore', save, KEY),
    {stars: {finish: false, allGems: false, noDeath: true, par: true}, assist: false});
});

test('a bad or missing mode falls back to normal', () => {
  for (const m of [undefined, '', 'expert', '__proto__', 'constructor']) {
    assert.deepEqual(T.endStarsFor(m, save, KEY), {stars: ONE, assist: false}, `mode ${String(m)}`);
  }
});

test('a save missing the fields gives empty stars in every mode, never an error', () => {
  const empties = [null, undefined, 42, 'x', {}, {levels: null, hc: null}, {levels: {}, hc: {}},
    {levels: {[KEY]: {}}, hc: {[KEY]: {runs: 1}}}, {levels: {[KEY]: null}, hc: {[KEY]: null}}];
  for (const s of empties) {
    assert.deepEqual(T.endStarsFor('normal', s, KEY), {stars: {}, assist: false});
    assert.deepEqual(T.endStarsFor('assist', s, KEY), {stars: {}, assist: true});
    assert.deepEqual(T.endStarsFor('hardcore', s, KEY), {stars: {}, assist: false});
  }
});

test('an assist win with no assist record yet does not show normal stars', () => {
  const s = {levels: {[KEY]: {stars: ONE}}};
  assert.deepEqual(T.endStarsFor('assist', s, KEY), {stars: {}, assist: true});
});

test('a hardcore win with only normal stars does not show them', () => {
  const s = {levels: {[KEY]: {stars: ONE}}};
  assert.deepEqual(T.endStarsFor('hardcore', s, KEY), {stars: {}, assist: false});
});

test('renderStars reads its stars through endStarsFor', () => {
  assert.match(HTML, /shown = endStarsFor\(RUN_MODE, s, LEVEL_NO \+ ':' \+ SEED\), mine = shown\.stars/);
  assert.match(HTML, /id = 'stars-assist'/);
});
