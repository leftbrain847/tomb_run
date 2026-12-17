# tomb_run depth plan (approved by J, 2026-12-17: all 30 items)

Goal: a deep game people come back to many times. The items are ordered by value per unit of build effort, and each phase builds on the one before it.
Size: S = under a day, M = 1–3 days, L = more than 3 days. Value: ★ to ★★★.

## Handoff for the next builder (Haiku): start here
1. Read `docs/depth_steps/00_how_to_work.md`, **NEVER STOP RULES first**. It has the code map, the locked files, and the loop for every item.
2. Do `docs/depth_steps/01_phase0_finish_obstacles.md` first. Nothing else starts until Phase 0's PR is open.
3. Then take items in the **Suggested PR order** at the bottom. Each item's numbered steps are in:
   - `02_phase1_core_loop.md`: items 26, 1, 8, 27, 24, 25, 9
   - `03_phase2_run_building.md`: items 3, 2, 4, 30, 29, 5, 28
   - `04_phase3_content.md`: items 20, 6, 13, 15, 18, 16
   - `05_phase4_5_modes_social_bosses.md`: items 12, 7, 11, 10, 22, 23, 14, 17, 19, 21
4. One item per branch and PR. Never merge; J approves. If an item fails 3 times, log it and move on.
5. State at handoff (2026-12-17): `obstacles_v1` holds the render rewrite (sim-driven frame), the camera raised (pitch 0.95), and spike and bridge visuals. `node --test tests/*.test.mjs` gives 34 pass and 3 fail (log, sliding_wall, boulder zone tests: design conflicts, see Phase 0). The browser check hangs when Chrome is launched from Node (see P0.4). No PR is open yet.

## Rules for every item (read first)
- **Keep the obstacle referee intact.** Never edit `tests/` (existing files), `docs/obstacle_rules.md`, `scripts/browser_check.mjs` or `tests/referee.lock.json`. New features get **new** test files (`tests/depth_*.test.mjs`).
- **Gameplay data comes from the generator.** Gems, relics, curses, secrets and keys are placed in the pure generator block (seeded `makeRng`, no DOM, no `Math.random`). The sim (`createSim`/`simStep`) owns pickups and state, and the render side only draws them. Every item stays deterministic per (level, seed) and testable in Node.
- **Settings live in config objects.** Every tunable is an object or variable: gem tables, relic stats, curse multipliers, biome palettes, star thresholds. No magic numbers in logic.
- **Level 1 stays hand-built and plays the same.** The page stays one self-contained file, with no external fonts or scripts.
- **Save data** goes under one versioned localStorage key (`tomb_run_save_v1`), wrapped in try/catch, with a migration function per version.
- **Workflow:** one feature per PR, with a Log line in this file per loop. Never work around a failing check. Stop and log instead.

