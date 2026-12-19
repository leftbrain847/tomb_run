// Review follow-up (PR #56): a level lost to the rival credits gems through gemsToCredit, like a win, so an assist run
// leaves set gems out and a later normal run of the same seed can still find them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';
const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const body = name => { const i = HTML.indexOf('function ' + name + '('); return HTML.slice(i, HTML.indexOf('\n}\n', i)); };

test('depth 29 lost gems: saveLostGems credits only what gemsToCredit allows, in the wallet and in bestGems', () => {
  const b = body('saveLostGems');
  assert.match(b, /ids = gemsToCredit\(RUN_MODE, SIM\.bank, GEM_BY_ID\)/);
  assert.match(b, /for \(const id of ids\)/);
  assert.match(b, /bestGems: \[\.\.\.new Set\(\[\.\.\.prev, \.\.\.ids\]\)\]/);
  assert.doesNotMatch(b, /of SIM\.bank\)|\.\.\.SIM\.bank\]/, 'the raw bank is not credited');
});

test('depth 29 lost gems: gemsToCredit drops set gems for assist and keeps them for normal', () => {
  const byId = {a: {kind: 'topaz'}, s: {kind: 'emerald', set: 'x'}};
  assert.deepEqual(T.gemsToCredit('assist', new Set(['a', 's']), byId), ['a']);
  assert.deepEqual(T.gemsToCredit('normal', new Set(['a', 's']), byId), ['a', 's']);
});
