// A function declared twice in one script is replaced silently by the later one (hoisting). That hid a real bug on
// 2026-12-17: a 4-argument segDist (depth 15) replaced the 6-argument one the log hit uses, and in the page the render's
// copy replaced it back, breaking hidden walls and doors. This test fails on any repeated top-level function name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const scripts = [...HTML.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// top-level declarations start at column 0 in this page (the vendored three.js bundle is one minified line and is skipped)
function topLevelFunctions(src){
  const out = new Map();
  src.split('\n').forEach((line, i) => {
    const m = /^(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*\(/.exec(line);
    if (m) out.set(m[1], [...(out.get(m[1]) || []), i + 1]);
  });
  return out;
}

test('page: no top-level function name is declared twice in the same script', () => {
  const game = scripts.find(s => s.includes('// ==== LEVEL GEN BEGIN ===='));
  assert.ok(game, 'the game script is found');
  const dups = [...topLevelFunctions(game)].filter(([, lines]) => lines.length > 1);
  assert.deepEqual(dups, [], 'repeated function names (name, lines in the script): ' + JSON.stringify(dups));
});

test('page: the duplicate check catches a repeated name', () => {
  const dups = [...topLevelFunctions('function a(){}\nfunction b(){}\nfunction a(x){}\n')].filter(([, l]) => l.length > 1);
  assert.deepEqual(dups, [['a', [1, 3]]]);
});
