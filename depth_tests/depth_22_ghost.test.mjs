// depth item 22: ghost racing. The frame runs whole fixed steps, each input is packed (3 bytes, run-length encoded),
// and a stored run replays through a second sim to the same position. The replay test follows the live loop's logic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, pageSource } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = pageSource();
const STEP = T.GHOST_CFG.step;

// a small seeded generator for the round-trip inputs
function lcg(seed){ let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

test('depth 22 ghost: fixed steps add up to the elapsed time at 60, 30 and irregular frame rates', () => {
  let acc = 0, n = 0;
  for (let f = 0; f < 60; f++) { const r = T.fixedSteps(acc, 1/60); n += r.n; acc = r.acc; }
  assert.equal(n, 60); assert.ok(Math.abs(acc) < 1e-6);
  acc = 0; n = 0;
  for (let f = 0; f < 30; f++) { const r = T.fixedSteps(acc, 1/30); n += r.n; acc = r.acc; }
  assert.equal(n, 60);
  acc = 0; n = 0; let total = 0;
  const dts = [1/144, 0.05, 1/45, 0.011, 0.03];
  for (let f = 0; f < 500; f++) { const dt = dts[f % dts.length]; total += dt; const r = T.fixedSteps(acc, dt); n += r.n; acc = r.acc; }
  assert.ok(Math.abs(n * STEP + acc - total) < 1e-6, 'steps plus the carry equal the total time');
});

test('depth 22 ghost: a short frame runs no step and carries its time over', () => {
  assert.deepEqual(T.fixedSteps(0, 0), {n: 0, acc: 0});
  const r = T.fixedSteps(0, 0.02);
  assert.equal(r.n, 1);
  assert.ok(Math.abs(r.acc - (0.02 - STEP)) < 1e-12);
  assert.equal(T.fixedSteps(0, 0.05).n, 3, 'the 50 ms frame cap gives three steps');
});

test('depth 22 ghost: packing quantises movement to int8 and keeps the flags', () => {
  assert.deepEqual(T.packInput({mx: 1, mz: -1}), [127, 129, 0]);
  assert.deepEqual(T.packInput({mx: 0, mz: 0, jump: true, slide: true, whip: true}), [0, 0, 7]);
  const u = T.unpackInput(T.packInput({mx: -1, mz: 0.5, jump: true}));
  assert.equal(u.mx, -1); assert.ok(Math.abs(u.mz - 64/127) < 1e-12);
  assert.equal(u.jump, true); assert.equal(u.slide, false); assert.equal(u.whip, false);
  assert.equal(T.packInput({mx: 9, mz: -9}).join(','), [127, 129, 0].join(','), 'out-of-range input is clamped');
});

test('depth 22 ghost: encode and decode round-trip random inputs, including long still runs', () => {
  const rnd = lcg(22);
  for (let trial = 0; trial < 20; trial++) {
    const steps = [];
    const len = Math.floor(rnd() * 900);
    while (steps.length < len) {
      const pk = T.packInput({mx: rnd()*2-1, mz: rnd()*2-1, jump: rnd() < 0.1, slide: rnd() < 0.05, whip: rnd() < 0.02});
      const reps = rnd() < 0.2 ? 1 + Math.floor(rnd() * 400) : 1;   // runs longer than 255 are split
      for (let r = 0; r < reps && steps.length < len; r++) steps.push(pk);
    }
    assert.deepEqual(T.decodeGhost(T.encodeGhost(steps)), steps, `trial ${trial}`);
  }
  assert.equal(T.encodeGhost([]), '');
  assert.deepEqual(T.decodeGhost(''), []);
});

test('depth 22 ghost: a still run compresses to one run per 255 steps', () => {
  const still = T.packInput({mx: 0, mz: 0});
  const steps = Array.from({length: 600}, () => still);
  assert.equal(T.encodeGhost(steps).length, 16, '600 identical steps are three runs of four bytes: 12 bytes, 16 base64 chars');
});

test('depth 22 ghost: malformed saved data is rejected, not replayed', () => {
  assert.equal(T.ghostFromSave(null), null);
  assert.equal(T.ghostFromSave({t: 0, data: 'AAAA', relics: [], moves: [], mode: 'normal'}), null);
  assert.equal(T.ghostFromSave({t: 5, data: 'AAAA', relics: [], moves: [], mode: 'nope'}), null);
  assert.equal(T.ghostFromSave({t: 5, data: 'AAA', relics: [], moves: [], mode: 'normal'}), null, 'bad length');
  assert.equal(T.ghostFromSave({t: 5, data: 'A!AA', relics: [], moves: [], mode: 'normal'}), null, 'bad character');
  const ok = T.ghostFromSave({t: 5, data: T.encodeGhost([T.packInput({mx: 1})]), relics: ['x'], moves: [], mode: 'normal'});
  assert.equal(ok.steps.length, 1); assert.equal(ok.t, 5);
});

test('depth 22 ghost: a run replaces the stored ghost only when it is faster', () => {
  assert.equal(T.ghostIsBetter(undefined, 80), true);
  assert.equal(T.ghostIsBetter({t: 80}, 79.9), true);
  assert.equal(T.ghostIsBetter({t: 80}, 80), false);
  assert.equal(T.ghostIsBetter({t: 80}, 81), false);
});

test('depth 22 ghost: the save keeps the 30 newest records and drops the oldest', () => {
  const g = {};
  for (let i = 0; i < 35; i++) g['k' + i] = {t: 60, date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString()};
  const kept = T.ghostTrim(g);
  assert.equal(Object.keys(kept).length, 30);
  for (let i = 0; i < 5; i++) assert.equal(kept['k' + i], undefined, `k${i} is among the oldest`);
  assert.ok(kept.k34 && kept.k5);
  assert.equal(T.ghostTrim({a: {date: '2026-01-01'}}).a.date, '2026-01-01');
});

// the same loop as the frame: dt split into fixed steps, jump held to the first step, each input packed and recorded
function liveRun(lv, frames, raw){
  const sim = T.createSim(lv, {respawn: true});
  let acc = 0, pendingJump = false;
  const rec = [];
  for (let f = 0; f < frames.length && !sim.won; f++){
    const r = raw(f);
    const fs = T.fixedSteps(acc, frames[f]); acc = fs.acc;
    pendingJump = pendingJump || r.jump;
    for (let i = 0; i < fs.n && !sim.won; i++){
      const pk = T.packInput({mx: r.mx, mz: r.mz, jump: pendingJump && i === 0, slide: false, whip: false});
      rec.push(pk);
      T.simStep(lv, sim, T.unpackInput(pk), STEP);
    }
    if (fs.n > 0) pendingJump = false;
  }
  return {sim, rec};
}

test('depth 22 ghost: a recorded run, saved and replayed, ends at the same position (within 1e-6)', () => {
  const dts = [1/60, 1/30, 1/144, 0.05, 1/45, 0.02];
  for (const [N, seed] of [[3, 5], [6, 4], [12, 3]]) {
    const lv = T.generateLevel(N, seed);
    const frames = Array.from({length: 2400}, (_, f) => dts[f % dts.length]);
    // a scripted walk: it turns, strafes and jumps now and then
    const raw = f => ({mx: Math.sin(f * 0.031) * 0.9, mz: Math.cos(f * 0.017) * 0.9 + 0.2, jump: f % 83 === 0});
    const live = liveRun(lv, frames, raw);
    const steps = T.decodeGhost(T.encodeGhost(live.rec));
    assert.equal(steps.length, live.rec.length, `N${N} seed ${seed}: step count`);
    const replay = T.createSim(lv, {respawn: true});
    for (const pk of steps) T.simStep(lv, replay, T.unpackInput(pk), STEP);
    assert.ok(Math.abs(replay.p.x - live.sim.p.x) < 1e-6, `N${N} x`);
    assert.ok(Math.abs(replay.p.y - live.sim.p.y) < 1e-6, `N${N} y`);
    assert.ok(Math.abs(replay.p.z - live.sim.p.z) < 1e-6, `N${N} z`);
    assert.equal(replay.deaths, live.sim.deaths, `N${N} deaths`);
    assert.equal(replay.won, live.sim.won, `N${N} won`);
  }
});

test('depth 22 ghost: the page runs whole fixed steps, records each one and replays the saved ghost', () => {
  const a = HTML.indexOf('function frame('), b = HTML.indexOf('requestAnimationFrame(frame)', a);
  const body = HTML.slice(a, b);
  assert.ok(body.includes('fixedSteps(simAcc, dt)'), 'the frame uses the accumulator');
  assert.ok(body.includes('runRec.push(pk)'), 'each step is recorded');
  assert.ok(body.includes('simStep(level, SIM, unpackInput(pk), GHOST_CFG.step)'), 'the live sim gets the unpacked input');
  assert.ok(body.includes('ghostStep()') && body.includes('updateGhost()'), 'the ghost moves in lockstep');
  assert.ok(HTML.includes("settings:{muted:false}, ghosts:{}, daily:"), 'the save has a ghosts map');
  const w = HTML.indexOf('function onWin(');
  assert.ok(HTML.slice(w, w + 400).includes('saveGhost();'), 'a win stores the ghost');
  assert.ok(HTML.includes('function saveGhost(){') && HTML.includes('SIM.curses.length'), 'a cursed run is not stored');
  assert.ok(HTML.includes("const TOMB = {GHOST_CFG, fixedSteps"), 'the block exports the ghost helpers');
});
