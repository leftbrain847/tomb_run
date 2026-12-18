// J's UAT 2026-12-18: the boomerang killed attackers that had fallen to the floor below.
// The hit test must need real vertical overlap and no floor slab between boomerang and attacker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, SRC } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HAND = T.HANDMADE;
const C = () => T.BOOMERANG_CFG;
const slab = (y, x0 = -20, x1 = 20, z0 = -20, z1 = 20) => ({x0, x1, z0, z1, y});
// a level whose floors are exactly the given slabs; the sim is made from it so slab state (gone, timed) is real
const world = (slabs) => { const lv = {...HAND, slabs}; return {lv, sim: T.createSim(lv, {respawn: true})}; };
const hit = (w, b, a) => T.boomerangHitSim(w.lv, w.sim, b.x, b.y, b.z, {alive: true, ...a});

test('boomerang floor: the config is one object with sizes the rule needs', () => {
  assert.ok(C().radius > 0 && C().height > 0 && C().hitR > 0);
});

test('boomerang floor: an attacker on the same floor is still hit', () => {
  const w = world([slab(0)]);
  assert.equal(hit(w, {x: 0, y: 1.3, z: 0}, {x: 0.5, z: 0}), true, 'same floor, 0.5 m away');
  assert.equal(hit(w, {x: 0, y: 1.3, z: 0}, {x: 1.5, z: 0}), false, 'flat reach unchanged: 1.5 m is a miss');
});

test('boomerang floor: an attacker that fell to a lower floor is not hit', () => {
  // the hero's floor at y 0 covers x < 5, the lower floor (y -4) lies beyond; the flat distance is under 1 m
  const w = world([slab(0, -20, 5), slab(-4, 5, 20)]);
  const b = {x: 4.8, y: 1.3, z: 0};
  assert.equal(hit(w, b, {x: 5.4, z: 0}), false, 'over the lower floor, 0.6 m away flat: not hit');
  assert.equal(hit(w, b, {x: 4.4, z: 0}), true, 'over the hero\'s floor, same distance: hit');
});

test('boomerang floor: an attacker straight below, a floor slab between, is not hit even when vertically close', () => {
  // a slab at y 0 covers the spot; the attacker's feet are 1 m under it (body to 0.8), the boomerang at 0.9 overlaps in height
  const w = world([slab(0), slab(-1.0, 0, 3, -3, 3)]);
  const b = {x: 1, y: 0.9, z: 0};
  const a = {x: 1.5, z: 0, y: -1.0};
  assert.ok(b.y - C().radius < a.y + C().height, 'precondition: the heights overlap');
  assert.equal(hit(w, b, a), false, 'the y 0 slab is between them');
  // the same heights with no slab between: hit
  const open = world([slab(-1.0)]);
  assert.equal(hit(open, b, a), true, 'with no floor between, the overlap is a hit');
});

test('boomerang floor: a falling attacker in the air at the boomerang\'s height can be hit (its y is given)', () => {
  const w = world([slab(-4)]);   // only a far floor below
  const b = {x: 0, y: 1.3, z: 0};
  assert.equal(hit(w, b, {x: 0.4, z: 0, y: 1.0}), true, 'airborne at the boomerang\'s height: hit');
  assert.equal(hit(w, b, {x: 0.4, z: 0, y: -2.5}), false, 'airborne but already 3.8 m lower: not hit');
});

test('boomerang floor: over a pit the attacker is at the pit depth, below the boomerang', () => {
  const w = world([slab(0, -20, 5)]);
  assert.equal(T.attackerFeetY(w.lv, w.sim, {x: 8, z: 0}), C().pitY);
  assert.equal(hit(w, {x: 7.6, y: 1.3, z: 0}, {x: 8, z: 0}), false);
});

test('boomerang floor: a stair slab counts at its own height (the floor under a stair attacker is not a floor between)', () => {
  const w = world([{x0: -5, x1: 5, z0: -8, z1: 0, stair: true, y: 0}]);
  const feet = T.groundAtSim(w.lv, w.sim, 0, -1.5);
  assert.equal(hit(w, {x: 0, y: feet + 1.3, z: -1.0}, {x: 0, z: -1.5}), true);
});

test('boomerang floor: a dead attacker is never hit, and the game uses this rule', () => {
  const w = world([slab(0)]);
  assert.equal(T.boomerangHitSim(w.lv, w.sim, 0, 1.3, 0, {x: 0, z: 0, alive: false}), false);
  const html = readFileSync(SRC, 'utf8');
  const fn = html.slice(html.indexOf('function updateBoomerang'), html.indexOf('function updateOcclusion'));
  assert.ok(fn.includes('boomerangHitSim('), 'updateBoomerang calls the shared hit rule');
  assert.ok(!/Math\.hypot\(boom\.x-attacker\.x, boom\.z-attacker\.z\)\s*<\s*1\.0/.test(fn), 'the flat x/z-only test is gone');
});

// the old rule, copied from release_uat's updateBoomerang: Math.hypot(boom.x-attacker.x, boom.z-attacker.z) < 1.0 (x and z only)
const oldHit = (b, a) => Math.hypot(b.x - a.x, b.z - a.z) < 1.0;

test('boomerang floor: fails before, passes after (the old flat rule hits the lower-floor attacker, the new rule misses)', () => {
  const w = world([slab(0, -20, 5), slab(-4, 5, 20)]);
  const b = {x: 4.8, y: 1.3, z: 0}, a = {x: 5.4, z: 0};
  assert.equal(oldHit(b, a), true, 'old rule: a hit');
  assert.equal(hit(w, b, a), false, 'new rule: a miss');
});

test('boomerang floor: a throw while jumping still flies at body height over the floor and hits a same-floor attacker', () => {
  const w = world([slab(0, -20, 5), slab(-4, 5, 20)]);
  const hero = {x: 0, y: 1.45, z: 0};   // near the top of a jump
  const by = T.boomerangThrowY(w.lv, w.sim, hero);
  assert.equal(by, C().throwY, 'anchored to the floor under the hero');
  assert.equal(hit(w, {x: 0, y: by, z: 0}, {x: 0.6, z: 0}), true, 'same-floor attacker hit');
  assert.equal(hit(w, {x: 4.8, y: by, z: 0}, {x: 5.4, z: 0}), false, 'lower-floor attacker still missed');
  assert.equal(T.boomerangThrowY(w.lv, w.sim, {x: 8, y: 1.45, z: 0}), -4 + C().throwY, 'over the lower floor it anchors to that floor');
  assert.equal(T.boomerangThrowY(w.lv, w.sim, {x: 30, y: 2, z: 0}), 2 + C().throwY, 'over a pit it falls back to his y');
});
