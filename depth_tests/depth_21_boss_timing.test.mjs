// Question 28 fix: placeBoss tags each boss hazard with its phase index in h.phase, which ordinary hazards use as their
// animation offset. The build's own offset is kept in h.animPhase and every timing read goes through hzPhase(h).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';
const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

const bossLevels = () => {
  const out = [];
  for (const N of [10, 20, 30, 40, 50]) for (let seed = 1; seed <= 5; seed++) out.push(T.generateLevel(N, seed));
  return out;
};

test('depth 21 boss timing: boss hazards keep the phase index in h.phase and the build offset in h.animPhase', () => {
  let timed = 0;
  for (const lv of bossLevels()) lv.boss.hazards.forEach(h => {
    assert.ok(Number.isInteger(h.phase) && h.phase >= 0 && h.phase < lv.boss.phases.length, 'h.phase is the phase index');
    if (typeof h.animPhase === 'number'){ timed++; assert.equal(T.hzPhase(h), h.animPhase, 'timing uses the build offset'); }
  });
  assert.ok(timed > 0, 'some boss hazards carry a build offset');
});

test('depth 21 boss timing: a boss blade swings and a boss jet fires on its build offset, not on the phase index', () => {
  let checked = 0;
  for (const lv of bossLevels()) for (const h of lv.boss.hazards){
    if (typeof h.animPhase !== 'number' || Math.abs(h.animPhase - h.phase) < 1e-6) continue;
    const asBuilt = {...h, phase: h.animPhase}; delete asBuilt.animPhase;
    for (let t = 0; t < 6; t += 0.37){
      if (h.kind === 'jets'){ assert.equal(T.OBSTACLES.jets.active(h, t), T.OBSTACLES.jets.active(asBuilt, t)); checked++; }
      if (h.kind === 'boulder'){ assert.deepEqual(T.OBSTACLES.boulder.centres(h, t), T.OBSTACLES.boulder.centres(asBuilt, t)); checked++; }
      if (h.kind === 'spikes'){ assert.equal(T.OBSTACLES.spikes.active(h, t), T.OBSTACLES.spikes.active(asBuilt, t)); checked++; }
    }
  }
  assert.ok(checked > 0, 'boss jets, spikes or boulders were checked');
});

test('depth 21 boss timing: ordinary hazards are unchanged (no animPhase, hzPhase is h.phase)', () => {
  for (let N = 2; N <= 19; N++) for (let seed = 1; seed <= 3; seed++){
    const lv = T.generateLevel(N, seed);
    for (const h of lv.hazards){ assert.equal(h.animPhase, undefined); assert.equal(T.hzPhase(h), h.phase); }
  }
});

test('depth 21 boss timing: hazard timing reads go through hzPhase', () => {
  assert.ok(!/\(t \+ h\.phase\)|TAU\*t\/h\.period \+ h\.phase|SIM\.ht \+ h\.phase|TAU\*SIM\.ht\/h\.period \+ h\.phase/.test(HTML), 'no timing read uses h.phase directly');
});
