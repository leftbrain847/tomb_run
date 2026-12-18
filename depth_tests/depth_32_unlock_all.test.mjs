// depth 32: Unlock everything (testing). The pure UNLOCK ALL block is loaded without a browser, with the real tables
// (RELICS, SLOTS, RELIC_UNLOCK, COSMETICS, MAP, BADGES) and mapState taken from src/index.html. The claim under test:
// the toggle is a view over real progress. It is off by default, on it every level, relic, cosmetic and badge reads as
// unlocked, and nothing it grants is ever written to the real save or to the real cleared level.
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
const names = 'UNLOCK_CFG unlockSanitize unlockLoad unlockSave unlockCatalog effectiveProgress unlockSetOn unlockSetEquipped unlockSetWorn'.split(' ');
const U = new Function(TABLES + '\n' + MAP_FN + '\n' + BLOCK + '\nreturn {mapState, ' + names.join(', ') + ', RELICS, SLOTS, RELIC_UNLOCK, COSMETICS, BADGES, MAP};')();
const CFG = U.UNLOCK_CFG;

const SAVE_KEY = HTML.match(/const SAVE_KEY_V1 = '([^']+)'/)[1];
const PROGRESS_KEY = HTML.match(/const PROGRESS_KEY = '([^']+)'/)[1];
const CAMERA_KEY = 'tomb_run_camera_v1';
assert.ok(HTML.includes("storageKey: '" + CAMERA_KEY + "'"), 'camera settings key is in the page');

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

test('the toggle key is its own key, apart from the real save and the cleared level', () => {
  assert.equal(CFG.storageKey, 'tomb_run_unlock_all_v1');
  assert.notEqual(CFG.storageKey, SAVE_KEY);
  assert.notEqual(CFG.storageKey, PROGRESS_KEY);
  assert.notEqual(CFG.storageKey, CAMERA_KEY);
  const st = mem();
  U.unlockSave(st, U.unlockSetOn(null, true));
  assert.deepEqual(st.writes, [CFG.storageKey]);
  assert.ok(!(SAVE_KEY in st.m) && !(PROGRESS_KEY in st.m));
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

test('on: a real earn still shows from the real save; unlocks never lower real progress', () => {
  const v = U.effectiveProgress(realOf(realSave()), U.unlockSetOn(null, true), CAT);
  assert.ok(v.save.relics.owned.includes('stonesight'));
  assert.ok(v.save.cosmetics.owned.includes('hat.fedora'));
});

test('the real save is byte-identical through on, play, and off, except for genuinely earned progress', () => {
  const save = realSave();
  const before = JSON.stringify(save);
  let state = U.unlockSetOn(null, true);
  // toggling on: read the view and make picks under unlock; the picks go to the toggle state only
  const view = U.effectiveProgress(realOf(save), state, CAT);
  state = U.unlockSetEquipped(state, ['magnet', 'sprint'], CAT);
  state = U.unlockSetWorn(state, 'hat', 'crown', CAT);
  const ids = [...view.save.relics.owned];
  assert.equal(JSON.stringify(save), before, 'reading and picking under unlock never touches the real save');
  // playing: a real save call, with genuinely earned progress (a new level, a gem) written to the real object
  const playSave = JSON.parse(before);
  playSave.levels['2:7'] = {stars: {a: true, b: true}};
  playSave.gems.ruby_shard = 2;
  const earnedJson = JSON.stringify(playSave);
  // toggling off: the view is the real progress again, and the real save holds only what was earned
  const off = U.effectiveProgress(realOf(playSave), U.unlockSetOn(state, false), CAT);
  assert.equal(off.cleared, REAL_CLEARED);
  assert.deepEqual(off.save.relics.owned, ['stonesight'], 'no toggle relic reached the real save');
  assert.deepEqual(off.save.cosmetics.owned, ['hat.fedora', 'outfit.explorer', 'trail.none']);
  assert.deepEqual(off.save.cosmetics.worn, {hat: 'fedora'}, 'the toggle wear did not reach the real save');
  assert.ok(off.save.relics.owned.length < ids.length);
  // only the earned fields differ from the starting real save
  const diff = Object.keys(playSave).filter(k => JSON.stringify(playSave[k]) !== JSON.stringify(JSON.parse(before)[k]));
  assert.deepEqual(diff.sort(), ['gems', 'levels'].sort());
  assert.equal(JSON.stringify(playSave), earnedJson);
});

test('picks under unlock are kept in the toggle state and read back through the view', () => {
  let state = U.unlockSetOn(null, true);
  state = U.unlockSetEquipped(state, ['magnet', 'not_a_relic'], CAT);
  assert.deepEqual(state.equipped, ['magnet']);
  state = U.unlockSetWorn(state, 'hat', 'crown', CAT);
  state = U.unlockSetWorn(state, 'hat', 'no_such', CAT);
  assert.deepEqual(state.worn, {hat: 'crown'});
  const v = U.effectiveProgress(realOf(realSave()), state, CAT);
  assert.deepEqual(v.save.relics.equipped, ['magnet']);
  assert.equal(v.save.cosmetics.worn.hat, 'crown');
  assert.equal(v.save.cosmetics.worn.outfit, undefined);
});

test('state survives a save and load, and a junk saved state falls back cleanly', () => {
  const st = mem();
  const s = U.unlockSetWorn(U.unlockSetEquipped(U.unlockSetOn(null, true), ['ward'], CAT), 'trail', 'embers', CAT);
  U.unlockSave(st, s);
  const back = U.unlockLoad(st);
  assert.equal(back.on, true);
  assert.deepEqual(back.equipped, ['ward']);
  assert.deepEqual(back.worn, {trail: 'embers'});
  assert.equal(U.unlockLoad(mem({[CFG.storageKey]: JSON.stringify({on: true, equipped: 'x', worn: [1]})})).worn, null);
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

test('wiring: the page reads unlocks through the view and writes only through the real save path', () => {
  assert.ok(HTML.includes('const s = unlockView().save;'), 'wardrobe and cosmetics read the view');
  assert.ok(HTML.includes('const uv = unlockView()') || HTML.includes('const sv = loadSave(), uv = unlockView()'), 'world map reads the view');
  assert.ok(HTML.includes('function startRelics(){ try { const v = unlockView();'), 'a run starts from the view');
  assert.ok(HTML.includes('function startMoves(){ try { const v = unlockView();'), 'moves come from the view');
  assert.ok(HTML.includes("cleared = unlockView().cleared"), 'trials read the view');
  assert.ok(HTML.includes('const bv = unlockView().save.badges'), 'journal badges read the view');
  // the view is never saved: the only writeSave calls in the unlock wiring are on the real path, after the unlock branch
  const relicHandler = HTML.slice(HTML.indexOf('if (unlockState.on){   // unlock view: the pick goes'), HTML.indexOf('renderRelics(box);', HTML.indexOf('if (unlockState.on){   // unlock view: the pick goes')));
  assert.ok(relicHandler.includes('const cur = loadSave();') && !/writeSave\(s\)/.test(relicHandler), 'relic pick writes the fresh real save only off');
  assert.ok(!/unlockView\(\)\.save[^;]*writeSave/.test(HTML), 'no write is made from the view');
  assert.ok(HTML.includes("ucb.id = 'unlock_all'") && HTML.includes('ur.append(ucb, ulab); panel.appendChild(ur);'), 'the toggle sits in the settings panel');
});
