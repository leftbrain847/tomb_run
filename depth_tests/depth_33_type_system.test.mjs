// depth 33: the type system. One scale of five roles in TYPE_CFG; every size, weight, line height, tracking and text colour in the page
// comes from it; labels are sentence case; every (text colour, surface) pair meets WCAG AA, also over the 3D scene.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const A = HTML.indexOf('// ==== TYPE CFG BEGIN ===='), B = HTML.indexOf('// ==== TYPE CFG END ====');
assert.ok(A > 0 && B > A, 'type block markers found');
const T = new Function('const document = undefined, location = undefined, THREE = undefined;\n' + HTML.slice(A, B) +
  '\nreturn {TYPE_CFG, typeCssVars, typeCss, typeContrast, typeRatio, typeBackdrops, typeHex, typeSvgSize, typeSentence, typeRgba};')();
const C = T.TYPE_CFG;
const ROLES = ['display', 'title', 'body', 'label', 'caption'];
// the page minus the type script and minus the vendored three.js line: the CSS, the markup and the game script
const TYPE_SCRIPT_START = HTML.lastIndexOf('<script>', A), TYPE_SCRIPT_END = HTML.indexOf('</script>', B) + '</script>'.length;
const lines = (HTML.slice(0, TYPE_SCRIPT_START) + HTML.slice(TYPE_SCRIPT_END)).split('\n');
const PAGE = lines.filter(l => !l.startsWith('!function(t,e){"object"==typeof exports')).join('\n');
// our own code: from the page start to the first vendored line, and the game script from the generator block
const GAMEPART = HTML.slice(HTML.indexOf('// ==== LEVEL GEN BEGIN ===='));
const OURS = PAGE.slice(0, PAGE.indexOf('<script>', PAGE.indexOf('<body'))) + GAMEPART;

test('the scale is five roles with five distinct sizes, largest first, none under 11 px', () => {
  assert.deepEqual(Object.keys(C.roles), ROLES);
  const sizes = ROLES.map(r => C.roles[r].size);
  assert.equal(new Set(sizes).size, 5);
  assert.deepEqual(sizes, [...sizes].sort((a, b) => b - a), 'display > title > body > label > caption');
  assert.ok(sizes.every(n => Number.isInteger(n) && n >= 11 && n <= 32), 'sizes: ' + sizes);
  assert.deepEqual(sizes, [28, 20, 16, 14, 12]);
});

test('each role has a family, a weight from the weight table, a line height and tracking: tighter when large, looser when small', () => {
  for (const r of ROLES) {
    const o = C.roles[r];
    assert.ok(o.family === 'title' || o.family === 'ui', r + ' family');
    assert.ok(C.weight[o.weight], r + ' weight is a TYPE_CFG weight name: ' + o.weight);
    assert.ok(o.leading >= 1.1 && o.leading <= 1.6, r + ' leading ' + o.leading);
    assert.match(o.track, /^-?\d*\.?\d+em$/, r + ' tracking is in em');
    assert.ok(Array.isArray(o.use) && o.use.length >= 1, r + ' lists the selectors that use it');
  }
  assert.equal(C.roles.display.family, 'title'); assert.equal(C.roles.title.family, 'title');
  for (const r of ['body', 'label', 'caption']) assert.equal(C.roles[r].family, 'ui');
  const tr = ROLES.map(r => parseFloat(C.roles[r].track));
  assert.ok(tr[0] < 0 && tr[1] < 0 && tr[2] === 0 && tr[3] > 0 && tr[4] > tr[3], 'tracking by role: ' + tr);
  assert.ok(C.roles.display.leading < C.roles.body.leading, 'big type sets tighter than body type');
  assert.equal(C.numeric, 'tabular-nums');
});

