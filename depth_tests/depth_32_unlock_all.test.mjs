// depth 32: Unlock everything (testing). The claims under test:
//  1. The toggle is a view: on, every level, relic, cosmetic and badge reads as unlocked (pure block, real tables).
//  2. While the toggle is on, the game writes no progress: the real save, the cleared level, records, purchases and
//     badges are all held. Off, writes resume. Checked by running the page's own write functions (writeSave, loadSave,
//     buyCosmetic, saveWeeklyBest, and the exact cleared-level line from the win path) against a fake localStorage.
//  3. Every localStorage write in the page is listed by a scan; each progress write goes through progressWritesAllowed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

// a top-level const or function as source text: from its first line to the line that closes it (brace depth back to 0)
function declSrc(name){
  const start = HTML.search(new RegExp('^(const ' + name + ' = |function ' + name + '\\()', 'm'));
  assert.ok(start >= 0, 'declaration found: ' + name);
  let depth = 0, seenOpen = false;
  for (let i = start; i < HTML.length; i++){
    const c = HTML[i];
    if (c === '{' || c === '[' || c === '(') { depth++; seenOpen = true; }
    else if (c === '}' || c === ']' || c === ')') depth--;
    else if (c === ';' && depth === 0 && seenOpen) return HTML.slice(start, i + 1);
    else if (c === '\n' && depth === 0 && seenOpen && HTML[i - 1] === '}') return HTML.slice(start, i);
  }
  assert.fail('declaration closed: ' + name);
}

const a = HTML.indexOf('// ==== UNLOCK ALL BEGIN ===='), b = HTML.indexOf('// ==== UNLOCK ALL END ====');
assert.ok(a > 0 && b > a, 'unlock block markers found');
const BLOCK = HTML.slice(a, b);
// BADGES calls helpers from elsewhere in the page (their tests live in depth_25). Only the badge ids are read here, so the
// helpers are stubbed for evaluation; their bodies are not part of this test.
const BADGE_HELPER_STUBS = 'const crossed = () => () => false, clearedNumbers = () => [], saveDeathTotal = () => 0, saveGemTotal = () => 0, threeStarNumbers = () => [], inRange = () => false;';
const TABLES = [BADGE_HELPER_STUBS, 'RELICS', 'SLOTS', 'RELIC_UNLOCK', 'COSMETICS', 'MAP', 'BADGES'].map(s => s.startsWith('const crossed') ? s : declSrc(s)).join('\n');
const MAP_FN = declSrc('mapState');
const names = 'UNLOCK_CFG unlockSanitize unlockLoad unlockSave unlockCatalog effectiveProgress unlockSetOn unlockSetEquipped unlockSetWorn progressWritesAllowed'.split(' ');
const U = new Function(TABLES + '\n' + MAP_FN + '\n' + BLOCK + '\nreturn {mapState, ' + names.join(', ') + ', RELICS, SLOTS, RELIC_UNLOCK, COSMETICS, BADGES, MAP};')();
const CFG = U.UNLOCK_CFG;

const SAVE_KEY = HTML.match(/const SAVE_KEY_V1 = '([^']+)'/)[1];
const PROGRESS_KEY = HTML.match(/const PROGRESS_KEY = '([^']+)'/)[1];
const CAMERA_KEY = 'tomb_run_camera_v1';
assert.ok(HTML.includes("storageKey: '" + CAMERA_KEY + "'"), 'camera settings key is in the page');

// the page's own write path, as source: the real save functions, run against whatever localStorage the test passes in
const HARNESS_FNS = ['defaultSave', 'loadSave', 'normalizeRelics', 'isRelicId', 'writeSave', 'clearedLevel', 'cosmeticsOf',
  'cosmeticOwned', 'buyCosmetic', 'wearCosmetic', 'saveWeeklyBest'];
const HARNESS_CONSTS = ['SAVE_KEY_V1', 'PROGRESS_KEY', 'SAVE_KEY', 'COSMETIC_DEFAULTS'];
// the exact cleared-level line on the win path (the only progress write outside writeSave)
const WIN_LINE = (HTML.match(/^  if \(!DAILY_RUN && progressWritesAllowed\(unlockState\)\)[^\n]*$/m) || [])[0];
assert.ok(WIN_LINE, 'the win path writes the cleared level only through progressWritesAllowed');
const H = new Function('localStorage', [
  TABLES, ...HARNESS_CONSTS.map(declSrc), ...HARNESS_FNS.map(declSrc), BLOCK,
  'let unlockState = unlockLoad(localStorage);',
  'return {' + ['writeSave', 'loadSave', 'buyCosmetic', 'wearCosmetic', 'saveWeeklyBest', 'clearedLevel'].join(', ') + ',',
  '  winWrite: (LEVEL_NO, DAILY_RUN) => { ' + WIN_LINE + ' },',
  '  setOn: v => { unlockState = unlockSetOn(unlockState, v); unlockSave(localStorage, unlockState); },',
  '  state: () => unlockState };'
].join('\n'));

