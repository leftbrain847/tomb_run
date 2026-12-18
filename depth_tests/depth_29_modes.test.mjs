// depth item 29: assist and hardcore modes. The mode's mods feed createSim like relics; hardcore ends the run on a death.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const DT = 1 / 60;
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

function flatLevel() {
  return {
    slabs: [{ x0: -50, x1: 50, z0: -50, z1: 50, y: 0 }],
    bounds: [{ x0: -50, x1: 50, z0: -50, z1: 50 }],
    pillars: [], hazards: [], gems: [], cursed: [], rooms: [],
    checkpoints: [{ x: 0, y: 0, z: 0, name: 'start' }], ruby: { x: 999, z: 999, top: 0, r: 0.1 }
  };
}

test('modes: assist gives hazardTimeMult 0.75 and shields 2', () => {
  const sim = T.createSim(flatLevel(), { mode: 'assist' });
  assert.equal(sim.mods.hazardTimeMult, 0.75);
  assert.equal(sim.mods.shields, 2);
  assert.equal(sim.shieldsLeft, 2, 'the shields start full');
});

test('modes: normal, and no mode, keep the default mods', () => {
  const lv = flatLevel();
  assert.deepEqual(T.createSim(lv, { mode: 'normal' }).mods, T.RELIC_DEFAULTS);
  assert.deepEqual(T.createSim(lv).mods, T.RELIC_DEFAULTS);
  assert.equal(T.createSim(lv).permadeath, false);
});

test('modes: hardcore ends the run on the first death, even with respawn on', () => {
  const lv = flatLevel();
  const sim = T.createSim(lv, { mode: 'hardcore', respawn: true });
  assert.equal(sim.permadeath, true);
  T.dieSim(lv, sim, 'spikes', 'spikes');
  assert.equal(sim.dead, 'spikes', 'the run is over');
  assert.equal(sim.event, 'spikes', 'the page is told so it can end the run');
  const before = { x: sim.p.x, z: sim.p.z };
  T.simStep(lv, sim, { mx: 1, mz: 0 }, DT);
  assert.deepEqual({ x: sim.p.x, z: sim.p.z }, before, 'nothing moves after the run is over');
});

test('modes: a normal respawn run still respawns on a death', () => {
  const lv = flatLevel();
  const sim = T.createSim(lv, { respawn: true });
  T.dieSim(lv, sim, 'spikes', 'spikes');
  assert.equal(sim.dead, null, 'not over');
  assert.equal(sim.deaths, 1);
});

test('modes: the mode cycle is normal, assist, hardcore, normal', () => {
  assert.equal(T.nextMode('normal'), 'assist');
  assert.equal(T.nextMode('assist'), 'hardcore');
  assert.equal(T.nextMode('hardcore'), 'normal');
});

test('modes: the page has the mode button, reads the mode from the save, and passes it to both sims', () => {
  assert.match(HTML, /<button id="lvlmode" type="button" class="lvlbtn">Mode<\/button>/);
  assert.match(HTML, /const RUN_MODE = \(\(\) => \{ try \{ return resolveMode\(unlockMode\(unlockState, loadSave\(\)\.mode\)\);/, 'the saved mode, or the testing toggle\'s own while it is on (depth 32)');
  assert.equal(HTML.split('createSim(level, {respawn: true, relics: startRelics(), mode: RUN_MODE})').length - 1, 2);
});

test('modes: a hardcore death ends the run through runOver, which keeps save.hc records', () => {
  assert.match(HTML, /function respawn\(reason\)\{\n  playDeath\(reason\);\n  if \(SIM\.permadeath\) \{ runOver\(\); return; \}/);
  assert.match(HTML, /function runOver\(\)\{[\s\S]*?s\.hc\[key\] = \{/);
});

test('modes: assist stars and badges are marked, and hardcore earns no badges', () => {
  assert.match(HTML, /const field = RUN_MODE === 'assist' \? 'assistStars' : 'stars';/);
  assert.match(HTML, /if \(RUN_MODE === 'hardcore'\) return;   \/\/ hardcore badges do not count/);
  assert.match(HTML, /const day = \(RUN_MODE === 'assist' \? 'A ' : ''\)/);
});
