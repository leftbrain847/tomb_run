# Phases 4 and 5: modes, social, puzzles, attackers and bosses (items 12, 7, 11, 10, 22, 23, 14, 17, 19, 21)

Read `00_how_to_work.md` first.

---
## Item 12: Base camp hub (L, risk: medium)
1. Build a new hand-built scene, `CAMP`, like `HANDMADE` (in the block, data only): a 30×20 courtyard with 4 stations as `{id, x, z, r}`: `museum`, `workshop`, `map`, `wardrobe`, plus an exit gate.
2. `?camp=1` loads `level = CAMP`. The level select gets a "Camp" button. The camp is the default landing page once the player has cleared level 3.
3. The sim works as usual (walk around). The render side checks the distance to each station; within `r`, it shows a prompt button that opens the station's screen (wardrobe = item 5 screen; workshop = relics screen, item 3; map = world map, item 7).
4. **Museum:** a display case per gem kind (pedestal plus glass box), with the gem mesh inside if owned, a number plate with the count, and empty cases dimmed. One shelf per set (item 2).
5. **Upgrades:** `const CAMP_UP = { torches:{cost:50, effect:'brighter camp'}, fountain:{cost:200}, statue:{cost:800, req:'all sets'} }`. Bought upgrades add decor meshes, saved in `save.camp`.
6. Test: `CAMP` passes a simple bounds check, and every station is inside the bounds and reachable (straight walk from the spawn).

---
## Item 7: World map (M, risk: low)
1. Config: `const MAP = { nodes:[{id:'s1', biome:'sand', levels:[1,5], x:10, y:80}, ...], edges:[['s1','s2'], ['s2','j1'], ['s2','s_side'], ...] }`. About 20 nodes, with branches that skip levels via side routes (harder, more gems).
2. A node unlocks when any neighbouring node is cleared (all its levels finished), or by star thresholds for side routes.
3. Render: an SVG map drawn in a DOM overlay (plain inline SVG): nodes as circles coloured by biome, edges as dashed paths, locked nodes greyed, stars per node.
4. Tapping a node shows its level list.
5. Test: the graph is connected from `s1`, and every level from 1 to 60 belongs to exactly one main-path node.

---
## Item 11: Endless descent (S, risk: low)
1. Mode `endless`: start at level 2 with seed = a random uint32 (render side). On win, go straight to `generateLevel(N+1, nextSeed)`, where `nextSeed = makeRng(seed)()*2**32 >>> 0`.
2. 3 lives carry across levels (+1 every 5 levels). Gems bank per level.
3. Save `save.endless.best = {depth, seed}`. Show the depth on the HUD.
4. Test: chaining 30 levels from one seed is deterministic and every level passes `routeOK`.

---
## Item 10: Weekly expedition (S, risk: low)
1. `weeklySpec(date)` (pure, exported): ISO week number; 5 levels `[10+w%5, 14+w%7, 18+w%9, 22+w%11, 26+w%13]` with seeds from `makeRng(year*100+week)`.
2. 5 lives total for all 5 levels; the score is total time plus 30 s per death.
3. Save the best per week and a share text, like the daily tomb.
4. Test: deterministic, and every level passes `routeOK` for 52 weeks.

---
## Item 22: Ghost racing (M, risk: medium)
1. The sim is deterministic at a fixed dt, so a ghost = a list of inputs. Add a fixed-step accumulator in `frame`: `acc += dt; while (acc >= 1/60) { simStep(level, SIM, input, 1/60); REC.push(packInput(input)); acc -= 1/60; }`. **Keep the `simStep(` call inside `frame`.** Check that the feel is unchanged on device (the hero must still respond the same).
2. `packInput`: quantise `mx`, `mz` to int8 (−127..127) and jump to 1 bit, so each step is 3 bytes. Then run-length encode.
3. On win, if it's the best time for `N:seed`, store the ghost (base64) in the save (cap: the 30 best ghosts, dropping the oldest).
4. Playback: a second sim `GHOST_SIM = createSim(level)` stepped with the recorded inputs in lockstep, drawn as a translucent copy of the hero (clone the mesh, material opacity 0.35).
5. Test: record a scripted bot run (inputs from `moveTo`), replay the packed inputs through a new sim, and check the final position matches within 1e-6.

---
## Item 23: Async friend challenges (M, risk: medium)
1. A share link: `?level=N&seed=S&vs=<base64 ghost>&t=<time>&name=<3 letters>`. Compress the ghost (from item 22); if it's longer than 1800 chars, drop the ghost and send the time only.
2. Opening the link plays the level with the friend's ghost and shows a target-time banner. After finishing, show "You beat J by 1.4 s" plus a share-back link with your own ghost.
3. No server needed. For J's Cloudflare game-night page, add a later option behind the `LEADERBOARD` flag.
4. Test: encode then decode a ghost round-trips exactly, and URL length stays under 2000 for a typical level 10 run.

