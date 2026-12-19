// depth 34: boulder alcoves 1.7 wide, and the hero's body keeps its clearance from alcove side walls (J's OK 2026-12-19:
// the side-wall exemption is gone, the niche widened from 1.4 to 1.7 so the straight alcove-to-alcove run clears both mouth corners).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, segPointDist } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DOC = readFileSync(new URL('../docs/obstacle_rules.md', import.meta.url), 'utf8');
const R = T.PHYS.BODY_R, DT = 0.05;
const lcg = seed => { let s = seed >>> 0; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; };
const wp = (f, u, v) => ({x: f.O.x + f.dir.x*u + f.perp.x*v, z: f.O.z + f.dir.z*u + f.perp.z*v});
function rectDist(b, x, z){
  const L = Math.hypot(b.x2 - b.x1, b.z2 - b.z1) || 1, ux = (b.x2 - b.x1)/L, uz = (b.z2 - b.z1)/L;
  const s = (x - b.x1)*ux + (z - b.z1)*uz, n = -(x - b.x1)*uz + (z - b.z1)*ux;
  return Math.hypot(s < 0 ? -s : s > L ? s - L : 0, Math.max(0, Math.abs(n) - b.half));
}
const boulders = (lv) => lv.hazards.filter(h => h.kind === 'boulder');
function eachBoulderHall(lo, hi, seeds, fn){
  let halls = 0;
  for (let N = lo; N <= hi; N++) for (let seed = 1; seed <= seeds; seed++){
    const lv = T.generateLevel(N, seed);
    for (const h of boulders(lv)){ halls++; fn(lv, h, N, seed); }
  }
  return halls;
}