// a storage stand-in that records every key it is asked to write
const mem = (init = {}) => { const m = {...init}, writes = []; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { writes.push(k); m[k] = String(v); }, m, writes }; };
const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };

// the real catalog, built the way the page builds it
const CAT = U.unlockCatalog({RELICS: U.RELICS, SLOTS: U.SLOTS, RELIC_UNLOCK: U.RELIC_UNLOCK, COSMETICS: U.COSMETICS, MAP: U.MAP, BADGES: U.BADGES});

// a real save shaped like defaultSave() in the page, with some genuine progress
const realSave = () => ({
  v: 1, gems: {diamond: 1}, wallet: 120, levels: {'1:1': {stars: {a: true}}}, badges: {first_gem: '2026-12-01'},
  relics: {owned: ['stonesight'], equipped: ['stonesight']}, sets: {}, cosmetics: {owned: ['hat.fedora', 'outfit.explorer', 'trail.none'], worn: {hat: 'fedora'}},
  stats: {deaths: {}, runs: 0}, settings: {muted: false}, ghosts: {}, daily: {last: '', streak: 0, best: {}}, lore: [], mode: 'normal'
});
const REAL_CLEARED = 3, REAL_STARS = 4;
const realOf = save => ({save, cleared: REAL_CLEARED, stars: REAL_STARS});

test('default: the toggle is off, from no storage, from throwing storage, and from junk', () => {
  assert.equal(CFG.default, false);
  assert.equal(CFG.label, 'Unlock everything (testing)');
  assert.equal(U.unlockLoad(null).on, false);
  assert.equal(U.unlockLoad(thrower).on, false);
  assert.equal(U.unlockLoad(mem()).on, false);
  assert.equal(U.unlockLoad(mem({[CFG.storageKey]: '{junk'})).on, false);
  assert.equal(U.unlockLoad(mem({[CFG.storageKey]: JSON.stringify({on: 'yes'})})).on, false);
  assert.equal(U.unlockLoad(mem({[CFG.storageKey]: JSON.stringify({on: true})})).on, true);
});

test('the toggle key is its own key, apart from the real save, the cleared level and the camera settings', () => {
  assert.equal(CFG.storageKey, 'tomb_run_unlock_all_v1');
  assert.notEqual(CFG.storageKey, SAVE_KEY);
  assert.notEqual(CFG.storageKey, PROGRESS_KEY);
  assert.notEqual(CFG.storageKey, CAMERA_KEY);
  const st = mem();
  U.unlockSave(st, U.unlockSetOn(null, true));
  assert.deepEqual(st.writes, [CFG.storageKey]);
  assert.ok(!(SAVE_KEY in st.m) && !(PROGRESS_KEY in st.m));
});

test('the toggle note says nothing is saved while it is on', () => {
  assert.equal(CFG.note, 'Testing mode: nothing you do is saved');
});

test('off: the view is the real progress, unchanged', () => {
  const real = realOf(realSave());
  const v = U.effectiveProgress(real, U.unlockSanitize(null), CAT);
  assert.equal(v.cleared, REAL_CLEARED);
  assert.equal(v.stars, REAL_STARS);
  assert.deepEqual(v.save, real.save);
});

test('on: every level, relic, cosmetic and badge reads as unlocked', () => {
  const v = U.effectiveProgress(realOf(realSave()), U.unlockSetOn(null, true), CAT);
  const maxLevel = Math.max(...U.MAP.nodes.map(n => n.levels[1]));
  assert.equal(v.cleared, maxLevel);
  assert.ok(v.stars >= Math.max(...Object.values(U.RELIC_UNLOCK)));
  for (const id of Object.keys(U.RELICS)) assert.ok(v.save.relics.owned.includes(id), 'relic ' + id);
  for (const slot of Object.keys(U.COSMETICS)) for (const id of Object.keys(U.COSMETICS[slot])) assert.ok(v.save.cosmetics.owned.includes(slot + '.' + id), 'cosmetic ' + slot + '.' + id);
  // a badge the player really earned keeps its real date; every other badge reads as earned with the testing mark
  for (const b of U.BADGES){
    const want = b.id === 'first_gem' ? '2026-12-01' : CFG.mark;
    assert.equal(v.save.badges[b.id], want, 'badge ' + b.id);
  }
});

