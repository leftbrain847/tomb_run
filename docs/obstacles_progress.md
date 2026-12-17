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
- 2026-12-17 render rewrite: frame now runs createSim/simStep, hazards drawn from level.hazards, dataset hooks (frames/hazards/kinds), ?shot=1. node --test: 34 pass, 3 fail (zone log, sliding_wall, boulder: design conflicts with referee, evidence in depth_steps/01). Boxes left unticked until Phase 0 review.
- 2026-12-17 browser_check: Chrome via spawnSync times out at 120 s per page; the same command from a shell takes ~6 s and draws frames (jets 49, stones 71 over HTTP). Script locked, not edited; needs J. Not counted as passing.
- 2026-12-17 visuals per J: camera pitch 0.55→0.95 (max 1.3→1.45) so walls stop hiding hazards; spikes textured and kept partly up between cycles; bridge rails. J: blocks/sliding_wall look like plain walls, lighting washed out (Phase 0 tasks).
- 2026-12-17 depth plan (30 items, approved by J) written to docs/depth_plan.md and docs/depth_steps/ for the next builder.
