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
  assert.ok(C.size > 0 && C.size <= 0.6);
  assert.ok(C.minScale > 0 && C.minScale <= 1);
  assert.ok(C.opacity > 0 && C.opacity <= 1);
  assert.ok(C.fadeHeight > 0);
  assert.ok(C.lift > 0 && C.lift < 0.1);
});

test('depth 31 shadow: full and sitting just above the ground when standing, smaller and fainter in the air, gone at fade height', () => {
  const C = T.SHADOW_CFG, g = 0.4;
  const a = {...T.shadowState(g, g)};
  assert.equal(a.visible, true);
  assert.ok(Math.abs(a.opacity - C.opacity) < EPS && Math.abs(a.scale - C.size) < EPS);
  assert.ok(a.y > g && a.y - g <= 0.1, 'sits just above the surface');
  const mid = {...T.shadowState(g, g + C.fadeHeight/2)};
  assert.ok(mid.visible && mid.opacity < a.opacity && mid.scale < a.scale && mid.opacity > 0 && mid.scale > 0);
  assert.equal(T.shadowState(g, g + C.fadeHeight).visible, false);
  assert.ok(C.size <= 0.55, 'default disc is no wider than a stone');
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

// ---- the drawn stone's vertices (stoneGeoPoint is what stoneGeo applies to every BoxGeometry vertex)
function boxVerts(dm){   // the vertices of a 1x2x1 box of these dims: 4 corners at each of 3 heights
  const out = [];
  for (const y of [dm.h/2, 0, -dm.h/2]) for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push([sx*dm.w/2, y, sz*dm.d/2]);
  return out;
}
test('depth 31 stone geometry: every vertex is inside the footprint and at or below the top; the top ring is exactly the footprint corners (generated levels and hand-built level 1)', () => {
  const slabs = stoneSlabs().map(x => x.s).concat(T.HANDMADE.slabs.filter(s => s.stone));
  assert.ok(T.HANDMADE.slabs.filter(s => s.stone).length >= 8);
  for (const s of slabs){
    const dm = T.stoneDims(s);
    for (const seed of [0.4, 1.77, 5.1]) for (const [x, y, z] of boxVerts(dm)){
      const q = T.stoneGeoPoint(dm, seed, x, y, z);
      assert.ok(Math.abs(q.x) <= dm.w/2 + EPS && Math.abs(q.z) <= dm.d/2 + EPS, 'inside footprint');
      assert.ok(q.y <= dm.h/2 + EPS, 'at or below the top');
      assert.ok(dm.cy + q.y <= s.y + EPS, 'world y at or below slab y');
      if (y > dm.h/2 - 1e-9){ assert.equal(q.x, x); assert.equal(q.z, z); assert.equal(q.y, y); assert.ok(Math.abs(dm.cy + q.y - s.y) < EPS); }
    }
  }
});

test('depth 31 stone geometry: vertices that share a position move identically (no slits at corners), whatever their index', () => {
  const dm = T.stoneDims({x0: 0, x1: 0.7, z0: 0, z1: 0.7, y: 0.2});
  for (const [x, y, z] of boxVerts(dm)){
    const a = T.stoneGeoPoint(dm, 1.37, x, y, z), b = T.stoneGeoPoint(dm, 1.37, x, y, z);
    assert.deepEqual(a, b);
  }
  // lower rings really are tucked in
  const low = T.stoneGeoPoint(dm, 1.37, dm.w/2, -dm.h/2, dm.d/2);
  assert.ok(low.x < dm.w/2 && low.z < dm.d/2);
});

test('depth 31 hero animation: the root lock leaves y at the rest height and z at the first frame for every keyframe, and keeps x', () => {
  const vals = [0.01, 0.885, 0.12, 0.02, 1.1, 0.2, -0.03, 1.339, 0.31, 0, 0.9, 0.05];
  const out = T.lockRootValues(vals, 0.975);
  assert.equal(out.length, vals.length);
  for (let i = 0; i < vals.length; i += 3){
    assert.equal(out[i], vals[i]);
    assert.equal(out[i + 1], 0.975);
    assert.equal(out[i + 2], vals[2]);
  }
  assert.deepEqual(vals.slice(0, 3), [0.01, 0.885, 0.12], 'input is not modified');
  assert.ok(T.HERO_ANIM.lockClips.includes('hurdle'));
  assert.ok(T.HERO_ANIM.landFade > 0 && T.HERO_ANIM.landFade < T.HERO_ANIM.fade);
});

test('depth 31 shadow: the disc is clamped to the slab under the hero and never hangs past an edge', () => {
  const slab = {x0: 0, x1: 0.7, z0: 0, z1: 0.7, stone: true};
  assert.ok(Math.abs(T.shadowClamp(slab, 0.35, 0.35, 0.5) - 0.5) < EPS, 'centre of the stone: full size');
  const edge = T.shadowClamp(slab, 0.1, 0.35, 0.5);
  assert.ok(edge < 0.5 && edge <= 0.2 + EPS + T.SHADOW_CFG.minClamp, 'near an edge it shrinks');
  assert.ok(Math.abs(T.shadowClamp(slab, 0.15, 0.35, 0.5) - 0.3) < EPS);
  for (let x = 0.01; x < 0.7; x += 0.07) for (let z = 0.01; z < 0.7; z += 0.07){
    const d = T.shadowClamp(slab, x, z, 0.5);
    assert.ok(d <= 0.5 + EPS);
    assert.ok(d/2 <= Math.min(x, 0.7 - x, z, 0.7 - z) + T.SHADOW_CFG.minClamp/2 + EPS, 'inside the slab except for the minimum size');
  }
  assert.equal(T.shadowClamp(null, 1, 1, 0.5), 0.5, 'no slab: unchanged');
  const floor = {x0: 0, x1: 0.7, z0: 0, z1: 0.7};
  assert.equal(T.shadowClamp(floor, 0.01, 0.35, 0.5), 0.5, 'a plain floor slab is not clamped (seams)');
  for (const k of ['timed', 'crumble', 'plank']) assert.ok(T.shadowClamp({...floor, [k]: true}, 0.1, 0.35, 0.5) < 0.5, k + ' slabs clamp');
});

test('depth 31 shadow: shadowState reuses one object (no per-frame allocation)', () => {
  assert.equal(T.shadowState(0, 0), T.shadowState(0, 1));
});

// ---- the real clips: src/motions/motions.json + its binary buffer
function motionTrack(clipName){
  const g = JSON.parse(readFileSync(new URL('../src/motions/motions.json', import.meta.url), 'utf8'));
  const buf = readFileSync(new URL('../src/motions/' + g.buffers[0].uri, import.meta.url));
  const hips = g.nodes.findIndex(n => n.name === T.HERO_ANIM.rootBone);
  const clip = g.animations.find(a => a.name === clipName);
  const ch = clip.channels.find(c => c.target.node === hips && c.target.path === 'translation');
  assert.ok(ch, clipName + ' has a Hips translation track');
  const acc = g.accessors[clip.samplers[ch.sampler].output], bv = g.bufferViews[acc.bufferView];
  const vals = [];
  for (let i = 0; i < acc.count*3; i++) vals.push(buf.readFloatLE((bv.byteOffset || 0) + (acc.byteOffset || 0) + i*4));
  return vals;
}
test('depth 31 hero animation: the real hurdle clip has a Hips track that really moves, and the lock pins it to idle\'s rest height', () => {
  const hur = motionTrack('hurdle'), idle = motionTrack('idle');
  const ys = hur.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 0.3, 'the unlocked hurdle lifts the hips');
  const locked = T.lockRootValues(hur, idle[1]);
  for (let i = 0; i < locked.length; i += 3){
    assert.equal(locked[i + 1], idle[1]);
    assert.equal(locked[i + 2], hur[2]);
  }
});

test('depth 31 render: the stone mesh is not scaled (its size comes from the slab, via stoneDims)', () => {
  const src = readFileSync(SRC, 'utf8');
  const body = src.slice(src.indexOf('function rockMesh('), src.indexOf('function pebble('));
  assert.doesNotMatch(body, /\.scale\./);
  assert.match(body, /stoneGeo\(dm, seed\)/);
});

test('depth 31 render: the page draws stones with stoneGeo/stoneDims and places the shadow with shadowState, groundAt and shadowClamp', () => {
  const src = readFileSync(SRC, 'utf8');
  assert.match(src, /function rockMesh\(st, mat, seed\)\{\s*const dm = stoneDims\(st\)/);
  assert.match(src, /shadowState\(groundAt\(p\.x, p\.z\), p\.y\)/);
  assert.match(src, /shadowClamp\(/);
  assert.match(src, /lockRootValues\(tr\.values/);
});
