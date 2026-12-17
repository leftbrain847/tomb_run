// depth item 25: badges. Pure tests run at the end of a winning run; the sim tracks plank touches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const blankRun = {level: 5, won: false, deaths: 0, gems: 0, allGems: false, stars: 0, time: 100, par: 100,
  kinds: new Set(), hasBridge: false, touchedPlank: false};
const blankSave = () => ({gems: {}, wallet: 0, levels: {}, badges: {}, stats: {deaths: {}, runs: 0}});

test('badges: at least 30 badges, unique ids, each with a name, description and test', () => {
  assert.ok(T.BADGES.length >= 30, `only ${T.BADGES.length} badges`);
  const ids = T.BADGES.map(b => b.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const b of T.BADGES){
    assert.ok(b.name && b.desc && typeof b.test === 'function', b.id);
  }
});

test('badges: every test returns a boolean on an empty run and save', () => {
  for (const b of T.BADGES) assert.equal(typeof b.test(blankRun, blankSave()), 'boolean', b.id);
});

test('badges: a blank run and save earn nothing', () => {
  assert.deepEqual(T.newBadges(blankRun, blankSave()), []);
});

test('badges: newBadges skips badges the save already has', () => {
  const run = {...blankRun, won: true, deaths: 0, time: 1, par: 100};
  const save = blankSave();
  const first = T.newBadges(run, save).map(b => b.id);
  assert.ok(first.includes('first_clear') && first.includes('flawless') && first.includes('half_par'));
  for (const id of first) save.badges[id] = '2026-12-17';
  assert.deepEqual(T.newBadges(run, save), []);
});

test('badges: speed and par thresholds follow BADGE_CFG', () => {
  const half = T.BADGES.find(b => b.id === 'half_par');
  const par = T.BADGES.find(b => b.id === 'on_schedule');
  assert.equal(half.test({...blankRun, won: true, time: 50, par: 100}, blankSave()), true);
  assert.equal(half.test({...blankRun, won: true, time: 51, par: 100}, blankSave()), false);
  assert.equal(par.test({...blankRun, won: true, time: 100, par: 100}, blankSave()), true);
  assert.equal(par.test({...blankRun, won: true, time: 101, par: 100}, blankSave()), false);
});

test('badges: careful badge covers levels 10 to 20 inclusive only', () => {
  const b = T.BADGES.find(x => x.id === 'careful_mid');
  const ok = n => b.test({...blankRun, won: true, deaths: 0, level: n}, blankSave());
  assert.equal(ok(9), false);
  assert.equal(ok(10), true);
  assert.equal(ok(20), true);
  assert.equal(ok(21), false);
});

test('badges: light footed needs a bridge level and no plank touched', () => {
  const b = T.BADGES.find(x => x.id === 'light_footed');
  assert.equal(b.test({...blankRun, won: true, hasBridge: true, touchedPlank: false}, blankSave()), true);
  assert.equal(b.test({...blankRun, won: true, hasBridge: true, touchedPlank: true}, blankSave()), false);
  assert.equal(b.test({...blankRun, won: true, hasBridge: false, touchedPlank: false}, blankSave()), false);
});

test('badges: thorough needs every obstacle kind and fell in the death counts', () => {
  const b = T.BADGES.find(x => x.id === 'thorough');
  const all = Object.fromEntries([...Object.keys(T.OBSTACLES), 'fell'].map(k => [k, 1]));
  assert.equal(b.test(blankRun, {...blankSave(), stats: {deaths: all}}), true);
  const missing = {...all}; delete missing.fell;
  assert.equal(b.test(blankRun, {...blankSave(), stats: {deaths: missing}}), false);
});

test('badges: runStats reads the level and sim; a bridge run without a plank touch is light footed', () => {
  const lv = T.buildTestLevel('bridge', 6, 3, {orient: 0, roomType: 'hall'});
  const sim = T.createSim(lv, {respawn: true});
  const st = T.runStats(lv, sim);
  assert.equal(st.hasBridge, true);
  assert.equal(st.touchedPlank, false);
  assert.equal(st.level, 6);
});

test('badges: standing on a plank sets touchedPlank in the sim', () => {
  const lv = T.buildTestLevel('bridge', 6, 3, {orient: 0, roomType: 'hall'});
  const sim = T.createSim(lv, {respawn: true});
  const i = lv.slabs.findIndex(s => s.plank);
  assert.ok(i >= 0, 'bridge level has planks');
  const s = lv.slabs[i];
  Object.assign(sim.p, {x: (s.x0 + s.x1) / 2, y: s.y, z: (s.z0 + s.z1) / 2, vy: 0, grounded: true});
  T.simStep(lv, sim, {}, 0.02);
  assert.equal(sim.touchedPlank, true);
});

test('badges: the win checks badges after the gems and stars are saved, and the toast and journal tab exist', () => {
  assert.match(HTML, /saveWinGems\(\);\n  renderStars\(\);\n  checkBadges\(\);/);
  assert.match(HTML, /function showBadgeToast\(list\)/);
  assert.match(HTML, /\['badges','Badges'\]/);
  assert.match(HTML, /s\.badges\[b\.id\] = day/);
});
