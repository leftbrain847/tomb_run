// depth 33: the whip tells you why a press does nothing (J's UAT 2026-12-19: "the whip doesn't show up at all, clicking does nothing").
// Finding: not a regression. The per-commit bisect (86e72c0..09a3e7f, 474 anchors, ~127k scripted presses on levels 15-30) shows the sim
// chain works at every commit; #85's wall clearance refuses 0.4% more swings (95.2% -> 94.8%), that is all. A press with no anchor in range
// (level 1 has none; levels 3, 4 and 6 often have none) did nothing, silently, and the anchor ball was a 0.14 sphere. Fix: whipHint, a
// toast on a dead press, a dimmed button, a bigger anchor. Node only; the page lines are checked as source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const mk = (lv, x, z, y) => { const s = T.createSim(lv, { moves: ['whip'] }); Object.assign(s.p, { x, y, z, vy: 0, grounded: true }); return s; };

test('whipHint exists and says no_anchor on a level with no pit anchor', () => {
  assert.equal(typeof T.whipHint, 'function', 'whipHint is exported from the generator block');
  const lv = T.generateLevel(1, 1);
  assert.equal(lv.anchors.length, 0);
  assert.equal(T.whipHint(lv, T.createSim(lv, { moves: ['whip'] })), 'no_anchor');
});

test('whipHint: out_of_reach far from every anchor, ready beside one, and it never changes the sim', () => {
  const lv = T.generateLevel(20, 1), a = lv.anchors[0], [near] = a.land;
  const far = T.createSim(lv, { moves: ['whip'] });
  far.p.x = a.x + 40; far.p.z = a.z + 40;
  assert.equal(T.whipHint(lv, far), 'out_of_reach');
  const s = mk(lv, near.x, near.z, near.y);
  const dl = Math.hypot(a.x - near.x, a.z - near.z) || 1;
  assert.equal(T.whipHint(lv, s, (a.x - near.x)/dl, (a.z - near.z)/dl), 'ready');
  assert.equal(s.swing, null, 'the probe leaves no swing behind');
  T.simStep(lv, s, { mx: 0, mz: 0, whip: true }, 0.05);
  assert.ok(s.swing, 'and a real press starts one');
});

test('whipHint says blocked when an anchor is in range but a wall stops the swing', () => {
  const lv = T.generateLevel(20, 1), a = lv.anchors[0], [near] = a.land;
  const s = mk(lv, near.x, near.z, near.y);
  const lv2 = { ...lv, walls: [[near.x - 0.2, near.z - 3, near.x - 0.2, near.z + 3], [near.x + 0.2, near.z - 3, near.x + 0.2, near.z + 3], [near.x - 3, near.z - 0.2, near.x + 3, near.z - 0.2], [near.x - 3, near.z + 0.2, near.x + 3, near.z + 0.2]] };
  assert.equal(T.whipHint(lv2, s), 'blocked');
});

test('the page shows the reason on a dead press, dims the button, and draws a bigger anchor', () => {
  assert.match(HTML, /whipHint\(level, SIM, wx, wz\); if \(h !== 'ready' && !whipNearSecret\(level, SIM\)\) showToast\(WHIP_CFG\.msg\[h\]\)/);
    assert.match(HTML, /#whip\.noreach\{color:var\(--c-inkSoft\);border-style:dashed\}/);   // depth 33 type system: dimmed by the soft ink token and a dashed border, not opacity (opacity broke AA contrast)
  assert.match(HTML, /SphereGeometry\(WHIP_CFG\.anchorRadius/);
  assert.ok(T.WHIP_CFG.anchorRadius > 0.14);
  for (const k of ['no_anchor', 'out_of_reach', 'blocked']) assert.ok(T.WHIP_CFG.msg[k], k);
});

// small seeded rng so the fuzz is repeatable
const rngOf = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;

test('fuzz: whipHint "ready" agrees with a real packed press starting a swing, and the hint changes nothing (levels 1-30)', () => {
  const rnd = rngOf(88);
  let n = 0;
  for (let L = 1; L <= 30; L++) {
    const lv = T.generateLevel(L, 1);
    for (const a of lv.anchors) for (let k = 0; k < 30; k++) {
      const ang = rnd() * 6.2832, r = rnd() * 8, s = mk(lv, a.x + Math.cos(ang) * r, a.z + Math.sin(ang) * r, a.land[0].y);
      const aim = rnd() * 6.2832, mx = Math.cos(aim), mz = Math.sin(aim);
      const snap = () => JSON.stringify([s.p, s.t, s.swing, [...s.opened], s.carry, s.whipReq]);
      const before = snap();
      const h = T.whipHint(lv, s, mx, mz);
      assert.equal(snap(), before, 'the hint leaves the sim untouched');
      T.simStep(lv, s, T.unpackInput(T.packInput({ mx, mz, whip: true })), 0.05);
      assert.equal(h === 'ready', !!s.swing, `level ${L} anchor ${n}: hint ${h} vs swing ${!!s.swing}`);
      n++;
    }
  }
  assert.ok(n > 500, 'enough samples: ' + n);
});

test('whipNearSecret: true beside an unopened cracked wall, false once it is open, and the page skips the toast then', () => {
  let lv = null, sec = null;
  for (let L = 2; L <= 40 && !sec; L++) for (const seed of [1, 2, 3, 4, 5]) { const g = T.generateLevel(L, seed); if (g.secrets && g.secrets.length) { lv = g; sec = g.secrets[0]; break; } }
  assert.ok(sec, 'found a level with a cracked wall');
  const mid = { x: (sec.a.x + sec.b.x) / 2, z: (sec.a.z + sec.b.z) / 2 };
  const s = mk(lv, mid.x, mid.z, 0);
  assert.equal(T.whipNearSecret(lv, s), true);
  T.simStep(lv, s, { mx: 0, mz: 0, whip: true }, 0.05);
  assert.ok(s.opened.has(sec.id), 'the whip press opens the wall');
  assert.equal(T.whipNearSecret(lv, s), false, 'nothing left to open');
  const far = mk(lv, mid.x + 60, mid.z + 60, 0);
  assert.equal(T.whipNearSecret(lv, far), false);
  assert.match(HTML, /h !== 'ready' && !whipNearSecret\(level, SIM\)\) showToast/);
});

test('the dim check uses the stick aim and holds while swinging; messages are short', () => {
  assert.match(HTML, /if \(on && !SIM\.swing\) document\.getElementById\('whip'\)\.classList\.toggle\('noreach', whipHint\(level, SIM, whipAim\.x, whipAim\.z\) !== 'ready'\)/);
  assert.match(HTML, /whipAim = \{x: wx, z: wz\};/);
  for (const m of Object.values(T.WHIP_CFG.msg)) assert.ok(m.length <= 22, m);
  assert.equal(T.WHIP_CFG.toastMs, undefined);
});
