// depth item 27: sound cues. Render-side only, so these check the wiring in src/index.html.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('sound: the cue table covers the warned hazards and the events', () => {
  for (const k of ['jets', 'blades', 'spikes', 'arrows', 'blocks']) assert.match(HTML, new RegExp(`${k}:\\{warn:`));
  for (const k of ['gem:', 'death:', 'win:']) assert.ok(HTML.includes(k), `missing ${k}`);
});

test('sound: warnings play on the rising edge and scale with distance', () => {
  assert.match(HTML, /function soundHazards\(\)/);
  assert.match(HTML, /if \(now && !warnPrev\[i\]\)/);
  assert.match(HTML, /clamp\(1 - d\/14, 0, 1\)/);
  assert.match(HTML, /hazardViews\.forEach\(v => v\.update\(\)\);\n  soundHazards\(\);/);
});

test('sound: gems, death and the win each play a cue', () => {
  assert.match(HTML, /function gemPickup\(g\)\{\n  const col = GEMS\.kinds\[g\.kind\]\.color;\n  tone\(SOUNDS\.gem\);/);
  assert.match(HTML, /function respawn\(reason\)\{\n  playDeath\(reason\);/);
  assert.match(HTML, /function onWin\(\)\{\n  SOUNDS\.win\.forEach/);
});

test('sound: the mute setting is saved and restored', () => {
  assert.match(HTML, /settings:\{muted:false\}/);
  assert.match(HTML, /AUDIO\.muted = unlockMuted\(unlockState, loadSave\(\)\.settings\?\.muted\);/, 'the saved mute, or the testing toggle\'s own while it is on (depth 32)');
  assert.match(HTML, /sv\.settings = Object\.assign\(\{\}, sv\.settings, \{muted: m\}\); writeSave\(sv\);/);
});

test('sound: the audio context starts on a tap, and failures stay silent', () => {
  assert.match(HTML, /document\.addEventListener\('pointerdown', ensureAudio\);/);
  assert.match(HTML, /function tone\(o\)\{\n  if \(!AUDIO\.ctx \|\| AUDIO\.muted\) return;\n  try \{/);
});
