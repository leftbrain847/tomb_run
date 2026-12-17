// depth item 24: explorer journal. The sim records which obstacle kind killed the player.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

test('journal: dieSim records the hazard kind as lastKill', () => {
  const lv = T.buildTestLevel('jets', 4, 3, {orient: 0, roomType: 'hall'});
  const sim = T.createSim(lv, {respawn: true});
  T.dieSim(lv, sim, 'fire', 'jets');
  assert.equal(sim.lastKill, 'jets');
});

test('journal: a fall is recorded as fell', () => {
  const lv = T.generateLevel(6, 3);
  const sim = T.createSim(lv, {respawn: true});
  T.dieSim(lv, sim, 'fell', 'fell');
  assert.equal(sim.lastKill, 'fell');
});

test('journal: simStep passes the hazard kind to dieSim', () => {
  assert.match(HTML, /if \(r\) \{ dieSim\(lv, sim, r, h\.kind\); if \(sim\.dead\) return; break; \}/);
});

test('journal: deaths are saved by kind, and the journal has its five tabs (badges in item 25, lore in item 16)', () => {
  assert.match(HTML, /function recordDeath\(kind\)/);
  assert.match(HTML, /recordDeath\(SIM\.lastKill\); respawn\(r\);/);
  assert.match(HTML, /\[\['gems','Gems'\], \['levels','Levels'\], \['deaths','Deaths'\], \['badges','Badges'\], \['lore','Lore'\]\]/);
  assert.match(HTML, /unfound gem kinds|class="unknown"|'unknown'/);
});

test('journal: the level select has a Journal button, and the journal overlays it', () => {
  assert.match(HTML, /<button id="lvljournal" type="button" class="lvlbtn">Journal<\/button><\/div>/);
  assert.match(HTML, /getElementById\('lvljournal'\)\.addEventListener/);
  assert.match(HTML, /#journal\{display:none;position:fixed;inset:0;z-index:11;/);
});
