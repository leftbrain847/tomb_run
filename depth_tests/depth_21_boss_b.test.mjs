// depth item 21, PR b: boss visuals and gating. The sim part is tested here: a shield takes a boss hit like a hazard hit,
// and the boss table (difficulty) is unchanged from PR a. The render (phase-gated meshes, statue, red light) is checked in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();

test('depth 21 boss B: the boss table is unchanged (difficulty is J\'s call, question 25)', () => {
  const want = {
    10: [['blades', 12], ['jets', 12], ['boulder', 10]],
    20: [['spikes', 10], ['sliding_wall', 10], ['blades', 12]],
    30: [['lava', 10], ['jets', 12], ['spikes', 10]],
    40: [['jets', 12], ['sliding_wall', 10], ['lava', 10]],
    50: [['blades', 12], ['boulder', 10], ['jets', 12]]
  };
  for (const [k, phases] of Object.entries(want)) {
    assert.deepEqual(T.BOSS.table[k].phases.map(p => [p.kind, p.dur]), phases, `boss ${k}`);
  }
});

test('depth 21 boss B: a shield takes a boss hit, and the next hit without a shield kills', () => {
  const lv = T.generateLevel(10, 1);
  const kind = lv.boss.hazards[0].kind;
  const orig = T.OBSTACLES[kind].hit;
  // only boss phase hazards are stubbed to hit; level hazards keep their own rules
  T.OBSTACLES[kind].hit = (h, body, t) => (h.phase !== undefined ? 'a boss hit' : orig(h, body, t));
  try {
    const shielded = T.createSim(lv, {respawn: false});
    shielded.mods.shields = 1; shielded.shieldsLeft = 1;
    shielded.boss.started = true; shielded.boss.phase = 0; shielded.boss.t = 0;
    T.simStep(lv, shielded, {mx: 0, mz: 0, jump: false}, 1 / 60);
    assert.equal(shielded.dead, null, 'the shield absorbs the boss hit');
    assert.equal(shielded.shieldsLeft, 0, 'one ward is spent');
    assert.ok(shielded.notes.includes('Ward broke'));
    T.simStep(lv, shielded, {mx: 0, mz: 0, jump: false}, 1 / 60);
    assert.equal(shielded.dead, null, 'the shield window stops a second hit on the same beat');
    shielded.invulnUntil = -Infinity;
    T.simStep(lv, shielded, {mx: 0, mz: 0, jump: false}, 1 / 60);
    assert.equal(shielded.dead, 'a boss hit', 'with no ward left, the boss hit kills');
  } finally {
    T.OBSTACLES[kind].hit = orig;
  }
});
