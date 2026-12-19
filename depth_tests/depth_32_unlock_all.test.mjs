// depth 32: Unlock everything (testing). The claims under test:
//  1. The toggle is a view: on, every level, relic, cosmetic and badge reads as unlocked (pure block, real tables).
//  2. While the toggle is on, the game writes no progress: the real save, the cleared level, records, purchases, badges,
//     mode and mute are all held. A run that loaded under the toggle stays held if it is turned off mid-run, and a tab
//     loaded before it went on is held too. Checked by loading the page's own code (writeSave, the win line, setMuted,
//     checkBadges, and the Mode, relic, wardrobe and toggle handlers) against a fake localStorage that records every
//     setItem, removeItem, clear and bracket assignment. One load() is one page load.
//  3. Picks made under the toggle (relics, wardrobe, mode, mute) live under the toggle's own key and reach the next run.
//  4. A scan lists every use of localStorage in the page; nothing removes, clears or assigns storage.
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
const names = 'UNLOCK_CFG unlockSanitize unlockLoad unlockSave unlockCatalog effectiveProgress unlockSetOn unlockSetEquipped unlockSetWorn unlockSetMode unlockSetMuted unlockMode unlockMuted unlockRestartReloads progressWritesAllowed'.split(' ');
const U = new Function(TABLES + '\n' + MAP_FN + '\n' + BLOCK + '\nreturn {mapState, ' + names.join(', ') + ', RELICS, SLOTS, RELIC_UNLOCK, COSMETICS, BADGES, MAP};')();
const CFG = U.UNLOCK_CFG;

const SAVE_KEY = HTML.match(/const SAVE_KEY_V1 = '([^']+)'/)[1];
const PROGRESS_KEY = HTML.match(/const PROGRESS_KEY = '([^']+)'/)[1];
const CAMERA_KEY = 'tomb_run_camera_v1';
assert.ok(HTML.includes("storageKey: '" + CAMERA_KEY + "'"), 'camera settings key is in the page');

// one whole line of the page, found by a pattern (for consts and statements without brackets)
function lineSrc(re, what){ const m = HTML.match(re); assert.ok(m, 'line found: ' + what); return m[0]; }
// the body of an event handler `... => {BODY}` that starts at the last `from` text before `anchor`
function handlerBody(from, anchor){
  const at = HTML.indexOf(anchor);
  assert.ok(at > 0, 'handler anchor found: ' + anchor);
  const s = HTML.lastIndexOf(from, at);
  assert.ok(s > 0, 'handler found: ' + from);
  const open = HTML.indexOf('{', s + from.length - 1);
  let depth = 0;
  for (let i = open; i < HTML.length; i++){
    if (HTML[i] === '{') depth++;
    else if (HTML[i] === '}' && --depth === 0) return HTML.slice(open + 1, i);
  }
  assert.fail('handler closed: ' + from);
}

// the page's own code, run against whatever localStorage the test passes in. One call of H is one page load: the
// toggle is read from storage, RUN_UNLOCKED is snapshotted, RUN_MODE and the mute setting are read, as in the page.
const HARNESS_FNS = ['defaultSave', 'loadSave', 'normalizeRelics', 'isRelicId', 'writeSave', 'clearedLevel', 'cosmeticsOf',
  'cosmeticOwned', 'buyCosmetic', 'wearCosmetic', 'wornCosmetic', 'saveWeeklyBest', 'starTotals', 'slotCount', 'unlockedRelics',
  'equippedRelics', 'resolveMode', 'nextMode', 'unlockedMoves', 'startMoves', 'syncSlideButton', 'syncWhipButton', 'realWritesAllowed', 'unlockUpdate', 'unlockView', 'startRelics', 'setMuted', 'checkBadges'];