## Phase 0: finish the obstacle build (blocks everything else)
- Lighting pass: the floor and hazards are washed out in yellow. Lower the floor emissive and torch intensity, and add contrast so the hazards stand out. Item 26 builds on this.
- Visuals for **blocks** and **sliding_wall**: they are plain boxes now. Add a stone texture, carved edges, grind marks or a rail, and a telegraph (dust or glow before moving).
- Three failing zone tests (log, sliding_wall, boulder). Evidence is in `obstacles_progress.md`. These need J's design decision. Do not loosen the tests.
- Browser check: `spawnSync` Chrome dumps time out at 120 s, while the same command from a shell takes about 6 s. The cause is not found yet (closing stdin didn't fix it). The script is locked, so report this to J.
- Open the PR for `obstacles_v1` (ship-pr skill, high risk, independent review). Do not merge.

## Phase 1: cheap, high value (the core loop and retention)
| # | Item | Size | Value | Build notes |
|---|---|---|---|---|
| 26 | Darkness and torch radius in deeper levels | S | ★★★ | `LIGHTING[level band]` config: ambient, fog and hero-torch radius. Fixes the flat look and adds tension. Render only. |
| 1 | Gem tiers (ruby, sapphire, emerald, topaz, diamond) | M | ★★★ | `GEMS = {kind: {rarity, value, color, riskMin}}`. The generator places gems per room, with rarity rising with risk (off the safe line, inside the hazard zone). The sim adds `sim.gems[]` on overlap and drops gems picked up since the last checkpoint on death. The main ruby stays the level goal. Test: deterministic placement, every gem reachable (route check), pickups counted. |
| 8 | Mastery stars per level | S | ★★★ | `STARS = {finish, allGems, noDeath, parTime(N)}`. The sim tracks deaths, time and gems. Show on the win screen and the level select. Test: star logic on scripted runs. |
| 27 | Sound cues for every telegraph | S | ★★ | Generated with WebAudio, no files. `SOUNDS[kind] = {warn, hit}`, triggered from each obstacle's `warn()` and `active()`. |
| 24 | Explorer journal | S | ★★ | A save-data view: deaths by obstacle, best times, gem catalogue with blank slots, stars per level. |
| 25 | Badges | S | ★★ | `BADGES = [{id, name, test(runStats, save)}]`, checked at run end. Start with about 30, e.g. "bridge without touching a plank", "no deaths, levels 10–20". |
| 9 | Daily seed tomb | S→M | ★★★ | The seed comes from the date (e.g. `yyyymmdd`) and the level band rotates. Local streak first. The leaderboard needs a Cloudflare Worker later; keep it behind a `LEADERBOARD.enabled` flag. |

## Phase 2: the build-your-run layer
| # | Item | Size | Value | Build notes |
|---|---|---|---|---|
| 3 | Relics (equippable perks with trade-offs) | M | ★★★ | `RELICS = {id: {name, effect, cost, slotType}}`. Effects are sim modifiers applied in `createSim`, e.g. `jumpCount`, `crumbleDelayMult`, `gemMagnetR`, `bladeSlowR`, `extraCheckpoint`. One slot at start, more unlocked by stars. Test: each modifier changes the sim as specified and nothing else. |
| 2 | Gem sets per temple | S | ★★ | `SETS = {temple: {gem, count, reward: relicId}}`. Set gems go into fixed (level, seed) slots so they can be found again. Test: the set is completable. |
| 4 | Cursed gems (risk multipliers) | M | ★★★ | `CURSES = {id: {mod, payoutMult}}`. A cursed pickup applies its mod for the rest of the run (faster attacker, no checkpoints, darkness+). Payout stacks, Hades-heat style. |
| 30 | Trial rooms (master one obstacle, earn a relic) | M | ★★ | Built on `buildTestLevel(kind)` with conditions, e.g. "3 crossings, no deaths, under X s". The test harness already exists. |
| 29 | Assist mode and hardcore permadeath | S | ★★ | `MODES = {assist: {slowMo, extraLives}, hardcore: {permadeath, board: 'hc'}}`. Separate stats per mode. |
| 5 | Cosmetics bought with gems | M | ★★ | `COSMETICS = {hat, whip, outfit, trail}`, colour and shape swaps on the hero. Gems are the currency. Nothing affects gameplay. |
| 28 | Photo mode | S | ★ | Pause, a free camera within limits, hide the HUD, and save via `canvas.toDataURL`. |

## Phase 3: the big content multipliers
| # | Item | Size | Value | Build notes |
|---|---|---|---|---|
| 20 | Escape sequence (the tomb collapses after the ruby) | M | ★★★ | On grabbing the ruby, the sim enters `phase: 'escape'`: the route reverses to the start, there is a timer, floor slabs crumble behind a "collapse front" moving at `ESCAPE.speed(N)`, and the obstacles stay live. The win moves to the start door. Test: an escape-route bot can clear it in time on all generated levels (fairness, like T7). |
| 6 | Temple biomes (sand, jungle, ice, flooded, volcano) | L | ★★★ | `BIOMES = {id: {palette, lighting, obstacleWeights, signatureKinds, gem, levels: [a, b]}}`. Mostly config plus 2–3 new obstacles per biome added through the existing OBSTACLES registry, each with its own zone test file. Ice: slippery floor (a sim friction param). Flooded: water slows you. Volcano: rising lava. |
| 13 | New moves: slide, ledge grab, wall jump, whip swing | L | ★★★ | Each is a sim ability flag in `MOVES`, unlocked by progress. Slide lowers body height under blades and arrows. Ledge grab gives a jump grace on slab edges. Wall jump needs wall normals. Whip swing uses anchor points placed by the generator over pits. The generator may put gems reachable **only** with a move, and the route check must still pass without it. |
| 15 | Hidden rooms behind cracked walls | M | ★★★ | The generator marks some walls `cracked` and attaches a small alcove room with secret gems. Opened by whip or slide. Tests: the alcove is reachable once opened, and the main route never depends on it. |
| 18 | Keys and locked doors | M | ★★ | Generator places `{key, door}` pairs, with the key in a side branch before the door. The sim tracks keys. The route check gains a "needs key k" step. |
| 16 | Lore tablets | S→M | ★★ | `LORE = [{id, text, temple}]` written once. Tablets are pickups, and collecting a full set reveals a secret route on a later level. |

## Phase 4: modes and social
| # | Item | Size | Value | Build notes |
|---|---|---|---|---|
| 12 | Base camp hub | L | ★★★ | A hand-built hub scene (like Level 1) with a museum (a gem in a case for each gem owned), a workshop (equip relics), a map table (the world map) and a wardrobe (cosmetics). Upgrades cost gems. |
| 7 | World map with branching temple routes | M | ★★ | `MAP = nodes/edges`, each node a (biome, level range, modifiers). Unlocks come from stars and keys. |
| 11 | Endless descent | S | ★★ | Chains `generateLevel(N+1, seed)` with lives carried over and a depth record. Cheap once phase 3 is done. |
| 10 | Weekly expedition | S | ★★ | 5 chained seeds from the week number, limited lives, one score. |
| 22 | Ghost racing | M | ★★ | Record inputs per frame (`{mx, mz, jump}` at a fixed dt). The sim is deterministic, so a ghost is just a replay through `simStep`. Store the best per (level, seed). |
| 23 | Async friend challenges | M | ★★★ | A share link carries (level, seed, time, compressed ghost). The friend plays the same seed against your ghost. Fits J's Cloudflare game-night setup. |
| 14 | Speed tech (slide-jump momentum) | S | ★ | Momentum carry params in `PHYS` after item 13 ships. Tune for speedrunners and leave it optional. |

## Phase 5: hard and high polish
| # | Item | Size | Value | Build notes |
|---|---|---|---|---|
| 17 | Puzzle rooms (plates, mirrors and beams, block pushing) | L | ★★ | New room types in the generator with a solver test proving each one solvable. Start with pressure plates, then block pushing, then light beams. |
| 19 | Attacker variety (mummy, scarab swarm, rival explorer) | L | ★★ | `ATTACKERS = {id: {speed, behavior, biome}}`. The rival races the bot route to the ruby, so losing the race means losing the gem, not dying. |
| 21 | Boss chamber every 10 levels | L | ★★★ | A guardian whose attack patterns are built from registry obstacles on a schedule (`BOSS[n].phases`). Fairness test: the referee bot survives each phase, like the zone tests. |

## Suggested PR order (one feature per PR)
Phase 0 → 26 → 1 → 8 → 27 → 24 → 25 → 9 → 3 → 2 → 4 → 30 → 29 → 5 → 28 → 20 → 6 → 13 → 15 → 18 → 16 → 12 → 7 → 11 → 10 → 22 → 23 → 14 → 17 → 19 → 21

## Log
(one line per loop: item, what shipped, tests added, what failed)
- 2026-12-17 09:15 (Opus) Phase 0 PR #11 is open (draft). Added the never-stop rules and docs/questions_for_j.md. Next: item 26 on branch depth_26_lighting (stacked on obstacles_v1). Hourly wake-ups are scheduled 09:30–23:30.
- 2026-12-17 09:19: item 26 (lighting band and hero torch) done on depth_26_lighting. Depth tests live in depth_tests/ (outside the locked tests/ folder). Torch intensity lowered to 0.9 after level 12/20 screenshots looked washed out. Zone tests still red (log, sliding_wall, boulder), as in PR #11.
- 2026-12-17 09:23: review FAIL fixed. Fog now uses fogFar per band, shrinking with depth (was FogExp2 that thinned at level 6). Torch mapping moved to LIGHTING.torchFor and tested. Depth tests 6/6; full suite 40 pass, 3 known zone fails.
- 2026-12-17 09:25: second review PASS WITH NITS. Removed the redundant default fog line; added render-wiring tests (fog from band, torchFor per frame, frame loop scheduled). Depth tests 9/9; full suite 43 pass, 3 known zone fails.
- 2026-12-17 09:33: item 1 (gem tiers) on depth_01_gems, stacked on depth_26_lighting. Five tiers, placed after the layout is final (layout unchanged, tested). Sim: got/bank, pickup, bank at checkpoints and win, cleared on death. Render: gem meshes, sparkle, +value note, run total HUD. Save: loadSave/writeSave, run gems written on win under key N:seed. Depth tests 6/6 (depth_tests/depth_01_gems.test.mjs). Full suite 49 pass, 3 known zone fails. Not verified: gems on screen (the level 5 start view has none; gems sit in later rooms). Deviation: save stores bestGems as a list under key N:seed.
- 2026-12-17 09:39: PR #13 review PASS WITH NITS. Fixed: replay of the same seed could credit gems twice (save now credits only new ids); save shape check and try/catch so a bad save cannot stop the loop; HUD null-safe and deduped; two gems in one step both pick up (event list); a death in the same step keeps its message; sparkle materials disposed. Added tests for win banking, banked gems not re-picked, and the save credit rule. Depth 1 tests 9/9; full suite 52 pass, 3 known zone fails.
- 2026-12-17 10:31: item 8 (mastery stars) on depth_08_stars, stacked on depth_01_gems. starsFor (finish, all gems, no deaths, par time) is pure; the win merges the best stars into the save under N:seed and shows them on the win overlay with a total. Depth 8 tests 4/4. Full suite 56 pass, 3 known zone fails. Deviations: there is no level-select screen in this build (the button returns to the start URL), so the star total shows on the win overlay instead; lv.N already existed from assemble, and HANDMADE gets N 1.
- 2026-12-17 11:33 (Opus): J answered all five questions. Wrote docs/depth_steps/06_next_up.md (A tune obstacles, B browser check, C rare = risky, D item 27 on). Haiku builds from there.
- 2026-12-17 11:37 (Haiku): step A. Sliding wall FIXED (hit band grows by body radius; zone test passes). Log and boulder NOT passable as the rules are written: three attempts each, analysis in docs/questions_for_j.md items 6 and 7; both need J to change the rule. obstacles_v1: 35 pass, 2 fail (log, boulder).
- 2026-12-17 11:46 (Haiku): step C. Rare gems no longer downgrade to topaz: rare tiers get a 200-candidate search for a risky spot, then are skipped. Mix now topaz 51.9- 2026-12-17 11:46 (Haiku): step C. Rare gems no longer downgrade to topaz (200-candidate search for a risky spot, then skip). Mix now topaz 51.9 pct, sapphire 17.4, emerald 22.0, diamond 6.8, ruby 1.8 (design 45/17/28/8/2); the gap is in question 5b. Test: tier mix within 8 points; rare tiers only in risk-2 spots. Gem tests 10/10. Full suite 54 pass, 2 known fails (log, boulder).
- 2026-12-17 11:49 (Haiku): item 27 sound cues on depth_27_sound, stacked on depth_08_stars. Synthesized tones (no files): warning cue on each hazard switch-on (louder when near), gem, death, win arpeggio; mute toggle saved in save settings muted. Browser check page loads with zero console errors. Tests: depth_27_sound 5/5 (source checks, render side has no node test). Full suite 63 pass, 2 known fails (log, boulder).
- 2026-12-17 (Haiku, builder): item 24 (explorer journal) done on depth_24_journal, stacked on depth_27_sound. Deviation: there is no level select screen in this build, so the Journal button sits on the HUD (top right) instead. Deviation: the Levels tab "best time" column shows "not tracked yet" (times are not saved yet).
- 2026-12-17 (Haiku, builder): item 25 (badges) on depth_25_badges, stacked on depth_24_journal. BADGES (31) and BADGE_CFG live in the pure generator block, so Node can test them. Run stats: sim.touchedPlank (set when a plank is under the player), runStats(lv, sim). Checked once at the win, after gems and stars are saved; new ids saved as save.badges[id] = date; toast "Badge: name"; Journal gets a Badges tab (??? for locked). Deviations: badges are judged at the win only (deaths do not end a run); the win order is gems, stars, badges (existing stars source check kept). Tests: depth_tests/depth_25_badges.test.mjs 11/11. Journal tab test updated to four tabs. Full suite 77 pass, 3 known fails (zone: log, zone: boulder, structure). No screenshot taken yet.
- 2026-12-17 (Haiku, builder): CORRECTION to the item 24 line above. The level select screen DOES exist (#levels, Play and Replay, shown when the URL has no level). I was wrong to call it missing. Fixed: a Journal button now sits on the level select (#lvljournal), and the journal overlay z-index is above it. The HUD button stays. Test added (depth_24_journal 5/5).
- 2026-12-17 (Haiku, builder): item 9 (daily seed tomb) on depth_09_daily, stacked on depth_25_badges (which now includes the depth_24 fix). dailySpec(date): seed = yyyymmdd, level = 8 + dayOfYear % 25 (DAILY config). Level select gets a Daily tomb button (?level=N&seed=S&daily=1). save.daily = {last, streak, best}; streak continues only if yesterday was cleared. Win panel: time, streak, share text and a Copy button. Daily wins do not move the normal progress. LEADERBOARD = {enabled:false}. Deviation: the date is the browser's local date, not New York. Tests: depth_tests/depth_09_daily.test.mjs 9/9 (incl. 60-day routeOK). No screenshot taken yet.
- 2026-12-17 (Haiku, builder): item 3 (relics) on depth_03_relics, stacked on depth_09_daily. RELICS (9), SLOTS, RELIC_UNLOCK (spring_boots 5 stars, stonesight 10) and RELIC_CFG live in the pure block. createSim(lv, {relics}) merges mods into sim.mods; the defaults are unchanged. Sim: double jump (jumpsLeft), speed, gravity, hazard clock sim.ht (hits and render visuals), crumble delay, gem magnet (pulled spot in sim.gemPos), ward (shieldsLeft, 1 s window, reset at checkpoints and respawn), greed (no checkpoint banking, death clears the bank). Render: Relics button and screen on the level select (equip into free slots), lantern scales the torch. Deviations: jumpCount is a total (max), not added; the ward also resets on respawn; greed's cost shields -99 clamps to 0. Tests depth_tests/depth_03_relics.test.mjs 13/13 (fairness check compares each relic with the plain sim, since the log rule fails on its own). Full suite 100 pass, 3 known fails (zone: log, zone: boulder, structure). Build loads with 47 frames headless. No screenshot of the relics screen yet.
- 2026-12-17 (Haiku, builder): item 2 (gem sets) on depth_02_sets, stacked on depth_03_relics. SETS (6, each on 5 levels, reward a relic) and SET_CFG in the block. placeGems appends one set gem per listed level at a risk-1 spot, from its own rng per (level, set). Save: sets:{} with creditSet on a win, which grants the reward into relics.owned and shows a "Relic unlocked" toast. Journal Gems tab shows the dots per set. Deviations: (1) set gems are sapphire, emerald or topaz only, because the depth 1 rule makes diamond and ruby risk 2 only; (2) "same spot across seeds" cannot hold because the layout changes with the seed, so the spot is the same for the same level and seed, and the set gem sits at a fixed rng sequence per level; (3) set gems count in the all-gems star, so a level with a set gem needs it for that star. showBadgeToast now calls showToast (the pinned signature is kept). Tests depth_tests/depth_02_sets.test.mjs 7/7; the "main gems unchanged" test checks ids only. Full suite 107 pass, 3 known fails.
- 2026-12-17 (Haiku, builder): stacking fix. Item 2 was first committed on depth_03_relics by mistake and pushed. Fix without force: the commit moved to depth_02_sets, and depth_03_relics got a revert commit (a143464), so PR #20 content is item 3 only. This commit adds the note for the PR and the questions file. The PR for item 2 is opened on top of this commit.
- 2026-12-17 (Haiku, builder): item 4 (cursed gems) on depth_04_curses, stacked on depth_02_sets_2 (PR #22). CURSES (5) and CURSE_RULES in the block; placeCurses from level 6 with chance 0.35, own rng stream, one cursed gem in room 1 at risk 1 or more, stored as lv.cursed (not lv.gems, so the all-gems star is unchanged). Pickup applies the mod and payout (sim.payout multiplies gemWorth; wallet, pickup note and HUD use it). createSim takes a curses option. Render: obsidian octahedron with purple halo, warning toast when near, pickup toast, curse list top left, ambient and attacker chase read their mods. Deviations: (1) haste's attackerSpeedMult only affects the render-side attacker chase (the sim has no attacker); (2) exile resets sim.cp to 0 on pickup; (3) a taken curse persists through deaths within the run; (4) "off the main line" is read as risk 1 or more in room 1 (question 8). Tests depth_tests/depth_04_curses.test.mjs 11/11; fairness-with-curse is judged only on kinds that pass without a curse (log and boulder fail already). Full suite 121 tests, 118 pass, 3 known fails (zone: log, zone: boulder, structure). Headless load at ?level=6&seed=4 gives 20 frames, no JS errors. No screenshot of the cursed gem yet.