test('on: every map node reads as cleared and unlocked', () => {
  const v = U.effectiveProgress(realOf(realSave()), U.unlockSetOn(null, true), CAT);
  const st = U.mapState(v.cleared, v.stars);
  for (const n of U.MAP.nodes){ assert.ok(st.cleared.has(n.id), 'cleared ' + n.id); assert.ok(st.unlocked.has(n.id), 'unlocked ' + n.id); }
});

test('picks under unlock are kept in memory and read back through the view; the real lists do not change', () => {
  let state = U.unlockSetOn(null, true);
  state = U.unlockSetEquipped(state, ['magnet', 'not_a_relic'], CAT);
  assert.deepEqual(state.equipped, ['magnet']);
  state = U.unlockSetWorn(state, 'hat', 'crown', CAT);
  state = U.unlockSetWorn(state, 'hat', 'no_such', CAT);
  assert.deepEqual(state.worn, {hat: 'crown'});
  const save = realSave();
  const v = U.effectiveProgress(realOf(save), state, CAT);
  assert.deepEqual(v.save.relics.equipped, ['magnet']);
  assert.equal(v.save.cosmetics.worn.hat, 'crown');
  assert.deepEqual(save, realSave(), 'the view never edits the real save object');
});

test('the stored toggle holds only the on flag; picks do not survive a reload', () => {
  const st = mem();
  const s = U.unlockSetWorn(U.unlockSetEquipped(U.unlockSetOn(null, true), ['ward'], CAT), 'trail', 'embers', CAT);
  U.unlockSave(st, s);
  assert.deepEqual(JSON.parse(st.m[CFG.storageKey]), {on: true});
  const back = U.unlockLoad(st);
  assert.equal(back.on, true);
  assert.equal(back.equipped, null);
  assert.equal(back.worn, null);
  assert.equal(U.unlockSave(thrower, s), false, 'a full or denied store is reported, not thrown');
});

test('off again: the real progress reads back exactly', () => {
  const save = realSave();
  const on = U.effectiveProgress(realOf(save), U.unlockSetOn(null, true), CAT);
  assert.ok(on.cleared > REAL_CLEARED);
  const off = U.effectiveProgress(realOf(save), U.unlockSetOn(null, false), CAT);
  assert.equal(off.cleared, REAL_CLEARED);
  assert.equal(off.stars, REAL_STARS);
  assert.deepEqual(off.save, save);
});

// ---- the write guard, run on the page's own functions

// the real keys, byte for byte: the save, the cleared level, and the toggle's own key
const snapshotReal = st => JSON.stringify([st.m[SAVE_KEY] ?? null, st.m[PROGRESS_KEY] ?? null]);

function seeded(){
  const st = mem({[SAVE_KEY]: JSON.stringify(realSave()), [PROGRESS_KEY]: '3'});
  return st;
}

test('toggle on: winning a high level, a daily record, a weekly record, a badge, a purchase and lore write nothing real', () => {
  const st = seeded();
  const h = H(st);
  const before = snapshotReal(st);
  h.setOn(true);
  assert.equal(h.state().on, true);
  // a win on level 30: the cleared level line, the page's own statement
  h.winWrite(30, false);
  assert.equal(st.m[PROGRESS_KEY], '3', 'cleared level unchanged');
  // a save of earned things: levels, gems, wallet, a badge, a daily streak, an endless best, lore
  const sv = h.loadSave();
  sv.levels['30:7'] = {stars: {a: true, b: true, c: true}};
  sv.gems.ruby_shard = 4; sv.wallet = 500;
  sv.badges.first_clear = '2026-12-18';
  sv.daily = {last: '2026-12-18', streak: 6, best: {}};
  sv.endless = {best: {depth: 30, seed: 5}};
  sv.lore = ['l1', 'l2'];
  h.writeSave(sv);
  assert.equal(snapshotReal(st), before, 'the win, the records and the earned items were not written');
  // weekly record and a purchase go through the same functions
  h.saveWeeklyBest('2026-W51', 12.5);
  const bought = h.loadSave();
  bought.wallet = 100;
  assert.equal(h.buyCosmetic(bought, 'hat', 'pith').ok, true, 'the purchase works in memory');
  h.writeSave(bought);
  assert.equal(snapshotReal(st), before, 'the weekly record and the purchase were not written');
  // the real save is what it was before the toggle
  assert.deepEqual(JSON.parse(st.m[SAVE_KEY]), realSave());
});

test('toggle on: the page writes nothing to the real keys at all (every storage write in the run is listed)', () => {
  const st = seeded();
  const h = H(st);
  h.setOn(true);
  const writesBefore = st.writes.length;
  h.winWrite(44, false); h.winWrite(45, true);
  h.writeSave(h.loadSave()); h.saveWeeklyBest('2026-W51', 1);
  const realWrites = st.writes.slice(writesBefore).filter(k => k === SAVE_KEY || k === PROGRESS_KEY);
  assert.deepEqual(realWrites, []);
});