const HARNESS_CONSTS = ['COSMETIC_DEFAULTS', 'STARS', 'MODES', 'MODE_ORDER', 'MOVES'];
const KEY_LINES = [
  lineSrc(/^const SAVE_KEY_V1 = [^\n]*$/m, 'SAVE_KEY_V1'), lineSrc(/^const SAVE_KEY = SAVE_KEY_V1;[^\n]*$/m, 'SAVE_KEY'),
  lineSrc(/^const PROGRESS_KEY = [^\n]*$/m, 'PROGRESS_KEY')
];
const LOAD_LINES = [
  'const unlockStore = localStorage;',   // the page: (() => { try { return localStorage; } catch (e) { return null; } })()
  lineSrc(/^let unlockState = unlockLoad\(unlockStore\);$/m, 'unlockState'),
  lineSrc(/^const RUN_UNLOCKED = [^\n]*$/m, 'RUN_UNLOCKED'),
  lineSrc(/^const UNLOCK_CAT = [^\n]*$/m, 'UNLOCK_CAT'),
  lineSrc(/^const RUN_MODE = [^\n]*$/m, 'RUN_MODE'),
  'const AUDIO = {muted: false}, muteBtn = {textContent: ""};',
  lineSrc(/^AUDIO\.muted = [^\n]*$/m, 'mute load')
];
// the win path's cleared-level line (the only progress write outside writeSave)
const WIN_LINE = lineSrc(/^  if \(!DAILY_RUN && realWritesAllowed\(\)\)[^\n]*$/m, 'win line');
// restart()'s first line: the reload when the toggle went off since this page loaded
const RESTART_LINE = lineSrc(/^  if \(unlockRestartReloads\([^\n]*$/m, 'restart reload line');
// the click handlers, as the page wrote them
const MODE_BODY = handlerBody("document.getElementById('lvlmode').addEventListener('click', e => {", 'unlockUpdate(st => unlockSetMode(');
const RELIC_BODY = handlerBody("card.addEventListener('click', e => {", 'unlockUpdate(st => unlockSetEquipped(');
const WARDROBE_BODY = handlerBody("card.addEventListener('click', e => {", 'unlockUpdate(st => unlockSetWorn(');
const TOGGLE_BODY = handlerBody("ucb.addEventListener('change', () => {", 'unlockUpdate(st => unlockSetOn(st, ucb');
const H = new Function('localStorage', 'stub', [
  TABLES, ...HARNESS_CONSTS.map(declSrc), ...KEY_LINES, ...HARNESS_FNS.map(declSrc), BLOCK, ...LOAD_LINES,
  'const {showToast, location, refreshCosmetics, renderWardrobe, renderRelics, newBadges, runStats, badgeHaves, showBadgeToast, level, SIM, document} = stub;',
  'const ev = {stopPropagation(){}};',
  'return {writeSave, loadSave, buyCosmetic, wearCosmetic, saveWeeklyBest, clearedLevel, unlockView, startRelics, setMuted, checkBadges,',
  '  RUN_MODE, RUN_UNLOCKED, AUDIO,',
  '  winWrite: (LEVEL_NO, DAILY_RUN) => { ' + WIN_LINE + '\n },',
  '  modeClick: () => { const e = ev; ' + MODE_BODY + ' },',
  '  relicClick: (on, eq, id, slots) => { const e = ev, box = null; ' + RELIC_BODY + ' },',
  '  wardrobeClick: (slot, id) => { const e = ev, box = null, it = COSMETICS[slot][id]; ' + WARDROBE_BODY + ' },',
  '  toggle: checked => { const ucb = {checked}, showUnlockNote = () => {}, SIM = {}; ' + TOGGLE_BODY + ' },',
  '  restartFirst: () => { ' + RESTART_LINE + '\n return \'in page\'; },',
  '  startMoves,',
  '  setOn: v => unlockUpdate(st => unlockSetOn(st, v)),',
  '  state: () => unlockState };'
].join('\n'));
// a page load: stubs for the screen; reloads and toasts are counted
function load(st){
  const log = {reloads: 0, toasts: [], badgeToasts: 0};
  const buttons = {slide: {hidden: true}, whip: {hidden: true}};
  const stub = {
    showToast: t => log.toasts.push(t), location: {reload(){ log.reloads++; }}, refreshCosmetics(){}, renderWardrobe(){}, renderRelics(){},
    newBadges: () => [{id: 'first_clear', name: 'First clear'}], runStats: () => ({}), badgeHaves: (m, s) => s.badges,
    showBadgeToast: () => { log.badgeToasts++; }, level: {}, SIM: {}, document: {getElementById: id => buttons[id]}
  };
  const h = H(st, stub);
  h.log = log; h.buttons = buttons;
  return h;
}

// a storage stand-in that records every change it is asked to make: setItem, removeItem, clear, and bracket or property
// assignment and delete (localStorage[k] = v), so no way of writing slips past a test
const mem = (init = {}) => {
  const m = {...init}, writes = [];
  const api = {
    getItem: k => (k in m ? m[k] : null),
    setItem: (k, v) => { writes.push(k); m[k] = String(v); },
    removeItem: k => { writes.push('remove ' + k); delete m[k]; },
    clear: () => { writes.push('clear'); for (const k of Object.keys(m)) delete m[k]; },
    m, writes
  };
  return new Proxy(api, {
    get: (t, k) => (k in t ? t[k] : m[k]),
    set: (t, k, v) => { writes.push('assign ' + String(k)); m[k] = String(v); return true; },
    deleteProperty: (t, k) => { writes.push('delete ' + String(k)); delete m[k]; return true; }
  });
};
const thrower = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
// every change made to a real key (the save or the cleared level), by any route
const realChanges = (st, from = 0) => st.writes.slice(from).filter(w => w === 'clear' || w.endsWith(SAVE_KEY) || w.endsWith(PROGRESS_KEY));

// the real catalog, built the way the page builds it
const CAT = U.unlockCatalog({RELICS: U.RELICS, SLOTS: U.SLOTS, RELIC_UNLOCK: U.RELIC_UNLOCK, COSMETICS: U.COSMETICS, MAP: U.MAP, BADGES: U.BADGES});

// a real save shaped like defaultSave() in the page, with some genuine progress
const realSave = () => ({
  v: 1, gems: {diamond: 1}, wallet: 120, levels: {'1:1': {stars: {a: true}}}, badges: {first_gem: '2026-12-01'},
  relics: {owned: ['stonesight'], equipped: ['stonesight']}, sets: {}, cosmetics: {owned: ['hat.fedora', 'outfit.explorer', 'trail.none'], worn: {hat: 'fedora'}},
  stats: {deaths: {}, runs: 0}, settings: {muted: false}, ghosts: {}, daily: {last: '', streak: 0, best: {}}, lore: [], mode: 'normal'
});
const REAL_CLEARED = 3, REAL_STARS = 4;
// a new player's save (nothing earned)
const defaultLike = () => ({v: 1, gems: {}, wallet: 0, levels: {}, badges: {}, relics: {owned: [], equipped: []}, sets: {},
  cosmetics: {owned: [], worn: {}}, stats: {deaths: {}, runs: 0}, settings: {muted: false}, ghosts: {}, daily: {last: '', streak: 0, best: {}}, lore: [], mode: 'normal'});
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

test('picks under unlock read back through the view; the real lists do not change', () => {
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

test('the stored toggle holds the on flag and every pick made under it (relics, wardrobe, mode, mute), under its own key', () => {
  const st = mem();
  let state = U.unlockSetWorn(U.unlockSetEquipped(U.unlockSetOn(null, true), ['ward'], CAT), 'trail', 'embers', CAT);
  state = U.unlockSetMuted(U.unlockSetMode(state, 'hardcore'), true);
  U.unlockSave(st, state);
  assert.deepEqual(st.writes, [CFG.storageKey]);
  assert.deepEqual(JSON.parse(st.m[CFG.storageKey]), {on: true, equipped: ['ward'], worn: {trail: 'embers'}, mode: 'hardcore', muted: true});
  const back = U.unlockLoad(st);
  assert.deepEqual(back, {on: true, equipped: ['ward'], worn: {trail: 'embers'}, mode: 'hardcore', muted: true});
  assert.equal(U.unlockSave(thrower, state), false, 'a full or denied store is reported, not thrown');
  // junk picks read as "no pick"
  assert.deepEqual(U.unlockSanitize({on: true, equipped: 'x', worn: [], mode: 3, muted: 'yes'}), {on: true, equipped: null, worn: null, mode: null, muted: null});
  // mode and mute: the toggle's pick while on (when made), else the real one
  assert.equal(U.unlockMode(state, 'normal'), 'hardcore');
  assert.equal(U.unlockMode(U.unlockSetOn(state, false), 'normal'), 'normal');
  assert.equal(U.unlockMode(U.unlockSetOn(null, true), 'assist'), 'assist');
  assert.equal(U.unlockMuted(state, false), true);
  assert.equal(U.unlockMuted(U.unlockSetOn(state, false), false), false);
  assert.equal(U.unlockMuted(U.unlockSetOn(null, true), true), true);
});

test('the write guard: off only when the toggle was off at load, is off in this page, and is off in storage', () => {
  const on = U.unlockSetOn(null, true), off = U.unlockSetOn(null, false);
  assert.equal(U.progressWritesAllowed(false, off, off), true);
  assert.equal(U.progressWritesAllowed(true, off, off), false, 'toggle on at page load');
  assert.equal(U.progressWritesAllowed(false, on, off), false, 'toggle on in this page');
  assert.equal(U.progressWritesAllowed(false, off, on), false, 'toggle on in another tab');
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
  const h = load(st);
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
  const h = load(st);
  h.setOn(true);
  const writesBefore = st.writes.length;
  h.winWrite(44, false); h.winWrite(45, true);
  h.writeSave(h.loadSave()); h.saveWeeklyBest('2026-W51', 1);
  const realWrites = st.writes.slice(writesBefore).filter(k => k === SAVE_KEY || k === PROGRESS_KEY);
  assert.deepEqual(realWrites, []);
});

test('toggle off again: the testing run still writes nothing; from the next page load, writes resume', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);   // a run started under the toggle
  assert.equal(h.RUN_UNLOCKED, true);
  const from = st.writes.length;
  h.toggle(false);       // turned off mid-run, from the settings panel
  assert.equal(h.state().on, false);
  h.winWrite(30, false);
  const sv = h.loadSave(); sv.gems.ruby_shard = 9; h.writeSave(sv);
  h.setMuted(true);
  h.checkBadges();
  assert.deepEqual(realChanges(st, from), [], 'the testing run did not count after the toggle went off');
  assert.equal(h.log.badgeToasts, 0);
  const next = load(st);  // the next run
  assert.equal(next.RUN_UNLOCKED, false);
  next.winWrite(30, false);
  assert.equal(st.m[PROGRESS_KEY], '30', 'the real cleared level saves once the toggle is off');
  const sv2 = next.loadSave(); sv2.gems.ruby_shard = 2; next.writeSave(sv2);
  assert.equal(JSON.parse(st.m[SAVE_KEY]).gems.ruby_shard, 2);
  next.checkBadges();
  assert.equal(next.log.badgeToasts, 1, 'badges award again off the toggle');
  assert.equal(JSON.parse(st.m[SAVE_KEY]).badges.first_clear !== undefined, true);
});

test('toggle on mid-run: writes stop at once in that page', () => {
  const st = seeded();
  const h = load(st);
  assert.equal(h.RUN_UNLOCKED, false);
  const from = st.writes.length;
  h.toggle(true);
  h.winWrite(30, false); h.writeSave(h.loadSave()); h.setMuted(true); h.checkBadges();
  assert.deepEqual(realChanges(st, from), []);
});

test('another tab: a page loaded before the toggle went on writes nothing once another tab turns it on', () => {
  const st = seeded();
  const old = load(st);          // tab A, toggle off
  const from = st.writes.length;
  load(st).toggle(true);         // tab B turns it on
  assert.equal(old.state().on, false, "tab A's own copy is stale");
  old.winWrite(30, false);
  const sv = old.loadSave(); sv.wallet = 9999; old.writeSave(sv);
  old.setMuted(true);
  old.checkBadges();
  old.relicClick(false, [], 'magnet', 4);
  old.wardrobeClick('hat', 'crown');
  assert.deepEqual(realChanges(st, from), [], 'tab A wrote nothing real');
  assert.equal(U.unlockLoad(st).on, true, "tab A's mute did not turn the toggle back off");
});

// ---- picks under the toggle reach the next run (every way into a run reloads the page)

test('relic picks under the toggle reach the next run; the real equipped list does not change', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  const from = st.writes.length;
  h.relicClick(false, [], 'magnet', 4);
  const eq = h.unlockView().save.relics.equipped;
  h.relicClick(false, eq, 'ward', 4);
  assert.deepEqual(realChanges(st, from), []);
  const next = load(st);   // the reload into a run
  assert.deepEqual(next.startRelics(), ['magnet', 'ward'], 'the run starts with the relics picked under the toggle');
  next.relicClick(true, ['magnet', 'ward'], 'magnet', 4);
  assert.deepEqual(load(st).startRelics(), ['ward'], 'taking one off also carries');
  assert.deepEqual(JSON.parse(st.m[SAVE_KEY]).relics, realSave().relics);
  // off again: the real list is back
  load(st).setOn(false);
  assert.deepEqual(load(st).startRelics(), ['stonesight']);
});

test('wardrobe picks under the toggle reach the next run; nothing is bought and the real worn list does not change', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  const from = st.writes.length;
  h.wardrobeClick('hat', 'crown');
  h.wardrobeClick('trail', 'embers');
  assert.deepEqual(realChanges(st, from), []);
  const v = load(st).unlockView().save;
  assert.equal(v.cosmetics.worn.hat, 'crown');
  assert.equal(v.cosmetics.worn.trail, 'embers');
  assert.deepEqual(JSON.parse(st.m[SAVE_KEY]), realSave(), 'wallet, owned and worn are as they were');
  load(st).setOn(false);
  assert.equal(load(st).unlockView().save.cosmetics.worn.hat, 'fedora');
});

