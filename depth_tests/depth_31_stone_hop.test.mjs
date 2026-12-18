// Stone hopping (J's UAT, 2026-12-18): the drawn stones and the hero must match what the sim collides with, feet snap to the
// surface on landing, and a soft shadow under the hero shows where he will land.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, SRC } from '../tests/helpers/tomb.mjs';
const T = loadTomb();
const EPS = 1e-6;

function stoneSlabs(){
  const out = [];
  for (let N = 2; N <= 20; N++) for (let seed = 1; seed <= 5; seed++){
    const lv = T.generateLevel(N, seed);
    lv.slabs.forEach((s, i) => { if (s.stone) out.push({lv, s, i, N, seed}); });
  }
  return out;
}

test('depth 31 stones: generated levels have stone slabs to check', () => {
  assert.ok(stoneSlabs().length > 50);
});

test('depth 31 stones: the drawn stone has exactly its slab footprint and top, for every stone slab (N 2..20, seeds 1..5)', () => {
  for (const {s, N, seed} of stoneSlabs()){
    const d = T.stoneDims(s), tag = ` (N${N} seed${seed})`;
    assert.ok(Math.abs(d.w - (s.x1 - s.x0)) < EPS, 'width' + tag);
    assert.ok(Math.abs(d.d - (s.z1 - s.z0)) < EPS, 'depth' + tag);
    assert.ok(Math.abs(d.cx - (s.x0 + s.x1)/2) < EPS && Math.abs(d.cz - (s.z0 + s.z1)/2) < EPS, 'centre' + tag);
    assert.ok(Math.abs(d.cy + d.h/2 - s.y) < EPS, 'top face y equals the slab top' + tag);
    assert.ok(Math.abs(d.top - s.y) < EPS, 'top' + tag);
    assert.ok(d.h > 0);
  }
});

test('depth 31 stones: collision matches the drawn rectangle, so a point just inside any drawn corner is ground at the top and just outside is not', () => {
  const k = 1e-3;
  for (const {lv, s, i} of stoneSlabs()){
    const d = T.stoneDims(s), sim = T.createSim(lv, {respawn: false});
    const x0 = d.cx - d.w/2, x1 = d.cx + d.w/2, z0 = d.cz - d.d/2, z1 = d.cz + d.d/2;
    for (const [x, z] of [[x0 + k, z0 + k], [x1 - k, z0 + k], [x0 + k, z1 - k], [x1 - k, z1 - k], [d.cx, d.cz]]){
      if (T.slabIndexAt(lv, sim, x, z) !== i) continue;     // another slab overlaps this spot; not this stone's corner
      assert.equal(T.groundAtSim(lv, sim, x, z), d.top);
    }
    for (const [x, z] of [[x0 - k, d.cz], [x1 + k, d.cz], [d.cx, z0 - k], [d.cx, z1 + k]]){
      if (T.slabIndexAt(lv, sim, x, z) >= 0) continue;
      assert.equal(T.groundAtSim(lv, sim, x, z), null);
    }
  }
});

test('depth 31 stones: a falling hero over a stone lands with feet exactly on its top, even at the edge of the footprint', () => {
  let landings = 0;
  for (const {lv, s, i} of stoneSlabs().filter((_, n) => n % 7 === 0)){
    const d = T.stoneDims(s), sim = T.createSim(lv, {respawn: false});
    if (s.crumble) continue;                                    // keep the stone from crumbling under the test
    for (const [dx, dz] of [[0, 0], [0.34, 0.34], [-0.34, 0.34], [0.34, -0.34], [-0.34, -0.34]]){
      const x = d.cx + dx, z = d.cz + dz;
      if (T.slabIndexAt(lv, sim, x, z) !== i) continue;
      Object.assign(sim.p, {x, z, y: d.top + 0.35, vy: -2, grounded: false});
      for (let n = 0; n < 20 && !sim.p.grounded; n++) T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, 1/60);
      assert.equal(sim.p.grounded, true);
      assert.equal(sim.p.y, d.top, 'feet y is exactly the stone top');
      landings++;
    }
  }
  assert.ok(landings > 20);
});

test('depth 31 stones: the landing catch is no more forgiving than before (0.6 above the top and a hero falling slowly is not snapped)', () => {
  const {lv, s} = stoneSlabs().find(x => !x.s.crumble);
  const d = T.stoneDims(s), sim = T.createSim(lv, {respawn: false});
  Object.assign(sim.p, {x: d.cx, z: d.cz, y: d.top + 0.7, vy: -0.1, grounded: false});
  T.simStep(lv, sim, {mx: 0, mz: 0, jump: false}, 1/60);
  assert.equal(sim.p.grounded, false);
  assert.ok(sim.p.y > d.top + 0.6, 'still above the catch height, not pulled down to the stone');
});

test('depth 31 shadow: config is sane', () => {
  const C = T.SHADOW_CFG;
  assert.ok(C.size > 0 && C.size <= 1.2);
  assert.ok(C.minScale > 0 && C.minScale <= 1);
  assert.ok(C.opacity > 0 && C.opacity <= 1);
  assert.ok(C.fadeHeight > 0);
  assert.ok(C.lift > 0 && C.lift < 0.1);
});

test('depth 31 shadow: full and sitting just above the ground when standing, smaller and fainter in the air, gone at fade height', () => {
  const C = T.SHADOW_CFG, g = 0.4;
  const a = T.shadowState(g, g);
  assert.equal(a.visible, true);
  assert.ok(Math.abs(a.opacity - C.opacity) < EPS && Math.abs(a.scale - C.size) < EPS);
  assert.ok(a.y > g && a.y - g <= 0.1, 'sits just above the surface');
  const mid = T.shadowState(g, g + C.fadeHeight/2);
  assert.ok(mid.visible && mid.opacity < a.opacity && mid.scale < a.scale && mid.opacity > 0 && mid.scale > 0);
  assert.equal(T.shadowState(g, g + C.fadeHeight).visible, false);
  let prev = Infinity;
  for (let h = 0; h < C.fadeHeight; h += 0.1){ const o = T.shadowState(g, g + h).opacity; assert.ok(o <= prev + EPS); prev = o; }
});

test('depth 31 shadow: hidden over a pit with no ground below', () => {
  assert.equal(T.shadowState(null, 1).visible, false);
  assert.equal(T.shadowState(undefined, 0).visible, false);
});

test('depth 31 shadow: follows the sim ground, on a stone it sits at the stone top and over the pit gap it is hidden', () => {
  const {lv, s} = stoneSlabs()[0];
  const d = T.stoneDims(s), sim = T.createSim(lv, {respawn: false});
  const on = T.shadowState(T.groundAtSim(lv, sim, d.cx, d.cz), d.top + 0.5);
  assert.ok(on.visible && Math.abs(on.y - (d.top + T.SHADOW_CFG.lift)) < EPS);
  const off = T.shadowState(T.groundAtSim(lv, sim, d.cx + 50, d.cz + 50), 0);
  assert.equal(off.visible, false);
});

test('depth 31 render: the page draws stones from stoneDims and places the shadow with shadowState and groundAt', () => {
  const src = readFileSync(SRC, 'utf8');
  assert.match(src, /function rockMesh\(st, mat, seed\)\{\s*const dm = stoneDims\(st\)/);
  assert.match(src, /shadowState\(groundAt\(p\.x, p\.z\), p\.y\)/);
});
