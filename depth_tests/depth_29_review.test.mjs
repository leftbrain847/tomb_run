// depth item 29, review round 1 (FAIL on PR #25): mode resolution, assist exclusion from normal credit,
// the save-order fix for RUN_MODE, and the hardcore restart and trial rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, genBlock } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const DT = 1 / 60;

function flatLevel() {
  return {
    slabs: [{ x0: -50, x1: 50, z0: -50, z1: 50, y: 0 }],
    bounds: [{ x0: -50, x1: 50, z0: -50, z1: 50 }],
    pillars: [], hazards: [], gems: [], cursed: [], rooms: [],
    checkpoints: [{ x: 0, y: 0, z: 0, name: 'start' }], ruby: { x: 999, z: 999, top: 0, r: 0.1 }
  };
}

// ---- mode resolution (finding 3)

test('resolveMode: the three real modes pass through', () => {
  for (const m of ['normal', 'assist', 'hardcore']) assert.equal(T.resolveMode(m), m);
});

test('resolveMode: missing, odd and malicious values fall back to normal', () => {
  const bad = [undefined, null, '', 'Assist', 'ASSIST', ' assist', 'expert', 0, 1, true, {}, ['assist'],
    '__proto__', 'constructor', 'toString', 'hasOwnProperty', '__defineGetter__', 'valueOf'];
  for (const m of bad) assert.equal(T.resolveMode(m), 'normal', `value ${String(m)} must resolve to normal`);
});

test('createSim: a prototype key as mode gives the default mods and no permadeath', () => {
  const lv = flatLevel();
  for (const m of ['__proto__', 'constructor', 'toString', 'nope']) {
    const sim = T.createSim(lv, { mode: m });
    assert.deepEqual(sim.mods, T.RELIC_DEFAULTS, `mode ${m}`);
    assert.equal(sim.permadeath, false, `mode ${m}`);
  }
});

test('nextMode: a bad value cycles as normal, so it becomes assist', () => {
  assert.equal(T.nextMode('__proto__'), 'assist');
  assert.equal(T.nextMode('garbage'), 'assist');
  assert.equal(T.nextMode(undefined), 'assist');
});

// a run with every field the badge tests read (the shape depth_25 uses)
const blankRun = {level: 5, won: false, deaths: 0, gems: 0, allGems: false, stars: 0, time: 100, par: 100,
  kinds: new Set(), hasBridge: false, touchedPlank: false};

// a save with every field the badge tests read
function baseSave(extra) {
  return { badges: {}, gems: {}, wallet: 0, levels: {}, stats: { deaths: {}, runs: 0 }, relics: { owned: [], equipped: [] }, sets: {}, ...extra };
}

// ---- assist earns no normal credit (finding 2)

test('modeCredits: only assist is excluded from normal records', () => {
  assert.equal(T.modeCredits('normal'), true);
  assert.equal(T.modeCredits('hardcore'), true);
  assert.equal(T.modeCredits('assist'), false);
  assert.equal(T.modeCredits('bogus'), true, 'an unknown mode is normal, so it credits');
});

test('daily: an assist win leaves the streak and the best time alone', () => {
  const day = '2026-12-17';
  assert.equal(T.dailyCredit('assist', { last: '2026-12-16', streak: 4, best: {} }, day, 30), null);
  const normal = T.dailyCredit('normal', { last: '2026-12-16', streak: 4, best: {} }, day, 30);
  assert.equal(normal.streak, 5);
  assert.equal(normal.best[day], 30);
});

test('trial: an assist crossing does not move the streak, the best or the pass', () => {
  const rec = { streak: 2, best: null, passed: false };
  const clean = { deaths: 0, time: 8 };
  const after = T.trialRecordAfter('assist', rec, 'blades', clean);
  assert.deepEqual(after, { streak: 2, best: null, passed: false });
  assert.equal(T.trialRecordAfter('normal', rec, 'blades', clean).streak, 3);
});

test('trial: a normal third clean crossing passes the trial', () => {
  const rec = { streak: 2, best: 9, passed: false };
  const after = T.trialRecordAfter('normal', rec, 'blades', { deaths: 0, time: 8 });
  assert.equal(after.passed, true);
  assert.equal(after.best, 8);
});

test('trial: a hardcore death is a failed crossing and resets the streak', () => {
  const rec = { streak: 2, best: 9, passed: false };
  const after = T.trialRecordAfter('hardcore', rec, 'blades', { deaths: 1, time: 20 });
  assert.equal(after.streak, 0);
  assert.equal(after.passed, false);
  assert.equal(after.best, 9, 'a death never sets a best time');
});

test('set: an assist run that finds every set gem gets no set relic', () => {
  const sv = { sets: {}, relics: { owned: [] } };
  const levels = [2, 6, 10, 14, 18];
  for (const l of levels) assert.equal(T.creditSetFor('assist', sv, 'temple_topaz', l), null);
  assert.deepEqual(sv.sets, {}, 'nothing recorded for the set');
  assert.deepEqual(sv.relics.owned, []);
});