test('mode under the toggle: every mode is selectable from the Mode button, it reaches the next run, and the real mode is kept', () => {
  const st = seeded();
  load(st).setOn(true);
  const seen = [];
  for (let i = 0; i < 4; i++){
    const h = load(st);
    seen.push(h.RUN_MODE);
    const from = st.writes.length;
    h.modeClick();
    assert.equal(h.log.reloads, 1, 'the Mode button reloads into the new mode');
    assert.deepEqual(h.log.toasts, []);
    assert.deepEqual(realChanges(st, from), []);
  }
  assert.deepEqual(seen, ['normal', 'assist', 'hardcore', 'normal'], 'every mode, in order');
  assert.equal(JSON.parse(st.m[SAVE_KEY]).mode, 'normal', 'the real save keeps its mode');
  // off: the real mode applies and the button saves to the real save again
  load(st).modeClick();            // pick assist under the toggle
  load(st).setOn(false);
  const off = load(st);
  assert.equal(off.RUN_MODE, 'normal');
  off.modeClick();
  assert.equal(JSON.parse(st.m[SAVE_KEY]).mode, 'assist');
  assert.equal(load(st).RUN_MODE, 'assist');
});

test('mode: turned off during a testing run, the Mode button writes nothing and says to reload', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  h.toggle(false);
  const from = st.writes.length;
  h.modeClick();
  assert.deepEqual(realChanges(st, from), []);
  assert.equal(h.log.reloads, 0);
  assert.equal(h.log.toasts.at(-1), CFG.reloadNote, 'the Mode button says to reload (after the toggle\'s own toast)');
});

