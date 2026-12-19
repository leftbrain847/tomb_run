// depth item 29, RUN_MODE order: the saved game mode must be read at page load. RUN_MODE calls loadSave(),
// and loadSave() reads SAVE_KEY, so SAVE_KEY must be initialised before RUN_MODE. Before the fix, RUN_MODE ran
// first, the read threw, and the saved mode was ignored. These tests pin the order and run the real code.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

// the index of a line that starts with `prefix`, and that line; fails unless there is exactly one such line
function declLine(prefix) {
  const found = [...HTML.matchAll(new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.*$', 'gm'))];
  assert.equal(found.length, 1, `expected exactly one line starting with "${prefix}", found ${found.length}`);
  return {index: found[0].index, text: found[0][0]};
}

// the source text of a top-level declaration: from its first line through the brace that closes it (brace matching
// that skips string, template and comment text), plus the rest of that line (a trailing ';')
function extractDecl(startPrefix) {
  const start = declLine(startPrefix).index;
  const open = HTML.indexOf('{', start);
  assert.ok(open >= 0, `no opening brace after "${startPrefix}"`);
  let depth = 0, i = open;
  while (i < HTML.length) {
    const c = HTML[i], n = HTML[i + 1];
    if (c === '/' && n === '/') { i = HTML.indexOf('\n', i); continue; }
    if (c === '/' && n === '*') { i = HTML.indexOf('*/', i) + 2; continue; }
    if (c === '\'' || c === '"' || c === '`') {
      const q = c; i++;
      while (i < HTML.length && HTML[i] !== q) i += HTML[i] === '\\' ? 2 : 1;
      i++; continue;
    }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) break; }
    i++;
  }
  assert.equal(depth, 0, `unbalanced braces for "${startPrefix}"`);
  const eol = HTML.indexOf('\n', i);
  return HTML.slice(start, eol < 0 ? HTML.length : eol);
}

// the one-line declarations are taken whole from their line
function oneLine(prefix) { return declLine(prefix).text; }

const PARTS = {
  relics: () => extractDecl('const RELICS = {'),
  isRelicId: () => oneLine('function isRelicId('),
  normalizeRelics: () => extractDecl('function normalizeRelics('),
  modes: () => extractDecl('const MODES = {'),
  resolveMode: () => oneLine('function resolveMode('),
  defaultSave: () => oneLine('function defaultSave('),
  loadSave: () => extractDecl('function loadSave('),
  saveKeyV1: () => oneLine('const SAVE_KEY_V1 ='),
  saveKey: () => oneLine('const SAVE_KEY ='),
  runMode: () => oneLine('const RUN_MODE ='),
  // RUN_MODE prefers the testing toggle's own mode while it is on (depth 32): the toggle's state, read as the page reads it
  unlock: () => [extractDecl('const UNLOCK_CFG = {'), extractDecl('function unlockSanitize('), extractDecl('function unlockLoad('),
    oneLine('function unlockMode('), oneLine('const unlockStore ='), oneLine('let unlockState =')].join('\n'),
};

// the script in the order the spec gives: helpers, then the three save constants in page order
function buildScript({moveSaveKeyAfterRunMode = false} = {}) {
  const head = [PARTS.relics(), PARTS.isRelicId(), PARTS.normalizeRelics(), PARTS.modes(), PARTS.resolveMode(),
    PARTS.defaultSave(), PARTS.loadSave(), PARTS.unlock()].join('\n');
  const saveKeyV1 = PARTS.saveKeyV1(), saveKey = PARTS.saveKey(), runMode = PARTS.runMode();
  const tail = moveSaveKeyAfterRunMode
    ? [saveKeyV1, runMode, saveKey]
    : [saveKeyV1, saveKey, runMode];
  return head + '\n' + tail.join('\n') + '\n;RUN_MODE';
}

// runs the script in a fresh context with a localStorage stub holding the given raw save text (or nothing)
function runModeWith(script, rawSave) {
  const store = {};
  if (rawSave !== undefined) store.tomb_run_save_v1 = rawSave;
  const localStorage = {
    getItem(k) { return store[k] ?? null; },
    setItem(k, v) { store[k] = String(v); }
  };
  const ctx = vm.createContext({localStorage});
  return vm.runInContext(script, ctx);
}

// ---- Test A: source order

test('order: SAVE_KEY_V1, then SAVE_KEY, then RUN_MODE, each declared exactly once', () => {
  const a = declLine('const SAVE_KEY_V1 =').index;
  const b = declLine('const SAVE_KEY =').index;
  const c = declLine('const RUN_MODE =').index;
  assert.ok(a < b, 'const SAVE_KEY_V1 must come before const SAVE_KEY');
  assert.ok(b < c, 'const SAVE_KEY must come before const RUN_MODE');
});

// ---- Test B: behaviour when the page's own order is used

test('behaviour: the saved mode is read at load', () => {
  const script = buildScript();
  const save = mode => JSON.stringify({v: 1, mode});
  assert.equal(runModeWith(script, save('hardcore')), 'hardcore');
  assert.equal(runModeWith(script, save('assist')), 'assist');
  assert.equal(runModeWith(script, undefined), 'normal');
  assert.equal(runModeWith(script, save('toString')), 'normal');
  assert.equal(runModeWith(script, save(42)), 'normal');
});

// ---- Test C: the old order is detected

test('detection: with SAVE_KEY declared after RUN_MODE, a saved hardcore mode is ignored', () => {
  const script = buildScript({moveSaveKeyAfterRunMode: true});
  assert.equal(runModeWith(script, JSON.stringify({v: 1, mode: 'hardcore'})), 'normal');
});