test('typeCss writes one rule per role from the config, and the role vars are set', () => {
  const css = T.typeCss(C), vars = Object.fromEntries(T.typeCssVars(C));
  for (const r of ROLES) {
    const rule = css.split('\n').find(l => l.startsWith(C.roles[r].use.join(',') + '{'));
    assert.ok(rule, r + ' rule');
    for (const p of ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing']) assert.ok(rule.includes(p + ':'), r + ' sets ' + p);
    assert.equal(vars['--fs-' + r], C.roles[r].size + 'px');
    assert.equal(vars['--ls-' + r], C.roles[r].track);
    assert.equal(vars['--lh-' + r], String(C.roles[r].leading));
    assert.equal(vars['--fw-' + r], String(C.weight[C.roles[r].weight]));
  }
  assert.ok(css.includes('.t-num{font-variant-numeric'), 'numeric modifier');
  assert.match(HTML, /st\.id = 'type-css'; st\.textContent = typeCss\(TYPE_CFG\)/, 'the stylesheet is injected from the type script');
});

test('no font size, weight, line height, letter spacing, case change or font shorthand is written outside TYPE_CFG', () => {
  const bad = [];
  const ban = [/font-size\s*:/, /font-weight\s*:/, /line-height\s*:/, /letter-spacing\s*:/, /text-transform\s*:/, /(?<![\w-])font\s*:/,
    /\.fontSize\s*=\s*['"`]?\d/, /\.fontWeight\s*=\s*['"`]?\d/, /\.letterSpacing\s*=\s*['"`]?[-\d]/, /\.lineHeight\s*=\s*['"`]?\d/,
    /setAttribute\(\s*['"](font-size|font-weight|letter-spacing)['"]/, /\.font\s*=/, /<font[\s>]/, /\sfont-size=/];
  for (const re of ban) { const m = OURS.match(re); if (m) bad.push(re + ' -> ' + OURS.slice(m.index, m.index + 60)); }
  assert.deepEqual(bad, []);
  assert.ok(!/toUpperCase\(\)\s*\+\s*['"`]/.test(OURS), 'no whole-word upper-casing for display');
  // the one JS font size (the map's SVG labels) is computed from the caption role
  const svg = [...OURS.matchAll(/\.style\.fontSize\s*=\s*([^;]+);/g)].map(m => m[1]);
  for (const s of svg) assert.match(s, /^typeSvgSize\(TYPE_CFG, '(display|title|body|label|caption)'/, 'svg size: ' + s);
});

test('the SVG size helper keeps the page scale: size in viewBox units times the drawn scale gives the role size in px', () => {
  const u = T.typeSvgSize(C, 'caption', 362, 100);
  assert.ok(Math.abs(u * 362 / 100 - C.roles.caption.size) < 0.05, 'caption 12 px: ' + u);
});

test('every text colour is a token: no colour literal on any color: declaration outside TYPE_CFG', () => {
  const decl = [...OURS.matchAll(/(?<![-\w])color\s*:\s*((?:#|rgba?\(|hsla?\(|var\(|inherit|(?:white|black|red|gold|gray|grey|blue|green|yellow|orange|silver|tan)\b)[^;'"}]*)/g)].map(m => m[1].trim());
  assert.ok(decl.length >= 15, 'colour declarations found: ' + decl.length);
  for (const d of decl) assert.match(d, /^(var\(--c-(\w+)\)|inherit)$/, 'colour literal: ' + d);
  assert.ok(!/\.style\.color\s*=\s*['"`]#/.test(OURS), 'no style.color literal');
});

test('contrast: every declared (text colour, surface, role) pair meets WCAG AA 4.5:1, translucent surfaces over light, mid and dark scene samples', () => {
  const rows = T.typeContrast(C);
  assert.ok(rows.length >= 20, 'pairs: ' + rows.length);
  for (const r of rows) assert.ok(r.ratio >= 4.5, r.text + ' on ' + r.on + ' (' + r.role + '): ' + r.ratio);
  for (const r of rows) { assert.ok(C.color[r.text], 'colour ' + r.text); assert.ok(C.surface[r.on], 'surface ' + r.on); assert.ok(C.roles[r.role], 'role ' + r.role); }
  // the light sample is the lightest biome floor, so the chip really is checked against the worst scene
  assert.equal(C.scene.light.toLowerCase(), '#bfe4f2');
  assert.equal(T.typeBackdrops(C, 'chip').length, 3, 'chip is checked over every scene sample');
  assert.equal(T.typeBackdrops(C, 'page').length, 1);
});

test('every text colour token the page uses is in the contrast table, and every surface a token text sits on is declared', () => {
  const used = new Set([...OURS.matchAll(/var\(--c-(\w+)\)/g)].map(m => m[1]));
  const inPairs = new Set(C.pairs.map(p => p[0]));
  for (const u of used) { assert.ok(C.color[u], 'unknown colour var --c-' + u); assert.ok(inPairs.has(u), 'colour --c-' + u + ' has no contrast pair'); }
  for (const k of Object.keys(C.color)) assert.ok(inPairs.has(k), 'token ' + k + ' unused in the contrast table');
  const surf = new Set([...OURS.matchAll(/var\(--s-(\w+)\)/g)].map(m => m[1]));
  for (const u of surf) assert.ok(C.surface[u], 'unknown surface var --s-' + u);
  for (const u of Object.keys(C.surface)) assert.ok(C.pairs.some(p => p[1] === u), 'surface ' + u + ' has a pair');
});

test('the HUD text sits on the chip, not bare on the scene', () => {
  for (const id of ['room', 'gems', 'keys', 'challenge', 'endless']) assert.match(HTML, new RegExp('<div id="' + id + '" class="t-chip'), id + ' is a chip');
  assert.match(HTML, /cursesEl\.className = 't-chip/);
  assert.match(HTML, /#jump,#slide,#whip\{[^}]*background:var\(--s-chip\)/, 'the move buttons sit on the chip surface');
});

// sentence case: the visible label strings. Item, badge, curse, boss and cosmetic names are proper names and are not scanned.
const PROPER = new Set(['Haiku', 'X', 'Y', 'I']);
function words(str) { return str.replace(/[^A-Za-z' -]/g, ' ').split(/\s+/).filter(Boolean); }
function sentenceCaseProblem(str) {
  for (const part of str.split(/[.!?;:]\s+/)) { const p = sentenceCaseOne(part); if (p) return p; }   // each sentence starts with a capital of its own
  return null;
}
function sentenceCaseOne(str) {
  const w = words(str);
  for (let i = 1; i < w.length; i++) if (/^[A-Z]/.test(w[i]) && !PROPER.has(w[i]) && !/^[A-Z]{2,}$/.test(w[i])) return w[i];
  if (w.length > 1 && w.every(x => /^[A-Z]{2,}$/.test(x))) return 'ALL CAPS';
  return null;
}
test('sentence case: markup text, textContent literals and the label strings in the config objects', () => {
  const body = HTML.slice(HTML.indexOf('<body'), HTML.indexOf('<script>', HTML.indexOf('<body')));
  const found = [];
  for (const m of body.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)) found.push(m[1].trim());
  for (const m of GAMEPART.matchAll(/textContent\s*=\s*'([^'\\]*)'/g)) found.push(m[1]);
  for (const m of GAMEPART.matchAll(/(?:label|offNote|note|applyNote|reloadNote)\s*:\s*'([^'\\]*)'/g)) found.push(m[1]);
  assert.ok(found.length > 40, 'strings checked: ' + found.length);
  const bad = found.filter(s => sentenceCaseProblem(s)).map(s => s + ' -> ' + sentenceCaseProblem(s));
  assert.deepEqual(bad, []);
  const lower = found.filter(s => /^[a-z]/.test(s) && !/^off: /.test(s));   // the toggle's off note follows a colon, so it stays lower case
  assert.deepEqual(lower, [], 'strings that start with a lower-case letter');   // depth 33: first letters
  assert.ok(found.includes('Level select') && found.includes('Weekly expedition') && found.includes('Tap to close'), 'known labels are among them');
  assert.ok(!found.some(s => /^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z]/.test(s) && !/Haiku/.test(s)), 'no Title Case phrase');
});

test('no web font, font file, font host or @font-face anywhere', () => {
  assert.ok(!/@font-face/i.test(HTML));
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|typekit|use\.fontawesome/i.test(HTML));
  assert.ok(!/url\(\s*['"]?[^)'"]*\.(woff2?|ttf|otf|eot)\b/i.test(HTML));
  assert.ok(!/data:font\//i.test(HTML));
  assert.ok(!/(^|\W)(https?:)?\/\/[^\s'"]*\.(woff2?|ttf|otf)\b/i.test(HTML));
});

test('no canvas-drawn text exists (so none can bypass the scale); if it appears it must take TYPE_CFG', () => {
  const draws = [...OURS.matchAll(/\b(fillText|strokeText)\(/g)].length;
  const fonts = [...OURS.matchAll(/\.font\s*=\s*([^;\n]+)/g)].map(m => m[1]);
  assert.ok(draws === 0 || fonts.length >= draws, 'canvas text must set its font from TYPE_CFG');
  for (const f of fonts) assert.match(f, /TYPE_CFG/);
});

test('left-hand HUD (curses, status line, endless counter, boss bar) is one flex column capped before the top-right controls', () => {
  assert.equal(C.hudMaxWidth, 'calc(100vw - 170px)');
  assert.equal(Object.fromEntries(T.typeCssVars(C))['--hud-max-w'], C.hudMaxWidth);
  assert.match(HTML, /#hudleft\{[^}]*display:flex;flex-direction:column[^}]*max-width:var\(--hud-max-w\)/);
  assert.match(HTML, /<div id="hudleft"><div id="room"[\s\S]*?<div id="endless"[^>]*><\/div><\/div>/, 'room and endless are inside the column');
  assert.match(HTML, /getElementById\('hudleft'\)\.insertBefore\(cursesEl/, 'curses go into the column');
  assert.match(HTML, /getElementById\('hudleft'\)\.appendChild\(bossBar\)/, 'boss bar goes into the column');
  for (const m of HTML.matchAll(/#(room|endless|curses|bossbar)\{[^}]*position:fixed/g)) assert.fail('fixed position on a column child: ' + m[0]);
  assert.ok(!/(cursesEl|bossBar)\.style\.cssText = '[^']*position:fixed/.test(HTML), 'column children are not fixed-positioned');
});

test('the lore card (border-box, padding counted) clears the move buttons and lets taps through except on its close hint', () => {
  const lore = HTML.match(/<div id="lore"[^>]*style="([^"]*)"/)[1];
  assert.match(lore, /box-sizing:border-box/, 'max-height includes the padding');
  const bottom = Number(lore.match(/bottom:(\d+)px/)[1]), maxH = Number(lore.match(/max-height:(\d+)px/)[1]);
  const moveBottom = Number(HTML.match(/#jump,#slide,#whip\{[^}]*bottom:(\d+)px/)[1]);
  assert.ok(bottom + maxH < moveBottom, 'card top ' + (bottom + maxH) + ' is below the buttons at ' + moveBottom);
  const pad = lore.match(/padding:(\d+)px (\d+)px/);
  assert.ok(pad, 'lore padding must be written as two values (vertical horizontal) so the test can count it: ' + lore);
  const padV = 2 * Number(pad[1]);
  const lh = Math.ceil(C.roles.body.size * C.roles.body.leading) * 3 + 6 + Math.ceil(C.roles.caption.size * C.roles.caption.leading) + 8;   // three lines, hint margin, hint line, hint padding
  assert.ok(lh + padV <= maxH, 'three lore lines plus the hint fit without scrolling: ' + (lh + padV) + ' <= ' + maxH);
  assert.match(lore, /pointer-events:none/);
  assert.match(HTML, /hint\.style\.cssText = '[^']*pointer-events:auto/);
});

test('slide active: the tint is layered over the chip (as the model assumes) and SLIDE_LOOK.activeBg is built from the one config value', () => {
  assert.match(HTML, /#slide\.sliding\{background:linear-gradient\(var\(--slide-active-bg\),var\(--slide-active-bg\)\),var\(--s-chip\)/);
  assert.match(HTML, /activeBg: typeRgba\(TYPE_CFG\.surface\.slide\.hex, TYPE_CFG\.surface\.slide\.alpha\)/);
  assert.equal(C.surface.slide.over, 'chip');
  const rules = sel => [...STYLE_TEXT.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].includes(sel)).map(m => m[2]);   // the target anywhere in the selector
  const sliding = rules('#slide.sliding'), noreach = rules('#whip.noreach');
  assert.equal(sliding.length, 1, 'exactly one #slide.sliding rule'); assert.equal(noreach.length, 1, 'exactly one #whip.noreach rule');
  assert.ok(!/opacity|color:/.test(sliding[0].replace(/background:[^;]*/, '')), 'sliding sets only its background and scale');
  assert.ok(!/background|opacity/.test(noreach[0]), 'noreach sets no background or opacity');
  assert.ok(!/rgba\(217,\s*164,\s*65,\s*\.3\)/.test(HTML.replace(/\/\/ ==== TYPE CFG BEGIN[\s\S]*TYPE CFG END ====/, '')), 'the gold tint literal lives only in TYPE_CFG');
});

// Enumerate every (text colour, surface) the CSS really uses. A rule with its own background uses it; any other rule must be listed in
// TYPE_CFG.onSurface (selector or id -> the surface it sits on). Each pair must be in the contrast table.
const STYLE_TEXT = [...HTML.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n') + '\n' + (() => {
  const i = HTML.indexOf("css.textContent = '.camround"), j = HTML.indexOf("document.head.appendChild(css)", i);
  return HTML.slice(i, j).replace(/'\s*\n\s*\+\s*'/g, '').replace(/^css\.textContent = '/, '').replace(/';\s*$/, '');
})();
const pairSet = new Set(C.pairs.map(p => p[0] + '|' + p[1]));
const surfaceOf = (decl) => { const m = decl.match(/background:\s*(?:linear-gradient\([^;]*\),\s*)?var\(--s-(\w+)\)/); return m ? m[1] : null; };
test('every colour used by a CSS rule, inline style or cssText string has a declared (colour, surface) pair', () => {
  const seen = [];
  for (const m of STYLE_TEXT.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim(), body = m[2];
    for (const c of body.matchAll(/(?<![-\w])color:var\(--c-(\w+)\)/g)) {
      const on = surfaceOf(body) || C.onSurface[sel];
      assert.ok(on, 'rule ' + sel + ' uses colour ' + c[1] + ' on an unknown surface: list it in TYPE_CFG.onSurface');
      assert.ok(C.surface[on], 'surface ' + on);
      assert.ok(pairSet.has(c[1] + '|' + on), 'no contrast pair for ' + c[1] + ' on ' + on + ' (' + sel + ')');
      seen.push(sel);
    }
  }
  // inline style attributes in the markup
  for (const m of HTML.matchAll(/<(\w+)\b[^>]*\bid="(\w+)"[^>]*\bstyle="([^"]*)"/g)) {
    for (const c of m[3].matchAll(/(?<![-\w])color:var\(--c-(\w+)\)/g)) {
      const on = surfaceOf(m[3]) || C.onSurface['#' + m[2]];
      assert.ok(on && pairSet.has(c[1] + '|' + on), 'inline #' + m[2] + ' ' + c[1] + ' on ' + on);
      seen.push('#' + m[2]);
    }
  }
  // cssText strings in the game script: the variable names the page uses for each element
  const VARS = {cursesEl: 'curses', bossBar: 'bossbar', el: 'badge-toast', w: 'wardrobe', r: 'relics', box: 'worldmap'};
  for (const m of GAMEPART.matchAll(/\b(\w+)\.style\.cssText = '([^']*)'/g)) {
    for (const c of m[2].matchAll(/(?<![-\w])color:var\(--c-(\w+)\)/g)) {
      assert.ok(VARS[m[1]], 'colour in cssText of unknown variable ' + m[1]);
      const on = surfaceOf(m[2]) || C.onSurface['#' + VARS[m[1]]];
      assert.ok(on && pairSet.has(c[1] + '|' + on), 'cssText ' + m[1] + ' ' + c[1] + ' on ' + on);
      seen.push(m[1]);
    }
  }
  const total = [...(STYLE_TEXT + HTML.slice(HTML.indexOf('<body'), HTML.indexOf('<script>', HTML.indexOf('<body'))) + GAMEPART).matchAll(/(?<![-\w])color:var\(--c-\w+\)/g)].length;
  assert.ok(seen.length >= 25 && seen.length <= total, 'colour uses checked: ' + seen.length + ' of ' + total);
});

test('translucent states are modelled as they composite: slide active over chip, whip noreach on chip, disabled buttons on the button surface, no opacity on text states', () => {
  const rows = Object.fromEntries(T.typeContrast(C).map(r => [r.text + '|' + r.on, r.ratio]));
  assert.ok(rows['ink|slide'] >= 4.5 && rows['inkSoft|chip'] >= 4.5 && rows['muted|button'] >= 4.5 && rows['muted|buttonPage'] >= 4.5);
  assert.ok(!/#whip\.noreach\{[^}]*opacity/.test(HTML), 'noreach is not dimmed by opacity');
  assert.match(HTML, /#whip\.noreach\{color:var\(--c-inkSoft\);border-style:dashed\}/);
  assert.match(HTML, /button:disabled\{color:var\(--c-muted\)\}/);
  // composite by hand over the light scene: scene -> chip -> slide tint (the CSS stack), then measure ink on it
  const blend = (top, a, under) => top.map((v, k) => Math.round(v * a + under[k] * (1 - a)));
  const sceneLight = T.typeHex(C.scene.light);
  const overChip = blend(T.typeHex(C.surface.chip.hex), C.surface.chip.alpha, sceneLight);
  const hand = blend(T.typeHex(C.surface.slide.hex), C.surface.slide.alpha, overChip);
  assert.deepEqual(T.typeBackdrops(C, 'slide')[0], hand, 'the model composites the slide tint over the chip over the light scene');
  assert.ok(T.typeRatio(T.typeHex(C.color.ink), hand) >= 4.5, 'ink on the hand-composited slide state');
});

test('death notes start with a capital: typeSentence, and respawn builds its note through it', () => {
  assert.equal(T.typeSentence('fell \u2014 back to the start'), 'Fell \u2014 back to the start');
  assert.equal(T.typeSentence('back to the room entrance'), 'Back to the room entrance');
  assert.equal(T.typeSentence('Ward broke'), 'Ward broke');
  assert.equal(T.typeSentence(''), '');
  assert.match(HTML, /note = typeSentence\(\(reason \? reason \+ " \\u2014 " : ""\) \+ "back to " \+ checkpointLabel\(cp\.name\)\)/);
});

test('no alpha or size literal is left in the page for text backgrounds: overlays read the surface tokens, the SVG reference width is config', () => {
  assert.ok(!/background:rgba\(18,14,11/.test(PAGE.replace(/^!function.*$/m, '')), 'no dark rgba literal background');
  assert.equal(C.svgRefWidth, 362);
  assert.match(HTML, /typeSvgSize\(TYPE_CFG, 'caption', TYPE_CFG\.svgRefWidth, 100\)/);
  for (const k of ['over', 'intro', 'introBtn']) assert.ok(C.surface[k], 'surface ' + k);
});

test('typography: real dashes, ellipsis and multiplication sign in player-facing strings (no " - ", "...", or " x" before a number)', () => {
  const strings = [...GAMEPART.matchAll(/(?:textContent\s*=|showToast\(|note\s*=)\s*([^;\n]*)/g)].map(m => m[1]);
  const lits = strings.flatMap(s => [...s.matchAll(/(['"])((?:\\.|(?!\1).)*)\1/g)].map(m => m[2]));
  assert.ok(lits.length > 60, 'literals checked: ' + lits.length);
  for (const l of lits) {
    assert.ok(!/ - /.test(l), 'hyphen used as a dash: ' + l);
    assert.ok(!/\.\.\.(?!\))/.test(l) || /^\.\.\.$/.test(l), 'three dots instead of an ellipsis: ' + l);
    assert.ok(!/ x['"]?$|\bx\d/.test(l), 'x used as a multiplication sign: ' + l);
  }
  assert.match(HTML, /tomb\u2019s route/, 'curly apostrophe in the how-to text');
});

test('everything that sits directly over the 3D scene maps to a scene-composited surface (chip, toast, boss, veil, card, over), never page or a plain button tint', () => {
  const OK = new Set(['chip', 'toast', 'boss', 'veil', 'card', 'over', 'slide']);
  assert.ok(C.sceneBacked.length >= 15);
  for (const sel of ['#photobar button', '#lore', '#badge-toast', '#bossbar', '#banner', '#jump,#slide,#whip', '#room', '#gems']) assert.ok(C.sceneBacked.includes(sel), sel + ' is declared scene-backed');
  for (const sel of C.sceneBacked) {
    const on = C.onSurface[sel];
    assert.ok(on, sel + ' has an onSurface entry');
    assert.ok(OK.has(on), sel + ' maps to ' + on + ', which is not composited over the scene');
    assert.ok(T.typeBackdrops(C, on).length >= 1);
    for (const r of T.typeContrast(C).filter(r => r.on === on)) assert.ok(r.ratio >= 4.5);
  }
  // the photo bar buttons really take the chip in CSS, and the generic button tint is not what they get
  assert.match(STYLE_TEXT, /#photobar button\{background:var\(--s-chip\)\}/);
  for (const m of STYLE_TEXT.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/#photobar|#shutter|#photoexit/.test(m[1])) continue;
    if (!/background|color|opacity/.test(m[2])) continue;
    assert.equal(m[1].trim(), '#photobar button', 'only #photobar button may set colour, background or opacity for the photo bar: ' + m[1].trim() + '{' + m[2] + '}');
    assert.equal(m[2], 'background:var(--s-chip)');
  }
  assert.ok(C.pairs.some(p => p[1] === 'chip' && p[0] === 'ink'), 'ink on chip is in the table');
});

test('the toast is centred, as wide as its text up to the screen, and stacks above the lore card while it is open', () => {
  const toast = HTML.match(/el\.style\.cssText = '(position:fixed;left:50%;[^']*)'/)[1];
  assert.match(toast, /width:max-content/); assert.match(toast, /max-width:calc\(100vw - 24px\)/); assert.match(toast, /translateX\(-50%\)/);
  assert.ok(!/bottom:/.test(toast), 'bottom is set from the config in showToast');
  assert.match(HTML, /el\.style\.bottom = \(lore && !lore\.hidden \? TYPE_CFG\.layout\.loreBottom \+ lore\.offsetHeight \+ TYPE_CFG\.layout\.stackGap : TYPE_CFG\.layout\.toastBottom\) \+ 'px'/);
  const lore = HTML.match(/<div id="lore"[^>]*style="([^"]*)"/)[1];
  assert.equal(Number(lore.match(/bottom:(\d+)px/)[1]), C.layout.loreBottom, 'the lore card bottom is the configured one');
  assert.ok(C.layout.toastBottom < C.layout.loreBottom + C.layout.stackGap);
});
