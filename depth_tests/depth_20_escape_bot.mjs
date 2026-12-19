// Escape route bot (depth item 20). NOT a test file: run it by hand to measure escape fairness.
// node depth_tests/depth_20_escape_bot.mjs [minN] [maxN] [seeds]
import { loadTomb, W } from '../tests/helpers/tomb.mjs';
import { moveTo, crossSmart, roomInfo } from '../tests/helpers/bots.mjs';

const T = loadTomb();
T.ESCAPE.enabled = true;   // the escape is off in the game until J approves it; these tests turn it on

// the room's frame walked backwards: u' = L - u, so the hero enters at the far end and leaves at the entrance.
// Hazard geometry and stations are mirrored with it, so crossSmart and its jump options work unchanged.
function reversedInfo(lv, idx) {
  const I = roomInfo(lv, idx), R = I.R, L = R.l, m = u => L - u;
  const Rr = {...R, O: W(R, L, 0), dir: {x: -R.dir.x, z: -R.dir.z}};
  const hs = I.hs.map(h => ({...h, u0: m(h.u1), u1: m(h.u0)}));
  const stations = I.stations.map(q => ({...q, u: m(q.u)})).sort((a, b) => a.u - b.u);
  const zs = m(I.u1), u1 = m(I.zs);
  return {R: Rr, hs, zs, u1, P: I.P, stations, lanes: I.lanes, stageU: zs + 0.25, exitU: Math.min(u1 + 0.35, Rr.l - 0.2)};
}

// walks the route from the ruby back to the entrance, one room at a time. Returns 'won', or the reason it failed.
function escapeBot(lv) {
  const sim = T.createSim(lv, {respawn: false});
  const E = lv.escape, rooms = lv.rooms, n = rooms.length, rp = lv.ruby;
  // start where the ruby is taken: a little way from it along the route
  const a = E.path[1], d = Math.hypot(a.x - rp.x, a.z - rp.z) || 1;
  const sx = rp.x + (a.x - rp.x) / d * 1.4, sz = rp.z + (a.z - rp.z) / d * 1.4;
  const g = T.groundAtSim(lv, sim, sx, sz);
  if (g === null) return 'start';
  Object.assign(sim.p, {x: sx, y: g, z: sz, vy: 0, grounded: true});
  sim.phase = 'escape'; sim.escT = 0; sim.front = 0; sim.escAt = {x: sx, y: g, z: sz};
  // the end plaza, then the rooms in reverse
  const endR = rooms[n - 1];
  let r = moveTo(T, lv, sim, endR, W(endR, 0.6, 0), {maxT: 30});
  if (r !== 'ok') return r;
  for (let i = n - 2; i >= 1; i--) {
    const R = rooms[i];
    const info = roomInfo(lv, i);
    if (!info.hs.length) {
      r = moveTo(T, lv, sim, R, W(R, 0.6, 0), {maxT: 30});
      if (r !== 'ok') return r;
      continue;
    }
    const I = reversedInfo(lv, i);
    let done = null;
    for (const lane of I.lanes) {
      // the entry is a leg of its own, so the hero can wait there for a safe moment, as readyAt does for a forward crossing
      const c = structuredClone(sim);
      if (moveTo(T, lv, c, I.R, W(I.R, 0.6, lane), {maxT: 30}) !== 'ok') continue;
      const L = {...I, stageU: 0.6, stations: [{u: I.stageU, v: lane}, ...I.stations]};
      const out = crossSmart(T, lv, L, c, lane);
      if (out) { done = out; break; }
    }
    if (!done) return 'no crossing in room ' + i;
    Object.assign(sim, done);
    if (sim.won) return 'won';
    if (sim.dead) return sim.dead;
  }
  r = moveTo(T, lv, sim, rooms[0], E.exit, {maxT: 60});
  if (sim.won) return 'won';
  return r === 'ok' ? 'no win at exit' : r;
}


export { escapeBot, reversedInfo };

if (process.argv[1] && process.argv[1].endsWith('depth_20_escape_bot.mjs')) {
  const [minN = 4, maxN = 30, seeds = 10] = process.argv.slice(2).map(Number);
  const tally = {};
  for (let N = minN; N <= maxN; N++) for (let seed = 1; seed <= seeds; seed++) {
    const lv = T.generateLevel(N, seed);
    const out = escapeBot(lv).replace(/room \d+/, 'room');
    const key = (lv.hazards.some(h => h.kind === 'log') ? 'log: ' : 'no log: ') + out;
    tally[key] = (tally[key] || 0) + 1;
    if (out !== 'won') console.log(`N=${N} seed=${seed}: ${out}`);
  }
  console.log(JSON.stringify(tally));
}
