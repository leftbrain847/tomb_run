# Phase 3: the big content multipliers (items 20, 6, 13, 15, 18, 16)

Read `00_how_to_work.md` first. These are the biggest items. Split each into the sub-PRs marked **[PR a/b/c]**.

---
## Item 20: Escape sequence (M, risk: high)
**Goal:** grabbing the ruby collapses the tomb, and you run back to the entrance against a collapse front.
1. Config: `const ESCAPE = { minLevel:4, speed(N){ return 3.2 + Math.min(1.6, N*0.04); }, delay:2.0, exitR:1.2 };` Export it.
2. **Generator [PR a]:**
   1. `lv.escape = N >= ESCAPE.minLevel ? {exit: {x, z} of checkpoint 0, path: [checkpoint positions in reverse]} : null`.
   2. The collapse front follows `path`. Precompute the cumulative distances along it in `lv.escape.dist`.
3. **Sim [PR a]:**
   1. Add `sim.phase = 'run'`. When the ruby is reached and `lv.escape` exists, set `phase = 'escape'`, `escT = 0`, and **don't** set `won`.
   2. In escape, `escT += dt`. The front's position along the path is `s = max(0, (escT - ESCAPE.delay) * speed(N))`.
   3. Any slab whose centre lies behind the front (its projection on the path is < `s`) becomes gone (`sim.gone[i] = true` permanently). The player dies if the front passes them (their path projection is < `s`).
   4. Death during escape respawns at the ruby with escape restarted (a checkpoint at the ruby) and the slabs restored.
   5. Win when `phase === 'escape'` and the player is within `exitR` of `exit`.
   6. Hazards stay live using `sim.ht`.
4. **Render [PR b]:** screen shake and falling rubble sprites ahead of the front, dust clouds, a red vignette, a countdown-free "RUN!" banner, and a rumble sound (low noise). Slabs behind the front drop out of view with an animation (y falls over 0.5 s).
5. **Fairness test [PR a]** `tests/depth_20_escape.test.mjs`:
   1. Write a bot `escapeBot(T, lv)`: start the sim at the ruby in escape phase, then walk the reversed checkpoint path using `moveTo` (and `crossSmart` for rooms with hazards, reversing the room frame).
   2. For N in 4–30 and seeds 1–10, the bot reaches the exit before the front catches it, in at least 90% of runs, **and** all failures are logged with N and seed. If fewer than 90% pass, lower `ESCAPE.speed`. Don't change the bot to make it pass.
   3. Levels below 4 have `escape === null`.
6. **Pitfall:** obstacles are built to be crossed forwards (e.g. boulder halls). The reverse bot needs `crossSmart` with the room reversed. If a kind can't be crossed in reverse, give that room a "collapse bypass" (the front waits until the player leaves the room) and record it in config: `ESCAPE.bypass = ['boulder']`.

---
## Item 6: Temple biomes (L, risk: high)
**Goal:** five temples, each with its own look, signature obstacles and gem.
1. **Config [PR a]:**
   ```js
   const BIOMES = {
     sand:    {levels:[1,10],  palette:{floor:0xc89a5a, wall:0xb06a3a, fog:0x2a1408}, weights:{stones:1, blades:1, jets:1.2, boulder:1}, signature:['quicksand'], gem:'topaz'},
     jungle:  {levels:[11,20], palette:{floor:0x5a7a3a, wall:0x3e5a2a, fog:0x0a1a08}, weights:{log:1.5, arrows:1.5, bridge:1.3}, signature:['vines','dart_flowers'], gem:'emerald'},
     ice:     {levels:[21,30], palette:{floor:0xbfe4f2, wall:0x7aa8c0, fog:0x0a1420}, weights:{timed_stones:1.5, sliding_wall:1.3}, signature:['ice_floor','icicles'], gem:'sapphire'},
     flooded: {levels:[31,40], palette:{...}, weights:{bridge:1.5, lava:0}, signature:['water','current'], gem:'pearl'},
     volcano: {levels:[41,60], palette:{...}, weights:{lava:2, jets:1.5}, signature:['rising_lava','eruptions'], gem:'diamond'}
   };
   function biomeOf(N){ for (const [id, b] of Object.entries(BIOMES)) if (N >= b.levels[0] && N <= b.levels[1]) return id; return 'volcano'; }
   ```
   Add `pearl` to `GEMS.kinds`.
