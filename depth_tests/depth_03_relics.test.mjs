// depth item 3: relics. Each relic changes the sim as specified and nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb, KINDS, MIN_LEVEL, pageSource } from '../tests/helpers/tomb.mjs';
import { fairness } from '../tests/helpers/bots.mjs';

const T = loadTomb();
const DT = 1 / 60;

// a flat floor with no hazards: the sim's own physics, nothing else in the way
function flatLevel(hazards = [], gems = []) {
  return {
    slabs: [{ x0: -50, x1: 50, z0: -50, z1: 50, y: 0 }],
    bounds: [{ x0: -50, x1: 50, z0: -50, z1: 50 }],
    pillars: [], hazards, gems, rooms: [], checkpoints: [{ x: 0, y: 0, z: 0, name: 'start' }],
    ruby: { x: 999, z: 999, top: 0, r: 0.1 }
  };
}
const run = (sim, lv, secs, input = {}) => {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) T.simStep(lv, sim, { mx: 0, mz: 0, jump: false, ...input }, DT);
};

test('relics: with none equipped the mods are the defaults', () => {
  const lv = flatLevel();
  assert.deepEqual(T.createSim(lv).mods, T.RELIC_DEFAULTS);
  assert.deepEqual(T.createSim(lv, { relics: [] }).mods, T.RELIC_DEFAULTS);
  assert.deepEqual(T.relicMods(['not_a_relic']), T.RELIC_DEFAULTS);
});

test('relics: spring boots give a second jump in the air that raises vy', () => {
  const lv = flatLevel();
  const sim = T.createSim(lv, { relics: ['spring_boots'] });
  T.simStep(lv, sim, { jump: true }, DT);            // jump from the ground
  run(sim, lv, 0.2);                                  // 0.2 s in the air
  assert.equal(sim.p.grounded, false);
  const before = sim.p.vy;
  T.simStep(lv, sim, { jump: true }, DT);            // second jump
  assert.ok(sim.p.vy > before, `second jump should raise vy (${before} -> ${sim.p.vy})`);
});

test('relics: without spring boots a jump in the air does nothing', () => {
  const lv = flatLevel();
  const sim = T.createSim(lv);
  T.simStep(lv, sim, { jump: true }, DT);
  run(sim, lv, 0.2);
  const before = sim.p.vy;
  T.simStep(lv, sim, { jump: true }, DT);
  assert.ok(sim.p.vy < before, 'no second jump without the relic');
});

test('relics: spring boots slow the walk (0.92x), sprinter wraps speed it up (1.12x)', () => {
  const walk = relics => {
    const lv = flatLevel(), sim = T.createSim(lv, { relics });
    const x0 = sim.p.x; run(sim, lv, 1, { mx: 1, mz: 0 });
    return sim.p.x - x0;
  };
  const base = walk([]);
  assert.ok(Math.abs(walk(['sprint']) / base - 1.12) < 0.02, 'sprint is 1.12x');
  assert.ok(Math.abs(walk(['spring_boots']) / base - 0.92) < 0.02, 'spring boots cost 0.92x');
});

test('relics: feather charm lowers gravity, so the hero floats higher', () => {
  const height = relics => {
    const lv = flatLevel(), sim = T.createSim(lv, { relics });
    T.simStep(lv, sim, { jump: true }, DT);
    let top = 0; for (let i = 0; i < 60; i++) { T.simStep(lv, sim, {}, DT); top = Math.max(top, sim.p.y); }
    return top;
  };
  assert.ok(height(['feather']) > height([]) * 1.1, 'feather jumps are higher');
});

test('relics: ward survives one hazard hit, then dies after the invulnerability window', () => {
  // a hazard that always hits, registered only for this test file
  T.OBSTACLES.test_fire = { hit: () => 'fire' };
  const hazards = [{ kind: 'test_fire', room: 0 }];
  const lv = flatLevel(hazards);
  const sim = T.createSim(lv, { relics: ['ward'] });
  T.simStep(lv, sim, {}, DT);
  assert.equal(sim.dead, null, 'the first hit is absorbed');
  assert.equal(sim.shieldsLeft, 0, 'the ward is spent');
  run(sim, lv, 0.9);
  assert.equal(sim.dead, null, 'no hit lands inside the 1 s window');
  run(sim, lv, 0.3);
  assert.equal(sim.dead, 'fire', 'the next hit after the window kills');
});

