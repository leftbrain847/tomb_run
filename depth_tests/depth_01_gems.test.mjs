// depth item 1: gem tiers. Gems are placed after the layout is final, so the layout must not change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';
import { readFileSync } from 'node:fs';

const T = loadTomb();
const LEVELS = [2, 6, 12, 20, 33, 40];
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function standable(lv, g){
  const sim = T.createSim(lv);
  const floor = T.groundAtSim(lv, sim, g.x, g.z);
  const pillar = lv.pillars.some(c => Math.hypot(g.x - c.x, g.z - c.z) < c.r + 0.3);
  return floor !== null && Number.isFinite(floor) && insideBounds(lv, g) && !pillar;
}
function insideBounds(lv, g){
  return lv.bounds.some(b => g.x >= b.x0 && g.x <= b.x1 && g.z >= b.z0 && g.z <= b.z1);
}

test('gems: placement is deterministic for the same level and seed', () => {
  for (const N of LEVELS) for (const s of SEEDS) {
    const a = JSON.stringify(T.generateLevel(N, s).gems);
    const b = JSON.stringify(T.generateLevel(N, s).gems);
    assert.equal(a, b, `level ${N} seed ${s}`);
  }
});

test('gems: placing gems does not change the layout', () => {
  const keys = ['slabs', 'hazards', 'rooms', 'checkpoints', 'bounds', 'walls', 'ruby', 'pillars'];
  for (const N of LEVELS) for (const s of SEEDS) {
    const withG = T.generateLevel(N, s), without = T.generateLevel(N, s, {gems: false});
    for (const k of keys) assert.equal(JSON.stringify(withG[k]), JSON.stringify(without[k]), `${k} changed at level ${N} seed ${s}`);
  }
});

test('gems: every gem stands on solid floor inside the level bounds', () => {
  for (const N of LEVELS) for (const s of SEEDS) {
    const lv = T.generateLevel(N, s);
    for (const g of lv.gems) assert.ok(standable(lv, g), `gem ${g.id} at level ${N} seed ${s} is not standable`);
  }
});

test('gems: a rare tier is never placed below its risk', () => {
  for (const N of LEVELS) for (const s of SEEDS) {
    for (const g of T.generateLevel(N, s).gems) {
      const need = T.GEMS.kinds[g.kind].risk;
      assert.ok(g.risk >= need, `${g.kind} at risk ${g.risk} (level ${N} seed ${s})`);
    }
  }
});

test('gems: pickup, death and checkpoint banking', () => {
  const lv = T.generateLevel(6, 3);
  assert.ok(lv.gems.length > 0, 'level 6 should have gems');
  const g = lv.gems[0];

  // pick up: stand on the gem and take one step
  const sim = T.createSim(lv);
  Object.assign(sim.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  assert.ok(sim.got.has(g.id), 'gem should be in got after pickup');
  assert.ok(sim.gemEvents.includes(g.id), "pickup should queue an event");

  // death (respawn mode): the gem since the last checkpoint is lost
  const sim2 = T.createSim(lv, {respawn: true});
  Object.assign(sim2.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim2, {}, 0.01);
  assert.ok(sim2.got.has(g.id));
  T.dieSim(lv, sim2, 'test');
  assert.ok(!sim2.got.has(g.id), 'gem should be cleared by death');

  // checkpoint: pick up, then reach checkpoint 1; the gem is banked
  const sim3 = T.createSim(lv, {respawn: true});
  Object.assign(sim3.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim3, {}, 0.01);
  assert.ok(sim3.got.has(g.id));
  const cp = lv.checkpoints[1];
  Object.assign(sim3.p, {x: cp.x, z: cp.z, y: cp.y, grounded: true, vy: 0});
  T.simStep(lv, sim3, {}, 0.01);
  assert.ok(sim3.cp >= 1, 'should have reached checkpoint 1');
  assert.ok(sim3.bank.has(g.id), 'gem should be banked at the checkpoint');
  assert.ok(!sim3.got.has(g.id));
});

test('gems: level 1 has its three handmade gems, standable', () => {
  assert.equal(T.HANDMADE.gems.length, 3);
  for (const g of T.HANDMADE.gems) {
    const sim = T.createSim(T.HANDMADE);
    assert.notEqual(T.groundAtSim(T.HANDMADE, sim, g.x, g.z), null, `handmade gem ${g.id} has no floor`);
  }
});

test('gems: reaching the ruby banks what was picked up', () => {
  const lv = T.generateLevel(6, 3);
  const g = lv.gems[0];
  const sim = T.createSim(lv);
  Object.assign(sim.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  assert.ok(sim.got.has(g.id));
  Object.assign(sim.p, {x: lv.ruby.x, z: lv.ruby.z, y: lv.ruby.top, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  assert.equal(sim.won, true, 'should have won');
  assert.ok(sim.bank.has(g.id), 'gem should be banked on the win');
  assert.equal(sim.got.size, 0);
});

test('gems: a banked gem cannot be picked up again', () => {
  const lv = T.generateLevel(6, 3);
  const g = lv.gems[0];
  const sim = T.createSim(lv);
  Object.assign(sim.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  const cp = lv.checkpoints[1];
  Object.assign(sim.p, {x: cp.x, z: cp.z, y: cp.y, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  assert.ok(sim.bank.has(g.id));
  sim.gemEvents.length = 0;
  Object.assign(sim.p, {x: g.x, z: g.z, y: g.y - 0.9, grounded: true, vy: 0});
  T.simStep(lv, sim, {}, 0.01);
  assert.ok(!sim.got.has(g.id), 'banked gem re-entered got');
  assert.ok(!sim.gemEvents.includes(g.id), 'banked gem fired a pickup event');
});

test('gems: the save credits only gems a seed has not paid out (source check)', () => {
  const html = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
  assert.match(html, /if \(!g \|\| prev\.includes\(id\)\) continue;/);
  assert.match(html, /function saveWinGems\(\)\{\n  try \{/);
});

test('gems: rare tiers sit in risky spots, and the tier mix stays near the design', () => {
  const cnt = {}; let total = 0;
  for (const N of [2, 6, 12, 20, 33, 40]) for (const s of SEEDS) {
    for (const g of T.generateLevel(N, s).gems) {
      cnt[g.kind] = (cnt[g.kind] || 0) + 1; total++;
      if (T.GEMS.kinds[g.kind].risk === 2) assert.equal(g.risk, 2, `${g.kind} not in a risk-2 spot`);
    }
  }
  assert.ok(total > 1000, `too few gems to judge the mix (${total})`);
  // tolerance: each tier within 8 percentage points of its designed rarity (see docs/questions_for_j.md item 5)
  for (const k of Object.keys(T.GEMS.kinds)) {
    const share = (cnt[k] || 0) / total, want = T.GEMS.kinds[k].rarity;
    assert.ok(Math.abs(share - want) <= 0.08, `${k}: ${(share*100).toFixed(1)}% vs designed ${(want*100).toFixed(0)}%`);
  }
});