2. **Generator [PR a]:** `lv.biome = biomeOf(N)`. In `genLayout`, when picking a kind, multiply its chance by `BIOMES[biome].weights[kind] ?? 1`. Weight 0 means never. Teaching (the first appearance of a kind at its `minLevel`) must still happen, so keep the `pending` queue untouched.
3. **Render [PR a]:** apply `palette` to the floor, wall and fog materials. Add biome decor (sand: urns and sand piles; jungle: vine strips and leaves; ice: crystal shards; flooded: water planes; volcano: glow cracks) from simple geometry, placed in room corners from a decor RNG stream (`0x6a09e667`).
4. **New obstacles [one PR per obstacle, b…]**: each one through the **existing registry** pattern, with `minLevel` = the biome's first level and `roomTypes` as fitting:
   - `quicksand`: a floor patch where speed × 0.4 and you sink if you stand still more than 1.5 s. `hit` = sunk.
   - `vines`: swinging vines over a pit; the player grabs one by jumping into it. **This depends on item 13 (whip swing)**, so do it after item 13.
   - `dart_flowers`: like arrows, but the flower telegraphs by opening.
   - `ice_floor`: the sim's friction param: on an ice slab, velocity keeps 92% of itself per step instead of following input directly. Needs `slab.ice = true` and sim support (`sim.vx`, `sim.vz`).
   - `icicles`: fall when the player passes under (a delayed trigger). Telegraph by shaking.
   - `water`: speed × 0.6, and jump × 0.7 in deep water.
   - `current`: water that pushes along v.
   - `rising_lava`: lava height rises over time within a room; reaching the exit is the goal.
   - `eruptions`: like spikes, but area bursts with a 0.8 s glow telegraph.
   For each obstacle, write its zone test in a new file `tests/depth_06_<kind>.test.mjs`, copying the pattern of the obstacle zone tests (fairness bot crosses ≥ 18 of 20 seeds; the careless bot dies ≥ 2 of 20; the hazard telegraphs ≥ `FAIR.TELEGRAPH`). **Read `docs/obstacle_rules.md` for the exact fairness definitions and follow them.**
5. **Tests [PR a]:** `biomeOf` covers every N in 1–80; generated levels for N 1–60 still pass `routeOK`; a kind with weight 0 never appears in that biome.

---
## Item 13: New moves (L, risk: high)
Do one move per PR, in this order: slide, ledge grab, whip swing, wall jump.
1. Config: `const MOVES = { slide:{unlock:{stars:8}, dur:0.6, height:0.9, speedMult:1.25, cooldown:0.4}, ledge:{unlock:{level:10}, grace:0.25, reach:0.45}, whip:{unlock:{level:15}, range:5.5, swingT:0.9}, walljump:{unlock:{level:25}, push:6, up:8.5} };`
2. Pass the unlocked moves into `createSim(lv, {moves: [...]})`. Input gains `slide` and `whip` booleans (the render side adds buttons; keyboard Shift for slide, E for whip).
3. **Slide [PR a]:** while sliding, the body height is `MOVES.slide.height` and the speed is boosted. Hazard hit tests use `body.h`, so **check each obstacle's `hit` uses the body height**. If a hit ignores height, add an optional `body.h` param defaulting to `PHYS.BODY_H`. Blades and arrows at head height then miss a sliding body. Test: on a blades test level, a bot that slides through at the right time survives where a walker dies.
4. **Ledge grab [PR b]:** if the player falls within `reach` horizontally of a slab edge whose top is within 0.6 above the feet, snap them up onto the slab. Also allow a jump for `grace` seconds after leaving an edge (coyote time). Test: jumping from 0.2 past the edge still works.
5. **Whip swing [PR c]:** the generator places `lv.anchors = [{x, y, z}]` over pits ≥ 3.5 units wide (stones and bridge rooms), from its own RNG stream. With whip input, if an anchor is within `range` and above the player, the player swings in an arc to the far side over `swingT`. Test: an anchor is placed over every pit ≥ 3.5; a bot using the whip crosses every such pit.
6. **Wall jump [PR d]:** airborne against a wall (`blockedSim` true) with jump input, reflect off the wall's normal with `push` and `up`. Test: a vertical shaft test room is climbable.
7. **Gems behind moves:** in `placeGems`, add up to one gem per level at a spot reachable **only** with an unlocked move (e.g. above a ledge, under a low gap), tagged `needs: 'slide'`. `routeOK` must still pass without any moves, so the main route never needs them. Test it.
8. Render: animations (slide pose = hero model scaled y 0.55 with a lean; whip = a line from hand to anchor) and HUD buttons that appear only once the move is unlocked.

