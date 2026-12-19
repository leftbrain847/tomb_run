# Obstacle build progress (the builder updates this; J reads it in the morning)

Spec: docs/obstacle_rules.md. Referee: tests/ and scripts/browser_check.mjs (locked, never edited).
Done means: `node --test` all green AND `node scripts/browser_check.mjs` OK.

- [x] framework: generator block markers, TOMB export, makeRng, seeded generateLevel, rooms + hazards in levels, createSim/simStep used by frame, buildTestLevel, ?test= ?seed= ?shot= hooks, dataset hooks
- [x] stones (registry, crumble moved into data)
- [x] blades (registry)
- [x] jets (new code, HANDMADE ported, T8)
- [x] lava
- [x] spikes
- [ ] log
- [x] bridge
- [x] timed_stones
- [x] arrows
- [x] blocks
- [ ] sliding_wall
- [ ] boulder
- [x] T7 levels: unlocks, teaching, placement on 975 levels
- [ ] browser check OK, contact sheet sent to J
- [ ] living page rebuilt, PR opened and held for J

## Log
(one line per loop iteration: what was built, which tests went green, what failed)
- 2026-12-17 render rewrite: frame now runs createSim/simStep, hazards drawn from level.hazards, dataset hooks (frames/hazards/kinds), ?shot=1. node --test: 34 pass, 3 fail (zone log, sliding_wall, boulder: design conflicts with referee, evidence in depth_steps/01). Boxes left unticked until Phase 0 review.
- 2026-12-17 browser_check: Chrome via spawnSync times out at 120 s per page; the same command from a shell takes ~6 s and draws frames (jets 49, stones 71 over HTTP). Script locked, not edited; needs J. Not counted as passing.
- 2026-12-17 visuals per J: camera pitch 0.55→0.95 (max 1.3→1.45) so walls stop hiding hazards; spikes textured and kept partly up between cycles; bridge rails. J: blocks/sliding_wall look like plain walls, lighting washed out (Phase 0 tasks).
- 2026-12-17 depth plan (30 items, approved by J) written to docs/depth_plan.md and docs/depth_steps/ for the next builder.
- 2026-12-17 (Haiku) P0.1 lighting: all lights and floor tone moved into one LIGHT config; floor darkened, torches dimmer and shorter-range with decay. Stills checked: lava, blades and stones now stand out from the floor.
- 2026-12-17 (Haiku) P0.2 visuals: blocks get a stone look, bottom plate, floor shadow and dust telegraph ring; sliding wall gets a glowing top strip (brighter while moving) and studs. Open issues for J: the studs read as a stacked column, and the stone texture is faint on the wall.
- 2026-12-17 (Haiku) P0.3: log, sliding_wall and boulder left unticked. Evidence and options are in docs/depth_steps/01_phase0_finish_obstacles.md. Waiting on J's design decision.
- 2026-12-17 (Haiku) PR #11 opened as draft (not merged). Independent review: FAIL. (1) zone log, sliding_wall, boulder fail: design conflicts with the referee, needs J. (2) tests/level_generator.test.mjs is absent in this branch (deleted in c07918c, the referee commit; main still has it). Restoring it breaks T0 (lock lists exactly the tests/ files), and it reads a page layout that no longer exists. Needs J: add it to the lock in his own PR, or confirm the deletion. (3) nits: src/amos, src/walter, src/motions are character models embedded in live/; confirm license and publish rights. The rubyLight and jet light colours are literals, not LIGHT.