test('relics: without a ward the first hazard hit kills', () => {
  T.OBSTACLES.test_fire = { hit: () => 'fire' };
  const lv = flatLevel([{ kind: 'test_fire', room: 0 }]);
  const sim = T.createSim(lv);
  T.simStep(lv, sim, {}, DT);
  assert.equal(sim.dead, 'fire');
});

test('relics: hourglass runs the hazard clock at 0.85x the sim clock', () => {
  const lv = flatLevel(), sim = T.createSim(lv, { relics: ['hourglass'] });
  run(sim, lv, 2);
  assert.ok(Math.abs(sim.ht - 0.85 * sim.t) < 1e-9, `ht ${sim.ht} vs 0.85 * t ${sim.t}`);
  const plain = T.createSim(lv);
  run(plain, lv, 2);
  assert.equal(plain.ht, plain.t, 'the default clock is unchanged');
});

test('relics: gem magnet pulls a gem into pickup range; without it the gem stays put', () => {
  const gem = { id: 'g0', kind: 'topaz', x: 1.6, y: 0.9, z: 0, room: 1, risk: 0 };
  const lv = flatLevel([], [gem]);
  const magnet = T.createSim(lv, { relics: ['magnet'] });
  run(magnet, lv, 0.5);
  assert.ok(magnet.got.has('g0') || magnet.bank.has('g0'), 'the magnet picks the gem up');
  const plain = T.createSim(lv);
  run(plain, lv, 0.5);
  assert.equal(plain.got.has('g0'), false, 'no pickup without the magnet');
  assert.equal(plain.gemPos.g0, undefined, 'no pulled position without the magnet');
});

test('relics: idol of greed raises gem worth, has no ward, and a death loses banked gems', () => {
  const mods = T.relicMods(['greed']);
  assert.equal(mods.gemValueMult, 1.5);
  assert.equal(mods.shields, 0);
  assert.equal(mods.noCheckpointBank, true);
  assert.equal(T.gemWorth('topaz', mods), 2);
  T.OBSTACLES.test_fire = { hit: () => 'fire' };
  const lv = flatLevel([{ kind: 'test_fire', room: 0 }], []);
  const sim = T.createSim(lv, { relics: ['greed'], respawn: true });
  sim.bank.add('gx'); sim.got.add('gy');
  T.dieSim(lv, sim, 'fire', 'test_fire');
  assert.equal(sim.bank.size, 0, 'a death clears the bank under greed');
  assert.equal(sim.got.size, 0, 'and what was carried');
});

test('relics: hourglass makes gems worth less and the run value follows the multiplier', () => {
  assert.equal(T.gemWorth('emerald', T.relicMods(['hourglass'])), 2);   // 3 * 0.8 = 2.4, rounded
  assert.equal(T.gemWorth('emerald', T.relicMods([])), 3);
});

test('relics: slots grow with total stars and only owned relics can be equipped', () => {
  assert.equal(T.slotCount(0), 1);
  assert.equal(T.slotCount(12), 2);
  assert.equal(T.slotCount(40), 3);
  assert.equal(T.slotCount(90), 4);
  assert.deepEqual(T.unlockedRelics(4), []);
  assert.deepEqual(T.unlockedRelics(5), ['spring_boots']);
  assert.deepEqual(T.unlockedRelics(10).sort(), ['spring_boots', 'stonesight']);
  const save = { relics: { owned: [], equipped: ['spring_boots', 'stonesight', 'magnet'] } };
  assert.deepEqual(T.equippedRelics(save, 5), ['spring_boots'], 'not unlocked, and only one slot at 5 stars');
  assert.deepEqual(T.equippedRelics({ relics: { owned: ['magnet'], equipped: ['magnet', 'magnet'] } }, 12), ['magnet'], 'duplicates are dropped');
});

test('relics: no relic makes a fair level unfair (greed skipped, it is harder by design)', () => {
  // the log rule is unsatisfiable as written (questions_for_j item 6), so a level only counts when the plain sim is fair
  const seeds = [1, 2];
  const eased = Object.keys(T.RELICS).filter(id => id !== 'greed');
  let checked = 0;
  for (const kind of KINDS) {
    const o = T.OBSTACLES[kind];
    for (const seed of seeds) {
      const lv = T.buildTestLevel(kind, MIN_LEVEL[kind] + 4, seed, { orient: 0, roomType: o.roomTypes[0] });
      if (!fairness(T, lv).ok) continue;
      checked++;
      for (const relic of eased) {
        const TR = Object.assign({}, T, { createSim: (l, x = {}) => T.createSim(l, { ...x, relics: [relic] }) });
        const f = fairness(TR, lv);
        assert.ok(f.ok, `${relic} on ${kind} seed ${seed}: fair without it, unfair with it (${f.fails.join(', ')}s)`);
      }
    }
  }
  assert.ok(checked >= KINDS.length, `only ${checked} fair baselines to check`);
});