test('set: a normal run that finds every set gem gets the reward', () => {
  const sv = { sets: {}, relics: { owned: [] } };
  const levels = [2, 6, 10, 14, 18];
  let got = null;
  for (const l of levels) got = T.creditSetFor('normal', sv, 'temple_topaz', l) || got;
  assert.equal(got, 'ward');
  assert.deepEqual(sv.relics.owned, ['ward']);
});

test('gems: assist runs leave set gems out of the save, normal runs keep them', () => {
  const byId = { a: { id: 'a', set: 'temple_topaz' }, b: { id: 'b' }, c: { id: 'c', set: 'sand_sapphires' } };
  const bank = new Set(['a', 'b', 'c']);
  assert.deepEqual(T.gemsToCredit('assist', bank, byId), ['b']);
  assert.deepEqual(T.gemsToCredit('normal', bank, byId), ['a', 'b', 'c']);
  assert.deepEqual(T.gemsToCredit('hardcore', bank, byId), ['a', 'b', 'c']);
});

test('badges: an assist earn ("A <date>") does not block a normal earn', () => {
  const run = { ...blankRun, won: true, gems: 1 };
  const save = baseSave({ badges: { first_clear: 'A 2026-12-17' } });
  const names = list => list.map(b => b.id);
  assert.ok(names(T.newBadges(run, { ...save, badges: T.badgeHaves('normal', save) })).includes('first_clear'),
    'a normal run earns it, overwriting the assist entry');
  assert.ok(!names(T.newBadges(run, { ...save, badges: T.badgeHaves('assist', save) })).includes('first_clear'),
    'an assist run that already holds an assist badge does not earn it again');
});

test('badges: a normal earn stays blocked by a normal badge, and assist sees normal ones', () => {
  const run = { ...blankRun, won: true, gems: 1 };
  const save = baseSave({ badges: { first_clear: '2026-12-10' } });
  assert.deepEqual(T.badgeHaves('normal', save), { first_clear: '2026-12-10' });
  assert.deepEqual(T.badgeHaves('assist', save), { first_clear: '2026-12-10' });
  assert.equal(T.newBadges(run, { ...save, badges: T.badgeHaves('normal', save) }).some(b => b.id === 'first_clear'), false);
});

// ---- render-side wiring (the page script cannot run in Node; these check order and the gates it calls)

test('finding 1: SAVE_KEY is declared before RUN_MODE, and before the first top-level loadSave() call', () => {
  const end = HTML.indexOf('// ==== LEVEL GEN END ====');
  assert.ok(end > 0, 'the generator block has an end marker');
  const decl = HTML.indexOf('const SAVE_KEY =');
  const runMode = HTML.indexOf('const RUN_MODE =');
  const firstLoad = HTML.indexOf('loadSave()', end);
  assert.ok(decl > end, 'SAVE_KEY is in the render side');
  assert.ok(decl < runMode, 'SAVE_KEY comes before RUN_MODE');
  assert.ok(decl < firstLoad, 'SAVE_KEY comes before the first top-level loadSave() call');
});

test('finding 1: RUN_MODE reads the mode through resolveMode, and the block exports it', () => {
  assert.match(HTML, /const RUN_MODE = \(\(\) => \{ try \{ return resolveMode\(unlockMode\(unlockState, loadSave\(\)\.mode\)\); \}/);
  assert.match(genBlock(HTML), /function resolveMode\(m\)/);
  assert.match(HTML, /createSim\(level, \{respawn: true, relics: startRelics\(\), mode: RUN_MODE\}\)/);
});

test('finding 1: the Mode button cycles from the real mode', () => {
  assert.match(HTML, /s\.mode = nextMode\(RUN_MODE\); writeSave\(s\);/);
});

test('finding 2: each credit path calls its mode gate', () => {
  const body = name => {
    const m = HTML.match(new RegExp('function ' + name + '\\(\\)\\{[\\s\\S]*?\\n\\}'));
    assert.ok(m, 'function ' + name + ' exists');
    return m[0];
  };
  assert.match(body('saveDaily'), /dailyCredit\(RUN_MODE,/);
  assert.match(body('recordTrialCrossing'), /trialRecordAfter\(RUN_MODE,/);
  assert.match(body('saveWinGems'), /creditSetFor\(RUN_MODE,/);
  assert.match(body('saveWinGems'), /gemsToCredit\(RUN_MODE,/);
  assert.match(body('checkBadges'), /badgeHaves\(RUN_MODE, s\)/);
});

test('finding 4: restart in hardcore does not call respawn, so no death is counted', () => {
  const m = HTML.match(/function restart\(\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'restart exists');
  assert.match(m[0], /if \(SIM\.permadeath\) \{/);
  assert.match(m[0], /\} else respawn\(null\);/);
});

test('finding 4: a hardcore death in a trial records a failed crossing before the run ends', () => {
  const m = HTML.match(/function runOver\(\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'runOver exists');
  assert.match(m[0], /if \(TRIAL_KIND\) recordTrialCrossing\(\);/);
});

test('finding 2: the trial message says assist crossings do not count', () => {
  assert.match(HTML, /Assist crossings do not count toward trial relics/);
});