test('toggle off again: writes resume, and the earned progress is saved', () => {
  const st = seeded();
  const h = H(st);
  h.setOn(true);
  h.winWrite(30, false);
  h.setOn(false);
  assert.equal(h.state().on, false);
  h.winWrite(30, false);
  assert.equal(st.m[PROGRESS_KEY], '30', 'the real cleared level saves once the toggle is off');
  const sv = h.loadSave();
  sv.gems.ruby_shard = 2;
  h.writeSave(sv);
  assert.equal(JSON.parse(st.m[SAVE_KEY]).gems.ruby_shard, 2);
});

test('the real save never changes while the toggle is on, across a full play session', () => {
  const st = seeded();
  const h = H(st);
  const before = snapshotReal(st);
  h.setOn(true);
  for (let i = 0; i < 5; i++){
    const sv = h.loadSave();
    sv.gems.diamond = (sv.gems.diamond || 0) + 1; sv.wallet += 5; sv.levels[(30 + i) + ':1'] = {stars: {a: true}};
    h.writeSave(sv);
    h.winWrite(30 + i, false);
  }
  assert.equal(snapshotReal(st), before);
});

// ---- the scan: every storage write in the page, listed and classified

test('scan: every localStorage write in the page is one of the listed writes, and every progress write is guarded', () => {
  const lines = [];
  const re = /\.setItem\(/g;
  let m;
  while ((m = re.exec(HTML))){
    const start = HTML.lastIndexOf('\n', m.index) + 1;
    lines.push(HTML.slice(start, HTML.indexOf('\n', m.index)).trim().slice(0, 140));
  }
  // classify each write by its key
  const classes = lines.map(l => {
    if (l.includes('setItem(SAVE_KEY,')) return 'real save (writeSave)';
    if (l.includes('setItem(PROGRESS_KEY,')) return 'real cleared level';
    if (l.includes('setItem(cfg.storageKey,')) return 'camera settings (device, not progress)';
    if (l.includes('setItem(UNLOCK_CFG.storageKey,')) return 'unlock toggle (own key)';
    if (l.includes("setItem('tomb_run_intro_seen'")) return 'intro seen flag (UI)';
    if (l.includes("setItem('tomb_run_banner_seen'")) return 'banner seen flag (UI)';
    return 'UNLISTED: ' + l;
  });
  const expected = [
    'banner seen flag (UI)', 'camera settings (device, not progress)', 'intro seen flag (UI)',
    'real cleared level', 'real save (writeSave)', 'unlock toggle (own key)'
  ];
  assert.deepEqual(classes.sort(), expected.sort(), 'the storage writes in the page: ' + JSON.stringify(lines));
  // the two real-progress writes go through the guard
  assert.match(HTML, /function writeSave\(s\)\{ if \(!progressWritesAllowed\(unlockState\)\) return;/);
  assert.ok(WIN_LINE.includes('progressWritesAllowed(unlockState)'));
  assert.equal(lines.filter(l => l.includes('setItem(PROGRESS_KEY,')).length, 1);
});

test('wiring: the page reads unlocks through the view, and the toggle sits in the settings panel with its note', () => {
  assert.ok(HTML.includes('const s = unlockView().save;'), 'wardrobe and cosmetics read the view');
  assert.ok(HTML.includes('const sv = loadSave(), uv = unlockView()'), 'world map reads the view');
  assert.ok(HTML.includes('function startRelics(){ try { const v = unlockView();'), 'a run starts from the view');
  assert.ok(HTML.includes('function startMoves(){ try { const v = unlockView();'), 'moves come from the view');
  assert.ok(HTML.includes('cleared = unlockView().cleared'), 'trials read the view');
  assert.ok(HTML.includes('const bv = unlockView().save.badges'), 'journal badges read the view');
  assert.ok(HTML.includes("ucb.id = 'unlock_all'") && HTML.includes('panel.appendChild(ur); panel.appendChild(unote);'), 'the toggle and its note sit in the settings panel');
  assert.ok(HTML.includes("showToast(UNLOCK_CFG.label + ': ' + (ucb.checked ? UNLOCK_CFG.note : UNLOCK_CFG.offNote) + '. ' + UNLOCK_CFG.applyNote);"), 'the toggle shows a toast saying when it applies');
  assert.ok(HTML.includes('SIM.moves = new Set(startMoves()); syncSlideButton();'), 'the Slide button updates when the toggle changes');
  assert.ok(HTML.includes("if (!progressWritesAllowed(unlockState)){ showToast('Testing mode"), 'the mode button refuses to save while the toggle is on');
});
