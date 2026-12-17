// depth item 15: hidden rooms. A generated level may have one cracked side wall with an alcove behind it. The wall blocks
// until it opens (a whip press or a jump while sliding in reach, or three bumps); the alcove gems are picked up after.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DT = 0.05;

// interior overlap of two axis-aligned rects, grown by m
const clash = (a, b, m = 0) => a.x0 < b.x1 + m && b.x0 < a.x1 + m && a.z0 < b.z1 + m && b.z0 < a.z1 + m;
const secretLevels = () => {
  const out = [];
  for (let N = 3; N <= 40; N++) for (const seed of SEEDS) {
    const lv = T.generateLevel(N, seed);
    if (lv.secrets.length) out.push({N, seed, lv});
  }
  return out;
};

test('depth 15 hidden: the config matches the step file numbers', () => {
  assert.equal(T.SECRETS.minLevel, 3);
  assert.equal(T.SECRETS.chance(10), 0.25);
  assert.equal(T.SECRETS.chance(100), 0.6);
  assert.deepEqual(T.SECRETS.gemCount, [2, 4]);
  assert.equal(T.SECRETS.bumpsToOpen, 3);
});

test('depth 15 hidden: levels below minLevel never get a hidden room', () => {
  for (const N of [1, 2]) for (const seed of SEEDS) {
    assert.deepEqual(T.generateLevel(N, seed).secrets, [], `N=${N} seed=${seed}`);
  }
});

test('depth 15 hidden: some generated levels have one, and each has one secret at most', () => {
  const levels = secretLevels();
  assert.ok(levels.length > 20, `expected many levels with a hidden room, got ${levels.length}`);
  for (const {lv} of levels) assert.equal(lv.secrets.length, 1);
});

test('depth 15 hidden: the alcove never overlaps another room or alcove', () => {
  for (const {N, seed, lv} of secretLevels()) {
    const s = lv.secrets[0];
    const own = `room_${s.room}`;
    const alc = s.bounds;
    for (const b of lv.bounds) {
      if (b.name === 'secret' || b.name === own) continue;
      assert.ok(!clash(alc, b, 0), `N=${N} seed=${seed}: alcove clashes with ${b.name}`);
    }
  }
});

test('depth 15 hidden: the alcove gems sit on the alcove floor, beyond the pickup radius from the wall', () => {
  for (const {N, seed, lv} of secretLevels()) {
    const s = lv.secrets[0];
    const y0 = lv.rooms[s.room].base;
    assert.ok(s.gems.length >= 2 && s.gems.length <= 4, `N=${N} seed=${seed}: gem count`);
    for (const g of s.gems) {
      const onAlcove = lv.slabs.some(sl => g.x >= sl.x0 && g.x <= sl.x1 && g.z >= sl.z0 && g.z <= sl.z1 && Math.abs(sl.y - y0) < 1e-6);
      assert.ok(onAlcove, `N=${N} seed=${seed}: gem ${g.id} is not over the alcove floor`);
      assert.ok(Math.abs(g.y - (y0 + T.SECRETS.gemY)) < 1e-9, `N=${N} seed=${seed}: gem height`);
      const dWall = T.segDist(g.x, g.z, s.a, s.b);
      assert.ok(dWall > T.GEMS.R, `N=${N} seed=${seed}: gem ${g.id} is within pickup reach of the wall`);
    }
  }
});

test('depth 15 hidden: the level stays finishable with the wall closed', () => {
  for (const {N, seed, lv} of secretLevels()) {
    assert.ok(T.routeOK(lv), `N=${N} seed=${seed}: routeOK fails with a hidden room`);
  }
});

test('depth 15 hidden: a closed wall blocks a walker, and an opened wall lets them through', () => {
  for (const {N, seed, lv} of secretLevels().slice(0, 6)) {
    const s = lv.secrets[0];
    const mid = {x: (s.a.x + s.b.x)/2, z: (s.a.z + s.b.z)/2};
    const inAlcove = {x: mid.x + s.n.x*0.2, z: mid.z + s.n.z*0.2};
    const sim = T.createSim(lv);
    assert.equal(T.canMoveSim(lv, sim, inAlcove.x, inAlcove.z, true), false, `N=${N} seed=${seed}: closed wall must block`);
    sim.opened.add(s.id);
    assert.equal(T.canMoveSim(lv, sim, inAlcove.x, inAlcove.z, true), true, `N=${N} seed=${seed}: opened wall must let the hero in`);
  }
});