---
## Item 14: Speed tech (S, risk: medium)
1. After slide (item 13) ships: `PHYS.momentum = {slideJumpCarry: 0.6, decay: 3.0}`. Jumping during a slide keeps `slideJumpCarry` of the slide speed bonus while airborne, decaying at `decay`/s after landing.
2. Tests: with momentum, a slide-jump covers more distance than a plain jump; without slide unlocked, nothing changes (all old tests pass).

---
## Item 17: Puzzle rooms (L, risk: high)
Three sub-items, one PR each.
1. **Pressure plates [PR a]:** new room type `plates`. 2–3 plates and a gate. Each plate needs the player or a block on it; the gate opens when all are pressed at once. Using one movable block plus the player is the basic puzzle. Data: `{plates:[{x,z}], blocks:[{x,z}], gate:{...}}`.
2. **Block pushing [PR b]:** a grid room (1×1 cells). The player pushes blocks one cell per push (sokoban rules). Generate puzzles by **reverse search**: start from the solved state and pull blocks backwards a random number of moves, which guarantees solvability. Keep pull depth by level: `8 + N/2`.
3. **Light beams [PR c]:** a beam source, rotatable mirrors (tap to rotate 90°) and a receiver that opens the gate. Generate by placing a solved beam path, then randomising the mirror rotations.
4. **Solver tests:** for each puzzle type, write a BFS solver in the test file. For N 5–40 and seeds 1–10, every generated puzzle is solvable within its limit, and `routeOK` passes with the gate treated as open after solving.
5. Puzzle rooms appear at most once per level from level 9, with `RULES.puzzleChance(N)`.

---
## Item 19: Attacker variety (L, risk: medium)
1. Config: `const ATTACKERS = { classic:{speed:'RULES.attackerSpeed', behavior:'chase'}, mummy:{speedMult:0.7, behavior:'chase', lunge:{range:2.5, speed:9, cooldown:3}, biome:'sand'}, scarabs:{count:12, behavior:'swarm', speedMult:1.1, biome:'jungle'}, rival:{behavior:'race', biome:'any', minLevel:12} };`
2. Move attacker logic into the sim if it isn't there already (it's on the render side now: `updateAttacker`). **Do this first as its own PR**: `sim.attacker` with the same behaviour, plus a test that the old and new paths match over 10 s of scripted play.
3. **Mummy:** a chase that lunges in a line when within `range`; telegraph a 0.4 s crouch.
4. **Scarabs:** N small agents with boids-style movement (cohesion toward the player, separation 0.6). A hit only slows the player (speed × 0.6 for 1 s); three hits within 2 s kills.
5. **Rival:** walks the route with the fairness bot logic (from bots.mjs, ported into the block as `rivalStep`) at a speed scaled from your best time. If the rival reaches the ruby first, the ruby is gone, the level is lost, and you keep your gems. This is a race, not a chase.
6. Render: a mummy (the hero model wrapped: recoloured white with strip textures), scarabs as small dark ellipsoids, and the rival as the hero model in a different outfit.
7. Tests: the sim attacker is deterministic; scarabs never kill on a single hit; the rival finishes a level 12 route in the expected time ±10%.

---
## Item 21: Boss chambers (L, risk: high)
1. Every level with `N % 10 === 0` from 10 adds a final boss room before the ruby: a 14×14 arena.
2. Config: `const BOSS = { 10:{name:'Sand Guardian', phases:[{kind:'blades', count:4, ring:true, dur:12}, {kind:'jets', count:6, rotate:true, dur:12}, {kind:'boulder', dur:10}]}, 20:{name:'Vine Mother', ...}, 30:{...}, 40:{...}, 50:{...} };` Each phase spawns registry obstacles (reuse `OBSTACLES[kind].build` with arena frames) on a schedule. Survive all phases to open the ruby.
3. The guardian body is a large decorative statue mesh in the arena centre whose eyes glow during telegraphs. It is not a hit target; the boss is "beaten" by surviving.
4. Sim: `sim.boss = {phase, t}`. A death restarts the current phase, not the whole fight.
5. Tests: for each boss, run a survival bot (stand on the safe spots computed from each phase's hazards: sample the arena on a 0.5 grid and pick cells never hit in a `dur` window, moving between them with `moveTo`). It survives each phase for seeds 1–10. **If a phase has no safe cell, the phase design is wrong. Fix the config, not the bot.**
6. Render: a boss name banner, a phase progress bar, arena lighting turning red during the final phase, and a victory sound.
