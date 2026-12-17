// depth item 4: cursed gems. A cursed gem is placed per generated level from CURSE_RULES.minLevel, applies its curse
// when the hero walks in, and multiplies the run's gem payout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, KINDS, MIN_LEVEL } from '../tests/helpers/tomb.mjs';
import { fairness } from '../tests/helpers/bots.mjs';
import { readFileSync } from 'node:fs';

const T = loadTomb();
const DT = 1 / 60;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// a flat floor with a cursed gem at the given spot and no hazards
function flatLevel(cursed = [], checkpoints = [{ x: 0, y: 0, z: 0, name: 'start' }]) {
  return {
    slabs: [{ x0: -50, x1: 50, z0: -50, z1: 50, y: 0 }],
    bounds: [{ x0: -50, x1: 50, z0: -50, z1: 50 }],
    pillars: [], hazards: [], gems: [], cursed, rooms: [], checkpoints,
    ruby: { x: 999, z: 999, top: 0, r: 0.1 }
  };
}
const gemAt = (id, curse, x = 0, z = 0) => ({ id, curse, x, y: 0.9, z, room: 1, risk: 1 });
const run = (sim, lv, secs, input = {}) => {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) T.simStep(lv, sim, { mx: 0, mz: 0, jump: false, ...input }, DT);
};

test('curses: placement is deterministic per (level, seed)', () => {
  for (let N = 6; N <= 40; N++) for (const seed of SEEDS) {
    const a = T.generateLevel(N, seed).cursed, b = T.generateLevel(N, seed).cursed;
    assert.deepEqual(a, b, `level ${N} seed ${seed}`);
  }
});

test('curses: no cursed gem below the minimum level, and never in the main gem list', () => {
  for (let N = 2; N < T.CURSE_RULES.minLevel; N++) for (const seed of SEEDS) {
    assert.equal(T.generateLevel(N, seed).cursed.length, 0, `level ${N} seed ${seed}`);
  }
  for (let N = 6; N <= 20; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    assert.ok(lv.gems.every(g => !g.curse), `level ${N} seed ${seed}: curse in gems`);
  }
});

test('curses: each cursed gem names a real curse, sits in room 1 at risk, on solid ground', () => {
  for (let N = 6; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    for (const c of lv.cursed) {
      assert.ok(T.CURSES[c.curse], `level ${N} seed ${seed}: unknown curse ${c.curse}`);
      assert.equal(c.room, T.CURSE_RULES.room, 'room 1');
      assert.ok(c.risk >= T.CURSE_RULES.minRisk, `level ${N} seed ${seed}: cursed gem not at risk`);
      const sim = T.createSim(lv);
      assert.notEqual(T.groundAtSim(lv, sim, c.x, c.z), null, `level ${N} seed ${seed}: no ground under the curse`);
    }
  }
});

test('curses: the placement rate follows CURSE_RULES.chance (levels 6 to 40, seeds 1 to 10)', () => {
  let placed = 0, total = 0;
  for (let N = T.CURSE_RULES.minLevel; N <= 40; N++) for (const seed of SEEDS) {
    total++; if (T.generateLevel(N, seed).cursed.length) placed++;
  }
  const rate = placed / total;
  assert.ok(Math.abs(rate - T.CURSE_RULES.chance) < 0.12, `rate ${rate.toFixed(3)} vs chance ${T.CURSE_RULES.chance}`);
});

test('curses: walking into the gem applies its mod and payout', () => {
  const cases = [
    ['haste', m => m.attackerSpeedMult === 1.4],
    ['dark', m => m.torchRMult === 0.5 && m.ambientMult === 0.5],
    ['brittle', m => m.crumbleDelayMult === 0.6],
    ['exile', m => m.noCheckpoints === true],
    ['frenzy', m => m.hazardTimeMult === 1.2]
  ];
  for (const [id, check] of cases) {
    const lv = flatLevel([gemAt('c', id)]);
    const sim = T.createSim(lv);
    assert.equal(sim.payout, 1, 'no payout before the pickup');
    T.simStep(lv, sim, {}, DT);
    assert.deepEqual(sim.curses, [id], `${id} is active`);
    assert.ok(check(sim.mods), `${id} mod merged`);
    assert.equal(sim.payout, T.CURSES[id].payout, `${id} payout`);
    assert.deepEqual(sim.curseEvents, [id], `${id} pickup event`);
  }
});

test('curses: a gem out of reach changes nothing', () => {
  const lv = flatLevel([gemAt('c', 'frenzy', 20, 20)]);
  const sim = T.createSim(lv);
  run(sim, lv, 0.5);
  assert.deepEqual(sim.curses, []);
  assert.deepEqual(sim.mods, T.createSim(flatLevel()).mods);
});

