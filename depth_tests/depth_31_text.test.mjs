// depth 31: text. The TYPE CFG block is loaded without a browser; the styling and debug wiring are checked on the page source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== TYPE CFG BEGIN ===='), b = HTML.indexOf('// ==== TYPE CFG END ====');
assert.ok(a > 0 && b > a, 'type block markers found');
const names = 'TYPE_CFG DEBUG_CFG typeCssVars typeApply typeCss debugLabelsOn checkpointLabel'.split(' ');   // depth 33: typeCss added
const T = new Function('const document = undefined, location = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {' + names.join(',') + '};')();
const C = T.TYPE_CFG;
// two system stacks since the 0.0.04 font change: New York for titles, SF for body and UI (depth_32_fonts pins the rest)
const TITLE_STACK = 'ui-serif, "New York", Georgia, "Times New Roman", serif';
const UI_STACK = 'system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
// the game script starts at the generator block; the vendored three.js above it is not ours to style
// the page's CSS: every <style> block, and the camera panel css string built in the script
const STYLES = [...HTML.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]);
const CAM_START = HTML.indexOf("css.textContent = '.camround");
const CAM_CSS = CAM_START > 0 ? (new Function('return (' + HTML.slice(CAM_START + 'css.textContent = '.length, HTML.indexOf("#campanel button.on", CAM_START) + HTML.slice(HTML.indexOf("#campanel button.on", CAM_START)).indexOf("';") + 1) + ');'))() : '';
const GAME = HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ===='));
// the page head: everything before the first script after <body>, minus the type script that now sits at the top of <head> (depth_32 checks it)
const HEAD = HTML.slice(0, HTML.indexOf('<script>', HTML.indexOf('<body'))).replace(/<script>[\s\S]*?<\/script>/, '');

