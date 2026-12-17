# Obstacle build progress (the builder updates this; J reads it in the morning)

Spec: docs/obstacle_rules.md. Referee: tests/ and scripts/browser_check.mjs (locked, never edited).
Done means: `node --test` all green AND `node scripts/browser_check.mjs` OK.

- [ ] framework: generator block markers, TOMB export, makeRng, seeded generateLevel, rooms + hazards in levels, createSim/simStep used by frame, buildTestLevel, ?test= ?seed= ?shot= hooks, dataset hooks
- [ ] stones (registry, crumble moved into data)
- [ ] blades (registry)
- [ ] jets (new code, HANDMADE ported, T8)
- [ ] lava
- [ ] spikes
- [ ] log
- [ ] bridge
- [ ] timed_stones
- [ ] arrows
- [ ] blocks
- [ ] sliding_wall
- [ ] boulder
- [ ] T7 levels: unlocks, teaching, placement on 975 levels
- [ ] browser check OK, contact sheet sent to J
- [ ] living page rebuilt, PR opened and held for J

## Log
(one line per loop iteration: what was built, which tests went green, what failed)