test('curses: a taken curse stays taken after a death', () => {
  const lv = flatLevel([gemAt('c', 'brittle')]);
  const sim = T.createSim(lv, { respawn: true });
  T.simStep(lv, sim, {}, DT);
  T.dieSim(lv, sim, 'test');
  T.simStep(lv, sim, {}, DT);
  assert.deepEqual(sim.curses, ['brittle'], 'the curse is not applied twice');
  assert.equal(sim.payout, T.CURSES.brittle.payout, 'the payout is not applied twice');
});

test('curses: curses from createSim options merge the same way as a pickup', () => {
  const sim = T.createSim(flatLevel(), { curses: ['frenzy'] });
  assert.equal(sim.mods.hazardTimeMult, 1.2);
  assert.equal(sim.payout, T.CURSES.frenzy.payout);
});

test('curses: exile sends a death back to checkpoint 0', () => {
  const cps = [{ x: 0, y: 0, z: 0, name: 'start' }, { x: 10, y: 0, z: 0, name: 'far' }];
  // without the curse the far checkpoint is kept after a death
  const plain = flatLevel([], cps), sp = T.createSim(plain, { respawn: true });
  run(sp, plain, 2, { mx: 1, mz: 0 });
  assert.equal(sp.cp, 1, 'the far checkpoint is reached');
  T.dieSim(plain, sp, 'test');
  assert.ok(Math.abs(sp.p.x - 10) < 0.01, 'death returns to the far checkpoint');
  // with exile the far checkpoint never counts
  const lv = flatLevel([gemAt('c', 'exile')], cps), sim = T.createSim(lv, { respawn: true });
  run(sim, lv, 2, { mx: 1, mz: 0 });
  assert.equal(sim.cp, 0, 'exile: the far checkpoint is not reached');
  T.dieSim(lv, sim, 'test');
  assert.ok(Math.abs(sim.p.x) < 0.01, 'exile: death returns to the start');
});

test('curses: payouts stack, and the gem worth is value times the run payout', () => {
  const lv = flatLevel([gemAt('a', 'haste'), gemAt('b', 'exile', 0, 0)]);
  const sim = T.createSim(lv);
  T.simStep(lv, sim, {}, DT);
  assert.deepEqual(sim.curses.slice().sort(), ['exile', 'haste']);
  assert.ok(Math.abs(sim.payout - 1.5 * 2.5) < 1e-9, 'payouts multiply');
  assert.equal(T.GEMS.kinds.sapphire.value, 5);
  assert.equal(T.gemWorth('sapphire', sim.mods, sim.payout), Math.round(5 * 1.5 * 2.5));
  assert.equal(T.gemWorth('sapphire', sim.mods), 5, 'the default payout keeps the old value');
});

test('curses: a curse never makes a fair obstacle unfair (fairness with the curse on)', () => {
  // the bots build their sims with T.createSim, so the curse is added there for this file only.
  // Kinds that already fail the fairness bot without a curse (log, boulder: known failures, see docs/depth_plan.md)
  // are not judged here; for every other kind the curse must keep the crossing fair.
  const orig = T.createSim;
  try {
    for (const id of Object.keys(T.CURSES)) {
      for (const kind of KINDS) {
        const lv = T.buildTestLevel(kind, MIN_LEVEL[kind] + 4, 1, { orient: 0, roomType: 'hall' });
        T.createSim = orig;
        if (!fairness(T, lv).ok) continue;
        T.createSim = (l, opts = {}) => orig(l, { ...opts, curses: [id] });
        const f = fairness(T, lv);
        assert.ok(f.ok, `${id} on ${kind}: no fair crossing from start offsets ${f.fails.join(', ')}`);
      }
    }
  } finally {
    T.createSim = orig;
  }
});

test('curses: inherited object keys are not curses (toString, constructor are ignored)', () => {
  const lv = flatLevel();
  let sim;
  assert.doesNotThrow(() => { sim = T.createSim(lv, { curses: ['toString', 'constructor'] }); });
  assert.deepEqual(sim.curses, [], 'no curse is applied');
  assert.equal(sim.payout, 1, 'the payout is unchanged');
  assert.deepEqual(sim.mods, T.createSim(lv).mods, 'the mods are unchanged');
  assert.deepEqual(sim.curseEvents, [], 'no pickup event');
});

test('curses: a cursed gem pickup shows its toast before the death on the same frame is handled', () => {
  // source check: the frame drains curse pickups first, then runs the death handler (SIM.event)
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  const pickup = html.indexOf('curseEvs.forEach(id => cursePickup(id))');
  const death = html.indexOf('if (SIM.event) { const r = SIM.event;');
  assert.ok(pickup > 0, 'curse pickups are drawn from curseEvents in the frame loop');
  assert.ok(death > 0, 'the death handler is present');
  assert.ok(pickup < death, 'curse toasts are shown before the death event is handled');
});
