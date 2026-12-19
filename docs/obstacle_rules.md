# tomb_run obstacle rules and tests (proposal)

Status: agreed with J on 2026-12-17. This file and `tests/` are the referee: the builder implements against them and never edits them (T0 checks).

## 0. Fixed numbers every rule uses

| Name | Value | Where it comes from |
|---|---|---|
| SPEED | 6.5 u/s | game constant, no acceleration |
| Jump | apex 1.45, airtime 0.64 s, reach 4.18 at full speed | JUMP 9, G 28 |
| SAFE_JUMP | 2.7 u | the most any obstacle may ask the player to jump (65% of reach) |
| Body | feet y to y+1.8, radius 0.3 | hit tests use this segment |
| SAFE_WINDOW | 0.6 s | shortest safe gap the player ever has to hit |
| TELEGRAPH | 0.5 s | shortest warning before anything switches on |
| ZONE | 6 u along a room; first and last 0.5 u stay solid and safe | waiting spot between obstacles |
| hop | maxGap 1.6, maxRise 1.0 | existing route check |

## 1. Rules for every obstacle

- **R1 Pure data.** Each obstacle is one entry in an `OBSTACLES` registry inside the generator block (between `HANDMADE` and `const level`): `name, minLevel, fits(room), params(N), build(room, zs, N, rng)`, a pure `hit(h, p, t)` that returns a reason string or null, and a pure `warn(h, t)`. Render code only reads the data `build` returns. Tests load the block with no browser.
- **R2 Seeded.** `generateLevel(N, seed)` uses a seeded RNG (mulberry32). Same N and seed give the same level. `?seed=` in the URL; no seed means random.
- **R3 Placement.** One obstacle per zone, inside `u ∈ [zs+0.5, zs+5.5]` and `|v| ≤ w/2`. Never within 1 u of a room's entry or exit, never on a checkpoint, the ruby or the attacker's patrol line. Stairs get none.
- **R4 Wall-mounted things** (arrows, jets, sliding wall housing) sit on a real wall piece, never on an opening.
- **R5 Unlock schedule.** Each obstacle has `minLevel`. On its unlock level it appears at least once (teaching). No kind twice in one room.
- **R6 Difficulty.** Every parameter is monotonic in N (never easier at N+1) and clamped. The clamp is the fairness floor, so no level is ever unfair.
- **R7 Fair timing.** Anything timed has a safe window ≥ SAFE_WINDOW plus crossing time at the line the player must pass, and a telegraph ≥ TELEGRAPH before it turns on.
- **R8 It bites.** Every obstacle kills a careless player sometimes. Decoration is a test failure.
- **R9 Named deaths.** `hit` returns the respawn note: spikes, lava, crushed, boulder, arrow, fire, log, fell.
- **R10 Budget.** At most 60 meshes or sprites per obstacle; no new textures over 256 px; no external fonts or scripts.

## 2. The obstacles

Unlock levels (`minLevel`): stones 2, blades 2 (the existing two, moved into the registry), lava 3, spikes 3, jets 4, log 4, bridge 5, timed stones 5, arrows 6, blocks 7, sliding wall 8, boulder 9. Registry names are exactly: `stones, blades, lava, spikes, log, bridge, timed_stones, arrows, jets, blocks, sliding_wall, boulder`.

The existing **stones** (stepping-stone pit) and **blades** (pendulum gate) keep their current behaviour and rules, but become registry kinds so the same tests cover them. Stone crumbling moves from the render code into the generator (seeded, as slab data).

### Lava strip (static)
- **Build:** a strip across the full width, length `L = min(2.6, 1.0 + 0.06N)`, with at least 1 u of solid floor before and after it.
- **Hit:** feet over the strip and `y ≤ ground + 0.05` gives `lava`.
- **Tests:** a jump from anywhere in the 0.5 u before the strip clears it; walking across dies.

