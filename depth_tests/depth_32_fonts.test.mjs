// depth 32: fonts. System fonts only. Both stacks live in TYPE_CFG; every other rule, inline style and script string reaches them through a CSS variable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const A = HTML.indexOf('// ==== TYPE CFG BEGIN ===='), B = HTML.indexOf('// ==== TYPE CFG END ====');
assert.ok(A > 0 && B > A, 'type block markers found');
const TYPE_BLOCK = HTML.slice(A, B);
// everything outside the TYPE_CFG block; the vendored three.js lib is above the game script and holds no page text, but it is out of scope too
const GAME = HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ===='));
const HEAD = HTML.slice(0, HTML.indexOf('<script>'));
const OUTSIDE = (HEAD + HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ====')).replace(TYPE_BLOCK, ''));

const names = 'TYPE_CFG typeCssVars'.split(' ');
const T = new Function('const document = undefined, location = undefined, THREE = undefined;\n' + TYPE_BLOCK + '\nreturn {' + names.join(',') + '};')();
const C = T.TYPE_CFG;
const TITLE = C.family.title, UI = C.family.ui;

test('no web font file, font-face, font host or font url anywhere in the page', () => {
  assert.ok(!/@font-face/i.test(HTML), 'no @font-face');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdn\.jsdelivr|unpkg\.com/i.test(HTML), 'no external font host');
  assert.ok(!/url\(\s*['"]?[^)'"]*\.(woff2?|ttf|otf|eot)\b/i.test(HTML), 'no url() to a font file');
  assert.ok(!/data:font\//i.test(HTML), 'no embedded font data uri');
});

test('no font-family literal outside TYPE_CFG: every font-family is a var() of a TYPE_CFG stack', () => {
  const uses = [...OUTSIDE.matchAll(/font-family\s*:\s*([^;'"\n}]+)/g)].map(m => m[1].trim());
  assert.ok(uses.length >= 10, 'the page declares font-family in its rules: ' + uses.length);
  for (const u of uses) assert.match(u, /^var\(--font-(ui|title)\)$/, 'font-family literal: ' + u);
  const setStyle = [...OUTSIDE.matchAll(/fontFamily\s*=\s*([^;\n]+)/g)].map(m => m[1].trim());
  for (const u of setStyle) assert.match(u, /^'var\(--font-(ui|title)\)'$/, 'style.fontFamily literal: ' + u);
});

test('no font shorthand outside TYPE_CFG carries a family name (only the size, weight and var())', () => {
  const shorthand = [...OUTSIDE.matchAll(/(?<![\w-])font\s*:\s*([^;'"{}]+)/g)].map(m => m[1].trim());
  for (const u of shorthand) assert.match(u, /^(var\(--fs-\w+,\d+px\)|var\(--fw-\w+,\d+\)|var\(--font-(ui|title)\)|inherit|\s)+/, 'font shorthand: ' + u);
  for (const u of shorthand) assert.ok(!/\b(Arial|sans-serif|serif|system-ui|Georgia|Helvetica|Roboto|Segoe)\b/.test(u), 'family name in shorthand: ' + u);
});

test('no system font name is typed outside TYPE_CFG (the stacks are written once)', () => {
  const bad = OUTSIDE.match(/\b(system-ui|-apple-system|BlinkMacSystemFont|ui-serif|Georgia|Arial|Helvetica|Roboto|sans-serif)\b/g);
  assert.equal(bad, null, 'family name found outside TYPE_CFG: ' + (bad || []).join(', '));
});

test('every ctx.font or .font assignment in the script takes its string from TYPE_CFG (none is hard-coded)', () => {
  const assigns = [...GAME.matchAll(/\.font\s*=\s*([^;\n]+)/g)].map(m => m[1]);
  for (const a of assigns) assert.match(a, /TYPE_CFG|typeCssVars|typeFont/, 'canvas font not from TYPE_CFG: ' + a);
  // canvas text drawing must go through a font set above; today the page draws no canvas text, so this is a guard for later
  const drawn = [...GAME.matchAll(/\b(fillText|strokeText)\(/g)].length;
  assert.ok(drawn === 0 || assigns.length > 0, 'canvas text drawn without a TYPE_CFG font');
});

test('the title and ui stacks start with the required system face and carry the expected fallbacks', () => {
  assert.ok(TITLE.startsWith('ui-serif'), 'title starts with ui-serif: ' + TITLE);
  assert.ok(TITLE.includes('"New York"') && TITLE.includes('Georgia') && TITLE.endsWith('serif'), 'title fallbacks');
  assert.ok(/^(system-ui|-apple-system)/.test(UI), 'ui starts with system-ui or -apple-system: ' + UI);
  for (const f of ['BlinkMacSystemFont', '"SF Pro Text"', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial']) assert.ok(UI.includes(f), 'ui stack has ' + f);
  assert.ok(UI.endsWith('sans-serif'), 'ui ends with sans-serif');
});

test('TYPE_CFG exposes the families as CSS variables: --font-title and --font-ui', () => {
  const v = Object.fromEntries(T.typeCssVars(C));
  assert.equal(v['--font-title'], TITLE);
  assert.equal(v['--font-ui'], UI);
  assert.match(HTML, /typeApply\(document\.documentElement, TYPE_CFG\);/);
});

test('titles, headings and level and game-over headings take the title family', () => {
  assert.match(HTML, /\.t-display\{[^}]*font-family:var\(--font-title\)/, '.t-display');
  assert.match(HTML, /\.t-title,#intro h2,#campanel h3\{[^}]*font-family:var\(--font-title\)/, 'title, intro and camera headings');
  assert.match(HTML, /<div class="t-display">Next level<\/div>/, 'next level heading keeps its t-display class');
  assert.match(HTML, /<div class="t-display">Game over<\/div>/, 'game over heading keeps its t-display class');
  assert.match(HTML, /<h2 id="introTitle">How to play<\/h2>/, 'how to play heading');
});

test('controls and body text take the ui family; buttons, inputs and select do not inherit a face on their own', () => {
  assert.match(HTML, /button,input,select\{font-family:var\(--font-ui\)/, 'form controls set the ui family');
  assert.match(HTML, /html,body\{[^}]*font-family:var\(--font-ui\)/, 'body sets the ui family');
  assert.match(HTML, /#campanel\{[^}]*font:var\(--fs-body,14px\) var\(--font-ui\)/, 'camera panel shorthand');
});

test('the map SVG label takes the ui family from the variable', () => {
  assert.match(HTML, /t\.style\.fontFamily = 'var\(--font-ui\)';/, 'map node text');
});

test('the title stack is never used for body text (only the title rules set --font-title)', () => {
  const uses = [...OUTSIDE.matchAll(/var\(--font-title\)/g)].length;
  assert.equal(uses, 2, 'var(--font-title) is used by the .t-display and .t-title rules only: ' + uses);
});
