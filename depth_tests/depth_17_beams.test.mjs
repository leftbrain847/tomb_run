// depth item 17, PR d: light beams. A beam room (own room type) from level 9, only when the level has no block puzzle room.
// The pure part (trace, hero solver, generator) is tested on its own; the level and the sim are tested on generated rooms:
// the solver's path, walked in the sim (bumping mirrors to turn them), lights the receiver, opens the gate and passes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const DT = 1 / 60;
const SRC = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

const cache = new Map();
const levelAt = (N, seed) => { const k = N + ':' + seed; if (!cache.has(k)) cache.set(k, T.generateLevel(N, seed)); return cache.get(k); };
const beamLevels = () => { const out = []; for (let N = 9; N <= 40; N++) for (const seed of SEEDS) { const lv = levelAt(N, seed); if (lv.beams) out.push({N, seed, lv}); } return out; };
// the solver's view of a level's beam room
const planOf = G => ({size: G.size, source: G.source, dir: G.dir, receiver: G.receiver, mirrors: G.mirrors, entry: G.entry, limit: G.limit});

// world point of a grid cell's centre, and the world step of a grid direction
const cellWorld = (G, x, y) => T.RW(G.R, G.u0 + (x + 0.5)*G.c, G.v0 + (y + 0.5)*G.c);
const stepWorld = (R, d) => ({x: R.dir.x*d[0] + R.perp.x*d[1], z: R.dir.z*d[0] + R.perp.z*d[1]});

// walk straight at (tx, tz) with the sim until within 0.12
function steer(lv, sim, tx, tz, maxT = 8){
  for (let i = 0; i < maxT / DT; i++){
    const p = sim.p, dx = tx - p.x, dz = tz - p.z, dist = Math.hypot(dx, dz);
    if (dist < 0.12) break;
    T.simStep(lv, sim, {mx: dx/dist, mz: dz/dist, jump: false}, DT);
    if (sim.dead) return false;
  }
  return Math.hypot(tx - sim.p.x, tz - sim.p.z) < 0.12;
}
// press in a direction until done() holds (or maxT seconds)
function press(lv, sim, dw, done, maxT = 3){
  const len = Math.hypot(dw.x, dw.z), mx = dw.x/len, mz = dw.z/len;
  for (let i = 0; i < maxT / DT; i++){
    if (done()) return true;
    T.simStep(lv, sim, {mx, mz, jump: false}, DT);
    if (sim.dead) return false;
  }
  return done();
}
function enterRoom(lv){
  const G = lv.beams, sim = T.createSim(lv);
  const e = cellWorld(G, G.entry[0], G.entry[1]);
  sim.p = {x: e.x, y: G.R.base, z: e.z, vy: 0, grounded: true};
  return {sim, G};
}

test('depth 17 beams: no beam room below level 9, and none on a level with a block puzzle room', () => {
  assert.equal(T.BEAM.minLevel, 9);
  for (let N = 2; N <= 8; N++) assert.equal(T.BEAM.chance(N), 0, `chance is zero at level ${N}`);
  for (let N = 2; N <= 8; N++) for (const seed of SEEDS) assert.equal(levelAt(N, seed).beams, undefined, `no beam room at level ${N} seed ${seed}`);
  for (let N = 9; N <= 40; N++) for (const seed of SEEDS) {
    const lv = levelAt(N, seed);
    const n = lv.rooms.filter(R => R.type === 'beams').length;
    assert.ok(n <= 1, `at most one beam room at level ${N} seed ${seed}`);
    assert.ok(!(n && lv.puzzle), `no beam room beside a block room at level ${N} seed ${seed}`);
  }
});

test('depth 17 beams: the trace lights the receiver through one mirror, and not with the mirror turned', () => {
  const P = {size: 4, source: [0, 0], dir: [1, 0], receiver: [3, 1], mirrors: [[3, 0]], entry: [0, 3], limit: 20};
  assert.equal(T.beamTrace(P, [0]).lit, true, "'/' turns the beam north onto the receiver");
  assert.equal(T.beamTrace(P, [1]).lit, false, "'\\' turns it south, off the room");
  const pts = T.beamTrace(P, [0]).pts;
  assert.deepEqual(pts[0], [0.5, 0.5]);
  assert.deepEqual(pts[pts.length - 1], [3.5, 1.5], 'the trace ends on the receiver');
});

