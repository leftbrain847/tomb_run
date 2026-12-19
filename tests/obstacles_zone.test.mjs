// T2 containment, T3 fair crossing, T4 bites, T5 timing, plus per-kind rules, on each kind's test level.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, KINDS, MIN_LEVEL, TIMED } from './helpers/tomb.mjs';
import { checkContainment } from './helpers/checks.mjs';
import { fairness, careless } from './helpers/bots.mjs';

function kindRules(T, lv, kind, where) {
  const hs = lv.hazards.filter(h => h.room === 1);
  const F = T.FAIR, S = T.PHYS.SPEED;
  if (kind === 'lava' || kind === 'spikes') for (const h of hs) assert.ok(h.u1 - h.u0 <= F.SAFE_JUMP + 1e-6, `${where}: ${kind} strip longer than SAFE_JUMP`);
  if (kind === 'bridge') for (const h of hs) {
    assert.ok(h.planks && h.planks.length >= 2, `${where}: bridge planks`);
    for (const p of h.planks) assert.ok(h.delay >= (p.u1 - p.u0) / S + 0.2 - 1e-9, `${where}: bridge delay too short to run over a plank`);
  }
  if (kind === 'timed_stones') for (const h of hs) {
    assert.ok(h.stones && h.stones.length >= 2, `${where}: timed stones`);
    for (const s of h.stones) assert.ok(s.on >= 0.9 - 1e-9 && s.on < s.period, `${where}: a timed stone is solid for ${s.on}s`);
  }
  if (kind === 'boulder') {
    const h = hs[0], R = lv.rooms[1];
    assert.equal(R.type, 'hall');
    assert.ok(h.radius * 2 >= R.w - 0.2 - 1e-6, `${where}: boulder narrower than the hall`);
    const us = [0.25, ...h.alcoves.map(a => a.u).sort((a, b) => a - b), h.uStart + h.radius + 0.3];
    for (let i = 1; i < us.length; i++) {
      const d = us[i] - us[i - 1];
      assert.ok(d / S + 0.4 <= (h.speed * h.period - d) / h.speed + 1e-9, `${where}: alcoves ${d.toFixed(2)} apart cannot be run between boulders`);
    }
  }
}

function timing(T, kind, h, where) {
  const o = T.OBSTACLES[kind], F = T.FAIR, P = h.period;
  assert.ok(P > 0, `${where}: ${kind} needs a period`);
  const dt = 0.01, n = Math.ceil(3 * P / dt);
  const act = [], wrn = [];
  for (let i = 0; i <= n; i++) { act.push(!!o.active(h, i * dt)); wrn.push(!!o.warn(h, i * dt)); }
  assert.ok(act.some(Boolean), `${where}: ${kind} is never active`);
  for (let i = 1; i <= n; i++) {
    if (act[i] && !act[i - 1]) {
      const from = Math.max(0, i - Math.round(F.TELEGRAPH / dt) + 1);
      if (i - Math.round(F.TELEGRAPH / dt) < 0) continue;
      for (let j = from; j < i; j++) assert.ok(wrn[j], `${where}: ${kind} turns on at t=${(i * dt).toFixed(2)} with less than ${F.TELEGRAPH}s warning`);
    }
  }
  if (kind !== 'arrows') {
    let run = 0, started = false;
    for (let i = 0; i <= n; i++) {
      if (!act[i]) run++;
      else { if (started && run > 0) assert.ok(run * dt >= F.SAFE_WINDOW - 0.011, `${where}: ${kind} safe gap ${(run * dt).toFixed(2)}s`); started = true; run = 0; }
    }
  }
}

let T; try { T = loadTomb(); } catch (e) { test("load the generator block", () => { throw e; }); }
if (T) for (const kind of KINDS) {
  test(`zone: ${kind}`, () => {
    const o = T.OBSTACLES[kind];
    assert.ok(o, `${kind} is not in OBSTACLES`);
    const Ns = [...new Set([MIN_LEVEL[kind], 12, 40])];
    for (const N of Ns) for (let orient = 0; orient < 4; orient++) {
      const want = orient % 2 ? 'hall' : 'room';
      const roomType = o.roomTypes.includes(want) ? want : o.roomTypes[0];
      const seed = 1 + orient + 10 * N;
      const where = `${kind} N=${N} orient=${orient} ${roomType} seed=${seed}`;
      const lv = T.buildTestLevel(kind, N, seed, { orient, roomType });
      assert.equal(lv.N, N, `${where}: level N`);
      assert.equal(lv.rooms[1].type, roomType, `${where}: test room type`);
      const hs = lv.hazards.filter(h => h.room === 1);
      assert.ok(hs.length >= 1 && hs.every(h => h.kind === kind), `${where}: the test room must hold only ${kind}`);
      assert.equal(new Set(hs.map(h => h.group)).size, 1, `${where}: one group per test room`);
      assert.ok(T.routeOK(lv), `${where}: routeOK`);
      for (const h of hs) checkContainment(T, lv, h, where);
      kindRules(T, lv, kind, where);
      if (TIMED.includes(kind)) for (const h of hs) timing(T, kind, h, where);
      const f = fairness(T, lv);
      assert.ok(f.ok, `${where}: no fair crossing from start offsets ${f.fails.join(', ')}s (period ${f.info.P})`);
      const c = careless(T, lv, kind);
      assert.ok(c.runs >= 18, `${where}: careless bot could not start (${c.runs} runs)`);
      assert.ok(c.deaths >= 2, `${where}: ${kind} never bites (${c.deaths}/${c.runs} careless deaths)`);
    }
  });
}