test('no external font, stylesheet or script loads in src/index.html', () => {
  assert.ok(!/fonts\.googleapis|fonts\.gstatic/i.test(HTML), 'no Google Fonts');
  assert.ok(!/@import\s+url\(\s*['"]?https?:/i.test(HTML), 'no @import of an http stylesheet');
  assert.ok(!/<link[^>]*rel=["']?stylesheet[^>]*href=["']?https?:/i.test(HTML), 'no linked http stylesheet');
  assert.ok(!/@font-face/.test(HTML), 'no web font files');
});

test('every font-family and font shorthand in the page is a var() of one of the two TYPE_CFG stacks', () => {
  const uses = [...(HEAD + GAME).matchAll(/font-family\s*:\s*([^;'"\n}]+)/g)].map(m => m[1]);
  assert.ok(uses.length > 0, 'the page declares font-family somewhere');
  for (const u of uses) {
    assert.match(u, /^var\(--font-(ui|title)\)$/, 'font-family must be one var() that closes before any brace: ' + u);
  }
  const shorthand = [...(HEAD + GAME).matchAll(/(?<![\w-])font\s*:\s*([^;'"]+)/g)].map(m => m[1]);
  for (const u of shorthand) assert.match(u, /var\(--font-(ui|title)\)/, 'font: ' + u);
  assert.ok(!/system-ui,\s*(-apple-system,\s*)?sans-serif/.test(GAME.replace(/var\(--font-(ui|title)\)/g, '')), 'no bare system-ui stack left in the game script');
});

test('the TYPE_CFG families are the two system stacks, and the CSS vars are set from them', () => {
  assert.equal(C.family.title, TITLE_STACK);
  assert.equal(C.family.ui, UI_STACK);
  assert.ok(!/fonts?\.|https?:/.test(C.family.title + C.family.ui), 'no external font name in either stack');
  const v = Object.fromEntries(T.typeCssVars(C));
  assert.equal(v['--font-title'], TITLE_STACK);
  assert.equal(v['--font-ui'], UI_STACK);
  assert.equal(v['--num-variant'], 'tabular-nums');
  assert.match(HTML, /typeApply\(document\.documentElement, TYPE_CFG\);/);
});

test('type scale is increasing, weights and tracking come from the config', () => {
  // depth 33: the scale is five roles (C.roles), not C.size; depth_33_type_system pins the scale itself
  const s = Object.values(C.roles).map(r => r.size).reverse();
  assert.deepEqual(s, [...s].sort((x, y) => x - y));
  assert.equal(new Set(s).size, s.length, 'no two steps share a size');
  assert.deepEqual(C.weight, { regular: 400, medium: 500, semibold: 600 });
  assert.equal(C.roles.title.track, '-0.01em');
  assert.ok(C.color.ink && C.color.inkSoft && C.shadow, 'colours and shadow are set');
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
  assert.match(HTML, /<div id="room" class="t-chip"><\/div>/);   // depth 33: the HUD chip class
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
  assert.match(T.typeCss(C), /\.t-title,[^{]*\{[^}]*letter-spacing:var\(--ls-title\)/);   // depth 33: the title rule is generated from TYPE_CFG
});

// a CSS block is balanced when braces and parens close, never go negative, and no var( runs past its ) into a brace or semicolon
function cssProblem(css) {
  let brace = 0, paren = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '{') brace++;
    else if (c === '}') { brace--; if (brace < 0) return 'extra } at ' + i; }
    else if (c === '(') paren++;
    else if (c === ')') { paren--; if (paren < 0) return 'extra ) at ' + i; }
    if (css.startsWith('var(', i)) {
      let d = 0;
      for (let j = i + 3; j < css.length; j++) {
        if (css[j] === '(') d++;
        else if (css[j] === ')') { d--; if (d === 0) break; }
        else if (css[j] === '{' || css[j] === '}' || css[j] === ';') return 'brace or semicolon inside var( at ' + i + ': ' + css.slice(i, j + 1);
      }
    }
  }
  return brace === 0 && paren === 0 ? null : 'unbalanced: braces ' + brace + ', parens ' + paren;
}

test('every <style> block and the camera panel css string are balanced, and no var( runs past its rule', () => {
  assert.ok(STYLES.length >= 2, 'found the style blocks');
  assert.ok(CAM_CSS.includes('#campanel{') && CAM_CSS.includes('#campanel button{'), 'read the camera css string');
  STYLES.forEach((css, i) => assert.equal(cssProblem(css), null, 'style block ' + i));
  assert.equal(cssProblem(CAM_CSS), null, 'camera css string');
  assert.ok(!/font/.test(CAM_CSS.split('#campanel{')[1].split('}')[0]), 'panel font comes from the TYPE_CFG role rules (depth 33)');
});

test('every var() in the page closes before a brace or semicolon (catches a stray } inside a value)', () => {
  const bad = [];
  for (const m of (HEAD + GAME).matchAll(/var\(/g)) {
    const t = (HEAD + GAME).slice(m.index, m.index + 200);
    let d = 0, end = -1;
    for (let j = 0; j < t.length; j++) { if (t[j] === '(') d++; else if (t[j] === ')' && --d === 0) { end = j; break; } }
    if (end < 0 || /[{};'"\n]/.test(t.slice(0, end))) bad.push(t.slice(0, Math.max(end, 40)));
  }
  assert.deepEqual(bad, [], 'var( values with a brace, semicolon or quote inside');
  assert.ok(!/sans-serif\}\)/.test(HTML), 'no stray brace after a stack');
});

test('every var(--fs-*) and var(--fw-*) in the page names a TYPE_CFG role or weight (depth 33: no px fallbacks)', () => {
  let n = 0;
  for (const m of (HEAD + GAME).matchAll(/var\(--(fs|fw)-(\w+)/g)) { n++; assert.ok(m[1] === 'fs' ? C.roles[m[2]] : (C.weight[m[2]] || C.roles[m[2]]), 'unknown scale var ' + m[0]); }
  assert.ok(n >= 1, 'checked the scale vars: ' + n);
});

test('the camera panel button and title come from the type roles', () => {
  assert.ok(!/#campanel button\{[^}]*font/.test(CAM_CSS), 'panel button has no font declaration');
  assert.ok(C.roles.title.use.includes('#campanel h3') && C.roles.label.use.includes('#campanel'), 'panel title and body are role selectors');
});
