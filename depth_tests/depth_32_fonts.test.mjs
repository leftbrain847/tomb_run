// depth 32: fonts. System fonts only. Both stacks live in TYPE_CFG, which sits in a script at the top of <head>;
// every other rule, inline style and script string reaches them through a CSS variable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const A = HTML.indexOf('// ==== TYPE CFG BEGIN ===='), B = HTML.indexOf('// ==== TYPE CFG END ====');
assert.ok(A > 0 && B > A, 'type block markers found');
const TYPE_BLOCK = HTML.slice(A, B);
// the type script: the one <script> at the top of <head> that holds the TYPE CFG block and the typeApply call
const HEAD_OPEN = HTML.indexOf('<head>');
const TYPE_SCRIPT_START = HTML.lastIndexOf('<script>', A);
const TYPE_SCRIPT_END = HTML.indexOf('</script>', B) + '</script>'.length;
const TYPE_SCRIPT = HTML.slice(TYPE_SCRIPT_START, TYPE_SCRIPT_END);
// everything that is not the type script: the head CSS, the body markup, the vendored three.js and the game script
const OUTSIDE = HTML.slice(0, TYPE_SCRIPT_START) + HTML.slice(TYPE_SCRIPT_END);
const GAME = HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ===='));

const T = new Function('const document = undefined, location = undefined, THREE = undefined;\n' + TYPE_BLOCK + '\nreturn {TYPE_CFG, typeCssVars};')();
const C = T.TYPE_CFG;
const TITLE = C.family.title, UI = C.family.ui;

test('the type script sits at the top of <head>, so the font vars are set before any body markup or script', () => {
  assert.ok(HEAD_OPEN > 0 && TYPE_SCRIPT_START > HEAD_OPEN, 'type script is inside <head>');
  assert.ok(TYPE_SCRIPT.includes('typeApply(document.documentElement, TYPE_CFG);'), 'the vars are applied in the type script');
  const bodyAt = HTML.indexOf('<body');
  assert.ok(bodyAt > TYPE_SCRIPT_END, 'the type script ends before <body>');
  assert.equal(HTML.slice(HEAD_OPEN + '<head>'.length, TYPE_SCRIPT_START), '', 'the type script is the first thing in <head>');
  assert.equal(HTML.indexOf('<script>', HEAD_OPEN), TYPE_SCRIPT_START, 'no earlier script in <head>');
  assert.equal(HTML.split('typeApply(document.documentElement, TYPE_CFG);').length - 1, 1, 'applied exactly once, in the head');
  assert.ok(!/typeApply\(document\.documentElement, TYPE_CFG\)/.test(GAME), 'the game script does not apply the vars again');
});