// review fixes on PR #20: relic ids are own keys of RELICS, saves are normalised, the timed-stones warning uses the vanish clock
test('review: inherited object keys are not relics; a save with them gives no equipped relics and createSim does not throw', () => {
  const save = { relics: { owned: ['toString', 'constructor'], equipped: ['toString'] } };
  assert.deepEqual(T.equippedRelics(save, 0), [], 'no equipped relics');
  assert.deepEqual(T.equippedRelics(save, 90), [], 'no equipped relics even with every slot');
  assert.equal(T.isRelicId('toString'), false);
  assert.equal(T.isRelicId('spring_boots'), true);
  const lv = flatLevel();
  assert.doesNotThrow(() => T.createSim(lv, { respawn: true, relics: T.equippedRelics(save, 0) }));
  assert.doesNotThrow(() => T.createSim(lv, { respawn: true, relics: ['toString', 'constructor', 'hasOwnProperty'] }));
  assert.deepEqual(T.relicMods(['toString', 'constructor']), T.RELIC_DEFAULTS, 'inherited ids add no mods');
});

test('review: the save normaliser drops non-string and unknown ids and turns non-array lists into []', () => {
  assert.deepEqual(T.normalizeRelics({ owned: 5, equipped: 'x' }), { owned: [], equipped: [] });
  assert.deepEqual(T.normalizeRelics({ owned: ['magnet', 'nope', 7, null, 'toString'], equipped: [{}, 'magnet'] }),
    { owned: ['magnet'], equipped: ['magnet'] });
  assert.deepEqual(T.normalizeRelics(undefined), { owned: [], equipped: [] });
  assert.deepEqual(T.equippedRelics({ relics: { owned: 5, equipped: 'x' } }, 12), [], 'a bad record equips nothing');
  assert.deepEqual(T.equippedRelics({ relics: { owned: 'magnet', equipped: ['magnet'] } }, 12), [], 'a string owned list is not an owned list');
});

test('review: relics with a non-array owned or equipped list do not change the run', () => {
  const lv = T.generateLevel(6, 3);
  const bad = T.equippedRelics({ relics: { owned: 5, equipped: 'x' } }, 90);
  const a = T.createSim(lv, { respawn: true, relics: bad });
  const b = T.createSim(lv, { respawn: true, relics: [] });
  assert.deepEqual(a.mods, b.mods);
});

test('review: the same input sequence on generateLevel(6,3) gives identical positions with no relics and with an empty list', () => {
  const lv = T.generateLevel(6, 3);
  const rng = T.makeRng(11);
  const inputs = Array.from({ length: 300 }, () => ({ mx: rng() * 2 - 1, mz: rng() * 2 - 1, jump: rng() < 0.1 }));
  const a = T.createSim(lv, { respawn: true });
  const b = T.createSim(lv, { respawn: true, relics: [] });
  for (const input of inputs) {
    T.simStep(lv, a, input, DT);
    T.simStep(lv, b, input, DT);
  }
  assert.deepEqual({ x: a.p.x, y: a.p.y, z: a.p.z }, { x: b.p.x, y: b.p.y, z: b.p.z });
  assert.equal(a.deaths, b.deaths);
});

test('review: the timed-stones warning and the stone vanish use the same clock (source check)', () => {
  const src = pageSource();
  const body = name => {
    const a = src.indexOf('function ' + name + '(');
    assert.ok(a >= 0, `${name} exists`);
    return src.slice(a, src.indexOf('\n}\n', a));
  };
  const sound = body('soundHazards');
  const world = body('updateWorld');
  assert.ok(sound.includes("h.kind === 'timed_stones' ? SIM.t : SIM.ht"), 'the timed-stones warning reads sim.t');
  assert.ok(!/o\.warn\(h, SIM\.ht\)/.test(sound), 'the warning no longer reads sim.ht');
  assert.ok(world.includes('slabSolid(s, SIM.t)'), 'the vanish/fade reads sim.t');
  assert.match(src, /const slabSolid = \(s, t\) => !s\.timed \|\| \(\(t \+ s\.timed\.phase\) % s\.timed\.period\) < s\.timed\.on;/);
});