---
## Item 15: Hidden rooms (M, risk: medium)
1. Config: `const SECRETS = { chance(N){ return Math.min(0.6, 0.15 + N*0.01); }, gems:[2,4], minLevel:3 };`
2. Generator: with the secrets RNG stream, pick one room wall segment that has space behind it (probe with the `assemble` solid check that no other room overlaps a 4×4 box). Mark that wall `cracked: true` and add a small alcove `{slabs, bounds, gems}` behind it, using the same helpers `assemble` uses for alcoves.
3. Sim: a cracked wall blocks movement until opened. It opens when the player whips it (item 13) **or** jumps into it while sliding, **or** (before those moves exist) walks into it 3 times. Track it in `sim.opened`.
4. Render: crack decals on the wall (canvas texture with drawn cracks) and a faint glint particle every few seconds. On opening, wall chunks fly out and fade.
5. Tests: the alcove never overlaps other rooms; the alcove gems sit over solid ground; `routeOK` passes with the wall closed; after `opened`, the alcove gems are reachable (teleport and step).

---
## Item 18: Keys and locked doors (M, risk: medium)
1. Config: `const KEYS = { minLevel:8, chance:0.4 };`
2. Generator: choose a door position at a room boundary on the main route (room k to k+1) and a key position in a **side branch** placed earlier (reuse the alcove builder to add a 1-room spur off room j < k). Data: `lv.doors = [{id, x, z, w, key}]`, `lv.keys = [{id, x, y, z}]`.
3. `routeOK` must be updated in a way that keeps it backward compatible: if the level has doors, the route check also checks that the key is reachable before the door. Write this as a new `routeOKKeys(lv)` and call both. **Don't change `routeOK` semantics for levels without doors.**
4. Sim: picking up a key adds it to `sim.keys`. A door is a wall until its key is held, then it opens (slides down).
5. Render: a bronze key mesh, a door with a keyhole glyph, and a HUD key icon.
6. Tests: the key is always before the door on the route; the level is finishable (a bot collects the key, then reaches the ruby); levels without keys are unchanged.

---
## Item 16: Lore tablets (S→M, risk: low)
1. Write `const LORE = [{id:'l1', temple:'sand', text:'...'}, ...]` with 25 fragments (5 per biome). The story arc: the tomb of a queen who hid her gems from a rival; the rival explorer (item 19) is her descendant. Write it in short, evocative lines, no more than 30 words each.
2. Generator (lore RNG stream): at most one tablet per level, on levels assigned in order per biome. Data: `lv.tablet = {id, x, y, z}`.
3. Sim: picking it up records `sim.tablet = id`.
4. Render: a stone slab with glyph texture. On pickup, show the text overlay for 4 s (tap to close). Journal tab: **Lore**, with collected fragments in order and missing ones as "…".
5. A completed biome set reveals that biome's secret route: from then on, `generateLevel` for that biome's levels sets `lv.secretRoute = true`, which forces a hidden room (item 15) on every level.