test('niche width is 1.7 in the config and in the doc, and no alcove is narrower', () => {
  assert.match(HTML, /const BOULDER_CFG = \{ alcoveWidth: 1\.7,/);
  assert.match(DOC, /side niches 1\.0 deep by 1\.7 wide/);
  assert.match(DOC, /Changed 2026-12-19 \(J's OK\)/);
  const halls = eachBoulderHall(9, 60, 20, (lv, h) => h.alcoves.forEach(a => assert.equal(a.width, 1.7)));
  assert.ok(halls > 100, 'boulder halls: ' + halls);
});
test("no wall piece carries an 'alcove' flag and the source has no such exemption left", () => {
  assert.ok(!/w\[6\]\s*===\s*'alcove'/.test(HTML));
  assert.ok(!/mouthTs|atMouth/.test(HTML));
  for (let N = 9; N <= 60; N++) for (let seed = 1; seed <= 20; seed++){
    for (const w of T.generateLevel(N, seed).walls) assert.equal(w.length, 6, `N${N} s${seed}`);
  }
});
test('the straight alcove-to-alcove run keeps BODY_R from both mouth corners of both alcoves (levels 9..60 x seeds 1..20)', () => {
  let runs = 0;
  const halls = eachBoulderHall(9, 60, 20, (lv, h, N, seed) => {
    const hw = h.v1;   // half width of the hall
    for (let k = 0; k + 1 < h.alcoves.length; k++){
      const A = h.alcoves[k], B = h.alcoves[k + 1];
      const p = wp(h.frame, h.stations[k].u, h.stations[k].v), q = wp(h.frame, h.stations[k+1].u, h.stations[k+1].v);
      const corners = [];
      for (const a of [A, B]) for (const du of [-1, 1]) corners.push(wp(h.frame, a.u + du*a.width/2, a.side*hw));
      for (const c of corners) assert.ok(segPointDist(p.x, p.z, q.x, q.z, c.x, c.z) >= R - 1e-9, `N${N} s${seed} hall run ${k}: ${segPointDist(p.x, p.z, q.x, q.z, c.x, c.z).toFixed(3)} from a mouth corner`);
      runs++;
    }
  });
  assert.ok(halls > 100 && runs > 100, `halls ${halls}, runs ${runs}`);
});
test('drawn walls: no legal body point in or around a boulder alcove overlaps a drawn wall box (grid scan, levels 9..40 x seeds 1..8)', () => {
  let pts = 0, halls = 0;
  for (let N = 9; N <= 40; N++) for (let seed = 1; seed <= 8; seed++){
    const lv = T.generateLevel(N, seed);
    if (!boulders(lv).length) continue;
    halls++;
    const sim = T.createSim(lv, {}), boxes = T.wallBoxesSim(lv);
    for (const bd of lv.bounds.filter(b => b.name === 'alcove')){
      for (let x = bd.x0 - 0.6; x <= bd.x1 + 0.6; x += 0.05) for (let z = bd.z0 - 0.6; z <= bd.z1 + 0.6; z += 0.05){
        if (!T.wallClearSim(lv, sim, x, z) || T.groundAtSim(lv, sim, x, z) === null) continue;
        pts++;
        boxes.forEach((b, i) => assert.ok(rectDist(b, x, z) >= R - 1e-3, `N${N} s${seed}: legal point (${x.toFixed(2)}, ${z.toFixed(2)}) is ${rectDist(b, x, z).toFixed(3)} from box ${i}`));
      }
    }
  }
  assert.ok(halls > 10 && pts > 20000, `levels ${halls}, points ${pts}`);
});
test('a bot walking at random around boulder alcoves never overlaps a drawn wall box (levels 9..40 x seeds 1..6)', () => {
  let frames = 0;
  for (let N = 9; N <= 40; N++) for (let seed = 1; seed <= 6; seed++){
    const lv0 = T.generateLevel(N, seed);
    if (!boulders(lv0).length) continue;
    const lv = {...lv0, hazards: [], attacker: {...lv0.attacker, alive: false}}, boxes = T.wallBoxesSim(lv), rnd = lcg(N*31 + seed);
    const h = boulders(lv0)[0], sim = T.createSim(lv, {});
    for (const a of h.alcoves){
      const c = wp(h.frame, a.u, a.side*(h.v1 + 0.5)), g = T.groundAtSim(lv, sim, c.x, c.z);
      if (g === null || !T.wallClearSim(lv, sim, c.x, c.z)) continue;
      Object.assign(sim.p, {x: c.x, z: c.z, y: g, grounded: true, vy: 0}); sim.dead = false;
      let ang = rnd()*Math.PI*2;
      for (let i = 0; i < 160 && !sim.dead && !sim.won; i++){
        if (i % 8 === 0) ang = rnd()*Math.PI*2;
        T.simStep(lv, sim, {mx: Math.cos(ang), mz: Math.sin(ang), jump: rnd() < 0.05}, DT);
        boxes.forEach((b, j) => assert.ok(rectDist(b, sim.p.x, sim.p.z) >= R - 1e-6, `N${N} s${seed} step ${i}: body ${rectDist(b, sim.p.x, sim.p.z).toFixed(3)} from box ${j}`));
        frames++;
      }
    }
  }
  assert.ok(frames > 5000, 'frames: ' + frames);
});
test('boss arenas keep 1.4 wide alcoves (question 25) and carry no alcove-flagged or alcove side walls; grid and bot stay clear of every drawn box there', () => {
  assert.match(HTML, /bossAlcoveWidth: 1\.4,/);
  let arenas = 0, pts = 0;
  for (const N of [10, 20, 30, 40, 50, 60]) for (let seed = 1; seed <= 4; seed++){
    const lv = T.generateLevel(N, seed);
    if (boulders(lv).length) continue;
    const alc = lv.bounds.filter(b => b.name === 'alcove');
    if (!alc.length) continue;
    arenas++;
    const sim = T.createSim(lv, {}), boxes = T.wallBoxesSim(lv);
    for (const w of lv.walls) assert.equal(w.length, 6);
    for (const bd of alc){
      const wd = Math.max(bd.x1 - bd.x0, bd.z1 - bd.z0), dp = Math.min(bd.x1 - bd.x0, bd.z1 - bd.z0);
      assert.ok(Math.abs(wd - 1.4) < 1e-6 || Math.abs(dp - 1.4) < 1e-6, `N${N} s${seed}: boss alcove ${wd.toFixed(2)} x ${dp.toFixed(2)}`);
      for (let x = bd.x0 - 0.6; x <= bd.x1 + 0.6; x += 0.1) for (let z = bd.z0 - 0.6; z <= bd.z1 + 0.6; z += 0.1){
        if (!T.wallClearSim(lv, sim, x, z) || T.groundAtSim(lv, sim, x, z) === null) continue;
        pts++;
        boxes.forEach((b, i) => assert.ok(rectDist(b, x, z) >= R - 1e-3, `N${N} s${seed}: boss point (${x.toFixed(2)}, ${z.toFixed(2)}) ${rectDist(b, x, z).toFixed(3)} from box ${i}`));
      }
    }
  }
  assert.ok(arenas > 0, 'boss arenas with alcoves: ' + arenas);
});