test('mute under the toggle is kept under its key, holds across levels, and never reaches the real save', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  assert.equal(h.AUDIO.muted, false);
  const from = st.writes.length;
  h.setMuted(true);
  assert.equal(h.AUDIO.muted, true);
  assert.deepEqual(realChanges(st, from), []);
  assert.equal(load(st).AUDIO.muted, true, 'the next level is still muted');
  assert.equal(JSON.parse(st.m[SAVE_KEY]).settings.muted, false);
  load(st).setOn(false);
  assert.equal(load(st).AUDIO.muted, false, 'off: the real mute setting');
  load(st).setMuted(true);
  assert.equal(JSON.parse(st.m[SAVE_KEY]).settings.muted, true, 'off: mute saves to the real save');
});

test('badges: under the toggle no badge is awarded or toasted (every badge already reads as earned)', () => {
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  const from = st.writes.length;
  h.checkBadges(); h.checkBadges();
  assert.equal(h.log.badgeToasts, 0);
  assert.deepEqual(realChanges(st, from), []);
});

test('the settings toggle writes only its own key', () => {
  const st = seeded();
  const h = load(st);
  const from = st.writes.length;
  h.toggle(true); h.toggle(false); h.toggle(true);
  assert.deepEqual(st.writes.slice(from), [CFG.storageKey, CFG.storageKey, CFG.storageKey]);
  assert.equal(h.log.toasts.length, 3);
});

