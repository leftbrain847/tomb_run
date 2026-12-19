// depth item 23: async friend challenges. A link carries level, seed, the sender's time, a 3-letter name and,
// when the query stays short, the sender's ghost (the item 22 packing). Pure logic only; the page wiring is checked
// as source text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, pageSource } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = pageSource();
const BASE = 'https://example.test/tomb_run/';

function lcg(seed){ let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// a scripted run on a generated level: walks, turns and jumps, packed one entry per fixed step
function scriptedRun(N, seed, steps){
  const lv = T.generateLevel(N, seed), sim = T.createSim(lv, {respawn: true}), rnd = lcg(seed * 7 + N);
  const out = [];
  let mx = 0, mz = 1;
  for (let i = 0; i < steps && !sim.won; i++){
    if (i % 90 === 0){ const a = rnd() * Math.PI * 2; mx = Math.sin(a); mz = Math.cos(a); }
    const raw = {mx, mz, jump: rnd() < 0.02, slide: rnd() < 0.01, whip: false};
    const pk = T.packInput(raw);
    out.push(pk);
    T.simStep(lv, sim, T.unpackInput(pk), T.GHOST_CFG.step);
  }
  return out;
}

test('depth 23 challenge: a ghost encodes and decodes exactly', () => {
  for (let seed = 1; seed <= 10; seed++){
    const steps = scriptedRun(6, seed, 1200);
    assert.ok(steps.length > 0);
    assert.deepEqual(T.decodeGhost(T.encodeGhost(steps)), steps, 'seed ' + seed);
  }
});

test('depth 23 challenge: a link round-trips level, seed, time, name and ghost', () => {
  const steps = scriptedRun(10, 3, 600);
  const data = T.encodeGhost(steps);
  const q = T.challengeQuery({level: 10, seed: 3, t: 83.456, name: 'abc', data});
  const c = T.challengeParse(q);
  assert.equal(c.level, 10); assert.equal(c.seed, 3);
  assert.equal(c.t, 83.46);
  assert.equal(c.name, 'ABC');
  assert.deepEqual(c.steps, steps);
});

test('depth 23 challenge: a time-only link has no ghost, and bad links are refused', () => {
  const c = T.challengeParse(T.challengeQuery({level: 4, seed: 9, t: 61.2, name: 'Zed', data: null}));
  assert.equal(c.steps, null); assert.equal(c.t, 61.2); assert.equal(c.name, 'ZED');
  assert.equal(T.challengeParse('level=4&seed=9'), null, 'no time');
  assert.equal(T.challengeParse('level=0&seed=9&t=12'), null, 'no level');
  assert.equal(T.challengeParse('level=4&seed=9&t=12&vs=a!b').steps, null, 'bad ghost is dropped, not thrown');
});

test('depth 23 challenge: names are three letters, upper case, with a default', () => {
  assert.equal(T.challengeName('ab1c-xyz'), 'ABC');
  assert.equal(T.challengeName('a'), 'A');
  assert.equal(T.challengeName(''), T.CHALLENGE_CFG.nameDefault);
  assert.equal(T.challengeName(undefined), T.CHALLENGE_CFG.nameDefault);
});

test('depth 23 challenge: a typical level 10 run stays under a 2000 character link', () => {
  for (let seed = 1; seed <= 10; seed++){
    const steps = scriptedRun(10, seed, 2400);
    const data = T.encodeGhost(steps);
    const q = T.challengeQuery({level: 10, seed, t: steps.length / 60, name: 'RUN', data});
    const link = T.challengeLink(BASE, {level: 10, seed, t: steps.length / 60, name: 'RUN', data});
    assert.ok(link.length < 2000, 'link ' + link.length + ' chars for seed ' + seed);
    assert.ok(q.length <= T.CHALLENGE_CFG.maxQuery, 'query length ' + q.length);
    const back = T.challengeParse(q);
    assert.equal(back.level, 10); assert.equal(back.seed, seed);
  }
});

test('depth 23 challenge: a result line names the faster run', () => {
  assert.equal(T.challengeResult(81.2, 82.6, 'ABC'), 'You beat ABC by 1.4 s');
  assert.equal(T.challengeResult(83.0, 82.6, 'ABC'), 'ABC beat you by 0.4 s');
  assert.equal(T.challengeResult(82.6, 82.6, 'ABC'), 'Dead heat with ABC');
});

test('depth 23 challenge: the page shows the banner, the win line and a share-back link', () => {
  assert.ok(HTML.includes('id="challenge"'), 'banner element');
  assert.ok(HTML.includes('if (CHALLENGE) challengeWin();'), 'win hook');
  assert.ok(HTML.includes('const CHALLENGE = (!TEST_LV'), 'link is read once at load');
});