test('depth 15 hidden: three bumps into the wall open it, and one long push counts once', () => {
  const {lv} = secretLevels()[0];
  const s = lv.secrets[0];
  const mid = {x: (s.a.x + s.b.x)/2, z: (s.a.z + s.b.z)/2};
  const sim = T.createSim(lv);
  sim.p = {x: mid.x - s.n.x*0.6, y: lv.rooms[s.room].base, z: mid.z - s.n.z*0.6, vy: 0, grounded: true};
  const push = {mx: s.n.x, mz: s.n.z, jump: false};
  const rest = {mx: 0, mz: 0, jump: false};
  T.secretStepSim(lv, sim, push); T.secretStepSim(lv, sim, push); T.secretStepSim(lv, sim, push);
  assert.equal(sim.bumps[s.id], 1, 'a held push is one bump');
  assert.equal(sim.opened.has(s.id), false);
  T.secretStepSim(lv, sim, rest); T.secretStepSim(lv, sim, push);
  T.secretStepSim(lv, sim, rest); T.secretStepSim(lv, sim, push);
  assert.equal(sim.opened.has(s.id), true, 'third bump opens it');
});

test('depth 15 hidden: a whip press in reach opens it only with the whip move', () => {
  const {lv} = secretLevels()[0];
  const s = lv.secrets[0];
  const mid = {x: (s.a.x + s.b.x)/2, z: (s.a.z + s.b.z)/2};
  const place = sim => { sim.p = {x: mid.x - s.n.x*0.6, y: lv.rooms[s.room].base, z: mid.z - s.n.z*0.6, vy: 0, grounded: true}; return sim; };
  const none = place(T.createSim(lv, {moves: []}));
  T.secretStepSim(lv, none, {whip: true, mx: 0, mz: 0});
  assert.equal(none.opened.has(s.id), false, 'no whip move, no opening');
  const whip = place(T.createSim(lv, {moves: ['whip']}));
  T.secretStepSim(lv, whip, {whip: true, mx: 0, mz: 0});
  assert.equal(whip.opened.has(s.id), true, 'whip in reach opens the wall');
});

test('depth 15 hidden: a jump while sliding in reach opens it, a jump while walking does not', () => {
  const {lv} = secretLevels()[0];
  const s = lv.secrets[0];
  const mid = {x: (s.a.x + s.b.x)/2, z: (s.a.z + s.b.z)/2};
  const place = sim => { sim.p = {x: mid.x - s.n.x*0.6, y: lv.rooms[s.room].base, z: mid.z - s.n.z*0.6, vy: 0, grounded: true}; return sim; };
  const walk = place(T.createSim(lv, {moves: ['slide']}));
  T.secretStepSim(lv, walk, {jump: true, mx: 0, mz: 0});
  assert.equal(walk.opened.has(s.id), false, 'a plain jump does not open it');
  const slide = place(T.createSim(lv, {moves: ['slide']}));
  slide.slideT = 0.3;
  T.secretStepSim(lv, slide, {jump: true, mx: 0, mz: 0});
  assert.equal(slide.opened.has(s.id), true, 'a jump while sliding opens it');
});

test('depth 15 hidden: after the wall opens, a hero walks in and picks up the alcove gems', () => {
  for (const {N, seed, lv} of secretLevels().slice(0, 6)) {
    const s = lv.secrets[0];
    const sim = T.createSim(lv);
    sim.opened.add(s.id);
    for (const g of s.gems) {
      sim.p = {x: g.x, y: g.y, z: g.z, vy: 0, grounded: true};
      T.secretStepSim(lv, sim, {mx: 0, mz: 0});
      assert.ok(sim.secretGot.has(g.id), `N=${N} seed=${seed}: gem ${g.id} not picked up after opening`);
    }
  }
});

test('depth 15 hidden: alcove gems are not picked up through a closed wall', () => {
  const {lv} = secretLevels()[0];
  const s = lv.secrets[0];
  const sim = T.createSim(lv);
  const g = s.gems[0];
  sim.p = {x: g.x, y: g.y, z: g.z, vy: 0, grounded: true};
  T.secretStepSim(lv, sim, {mx: 0, mz: 0});
  assert.equal(sim.secretGot.size, 0);
});

test('depth 15 hidden: secretStepSim does nothing on a level without a hidden room', () => {
  const lv = T.generateLevel(1, 1);
  const sim = T.createSim(lv);
  T.secretStepSim(lv, sim, {mx: 1, mz: 0, jump: true}, DT);
  assert.equal(sim.opened.size, 0);
});