test('the real save never changes while the toggle is on, across a full play session', () => {
  const st = seeded();
  const h = load(st);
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

test('restart: after the toggle goes off mid-run (here or in another tab), Restart reloads, so the next run can save', () => {
  assert.equal(U.unlockRestartReloads(true, U.unlockSetOn(null, false)), true);
  assert.equal(U.unlockRestartReloads(true, U.unlockSetOn(null, true)), false);
  assert.equal(U.unlockRestartReloads(false, U.unlockSetOn(null, false)), false);
  assert.equal(U.unlockRestartReloads(false, U.unlockSetOn(null, true)), false);
  const st = seeded();
  load(st).setOn(true);
  const h = load(st);
  assert.equal(h.restartFirst(), 'in page', 'still on: Restart stays in the page');
  h.toggle(false);
  assert.equal(h.restartFirst(), undefined);
  assert.equal(h.log.reloads, 1, 'toggled off: Restart reloads');
  const fresh = seeded();
  const offPage = load(fresh);
  offPage.toggle(true); offPage.toggle(false);
  assert.equal(offPage.restartFirst(), 'in page', 'a page loaded with the toggle off restarts in place');
  const stale = load(st);   // loaded with the toggle off (h turned it off above); another tab turns it on, then off again
  load(st).setOn(true);
  assert.equal(stale.restartFirst(), 'in page');
  // restart() runs this line first, and the off note promises it
  assert.match(declSrc('restart'), /^function restart\(\)\{\n  if \(unlockRestartReloads\(RUN_UNLOCKED, unlockLoad\(unlockStore\)\)\)\{ location\.reload\(\); return; \}/);
  assert.match(CFG.offNote, /from the next run/);
});

test('move buttons: the toggle shows and hides both the Slide and the whip buttons at once; restart and a win re-check both', () => {
  const st = mem({[SAVE_KEY]: JSON.stringify(defaultLike()), [PROGRESS_KEY]: '0'});   // a new player: no moves earned
  const h = load(st);
  h.toggle(true);
  const all = h.startMoves();
  assert.ok(all.includes('slide') && all.includes('whip'), 'the toggle unlocks every move');
  assert.equal(h.buttons.slide.hidden, false, 'Slide button shown');
  assert.equal(h.buttons.whip.hidden, false, 'whip button shown');
  h.toggle(false);
  assert.deepEqual(h.startMoves(), []);
  assert.equal(h.buttons.slide.hidden, true);
  assert.equal(h.buttons.whip.hidden, true);
  assert.match(declSrc('restart'), /syncSlideButton\(\); syncWhipButton\(\);/, 'restart re-checks both');
  assert.match(declSrc('onWin'), /syncSlideButton\(\); syncWhipButton\(\);/, 'a win re-checks both');
});

test('world map: it reads cleared levels and stars only through the view', () => {
  const body = declSrc('openWorldMap');
  assert.match(body, /\buv = unlockView\(\)/);
  const calls = [...body.matchAll(/mapState\(([^)]*)\)/g)].map(m => m[1]);
  assert.deepEqual(calls, ['uv.cleared, uv.stars'], 'every map state comes from the view');
  assert.ok(!/clearedLevel\(|starTotals\(/.test(body), 'no real cleared level or star total in the map');
});

test('toasts: no "Relic unlocked" or "Secret route revealed" while real writes are held', () => {
  assert.match(declSrc('saveWinGems'), /if \(rewards\.length && realWritesAllowed\(\)\) showToast\('Relic unlocked: '/);
  assert.match(declSrc('recordTrialCrossing'), /if \(realWritesAllowed\(\)\) showToast\('Relic unlocked: '/);
  assert.match(declSrc('saveLore'), /if \(realWritesAllowed\(\) && loreComplete\(s\.lore, f\.temple\)\) showToast\('Secret route/);
  assert.equal(CFG.reloadNote, "Testing mode is holding this run's saves: reload, then change the mode");
});

// the page's own code: every line but the vendored, minified library lines (three.js is one line of ~600 KB)
const OWN = HTML.split('\n').filter(l => l.length < 2000);
const VENDOR = HTML.split('\n').filter(l => l.length >= 2000);

test('scan: every use of localStorage in the page is listed, nothing removes, clears or assigns storage, and progress writes are guarded', () => {
  for (const l of VENDOR) assert.ok(!/localStorage|removeItem/.test(l), 'no storage use in vendored lines');
  // every occurrence of localStorage in code, classified (comments skipped)
  const uses = [];
  for (const l of OWN){
    const code = l.replace(/\/\/.*$/, '');
    for (const m of code.matchAll(/localStorage(.{0,40})/g)) uses.push({line: l.trim().slice(0, 140), after: m[1]});
  }
  const classes = uses.map(({line, after}) => {
    if (after.startsWith('.getItem(')) return 'read';
    if (after.startsWith(".setItem(SAVE_KEY,")) return 'real save (writeSave)';
    if (after.startsWith('.setItem(PROGRESS_KEY,')) return 'real cleared level';
    if (after.startsWith(".setItem('tomb_run_intro_seen'")) return 'intro seen flag (UI)';
    if (after.startsWith(".setItem('tomb_run_banner_seen'")) return 'banner seen flag (UI)';
    if (after.startsWith('; } catch (e) { return null; } })()')) return 'store handle (unlock key or camera settings)';
    if (after.startsWith(', camSet)')) return 'camera settings (device, not progress)';
    if (after.startsWith(' and the save)')) return 'comment text';
    return 'UNLISTED: ' + line;
  });
  const unlisted = classes.filter(c => c.startsWith('UNLISTED'));
  assert.deepEqual(unlisted, [], 'every use of localStorage is a listed one');
  const writes = classes.filter(c => c !== 'read' && c !== 'comment text').sort();
  assert.deepEqual(writes, ['banner seen flag (UI)', 'camera settings (device, not progress)', 'intro seen flag (UI)',
    'real cleared level', 'real save (writeSave)', 'store handle (unlock key or camera settings)', 'store handle (unlock key or camera settings)'].sort());
  // the two store handles go only to the unlock key and the camera settings
  const handles = OWN.filter(l => l.includes('return localStorage;'));
  assert.equal(handles.length, 2);
  assert.ok(handles.some(l => l.startsWith('const unlockStore = ')) && handles.some(l => l.startsWith('let camSet = cameraLoad(')));
  // calls through any handle: only setItem to the unlock key or the camera key; no removeItem, clear, key, bracket or assignment
  const setItems = OWN.map(l => l.replace(/\/\/.*$/, '')).filter(l => /\.setItem\(/.test(l) && !/localStorage\.setItem\(/.test(l));
  assert.deepEqual(setItems.map(l => l.trim().slice(0, 45)).sort(), [
    'try { storage.setItem(UNLOCK_CFG.storageKey, ', 'try { storage.setItem(cfg.storageKey, JSON.st'].sort());
  const bad = OWN.map(l => l.replace(/\/\/.*$/, '')).filter(l =>
    /\.removeItem\(|(localStorage|[sS]tor(e|age))\s*\.\s*clear\(|(localStorage|[sS]tor(e|age))\s*\[|(localStorage|[sS]tor(e|age))\s*\.\s*[A-Za-z_$][\w$]*\s*=[^=]|Storage\.prototype|sessionStorage|indexedDB/.test(l));
  assert.deepEqual(bad, [], 'no other way of changing storage');
  // the two real-progress writes go through the guard
  assert.match(HTML, /function writeSave\(s\)\{ if \(!realWritesAllowed\(\)\) return;/);
  assert.ok(WIN_LINE.includes('realWritesAllowed()'));
  assert.equal(OWN.filter(l => l.includes('setItem(PROGRESS_KEY,')).length, 1);
  // the guard snapshots the toggle at load and re-reads its key each time
  assert.match(HTML, /^const RUN_UNLOCKED = unlockState\.on;/m);
  assert.match(HTML, /^function realWritesAllowed\(\)\{ return progressWritesAllowed\(RUN_UNLOCKED, unlockState, unlockLoad\(unlockStore\)\); \}/m);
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
  assert.ok(HTML.includes('unlockUpdate(st => unlockSetMode(st, nextMode(RUN_MODE)));'), 'the mode button saves under the toggle key while it is on');
});
