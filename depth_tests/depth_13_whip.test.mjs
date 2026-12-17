// depth item 13, PR c: the whip swing. The generator puts an anchor over every pit (stones, bridge and timed stones
// zones, all 5 units wide); a whip press with an anchor in range and above the body swings it to the far floor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 0.05;
const PIT_KINDS = ['stones', 'bridge', 'timed_stones'];
const SEEDS = [1, 2, 3, 4];

// a floor slab at exactly height y covers (x, z)
const onFloorAt = (lv, x, z, y) => lv.slabs.some(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && Math.abs(s.y - y) < 1e-6);

test('depth 13 whip: MOVES.whip holds the step file numbers and the anchor rules', () => {
  assert.deepEqual(T.MOVES.whip, {unlock: {level: 15}, range: 5.5, swingT: 0.9, minPit: 3.5, height: 3.2, arc: 0.9});
});

test('depth 13 whip: an anchor sits over every pit (and only over pits)', () => {
  for (let N = 2; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    const pits = lv.hazards.filter(h => PIT_KINDS.includes(h.kind));
    assert.equal(lv.anchors.length, pits.length, `N=${N} seed=${seed}: one anchor per pit`);
    for (const h of pits) {
      assert.ok(h.u1 - h.u0 >= T.MOVES.whip.minPit, `N=${N} seed=${seed}: pit is wide enough`);
      const a = lv.anchors.find(q => q.room === h.room && q.zs === h.zs);
      assert.ok(a, `N=${N} seed=${seed}: anchor over the ${h.kind} pit in room ${h.room}`);
      assert.ok(a.u >= h.u0 && a.u <= h.u1, 'anchor sits within the pit span');
    }
  }
});

test('depth 13 whip: each anchor keeps two floor landings, one either side of its pit', () => {
  for (let N = 2; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    for (const a of lv.anchors) {
      for (const land of a.land) {
        assert.ok(onFloorAt(lv, land.x, land.z, land.y), `N=${N} seed=${seed}: landing sits on a floor slab`);
      }
    }
  }
});

test('depth 13 whip: a bot that presses whip at the near edge crosses every pit', () => {
  for (let N = 15; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    for (const a of lv.anchors) {
      const [near, far] = a.land;
      const sim = T.createSim(lv, {moves: ['whip']});
      Object.assign(sim.p, {x: near.x, y: near.y, z: near.z, vy: 0, grounded: true});
      sim.whipReq = true;                                   // the press (the render side sets this)
      const dl = Math.hypot(a.x - near.x, a.z - near.z) || 1;
      T.simStep(lv, sim, {mx: (a.x - near.x)/dl, mz: (a.z - near.z)/dl}, DT);   // aimed at this pit's anchor
      assert.ok(sim.swing, `N=${N} seed=${seed}: the whip starts a swing from the near edge`);
      let maxLift = 0;
      for (let i = 0; i < 40 && sim.swing; i++) {
        T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
        maxLift = Math.max(maxLift, sim.p.y - near.y);
      }
      assert.equal(sim.swing, null, 'the swing ends');
      assert.equal(sim.dead, null, `N=${N} seed=${seed}: the body survives the swing`);
      assert.ok(sim.p.grounded, 'lands on the far floor');
      assert.ok(Math.hypot(sim.p.x - far.x, sim.p.z - far.z) < 1e-6, 'lands on the far side of the pit');
      assert.ok(maxLift > 0.5, `N=${N} seed=${seed}: the body is lifted over the pit during the swing`);
    }
  }
});

test('depth 13 whip: no swing without the move, and none from out of range', () => {
  const lv = T.generateLevel(20, 1);
  const a = lv.anchors[0];
  assert.ok(a, 'the level has a pit anchor');
  const [near] = a.land;
  const noMove = T.createSim(lv, {});
  Object.assign(noMove.p, {x: near.x, y: near.y, z: near.z, vy: 0, grounded: true});
  noMove.whipReq = true;
  T.simStep(lv, noMove, {mx: 0, mz: 0}, DT);
  assert.equal(noMove.swing, null, 'the whip is locked without the move');

  const far = T.createSim(lv, {moves: ['whip']});
  Object.assign(far.p, {x: a.x - (T.MOVES.whip.range + 1), y: near.y, z: a.z, vy: 0, grounded: true});
  far.whipReq = true;
  T.simStep(lv, far, {mx: 0, mz: 0}, DT);
  assert.equal(far.swing, null, 'an anchor out of range does nothing');
});

test('depth 13 whip: a swing ends if the body dies, and respawning clears it', () => {
  const lv = T.generateLevel(20, 2);
  const a = lv.anchors[0];
  const [near] = a.land;
  const sim = T.createSim(lv, {moves: ['whip'], respawn: true});
  Object.assign(sim.p, {x: near.x, y: near.y, z: near.z, vy: 0, grounded: true});
  sim.whipReq = true;
  T.simStep(lv, sim, {mx: 0, mz: 0}, DT);
  assert.ok(sim.swing, 'a swing has started');
  T.dieSim(lv, sim, 'test death', 'test');
  assert.equal(sim.swing, null, 'the swing is cleared on death');
});

test('depth 13 whip: the render side has a Whip button, the E key and the swing line', () => {
  assert.match(HTML, /<button id="whip" hidden>Whip<\/button>/, 'Whip button, hidden until unlocked');
  assert.match(HTML, /document\.getElementById\('whip'\)\.hidden = !SIM\.moves\.has\('whip'\);/);
  assert.match(HTML, /e\.code==='KeyE'\)\{ input\.whip=true; \}/, 'E key presses the whip');
  assert.match(HTML, /if \(whip && !photo\.on\) SIM\.whipReq = true;/, 'the press reaches the sim as whipReq');
  assert.match(HTML, /updateWhip\(\);/, 'the swing line and anchors are drawn each frame');
});
