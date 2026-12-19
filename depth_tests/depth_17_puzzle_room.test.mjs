// depth item 17, PR c: the block-pushing puzzle is a room in generated levels. At most one per level, from level 9; the
// level routes with the gate open; the solver's path, walked in the sim, opens the gate and the hero passes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DT = 1 / 60;

const cache = new Map();
const levelAt = (N, seed) => { const k = N + ':' + seed; if (!cache.has(k)) cache.set(k, T.generateLevel(N, seed)); return cache.get(k); };
const withPuzzle = () => { const out = []; for (let N = 9; N <= 40; N++) for (const seed of SEEDS) { const lv = levelAt(N, seed); if (lv.puzzle) out.push({N, seed, lv}); } return out; };

// the world point of a grid cell's centre, and the world direction of a cell step
const cellWorld = (G, R, x, y) => T.RW(R, G.u0 + (x + 0.5)*G.c, G.v0 + (y + 0.5)*G.c);
const stepWorld = (R, d) => ({x: R.dir.x*d[0] + R.perp.x*d[1], z: R.dir.z*d[0] + R.perp.z*d[1]});

// walk straight at (tx, tz) with the sim until within 0.12; reports whether the sim stayed alive and the gate was seen open
function steer(lv, sim, tx, tz, maxT = 8){
  let sawOpen = false;
  for (let i = 0; i < maxT / DT; i++){
    const p = sim.p, dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
    if (dist < 0.12) break;
    T.simStep(lv, sim, {mx: dx/dist, mz: dz/dist, jump: false}, DT);
    if (sim.puzzle && sim.puzzle.open) sawOpen = true;
    if (sim.dead) return {ok: false, sawOpen};
  }
  const p = sim.p;
  return {ok: Math.hypot(tx - p.x, tz - p.z) < 0.12, sawOpen};
}
// press into a block with the sim until it has moved off `cell`
function pushFrom(lv, sim, dw, cell){
  const len = Math.hypot(dw.x, dw.z), mx = dw.x/len, mz = dw.z/len;
  for (let i = 0; i < 8 / DT; i++){
    if (!sim.puzzle.blocks.some(b => b[0] === cell[0] && b[1] === cell[1])) return true;
    T.simStep(lv, sim, {mx, mz, jump: false}, DT);
    if (sim.dead) return false;
  }
  return !sim.puzzle.blocks.some(b => b[0] === cell[0] && b[1] === cell[1]);
}
function enterRoom(lv){
  const G = lv.puzzle, R = G.R, sim = T.createSim(lv);
  const e = cellWorld(G, R, G.entry[0], G.entry[1]);
  sim.p = {x: e.x, y: R.base, z: e.z, vy: 0, grounded: true};
  return {sim, R, G};
}

test('depth 17 puzzle room: no puzzle room below level 9, and at most one per level', () => {
  for (let N = 2; N <= 8; N++) for (const seed of SEEDS) assert.equal(levelAt(N, seed).puzzle, undefined, `no puzzle at level ${N} seed ${seed}`);
  assert.equal(T.RULES.puzzleChance(8), 0, 'the chance is zero below level 9');
  for (let N = 9; N <= 40; N++) for (const seed of SEEDS) {
    const n = levelAt(N, seed).rooms.filter(R => R.type === 'puzzle').length;
    assert.ok(n <= 1, `at most one puzzle room at level ${N} seed ${seed}`);
  }
});

test('depth 17 puzzle room: a share of levels from 9 to 40 get one, near the configured chance', () => {
  let total = 0;
  for (let N = 9; N <= 40; N++) for (const seed of SEEDS) total++;
  const share = withPuzzle().length / total;
  assert.ok(share >= 0.25 && share <= 0.5, `share ${share.toFixed(2)} between 0.25 and 0.5`);
});

test('depth 17 puzzle room: every level with one routes with the gate open, and no hazard is in the room', () => {
  const found = withPuzzle();
  assert.ok(found.length > 0);
  for (const {N, seed, lv} of found){
    assert.ok(T.routeOK(lv), `routeOK at level ${N} seed ${seed}`);
    assert.equal(lv.rooms[lv.puzzle.room].type, 'puzzle');
    assert.ok(lv.hazards.every(h => h.room !== lv.puzzle.room), `no hazard in the puzzle room at level ${N} seed ${seed}`);
  }
});

test('depth 17 puzzle room: no gem lies in the room', () => {
  for (const {N, seed, lv} of withPuzzle()){
    const G = lv.puzzle;
    for (const g of lv.gems){
      const q = T.puzzleFrameSim(lv, g.x, g.z);
      const inside = q.u > G.u0 - 0.5 && q.u < G.uG + 0.5 && q.v > G.v0 - 0.5 && q.v < -G.v0 + 0.5;
      assert.ok(!inside, `gem ${g.id} outside the puzzle room at level ${N} seed ${seed}`);
    }
  }
});

