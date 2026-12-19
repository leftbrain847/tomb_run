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
  assert.match(HTML, /classList\.toggle\('noreach', whipHint\(level, SIM\) !== 'ready'\)/);
  assert.match(HTML, /#whip\.noreach\{opacity:/);
  assert.match(HTML, /SphereGeometry\(WHIP_CFG\.anchorRadius/);
  assert.ok(T.WHIP_CFG.anchorRadius > 0.14);
  for (const k of ['no_anchor', 'out_of_reach', 'blocked']) assert.ok(T.WHIP_CFG.msg[k], k);
});
