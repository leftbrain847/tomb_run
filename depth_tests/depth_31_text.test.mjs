// depth 31: text. The TYPE CFG block is loaded without a browser; the styling and debug wiring are checked on the page source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== TYPE CFG BEGIN ===='), b = HTML.indexOf('// ==== TYPE CFG END ====');
assert.ok(a > 0 && b > a, 'type block markers found');
const names = 'TYPE_CFG DEBUG_CFG typeCssVars typeApply debugLabelsOn checkpointLabel'.split(' ');
const T = new Function('const document = undefined, location = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const C = T.TYPE_CFG;
const STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, Roboto, "Helvetica Neue", Arial, sans-serif';
// the game script starts at the generator block; the vendored three.js above it is not ours to style
const GAME = HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ===='));
const HEAD = HTML.slice(0, HTML.indexOf('<script>'));

test('no external font, stylesheet or script loads in src/index.html', () => {
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/i.test(HTML), 'no Google Fonts');
  assert.ok(!/@import\s+url\(\s*['"]?https?:/i.test(HTML), 'no @import of an http stylesheet');
  assert.ok(!/<link[^>]*rel=["']?stylesheet[^>]*href=["']?https?:/i.test(HTML), 'no linked http stylesheet');
  assert.ok(!/@font-face/.test(HTML), 'no web font files');
});

test('every font-family and font shorthand in the page uses the one system stack', () => {
  const uses = [...(HEAD + GAME).matchAll(/font-family\s*:\s*([^;'"}]+)/g)].map(m => m[1]);
  assert.ok(uses.length > 0, 'the page declares font-family somewhere');
  for (const u of uses) assert.match(u, /^var\(--font-ui,/, 'font-family: ' + u);
  const shorthand = [...(HEAD + GAME).matchAll(/(?<![\w-])font\s*:\s*([^;'"}]+)/g)].map(m => m[1]);
  for (const u of shorthand) assert.match(u, /var\(--font-ui,/, 'font: ' + u);
  assert.ok(!/system-ui,\s*(-apple-system,\s*)?sans-serif/.test(GAME.replace(/var\(--font-ui,[^)]*\)/g, '')), 'no bare system-ui stack left in the game script');
});

test('the TYPE_CFG family is the one system stack, and the CSS var is set from it', () => {
  assert.equal(C.family, STACK);
  assert.ok(!/fonts?\.|https?:/.test(C.family), 'no external font name in the stack');
  const v = Object.fromEntries(T.typeCssVars(C));
  assert.equal(v['--font-ui'], STACK);
  assert.equal(v['--num-variant'], 'tabular-nums');
  assert.match(HTML, /typeApply\(document\.documentElement, TYPE_CFG\);/);
});

test('type scale is increasing, weights and tracking come from the config', () => {
  const s = Object.values(C.size);
  assert.deepEqual(s, [...s].sort((x, y) => x - y));
  assert.equal(new Set(s).size, s.length, 'no two steps share a size');
  assert.deepEqual(C.weight, { regular: 400, medium: 500, semibold: 600 });
  assert.equal(C.track.title, '-0.01em');
  assert.equal(C.track.caps, '0.04em');
  assert.ok(C.color.primary && C.color.secondary && C.shadow, 'colours and shadow are set');
});

test('no hard-coded font sizes or weights are left in the game script or the page head', () => {
  assert.ok(!/font-size\s*:\s*\d/.test(GAME + HEAD), 'font-size literals all go through the scale');
  assert.ok(!/font-weight\s*:\s*700/.test(GAME + HEAD));
  assert.ok(!/font\s*:\s*\d{3} \d/.test(GAME + HEAD), 'font shorthand literals all go through the scale');
});

test('debug labels are off by default and on only with the debug flag (pure function)', () => {
  assert.equal(T.DEBUG_CFG.labels, false, 'off by default');
  assert.equal(T.debugLabelsOn(''), false);
  assert.equal(T.debugLabelsOn('?level=3&seed=7'), false);
  assert.equal(T.debugLabelsOn('?debug=1'), true);
  assert.equal(T.debugLabelsOn('?seed=7&debug=1'), true);
  assert.equal(T.debugLabelsOn('?debug=0'), false);
  assert.equal(T.debugLabelsOn('?debug=true'), false, 'only the exact on value');
  assert.equal(T.debugLabelsOn('?debug='), false);
  assert.equal(T.debugLabelsOn('?debug=1', { labels: false, param: 'debug', on: '1' }), true);
  assert.equal(T.debugLabelsOn('', { labels: true, param: 'debug', on: '1' }), true, 'the config can force them on');
});

test('the room HUD shows a name only behind the flag; the placeholder text is gone', () => {
  assert.match(HTML, /const DEBUG_LABELS = debugLabelsOn\(location\.search\);/);
  assert.match(HTML, /\(noteT > 0 \|\| won\) \? note : \(DEBUG_LABELS \? roomName\(p\.x,p\.z\) : ''\)/);
  assert.match(HTML, /<div id="room"><\/div>/);
  assert.ok(!/id="room">room_/.test(HTML), 'no room_1 placeholder in the markup');
});

test('checkpoint names read as words in the death message; the names themselves are unchanged', () => {
  for (const n of ['start', 'room_1_back', 'room_3_entry', 'room_3_door', 'the arena']) {
    const out = T.checkpointLabel(n);
    assert.ok(!/_/.test(out) && out.length > 0, n + ' -> ' + out);
  }
  assert.equal(T.checkpointLabel('start'), 'the start');
  assert.match(HTML, /"back to " \+ checkpointLabel\(cp\.name\)/);
  assert.match(HTML, /\{name:"start", x:5, z:14, y:0\}/, 'sim checkpoint name kept');
  assert.match(HTML, /\{name:"room_1", x0:0, x1:10, z0:0, z1:16\}/, 'sim bounds name kept');
});

test('the browser check hooks stay as they are', () => {
  assert.match(HTML, /document\.documentElement\.dataset\.kinds = /);
  assert.match(HTML, /document\.documentElement\.dataset\.frames = String\(\+\+FRAMES\)/);
});

test('the score and timer HUD uses tabular numerals; titles use tight tracking', () => {
  assert.match(HTML, /#gems,#keys,#challenge,#endless,\.num\{font-variant-numeric:var\(--num-variant,tabular-nums\)\}/);
  assert.match(HTML, /\.t-title,#intro h2,#campanel h3\{letter-spacing:var\(--ls-title/);
});
