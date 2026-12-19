// Crossing bots (docs/obstacle_rules.md section 5). They drive the game's own simStep.
import { W, toLocal } from './tomb.mjs';

export const DT = 1 / 60;
const NEAR = 0.08;

const clone = s => structuredClone(s);

function step(T, lv, sim, input) {
  T.simStep(lv, sim, input, DT);
  return sim.dead ? 'dead' : null;
}

// wait in place for secs; returns 'dead' or null
export function wait(T, lv, sim, secs) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) if (step(T, lv, sim, { mx: 0, mz: 0, jump: false })) return 'dead';
  return null;
}

// move toward world point B at full speed; optional jump at the start or once local u passes jumpU.
// Returns 'ok' (grounded within NEAR of B), 'dead', 'stuck' or 'timeout'.
export function moveTo(T, lv, sim, R, B, { jumpAtStart = false, jumpU = null, maxT = 4 } = {}) {
  let jumped = false, lastD = Infinity, still = 0;
  const steps = Math.round(maxT / DT);
  for (let i = 0; i < steps; i++) {
    const p = sim.p, dx = B.x - p.x, dz = B.z - p.z, d = Math.hypot(dx, dz);
    if (d <= NEAR && p.grounded) return 'ok';
    let jump = false;
    if (!jumped && p.grounded) {
      if (jumpAtStart) jump = true;
      else if (jumpU !== null && toLocal(R, p.x, p.z).u >= jumpU) jump = true;
      if (jump) jumped = true;
    }
    const reach = T.PHYS.SPEED * DT, k = d > 1e-9 ? Math.min(1, d / reach) / d : 0;
    if (step(T, lv, sim, { mx: dx * k, mz: dz * k, jump })) return 'dead';
    if (d < lastD - 1e-4) { still = 0; lastD = d; } else if (++still > 60 && sim.p.grounded) return 'stuck';
  }
  return 'timeout';
}

export function roomInfo(lv, roomIndex) {
  const R = lv.rooms[roomIndex];
  const hs = lv.hazards.filter(h => h.room === roomIndex);
  const zs = Math.min(...hs.map(h => h.zs));
  const u1 = Math.max(...hs.map(h => h.u1));
  const periods = hs.map(h => h.period).filter(p => typeof p === 'number' && p > 0);
  const stones = hs.flatMap(h => h.stones || []).map(s => s.period);
  const P = Math.max(0, ...periods, ...stones) || 3;
  const stations = hs.flatMap(h => h.stations || []);
  const lanes = [0];
  for (let v = 0.5; v <= R.w / 2 - 0.45 + 1e-9; v += 0.5) lanes.push(v, -v);
  return { R, hs, zs, u1, P, stations, lanes, stageU: zs + 0.25, exitU: Math.min(u1 + 0.35, R.l - 0.2) };
}

// put a fresh sim at the room entry and walk to the stage point on this lane
export function readyAt(T, lv, info, lane) {
  const sim = T.createSim(lv, { respawn: false });
  const { R } = info, e = W(R, Math.min(0.6, info.stageU), 0);
  Object.assign(sim.p, { x: e.x, y: R.base, z: e.z, vy: 0, grounded: true });
  wait(T, lv, sim, 0.1);
  if (sim.dead) return null;
  const r = moveTo(T, lv, sim, R, W(R, info.stageU, lane), { maxT: 3 });
  return r === 'ok' ? sim : null;
}

function options(info, A, B) {
  const ou = [];
  for (const h of info.hs) for (const off of [0.35, 0.9]) {
    const ju = h.u0 - off;
    if (ju > A.u + 0.05 && ju < B.u) ou.push(ju);
  }
  return [{}, { jumpAtStart: true }, ...ou.map(jumpU => ({ jumpU }))];
}

// earliest working departure from point A to point B, waiting at A up to H seconds
function leg(T, lv, info, sim, A, B, H) {
  const waiter = clone(sim), Bw = W(info.R, B.u, B.v);
  for (let d = 0; d <= H + 1e-9; d += 0.05) {
    if (d > 0 && wait(T, lv, waiter, 0.05)) return null;
    for (const o of options(info, A, B)) {
      const c = clone(waiter);
      if (moveTo(T, lv, c, info.R, Bw, o) === 'ok') return c;
    }
  }
  return null;
}

// smart crossing from a ready sim: stage -> stations -> exit, waiting where it must
export function crossSmart(T, lv, info, sim, lane) {
  const pts = [{ u: info.stageU, v: lane }, ...info.stations, { u: info.exitU, v: lane }];
  let s = sim;
  for (let i = 0; i + 1 < pts.length; i++) {
    s = leg(T, lv, info, s, pts[i], pts[i + 1], 2 * info.P + 0.5);
    if (!s) return null;
  }
  return s;
}

// is the obstacle fair: from 8 start times across a period, some lane finishes in time?
export function fairness(T, lv, roomIndex = 1) {
  const info = roomInfo(lv, roomIndex);
  const fails = [];
  for (let k = 0; k < 8; k++) {
    let ok = false;
    for (const lane of info.lanes) {
      const s0 = readyAt(T, lv, info, lane);
      if (!s0) continue;
      if (wait(T, lv, s0, k * info.P / 8)) continue;
      const t0 = s0.t, done = crossSmart(T, lv, info, s0, lane);
      if (done && done.t - t0 <= 2 * info.P + 3) { ok = true; break; }
    }
    if (!ok) fails.push(+(k * info.P / 8).toFixed(2));
  }
  return { ok: fails.length === 0, fails, info };
}

// careless crossings: how many of 20 start times die
export function careless(T, lv, kind, roomIndex = 1) {
  const info = roomInfo(lv, roomIndex);
  let deaths = 0, runs = 0;
  for (let k = 0; k < 20; k++) {
    const s = readyAt(T, lv, info, 0);
    if (!s) continue;
    if (wait(T, lv, s, k * info.P / 20)) { deaths++; runs++; continue; }
    runs++;
    let r;
    if (kind === 'bridge') {
      const h = info.hs.find(x => x.planks && x.planks.length);
      const pl = h.planks[0];
      r = moveTo(T, lv, s, info.R, W(info.R, (pl.u0 + pl.u1) / 2, (pl.v0 + pl.v1) / 2), { maxT: 3 });
      if (r === 'ok') r = wait(T, lv, s, h.delay + 0.6) || 'alive';
    } else if (kind === 'timed_stones') {
      const pts = [...info.stations, { u: info.exitU, v: 0 }];
      for (const q of pts) { r = moveTo(T, lv, s, info.R, W(info.R, q.u, q.v), { jumpAtStart: true, maxT: 2 }); if (r !== 'ok') break; }
    } else {
      r = moveTo(T, lv, s, info.R, W(info.R, info.exitU, 0), { maxT: 2 * info.P + 3 });
    }
    if (r === 'dead') deaths++;
  }
  return { deaths, runs };
}