test('depth 17 beams: the solver bumps the mirror once, from the receiver side, and nothing shorter exists', () => {
  const P = {size: 4, source: [0, 0], dir: [1, 0], receiver: [3, 1], mirrors: [[3, 0]], entry: [0, 3], limit: 20};
  const path = T.solveBeams(P, {p: [0, 3], o: [1]}, 20);
  assert.ok(path, 'solvable');
  assert.equal(path.filter(a => a.rot).length, 1, 'one bump turns the mirror once');
  const last = path[path.length - 1];
  assert.deepEqual(last.d, [1, 0], 'the gate is entered eastwards from the receiver');
  assert.equal(T.solveBeams(P, {p: [0, 3], o: [1]}, 6), null, 'no solution within 6 actions (the walk alone is 7)');
});

test('depth 17 beams: generated rooms are unlit at the start, lit by their solved path, and solvable within the limit', () => {
  let made = 0;
  for (let N = 9; N <= 40; N++) for (const seed of SEEDS) {
    const P = T.makeBeams(N, seed);
    assert.ok(P, `a beam room at level ${N} seed ${seed}`);
    made++;
    assert.ok(P.mirrors.length >= T.BEAM.mirrors.min && P.mirrors.length <= T.BEAM.mirrors.max, `mirror count at ${N}:${seed}`);
    assert.ok(!T.beamTrace(P, P.start).lit, `unlit at the start at ${N}:${seed}`);
    assert.ok(T.beamTrace(P, P.solved).lit, `the solved path lights the receiver at ${N}:${seed}`);
    assert.ok(!P.mirrors.some(m => m[0] === P.entry[0] && m[1] === P.entry[1]), 'the entry is no mirror');
    const path = T.solveBeams(P, {p: P.entry.slice(), o: P.start.slice()}, P.limit);
    assert.ok(path && path.length <= P.limit, `solvable within ${P.limit} at ${N}:${seed}`);
  }
  assert.equal(made, 320);
});

test('depth 17 beams: the same level and seed give the same beam room', () => {
  const {lv} = beamLevels()[0];
  assert.deepEqual(T.generateLevel(lv.N, lv.seed).beams, lv.beams);
  assert.deepEqual(T.makeBeams(lv.N, lv.seed), T.makeBeams(lv.N, lv.seed));
});

test('depth 17 beams: a share of levels from 9 to 40 get a beam room, and the level routes', () => {
  const found = beamLevels();
  assert.ok(found.length >= 10, `${found.length} beam levels`);
  for (const {N, seed, lv} of found){
    assert.ok(T.routeOK(lv), `routeOK at level ${N} seed ${seed}`);
    assert.equal(lv.rooms[lv.beams.room].type, 'beams');
    assert.ok(lv.hazards.every(h => h.room !== lv.beams.room), `no hazard in the beam room at level ${N} seed ${seed}`);
    assert.ok(lv.gems.every(g => { const q = T.beamFrameSim(lv, g.x, g.z); return !(q.u > lv.beams.u0 - 0.5 && q.u < lv.beams.uG + 0.5 && q.v > lv.beams.v0 - 0.5 && q.v < -lv.beams.v0 + 0.5); }), `no gem in the beam room at level ${N} seed ${seed}`);
  }
});

test('depth 17 beams: a mirror bump turns it once per cooldown', () => {
  const {lv} = beamLevels()[0];
  const G = lv.beams, R = G.R, {sim} = enterRoom(lv);
  const m = G.mirrors[0];
  const inside = c => c[0] >= 0 && c[1] >= 0 && c[0] < G.size && c[1] < G.size && !G.mirrors.some(q => q[0] === c[0] && q[1] === c[1]) && !(c[0] === G.source[0] && c[1] === G.source[1]);
  const from = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => ({d, c: [m[0] - d[0], m[1] - d[1]]})).find(e => inside(e.c));
  assert.ok(from, 'the mirror has a free cell beside it');
  const f = cellWorld(G, from.c[0], from.c[1]);
  assert.ok(steer(lv, sim, f.x, f.z, 12), 'walks to the cell beside the mirror');
  const before = sim.beams.o[0], dw = stepWorld(R, from.d);
  assert.ok(press(lv, sim, dw, () => sim.beams.rotations >= 1, 3), 'a press into the mirror rotates it');
  assert.equal(sim.beams.o[0], 1 - before, 'the orientation flips');
  const r = sim.beams.rotations;
  for (let i = 0; i < 0.3 / DT; i++) T.simStep(lv, sim, {mx: dw.x / Math.hypot(dw.x, dw.z), mz: dw.z / Math.hypot(dw.x, dw.z), jump: false}, DT);
  assert.equal(sim.beams.rotations, r, 'a second bump inside the cooldown does nothing');
});

