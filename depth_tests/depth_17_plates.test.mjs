// depth item 17 (PR a): pressure plates. A gate on a puzzle room's exit opens when every plate of that room is pressed
// at once. PR a rests a block on all plates but one, so the hero's job is to stand on the last free plate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, pageSource } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = pageSource();

test('depth 17 plates: the generator places one gate with 2-3 plates on some levels, and the route check passes', () => {
  let withGate = 0;
  for (let N = 9; N <= 40; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed);
    assert.ok(T.routeOKPlates(lv), 'routeOKPlates N ' + N + ' seed ' + seed);
    if (!lv.gates.length) { assert.equal(lv.plates.length, 0); continue; }
    withGate++;
    assert.equal(lv.gates.length, 1, 'one gate N ' + N + ' seed ' + seed);
    const g = lv.gates[0];
    assert.ok(g.plates.length >= T.PLATES.count[0] && g.plates.length <= T.PLATES.count[1], 'plate count N ' + N);
    const free = lv.plates.filter(p => !p.block);
    assert.equal(free.length, 1, 'exactly one free plate N ' + N + ' seed ' + seed);
    for (const p of lv.plates){
      assert.equal(p.room, g.room, 'plates sit in the gate room');
      assert.ok(g.plates.includes(p.id));
    }
  }
  assert.ok(withGate >= 10, 'gates appear on enough levels (' + withGate + ')');
});

test('depth 17 plates: a gate sits on a level without plates only when the stream says so (no gate below level 9)', () => {
  for (let N = 1; N < T.PLATES.minLevel; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed);
    assert.equal(lv.gates.length, 0, 'no gate on level ' + N);
  }
});

test('depth 17 plates: standing on the free plate opens the gate, and it stays open after the hero steps off', () => {
  let checked = 0;
  for (let N = 9; N <= 40; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed);
    if (!lv.gates.length) continue;
    checked++;
    const sim = T.createSim(lv, {respawn: true});
    const free = lv.plates.find(p => !p.block);
    T.plateStepSim(lv, sim);
    assert.ok(!(sim.gates && sim.gates.has('gate0')), 'closed at the start N ' + N + ' seed ' + seed);
    sim.p.x = free.x; sim.p.z = free.z; sim.p.y = free.y;
    T.plateStepSim(lv, sim);
    assert.ok(sim.gates.has('gate0'), 'open once the hero stands on the free plate N ' + N + ' seed ' + seed);
    sim.p.x = lv.rooms[free.room].O.x; sim.p.z = lv.rooms[free.room].O.z; sim.p.y = 99;
    T.plateStepSim(lv, sim);
    assert.ok(sim.gates.has('gate0'), 'stays open N ' + N + ' seed ' + seed);
  }
  assert.ok(checked >= 10, 'enough gate levels checked (' + checked + ')');
});

test('depth 17 plates: blocks alone never open a gate (the last plate needs the hero)', () => {
  for (let N = 9; N <= 40; N++) for (let seed = 1; seed <= 10; seed++){
    const lv = T.generateLevel(N, seed);
    if (!lv.gates.length) continue;
    const sim = T.createSim(lv, {respawn: true});
    const start = lv.rooms[0];
    sim.p.x = start.O.x; sim.p.z = start.O.z; sim.p.y = 99;
    T.plateStepSim(lv, sim);
    assert.ok(!(sim.gates && sim.gates.has('gate0')), 'blocks only: no open N ' + N + ' seed ' + seed);
    assert.equal(sim.pressed.size, lv.plates.length - 1, 'every block-covered plate reads pressed');
  }
});

test('depth 17 plates: the page places plate and gate meshes and reports the plate count', () => {
  assert.ok(HTML.includes('const plateViews = '), 'plate views');
  assert.ok(HTML.includes('const gateViews = '), 'gate views');
  assert.ok(HTML.includes('plateViews.forEach(v => v.update());'), 'plates update each frame');
  assert.ok(HTML.includes("document.body.dataset.plates"), 'plate count for the headless check');
  assert.ok(HTML.includes('plateStepSim(lv, sim);'), 'sim step calls the plate check');
  assert.ok(HTML.includes('placePlates(lv, N, seed); if (!routeOKPlates(lv)) continue;'), 'generator wires the plates');
});
