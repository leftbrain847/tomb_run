// depth item 8: mastery stars. Four per level, judged at the win.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();

test('stars: starsFor reads the run flags from the sim', () => {
  const lv = T.generateLevel(6, 3);
  const all = new Set(lv.gems.map(g => g.id));
  const par = T.STARS.parTime(lv.N, lv);
  const clean = {won: true, bank: all, deaths: 0, t: par - 1};
  assert.deepEqual(T.starsFor(lv, clean), {finish: true, allGems: true, noDeath: true, par: true});
  assert.deepEqual(T.starsFor(lv, {...clean, won: false}), {finish: false, allGems: true, noDeath: true, par: true});
  assert.equal(T.starsFor(lv, {...clean, bank: new Set()}).allGems, lv.gems.length === 0);
  assert.equal(T.starsFor(lv, {...clean, deaths: 1}).noDeath, false);
  assert.equal(T.starsFor(lv, {...clean, t: par + 1}).par, false);
});

test('stars: par time is positive and grows with the level number', () => {
  const lv = {rooms: {length: 5}};
  let prev = -Infinity;
  for (let N = 1; N <= 40; N++) {
    const p = T.STARS.parTime(N, lv);
    assert.ok(p > 0, `par time not positive at level ${N}`);
    assert.ok(p >= prev, `par time fell at level ${N}`);
    prev = p;
  }
  assert.ok(T.STARS.parTime(40, lv) > T.STARS.parTime(1, lv));
});

test('stars: level 1 (handmade) has a level number for its par time', () => {
  assert.equal(T.HANDMADE.N, 1);
  assert.ok(T.STARS.parTime(T.HANDMADE.N, T.HANDMADE) > 0);
});

test('stars: the win merges the stars into the save and shows them (source check)', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /const now = starsFor\(level, SIM\)/);
  assert.match(html, /function renderStars\(\)/);
  assert.match(html, /function onWin\(\)\{\n[\s\S]*?  saveWinGems\(\);\n  renderStars\(\);/);
});