### Spike pit (timed)
- **Build:** a strip across the full width, length `L = min(2.5, 1.2 + 0.05N)`; always jumpable (L ≤ SAFE_JUMP).
- **Cycle:** period `P = max(1.6, 3.0 − 0.08N)`. Spikes stay down for `(L + 0.6)/SPEED + 0.25` s or longer.
- **Telegraph:** tips poke 0.1 u up 0.5 s before rising.
- **Hit:** spikes up, feet over the strip and `y ≤ ground + 0.5` gives `spikes`.
- **Tests:** jumping over works at any phase, and walking works for ≥ 20% of start phases.

### Swinging log (timed, can't be jumped)
- **Build:** a log 0.45 in radius spans the full width and swings along u on a pendulum arm 2.1 long. At the bottom of the swing its underside passes at `ground + 0.6`, so a jump can't clear it. At the top of each swing it rises over the head (centre at least `BODY_H + 0.75` above the ground); that is the moment to pass under it. The swept footprint (arm × sin(amp) + radius each side of the pivot) stays inside the zone's edges. Use one or two per zone, at least 2.5 u apart, with ≥ 1.2 u of unswept floor between them to stand on.
- **Cycle:** period `P = max(2.0, 3.4 − 0.1N)`, amp 1.35 rad.
- **Changed 2026-12-17 (J's OK, question 6):** was a 2.2 arm, `ground + 0.4` and amp ≤ 1.1 (0.5 + 0.02N, capped at 0.8 in code). The log never rose above body height, so no timing could pass it.
- **Hit:** the body segment touching the log gives `log`.
- **Tests:** a safe window ≥ SAFE_WINDOW at each log's centre line; the standing gap between logs is never swept.

### Crumbling bridge
- **Build:** a pit across the whole zone, with a bridge of planks 0.9 u long and 1.6 to 2.2 wide, at most 0.3 apart.
- **Crumble:** a plank falls `d = max(0.35, 0.8 − 0.02N)` s after it's touched and comes back 3 s later, using the existing stone `gone` mechanism. `d ≥ 0.9/SPEED + 0.2` always.
- **Tests:** a bot running across survives; a bot that stops on a plank for longer than `d` falls (that's the bite).

### Timed stones (appear and disappear)
- **Build:** stepping stones as today (same hop rules), each with an on/off cycle and a staggered phase (a wave).
- **Cycle:** each stone is solid for at least 0.9 s. Consecutive stones overlap so that a jump started while stone i is solid lands on stone i+1 while it's solid, with 0.3 s spare.
- **Telegraph:** a stone flickers for 0.5 s before it vanishes, and shows a ghost outline while gone.
- **Tests:** a time-stepped search (0.05 s steps; wait or jump) gets from the start of the zone to the end within 2 cycles from every start phase. A bot that keeps jumping without waiting fails sometimes.

### Arrow trap
- **Build:** 1 to 3 launchers on one side wall, at least 1.2 u apart along u, firing across the room.
- **Arrows:** height is either ankle (`base + 0.3`, jump over it) or chest (`base + 1.1`, time it). Speed `min(14, 9 + 0.2N)` u/s. Period `max(1.0, 2.0 − 0.04N)` s. Arrows stop at the opposite wall.
- **Telegraph:** the launcher glows for 0.5 s before each shot.
- **Hit:** an arrow tip within 0.35 of the body segment gives `arrow`.
- **Tests:** launchers sit on wall pieces (R4); every lane has a safe window ≥ SAFE_WINDOW; ankle arrows can be jumped from any phase.

### Fire jets (new code, replaces the x = 8 corridor version)
- **Data:** `{x, z, dx, dz, len, y, period, on, phase}`, with the nozzle on a wall piece and `(dx, dz)` the firing direction along perp.
- **Build:** in halls the flame fills the whole width (timing needed). In rooms it runs `w − 1.4` long, leaving a 1.4 u lane by the far wall. Period `max(1.6, 2.6 − 0.05N)`; on for at most `period − SAFE_WINDOW − crossing time`. Jets come in pairs on opposite walls with half-period offsets.
- **Hit:** the body segment within 0.4 of the flame line while it's on gives `fire`.
- **Port:** the hand-built level's two jets are rewritten in this format.
- **Tests:** the new code gives the same hit results as the old code on the hand-built level, sampled over position and time (a regression test).

### Falling ceiling blocks
- **Build:** a row of k tiles across the width (each 1 u deep), each with its own phase.
- **Cycle:** up, then a shadow grows for ≥ 0.7 s, then a drop in 0.2 s. The block stays down 0.8 s (it blocks movement), then rises over 1.0 s.
- **Hit:** landing on the player while they're inside its tile gives `crushed`.
- **Tests:** the passage is never fully blocked for more than 1.0 s; some tile lane is open for ≥ SAFE_WINDOW every cycle; a bot that picks a lane succeeds for ≥ 25% of start phases.

### Sliding wall
- **Build:** a wall 0.6 deep along u and 0.6·w long slides back and forth across the width, with speed ≤ 3 u/s (slower than the player).
- **Hit:** touching the leading face while it moves toward the player, or being pinned in a gap under 0.6 u, gives `crushed`.
- **Tests:** a gap ≥ 1.2 u stays open for ≥ SAFE_WINDOW every cycle; the wall never leaves the room or crosses a checkpoint.

### Rolling boulder (halls only)
- **Build:** the boulder's diameter is the hall width minus 0.2, so it can't be jumped or sidestepped. It rolls from the far end toward the entry and drains into a slot 1 u before the entry, then a new one comes every P seconds.
- **Alcoves:** side niches 1.0 deep by 1.7 wide are added to the room bounds and cut into the walls, spaced d apart along the hall, on **alternate sides**, so the run from one alcove to the next crosses the hall diagonally (length `leg = hypot(d, w + 1)`). The period fits that run with the boulder's whole hit band: `P = leg/SPEED + (d + 2·(radius + BODY_R))/vb + 0.45`. This always satisfies `d/SPEED + 0.4 ≤ (vb·P − d)/vb`, so the player can always run from one alcove to the next between boulders. Speed `vb = min(5, 3 + 0.1N)`.
- **Boss arenas** keep the old layout (one side, `P = d·(1/SPEED + 1/vb) + 0.45`) until J tunes boss difficulty (question 25).
- **Changed 2026-12-17 (J's OK, question 7):** all alcoves were on one side and the period was `d·(1/SPEED + 1/vb) + 0.45`. The run between same-side alcoves left the hall (it ran behind the wall), and the period treated the boulder as a point although its hit band is about 2·radius wide.
- **Changed 2026-12-19 (J's OK):** the hero's body now keeps its clearance (`BODY_R`) from an alcove's side walls like from every other wall; the earlier exemption is gone. The niche was widened from 1.4 to 1.7 so the straight alcove-to-alcove run clears both mouth corners in nearly all generated halls (about 5% of random-seed halls graze a corner by up to ~3 cm and slide past it; J accepted this over 1.82). The period formula is unchanged.
- **Tests:** alcoves don't overlap other rooms; the alcove-to-alcove run works from every alcove; the entry and checkpoint are never hit.

## 3. Tests that run without J

Run all of these with `node --test tests/` plus `node scripts/browser_check.mjs`. When every one is green, the work is done.

| # | Test | Passes when |
|---|---|---|
| T1 | Determinism | Same N and seed give an identical level (deep equal) |
| T2 | Containment | Every obstacle stays inside its zone and room (R3, R4) |
| T3 | Crossing bot | For each obstacle × N = 2..40 × 4 room orientations, a bot crossing at SPEED (walk, jump at chosen points, wait in the safe spot) gets through. Pass bars are per obstacle above, and a wait-then-go strategy always works within 2 periods |
| T4 | Bites | Careless crossings die at least 10% of the time (R8) |
| T5 | Fair timing | Safe windows and telegraphs measured by sampling `hit`/`warn` every 0.01 s meet R7 |
| T6 | Monotonic difficulty | Every `params(N)` field never gets easier from N = 2 to 60 |
| T7 | Level integration | 40 levels × 25 seeds: route OK, every room opens, no two obstacles overlap, entries, checkpoints and the ruby are clear, unlock schedule (R5) holds |
| T8 | Jets regression | Ported hand-built jets match the old hit results |
| T9 | Browser smoke | `?test=<obstacle>` for every obstacle, plus levels 2, 5, 10 and 20 with fixed seeds: no console errors, 60+ frames drawn, one screenshot per obstacle on a contact sheet for J |
| T10 | Full-level bot (stretch) | Chains the zone bots through a whole level within a time limit |

### Loop rules for the builder
- The tests are the referee. The builder never edits `tests/` or this spec; a checksum test (T0) fails if they change. Changing a test needs J's OK in its own PR (repo rule).
- Build order: framework (registry, seeded RNG, `?test=`), then the jets port with T8, then lava and spikes, log, bridge, timed stones, arrows, jets in generated levels, falling blocks, sliding wall, and the boulder last.
- Each loop: pick the first obstacle not yet green, build it, run all the tests, and fix the real cause. Stop when everything is green, or after 3 failed tries on one obstacle; then write down what failed and move on.
- Output: one PR, held for J's visual check, with the contact sheet attached to the test artifact.

## 4. The contract the tests use

Everything below is checked by `tests/`. Names are exact.

### 4.1 The generator block
`src/index.html` holds one block between the lines `// ==== LEVEL GEN BEGIN ====` and `// ==== LEVEL GEN END ====`. The tests run it in Node with `new Function(block + 'return TOMB;')`, so the block:
- uses no `document`, `window`, `location`, `localStorage`, `THREE`, `performance` or `Math.random` (all randomness comes from `makeRng`);
- ends with `const TOMB = {PHYS, FAIR, RULES, OBSTACLES, HANDMADE, makeRng, generateLevel, buildTestLevel, routeOK, createSim, simStep};`.

The rest of the page reads the URL and calls into the block. `function frame` calls `simStep(` for the player's movement, so the game and the tests share one physics.

### 4.2 Constants (exact values)
`PHYS = {SPEED: 6.5, G: 28, JUMP: 9, BODY_H: 1.8, BODY_R: 0.3}`
`FAIR = {SAFE_WINDOW: 0.6, TELEGRAPH: 0.5, SAFE_JUMP: 2.7, ZONE: 6, EDGE: 0.5}`

### 4.3 Seeds
`makeRng(seed)` returns a function giving floats in [0, 1) (mulberry32). `generateLevel(N, seed)` and `buildTestLevel(kind, N, seed, opts)` are pure: same arguments, deep-equal level. URL: `?level=N&seed=S`; without `seed` the page picks one and shows it in the room label at the start.

### 4.4 Level object
As today (`checkpoints, bounds, slabs, walls, pillars, torches, attacker, ruby`), plus:
- `N`, `seed`;
- `rooms: [{type, O:{x,z}, dir:{x,z}, perp:{x,z}, w, l, base}]`, start plaza first and end plaza last. A point `(u, v)` in room R is `O + dir·u + perp·v`;
- `hazards: [h]`, every obstacle instance. `blades` and `jets` arrays go away; blades and jets are hazards.

Every hazard `h` has `kind`, `group` (instances that belong together, such as a jet pair, a block row or arrow launchers, share one group string), `room` (index into `rooms`), `zs`, and its footprint in the room frame `u0 < u1`, `v0 < v1`, covering everything that can hurt (the full swing of a log, the full flight lane of an arrow, the whole flame). Optional fields:
- `period`, for anything that repeats;
- `stations: [{u, v}]`, points inside the obstacle where standing still is safe forever (between logs, on each timed stone, in each alcove), in crossing order;
- `mounts: [{x, z}]`, world points where a wall-mounted part touches its wall.

Kind-specific fields the tests read:
- `bridge`: `planks: [{u0, u1, v0, v1}]`, `delay`;
- `timed_stones`: `stones: [{u, v, period, on, phase}]`, where a stone is solid when `((t + phase) mod period) < on`;
- `boulder`: `alcoves: [{u, side, depth, width}]`, `speed`, `radius`, `uStart`, `uEnd`, `phase`. A boulder is at `u = uStart − speed·((t + phase − k·period))` for every whole k that puts it inside `[uEnd, uStart]`.

Slabs may carry `crumble: {delay, back}` (falls `delay` seconds after a grounded touch, returns `back` seconds later) or `timed: {period, on, phase}` (solid only in its on-window).

### 4.5 Registry
`OBSTACLES[name] = {name, minLevel, roomTypes, harder, params(N), build(room, zs, N, rng), hit(h, body, t), active?(h, t), warn?(h, t), blocks?(h, x, z, t)}`
- `harder` maps at least one key of `params(N)` to +1 (bigger is harder) or −1 (smaller is harder).
- `build` returns `{hazards: [...], slabs: [...], bounds: [...]}` (empty arrays allowed). `hazards` carry their footprint fields. `bounds` is for added space such as alcoves.
- `hit(h, body, t)` takes `body = {x, y, z}` (feet; the body runs from y to y + BODY_H with radius BODY_R) and returns a reason string or null.
- `active(h, t)` and `warn(h, t)` are required for `spikes, jets, arrows, blocks`. `active` means dangerous right now (for arrows: an arrow is in flight).
- `blocks(h, x, z, t)` is required for `blocks` and `sliding_wall`: true where the player can't move.

### 4.6 Test levels
`buildTestLevel(kind, N, seed, {orient = 0, roomType} = {})` returns a full level: start plaza, then one test room going straight on, then the end plaza with the ruby. The whole layout is turned `orient × 90°` (orient 0 goes along +x). The test room is `rooms[1]`. It is a hall (w 4) if `roomType` is `'hall'` or the kind only allows halls, otherwise a room (w 8). Its length is `max(8, what the kind needs)`, it holds one instance (or one group) of `kind` in the zone at `zs = 1` (the boulder uses the whole hall, with `zs = 0`), and it passes `routeOK`. The page shows it at `?test=<kind>&level=N&seed=S&orient=K`, with the player at the test room's entry, facing along `dir`.

### 4.7 Simulation
- `createSim(lv, {respawn = false} = {})` returns plain data (it can be `structuredClone`d), at least `{t, p: {x, y, z, vy, grounded}, dead, won}`, starting at the first checkpoint. Tests may write `p` to move the player.
- `simStep(lv, sim, {mx, mz, jump}, dt)` advances by dt (at most 0.05), with `(mx, mz)` a world direction clamped to length 1. It does exactly what the game's frame does for the player: axis-separated moves with `canMove` (bounds, pillars, `blocks`), gravity, landing, crumbling and timed slabs, falling (`fell`), every hazard's `hit`, and the win. The attacker is not part of the sim.
- On a hit or a fall, `sim.dead` is the reason. If `respawn` is false the sim stops changing; if true it respawns at the last checkpoint the way the game does.
- `won` is true within 1.8 of the ruby.

### 4.8 Page hooks for the browser check
- `document.documentElement.dataset.frames` counts drawn frames.
- `dataset.hazards` is `level.hazards.length`; `dataset.kinds` lists the comma-joined kinds in the level.
- `&shot=1` hides the intro, banner, level select and help overlays.
- Errors go to `console.error`; nothing logs an uncaught error.

## 5. How the bots judge (tests/helpers/bots.mjs)

Each obstacle is crossed in its test level, at full SPEED with the real `simStep`.
- **Path:** a stage point at `u = zs + 0.25` on lane v, then the `stations` in order, then an exit point just past the last hazard's `u1` on lane v. Lanes are every 0.5 across the width.
- **Moves:** between two points the bot either walks, jumps at the start, or walks to a jump point (0.35 or 0.9 before a hazard's `u0`) and jumps, steering toward the target in the air.
- **Waiting:** it can wait at the stage point or any station. It takes the earliest move that works (a safe wait makes arriving earlier at least as good as arriving later).
- **Fair:** from 8 start times across one period, the bot finishes within `start + 2 × period + 3 s` (static kinds use a 3 s period).
- **Bites:** a careless bot dies on at least 10% of 20 start times. Careless means walking straight down lane 0 without waiting. For `bridge` it means stopping on the first plank; for `timed_stones`, hopping on without waiting.