test('depth 17 puzzle room: the entry state is solvable within the limit', () => {
  for (const {N, seed, lv} of withPuzzle()){
    const G = lv.puzzle;
    const P = {size: G.S, plates: G.plates, depth: G.depth, gate: [G.S, 1]};
    const path = T.solvePuzzle(P, {p: G.entry, b: G.start}, G.limit);
    assert.ok(path, `solvable from the entry at level ${N} seed ${seed}`);
    assert.ok(path.length <= G.limit, `within ${G.limit} moves at level ${N} seed ${seed}`);
    assert.ok(!G.start.some(b => b[0] === G.entry[0] && b[1] === G.entry[1]), 'no block on the entry cell');
  }
});

test('depth 17 puzzle room: the gate is shut while a plate is bare, and opens when every plate is covered', () => {
  const {N, seed, lv} = withPuzzle()[0];
  const G = lv.puzzle;
  // no blocks: the plates are bare, so the body cannot pass the far face
  const shut = enterRoom(lv);
  shut.sim.puzzle.blocks = [];
  const g1 = cellWorld(G, shut.R, G.S - 1, G.gateRow);
  assert.ok(steer(lv, shut.sim, g1.x, g1.z).ok, 'walks to the gate approach');
  const beyond = T.RW(shut.R, G.uG + 0.32, (G.gb0 + G.gb1)/2);
  steer(lv, shut.sim, beyond.x, beyond.z, 3);
  assert.ok(T.puzzleFrameSim(lv, shut.sim.p.x, shut.sim.p.z).u < G.uG, `the shut gate stops the hero (N ${N} seed ${seed})`);
  // a block on each plate: the gate opens and the body passes
  const open = enterRoom(lv);
  open.sim.puzzle.blocks = G.plates.map(q => q.slice());
  const g2 = cellWorld(G, open.R, G.S - 1, G.gateRow);
  assert.ok(steer(lv, open.sim, g2.x, g2.z).ok, 'walks to the gate approach with the plates covered');
  const r = steer(lv, open.sim, beyond.x, beyond.z, 3);
  assert.ok(r.ok && !open.sim.dead, 'the open gate lets the hero through');
});

test('depth 17 puzzle room: walking the solver path in the sim opens the gate and passes it', () => {
  for (const {N, seed, lv} of withPuzzle().slice(0, 12)){
    const G = lv.puzzle;
    const P = {size: G.S, plates: G.plates, depth: G.depth, gate: [G.S, 1]};
    const path = T.solvePuzzle(P, {p: G.entry, b: G.start}, G.limit);
    const {sim, R} = enterRoom(lv);
    let cur = G.entry.slice(), ok = true, sawOpen = false;
    for (const d of path){
      const to = [cur[0] + d[0], cur[1] + d[1]];
      if (to[0] >= G.S){   // the gate: beyond the far face, with the gate row open
        const beyond = T.RW(R, G.uG + 0.32, (G.gb0 + G.gb1)/2);
        const r = steer(lv, sim, beyond.x, beyond.z);
        sawOpen = sawOpen || r.sawOpen; ok = ok && r.ok;
        break;
      }
      if (sim.puzzle.blocks.some(b => b[0] === to[0] && b[1] === to[1])){
        const c = cellWorld(G, R, cur[0], cur[1]);
        const r0 = steer(lv, sim, c.x, c.z); ok = ok && r0.ok;
        ok = ok && pushFrom(lv, sim, stepWorld(R, d), to);
      }
      const c2 = cellWorld(G, R, to[0], to[1]);
      const r = steer(lv, sim, c2.x, c2.z);
      ok = ok && r.ok;
      if (!ok) break;
      cur = to;
    }
    assert.ok(ok && !sim.dead, `the path is walkable in the sim at level ${N} seed ${seed}`);
    assert.ok(sawOpen, `the gate was open when the hero passed at level ${N} seed ${seed}`);
    assert.ok(T.puzzleFrameSim(lv, sim.p.x, sim.p.z).u > G.uG + 0.2, `the hero is past the gate at level ${N} seed ${seed}`);
  }
});

test('depth 17 puzzle room: a death starts the room over, and the same level gives the same room', () => {
  const {lv} = withPuzzle()[1];
  const sim = T.createSim(lv, {respawn: true});
  sim.puzzle.blocks = [[0, 0]];
  T.dieSim(lv, sim, 'test');
  assert.deepEqual(sim.puzzle.blocks, lv.puzzle.start, 'the blocks are back at their start');
  assert.deepEqual(T.generateLevel(lv.N, lv.seed).puzzle, lv.puzzle, 'the same level and seed give the same room');
});