test('depth 17 beams: walking the solver path in the sim turns the mirrors, lights the receiver and passes the gate', () => {
  for (const {N, seed, lv} of beamLevels().slice(0, 12)){
    const G = lv.beams, R = G.R, path = T.solveBeams(planOf(G), {p: G.entry.slice(), o: G.start.slice()}, G.limit);
    assert.ok(path, `solvable at ${N}:${seed}`);
    const {sim} = enterRoom(lv);
    let cur = G.entry.slice(), ok = true, sawLit = false;
    for (const act of path){
      if (act.rot){
        const c = cellWorld(G, cur[0], cur[1]);
        ok = ok && steer(lv, sim, c.x, c.z);
        const before = sim.beams.rotations;
        ok = ok && press(lv, sim, stepWorld(R, act.d), () => sim.beams.rotations > before);
      } else if (cur[0] === G.receiver[0] && cur[1] === G.receiver[1] && act.d[0] === 1 && act.d[1] === 0){
        sawLit = sim.beams.lit || sawLit;
        const beyond = T.RW(R, G.uG + 0.32, (G.gb0 + G.gb1)/2);
        ok = ok && steer(lv, sim, beyond.x, beyond.z, 4);
        break;
      } else {
        const to = [cur[0] + act.d[0], cur[1] + act.d[1]], c = cellWorld(G, to[0], to[1]);
        ok = ok && steer(lv, sim, c.x, c.z);
        cur = to;
      }
      if (!ok) break;
    }
    assert.ok(ok && !sim.dead, `the path is walkable in the sim at ${N}:${seed}`);
    assert.ok(sawLit, `the receiver was lit when the hero reached it at ${N}:${seed}`);
    assert.ok(T.beamFrameSim(lv, sim.p.x, sim.p.z).u > G.uG + 0.2, `the hero is past the gate at ${N}:${seed}`);
  }
});

test('depth 17 beams: the gate stays shut while the beam misses the receiver', () => {
  const {lv} = beamLevels()[0];
  const G = lv.beams, {sim} = enterRoom(lv);
  const r = cellWorld(G, G.receiver[0], G.receiver[1]);
  sim.p = {x: r.x, y: G.R.base, z: r.z, vy: 0, grounded: true};
  sim.beams.o = G.start.slice();
  const beyond = T.RW(G.R, G.uG + 0.32, (G.gb0 + G.gb1)/2);
  steer(lv, sim, beyond.x, beyond.z, 3);
  assert.ok(T.beamFrameSim(lv, sim.p.x, sim.p.z).u < G.uG, 'the unlit gate stops the hero');
  sim.beams.o = G.solved.slice();
  steer(lv, sim, beyond.x, beyond.z, 3);
  assert.ok(T.beamFrameSim(lv, sim.p.x, sim.p.z).u > G.uG, 'the lit gate lets the hero through');
});

test('depth 17 beams: a death starts the room over', () => {
  const {lv} = beamLevels()[0];
  const sim = T.createSim(lv, {respawn: true});
  sim.beams.o = sim.beams.o.map(v => 1 - v);
  T.dieSim(lv, sim, 'test');
  assert.deepEqual(sim.beams.o, lv.beams.start, 'the mirrors are back at their start');
});

test('depth 17 beams: the render and the level wiring are in the page', () => {
  assert.ok(/pickBeamRoom\(N, seed, rooms, brng\)/.test(SRC), 'generateLevel picks a beam room');
  assert.ok(/buildBeamRoom\(lv, rooms\[bi\], bi\)/.test(SRC), 'generateLevel builds it');
  assert.ok(/if \(lv\.beams\) beamStepSim\(lv, sim, mx, mz, dt\)/.test(SRC), 'simStep steps the beams');
  assert.ok(/if \(sim\.beams\) sim\.beams = beamInitSim\(lv\)/.test(SRC), 'a death resets the beams');
  assert.ok(/buildBeamView\(\);\nbuildBossView\(\);/.test(SRC), 'the beam view is built at load');
  assert.ok(/updateBeamView\(\);/.test(SRC), 'the frame updates the beam view');
  assert.ok(/document\.body\.dataset\.beams = /.test(SRC), 'the body carries the mirror count');
});
