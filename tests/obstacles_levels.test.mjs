// T7 level integration and T8 jets regression (docs/obstacle_rules.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, KINDS, MIN_LEVEL, W, worldRect, hazardRect, rectsOverlap, inRect, opensInto } from './helpers/tomb.mjs';
import { checkContainment } from './helpers/checks.mjs';
import { wait } from './helpers/bots.mjs';

let T; try { T = loadTomb(); } catch (e) { test("load the generator block", () => { throw e; }); }

if (T) test('T7 generated levels: routes, openings, placement, unlocks, teaching', () => {
  const seenKinds = new Set();
  for (let N = 2; N <= 40; N++) for (let s = 1; s <= 25; s++) {
    const where = `level ${N} seed ${s}`;
    const lv = T.generateLevel(N, s);
    assert.equal(lv.N, N, `${where}: fell back to another level`);
    assert.ok(T.routeOK(lv), `${where}: routeOK`);
    const fps = lv.rooms.map(R => worldRect(R, 0, R.l, -R.w / 2, R.w / 2));
    fps.forEach((fp, i) => assert.ok(fps.some((o, j) => j !== i && opensInto(fp, o)), `${where}: room ${i} has no opening`));
    const perRoomKinds = new Map();
    for (const h of lv.hazards) {
      assert.ok(KINDS.includes(h.kind), `${where}: unknown kind ${h.kind}`);
      assert.ok(MIN_LEVEL[h.kind] <= N, `${where}: ${h.kind} before its unlock level`);
      checkContainment(T, lv, h, where);
      seenKinds.add(h.kind);
      const key = h.room + ':' + h.kind, groups = perRoomKinds.get(key) || new Set();
      groups.add(h.group); perRoomKinds.set(key, groups);
    }
    for (const [key, g] of perRoomKinds) assert.equal(g.size, 1, `${where}: ${key.split(':')[1]} twice in room ${key.split(':')[0]}`);
    for (let i = 0; i < lv.hazards.length; i++) for (let j = i + 1; j < lv.hazards.length; j++) {
      const a = lv.hazards[i], b = lv.hazards[j];
      if (a.group !== b.group) assert.ok(!rectsOverlap(hazardRect(lv, a), hazardRect(lv, b), 0.05), `${where}: ${a.kind} and ${b.kind} overlap`);
    }
    const rects = lv.hazards.map(h => hazardRect(lv, h));
    for (const c of lv.checkpoints) assert.ok(!rects.some(r => inRect(r, c.x, c.z, 0.3)), `${where}: checkpoint ${c.name} inside a hazard`);
    assert.ok(!rects.some(r => inRect(r, lv.ruby.x, lv.ruby.z, 0.3)), `${where}: ruby inside a hazard`);
    const P = lv.attacker.patrol;
    for (let k = 0; k <= 20; k++) {
      const x = P.ax + (P.bx - P.ax) * k / 20, z = P.az + (P.bz - P.az) * k / 20;
      assert.ok(!rects.some(r => inRect(r, x, z, 0.3)), `${where}: attacker patrol crosses a hazard`);
    }
    for (const k of KINDS) if (MIN_LEVEL[k] === N) assert.ok(lv.hazards.some(h => h.kind === k), `${where}: ${k} unlocks here but is not taught`);
    const sim = T.createSim(lv, { respawn: false });
    wait(T, lv, sim, 1);
    assert.equal(sim.dead, null, `${where}: standing at the start kills (${sim.dead})`);
  }
  assert.deepEqual([...seenKinds].sort(), [...KINDS].sort(), 'some kinds never appear in levels 2 to 40');
});

if (T) test('T8 ported hand-built jets match the old fire jets', () => {
  const old = [{ side: -1, z: -2.5, period: 2.4, on: 1.2, phase: 0 }, { side: 1, z: -5.5, period: 2.4, on: 1.2, phase: 1.2 }];
  const jets = T.HANDMADE.hazards.filter(h => h.kind === 'jets');
  assert.equal(jets.length, 2, 'HANDMADE needs its two jets as hazards');
  const stairG = z => -(Math.min(7, Math.floor(-z)) + 1) * 0.5;
  let agree = 0, total = 0, oldHits = 0, recall = 0;
  for (const j of old) {
    const g = stairG(j.z);
    for (let x = 6.9; x <= 9.1; x += 0.1) for (let z = j.z - 0.8; z <= j.z + 0.8; z += 0.1)
      for (let y = g - 1.5; y <= g + 2; y += 0.25) for (let t = 0; t < 4.8; t += 0.1) {
        const on = ((t + j.phase) % j.period) < j.on;
        const o = on && Math.abs(z - j.z) < 0.4 && x > 7.1 && x < 8.9 && y <= g + 1.55 && y >= g - 0.85;
        const n = jets.some(h => T.OBSTACLES.jets.hit(h, { x, y, z }, t));
        total++; if (o === n) agree++;
        if (o) { oldHits++; if (n) recall++; }
      }
  }
  assert.ok(oldHits > 0);
  assert.ok(agree / total >= 0.97, `jets agree on ${(100 * agree / total).toFixed(1)}% of samples (need 97%)`);
  assert.ok(recall / oldHits >= 0.9, `new jets miss ${(100 - 100 * recall / oldHits).toFixed(1)}% of old hits`);
});