test('no web font file, font-face, font host or font url anywhere in the page', () => {
  assert.ok(!/@font-face/i.test(HTML), 'no @font-face');
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|use\.typekit|cdn\.jsdelivr|unpkg\.com/i.test(HTML), 'no external font host');
  assert.ok(!/url\(\s*['"]?[^)'"]*\.(woff2?|ttf|otf|eot)\b/i.test(HTML), 'no url() to a font file');
  assert.ok(!/data:font\//i.test(HTML), 'no embedded font data uri');
});

test('no font-family literal outside TYPE_CFG: every font-family and style.fontFamily is a var() of a TYPE_CFG stack', () => {
  const uses = [...OUTSIDE.matchAll(/font-family\s*:\s*([^;'"\n}]+)/g)].map(m => m[1].trim());
  assert.ok(uses.length >= 10, 'the page declares font-family in its rules: ' + uses.length);
  for (const u of uses) assert.match(u, /^var\(--font-(ui|title)\)$/, 'font-family literal: ' + u);
  const setStyle = [...OUTSIDE.matchAll(/fontFamily\s*=\s*([^;\n]+)/g)].map(m => m[1].trim());
  for (const u of setStyle) assert.match(u, /^'var\(--font-(ui|title)\)'$/, 'style.fontFamily literal: ' + u);
  const setAttr = [...OUTSIDE.matchAll(/setAttribute\(\s*['"]font-family['"]\s*,\s*([^)]+)\)/g)].map(m => m[1].trim());
  for (const u of setAttr) assert.match(u, /^'var\(--font-(ui|title)\)'$/, "setAttribute('font-family') literal: " + u);
});

test('no font shorthand outside TYPE_CFG carries a family name: each value is only size, weight, var() or inherit', () => {
  const shorthand = [...OUTSIDE.matchAll(/(?<![\w-])font\s*:\s*([^;'"{}]+)/g)].map(m => m[1].trim());
  const PART = /^(var\(--fs-\w+,\d+px\)|var\(--fw-\w+,\d+\)|var\(--font-(ui|title)\)|inherit)$/;
  for (const u of shorthand) {
    const parts = u.split(/\s+/).filter(Boolean);
    assert.ok(parts.length > 0 && parts.every(p => PART.test(p)), 'font shorthand has a non-stack part: ' + u);
  }
});

test('no system or serif font name is typed outside TYPE_CFG (the stacks are written once)', () => {
  const NAMES = /\b(system-ui|-apple-system|BlinkMacSystemFont|ui-serif|ui-monospace|ui-sans-serif|ui-rounded|sans-serif|serif|monospace|cursive|fantasy|Georgia|Times|Times New Roman|Courier|Arial|Helvetica|Roboto|Verdana|Impact|Segoe UI|SF Pro|New York)\b/;
  const bad = OUTSIDE.match(new RegExp(NAMES.source, 'g'));
  assert.equal(bad, null, 'family name found outside TYPE_CFG: ' + (bad || []).join(', '));
  assert.ok(!/["']New York["']|["']SF Pro/.test(OUTSIDE), 'quoted family name outside TYPE_CFG');
});

test('every canvas font assignment takes its string from TYPE_CFG, and every fillText or strokeText has one', () => {
  const assigns = [...GAME.matchAll(/\.font\s*=\s*([^;\n]+)/g)].map(m => m[1]);
  for (const a of assigns) assert.match(a, /TYPE_CFG|typeCssVars/, 'canvas font not from TYPE_CFG: ' + a);
  const drawn = [...GAME.matchAll(/\b(fillText|strokeText)\(/g)].length;
  // the page draws no canvas text today; once it does, each draw call needs its own TYPE_CFG font assignment before it
  assert.ok(assigns.length >= drawn, 'canvas text drawn (' + drawn + ') without a TYPE_CFG font assignment (' + assigns.length + ')');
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
});

test('titles, headings and level and game-over headings take the title family', () => {
  assert.match(HTML, /\.t-display\{[^}]*font-family:var\(--font-title\)/, '.t-display');
  assert.match(HTML, /\.t-title,#intro h2,#campanel h3\{[^}]*font-family:var\(--font-title\)/, 'title, intro and camera headings');
  assert.match(HTML, /<div class="t-display">Next level<\/div>/, 'next level heading keeps its t-display class');
  assert.match(HTML, /<div class="t-display">Game over<\/div>/, 'game over heading keeps its t-display class');
  assert.match(HTML, /<h2 id="introTitle">How to play<\/h2>/, 'how to play heading');
});

test('controls and body text take the ui family', () => {
  assert.match(HTML, /button,input,select\{font-family:var\(--font-ui\)/, 'form controls set the ui family');
  assert.match(HTML, /html,body\{[^}]*font-family:var\(--font-ui\)/, 'body sets the ui family');
  assert.match(HTML, /#campanel\{[^}]*font:var\(--fs-body,14px\) var\(--font-ui\)/, 'camera panel shorthand');
});

test('the map SVG label takes the ui family from the variable', () => {
  assert.match(HTML, /t\.style\.fontFamily = 'var\(--font-ui\)';/, 'map node text');
});

test('the title stack is used only by the title rules', () => {
  assert.equal([...OUTSIDE.matchAll(/var\(--font-title\)/g)].length, 2, 'var(--font-title) is used by the .t-display and .t-title rules only');
});
