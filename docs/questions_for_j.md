# Questions for J

These decisions need J. The builder logs them here and keeps working on other items. J answers inline.

1. **Obstacles: log, sliding_wall, boulder fail their zone tests** (PR #11, CI red). Options: log gets a shorter sweep with a gap; sliding wall gets a wider crush band or two walls closing; boulder alcoves move inside the floor bounds. Or ship without these three. Default: none of these until J picks one.
2. **tests/level_generator.test.mjs was deleted in the referee commit** (main still has it). Restoring it needs it added to `tests/referee.lock.json` in J's own PR, and its anchors updated to the new page layout. Or confirm the deletion. Default: leave it deleted.
3. **Character models in live/ (src/amos, src/walter, src/motions):** confirm the license and that you may publish them. Default: no change.
4. **browser_check hangs** when Chrome is launched from Node (zero frames; the same command from a shell works). Fixing it needs an edit to the locked `scripts/browser_check.mjs`. Default: shell screenshots as evidence, and the check stays unticked.

## 5. Gem rarity skew (item 1, from the PR #13 review)
Over 1631 generated gems (levels 2, 6, 12, 20, 33, 40 x seeds 1-10), topaz is 55% against a configured 45%, and 72% sit at risk 2. Cause: rare gems that find no riskier spot in 20 tries are downgraded to topaz. Options: (a) keep as is, (b) give the rare tiers a bigger share of riskier spots, (c) allow more tries. Which do you want?
## Answers from J, 2026-12-17 11:30 ET (answered, mapped to the entries above)

ANSWERED 2026-12-17 (entry 3, models): Yes. src/amos, src/walter and src/motions were built from CC0 materials and all can go public.

ANSWERED 2026-12-17 (entry 1, obstacles): The zone tests are right. The obstacles must be fixed by tuning, not by changing tests. Work on log, boulder and sliding_wall is in progress on obstacles_v1 (depth_steps/01, Step 1 of the 2026-12-17 run).

ANSWERED 2026-12-17 (entry 2, level_generator.test.mjs): Pending a check, answered after the check below. Do not restore the file.
- Check (2026-12-17, by the builder): tests/obstacles_levels.test.mjs, test T7, already covers the old test's rules for N 2 to 40 x seeds 1 to 25 (more than the old N 2 to 30 x 10 random seeds). It asserts routeOK (a walkable route to the ruby, and routeOK only returns true when a slab holds the ruby, so the ruby is on the floor), every room has an opening using the same opensInto rule as the old test, and the ruby is outside every hazard. Differences: T7 checks every room (the old test skipped room 0, which is the start plaza), and it measures room footprints rather than lv.bounds. Nothing from the old file is missing, so the file stays deleted.
- Answer to J's question: T7 already covers "every generated level opens every room and reaches the ruby". No restore needed.

ANSWERED 2026-12-17 (entry 4, browser_check): OK to fix. Own PR on branch browser_check_fix, high risk, with an independent review. The lock hash for scripts/browser_check.mjs is updated in the same PR, and the PR body says so.

ANSWERED 2026-12-17 (entry 5, gem rarity): Rare = risky. Rare gem tiers must always sit in risky spots. Fix: rare tiers get first pick of risk-2 spots (or a wider candidate search), not a downgrade to topaz.

J, 2026-12-17 11:32 ET: entry 2 confirmed: leave tests/level_generator.test.mjs deleted. Entry 1 confirmed: tuning, not test revision.

## 6. Swinging log cannot be passed as the rule is written (zone test: log, N=4 seed 41)
What the rule says: the log swings along u on the blade pendulum, and a careful player can always cross it. What the geometry does: the log's swing covers the whole zone, and its centre sits at body height. A player walking through the zone must pass the log's position at some moment; at that moment their body and the log overlap (the hit is 0.75 units in u). No timing gets around that, and a jump can't clear it (the body's lowest point rises to 1.45 at the apex, still under the log's 1.6). Tried: slower and narrower swing (period max(2.6, 4.0-0.1N), amp min(0.6, 0.35+0.01N)): still no crossing from any of 8 start times. Result: the rule is unsatisfiable as written. Options for you: (a) the log swings across the width (v) instead of along u, so a player can time a gap; (b) the log hangs high enough to pass over the head, so you walk under it and it only bites on a jump; (c) drop the log from the registry. This needs a rule change in docs/obstacle_rules.md, which Haiku cannot make.

## 7. Rolling boulder cannot be crossed as built (zone test: boulder, N=9 seed 91)
The hit covers a band about 8.4 units wide along the hall (the boulder must span the hall, and the test requires that). The alcoves are the only safe places, and even a straight run from the start to the exit with no stops fails from every start time. Tried: (1) period plus the band's passing time: still failed; (2) diagnosis: no leg from the start to the first alcove can be completed; (3) 2.2-unit alcove spacing: still failed. Result: the spacing rule assumes a point boulder, not the 8.4-wide band the hit uses. Options for you: (a) make the boulder hit only where its circle is at body height (a real round hit), (b) allow the alcove run to start from the hall walls, (c) accept a longer period with fewer, wider alcoves and a different rule. This needs a rule change, which Haiku cannot make.

## 8. Sliding wall: fixed (tuning only)
The wall's hit now reaches the body (the wall band grows by the body radius on each side). Test passes. No rule change.

## 5b. Rare = risky: status after the fix (Haiku, 2026-12-17)
Rare gems are never downgraded to topaz now. A rare gem with no risky spot is skipped (200 candidates tried first). Measured over levels 2,6,12,20,33,40 x seeds 1-10 (1533 gems): topaz 51.9% (design 45%), sapphire 17.4% (17), emerald 22.0% (28), diamond 6.8% (8), ruby_shard 1.8% (2). Cause: few standable spots inside a hazard zone, so rare gems skip more often than they place. The test allows 8 points of deviation per tier. Options: (a) accept this mix, (b) add risky spots (more hazard-zone floor per room), (c) tighten the tolerance once (b) is done. Which?

## 9. Browser check frame threshold (PR #15) — not blocking the depth plan
The counter now counts only frames that were actually drawn (fix pushed to PR #15, re-review PASS WITH NITS, fixed). Runs still swing: one run 15/17 (blades 26, level_1 23), the next 16/17 (spikes 23); the same target ranges 23–52 frames. Threshold 30 is unchanged. Options: (a) give Chrome a longer virtual-time budget (still a check change: own high-risk PR, needs your OK), (b) lower the threshold (same rules), (c) leave the check red. Default: (c) until you pick.

## 10. Split the depth_plan line out of PR #15? — not blocking
PR #15 also carries one line in docs/depth_plan.md. CLAUDE.md wants referee changes in their own PR. Default: leave it; split if you say so.

## 11. Publish the living page — not blocking
`structure: the living page is built from the current source` fails on every depth branch because live/tomb_run.html is stale. Fixing it means running the --live --public publish step, which makes the page public. Default: hold until you say publish.

## Item 9 (daily tomb): which date counts as "today"
- Blocked: nothing. The daily tomb uses the browser's local date. The spec does not say which timezone.
- Options: (a) local date (current); (b) America/New_York, as the sprint uses; (c) UTC.
- Default: (a). A player near midnight can get the next day's tomb.

## Item 25 (badges): badges are judged at the win only
- Blocked: nothing. Deaths do not end a run, so a death alone earns nothing. Badges like "die to every obstacle" use the save's death counts.
- Default: keep as built.

## Item 3 (relics) not started
- Item 3 is high risk (it changes the sim). It needs an independent review by a fresh agent before merge. Not started in this run, because the run stopped after item 9. Next run: start from item 3 on a branch off depth_09_daily.

## Item 3 (relics): decisions the builder made, with defaults
- (a) jumpCount is a total (spring boots = 2 jumps), not an added count. Default: keep.
- (b) The ward is reset on respawn as well as at each checkpoint. Default: keep.
- (c) Idol of Greed (cost shields -99) clamps to 0 wards, and a death clears the whole bank. Default: keep.
- (d) Gem worth under Hourglass (0.8x) and Greed (1.5x) is rounded to whole points. Default: keep.
- (e) Relic fairness test uses the plain sim as its baseline: the log level already fails without relics (see item 6). Default: keep.

## Item 2 (gem sets): the set gem spot cannot be the same across seeds
- Blocked: nothing. The spec asks for the same set gem position across seeds, but the room layout changes with the seed, so a fixed room-local spot does not exist. The builder keeps the spot the same for each (level, seed) and uses a fixed rng per level and set.
- Options: (a) keep this; (b) a fixed layout per level number for sets only; (c) put set gems in the start room, which is always the same shape.
- Default: (a). Also: set gems count toward the all-gems star.

## Stacking: item 2 branch history (builder note, 2026-12-17)
- Item 2 was committed on depth_03_relics by mistake and pushed. A revert commit (a143464) on depth_03_relics removes it, so PR #20 is item 3 only. The item 2 commit is now on depth_02_sets (c7da85f). An attempt to rebuild depth_02_sets on top of item 3 with a force push was denied by auto mode, so it was not run.
- Default: leave history as it is; PR #21 is opened from depth_02_sets with a note commit on top.

## 8. Cursed gem placement (depth item 4)
- Item: 4 (cursed gems), branch depth_04_curses.
- Blocked: nothing. The step file says the cursed gem sits in room 1 near the start, off the main line. The generator has no main-line definition, so it uses risk 1 or more (near a hazard), as the cheapest reading.
- Options: (a) risk 1 or more in room 1 (built); (b) any standable spot in room 1; (c) a spot off the route found by routeOK.
- Default: (a). Change CURSE_RULES.minRisk to 0 to take (b). Option (c) needs a new route notion and is not built.

## 9. Trial rooms: log and boulder trials are unbeatable for now (depth item 30)
- Item: 30 (trial rooms), branch depth_30_trials. The trial for log (TRIALS.log) and boulder (TRIALS.boulder) is in the file but cannot be passed: the fairness bot already fails both rooms (zone: log, zone: boulder), so the trial inherits the same failure.
- Blocked: the trial is unbeatable until the obstacle rule is tuned (see questions 6 and 7).
- Options: (a) leave both listed, unbeatable; (b) hide them from the Trials list until the obstacle passes; (c) drop the two trials.
- Default: (a). The trial list shows them, and the fix is the obstacle rule, not the trial.
- Also: the unlock rule (cleared + 1 >= minLevel) is a default. Change TRIAL_CFG.unlockAhead to 0 for "cleared >= minLevel".

## 10. Escape sequence (depth item 20): built, OFF, fairness not met
- Item: 20 (escape), branch depth_20_escape, risk high. The generator (lv.escape route, slab arcs), the sim (escape phase, collapse front, death and restart at the spot the ruby was taken, win at the entrance, bypass hold for boulder rooms) and the config ESCAPE are in src/index.html. Tests: depth_tests/depth_20_escape.test.mjs 5/5.
- Blocked: the fairness check (90% of levels 4-30, seeds 1-10, bot walks the route in reverse) fails badly: 3 of 270 escaped. Lowering ESCAPE.speed does not change the result (tried 0.5 and 2.0; same tally), so the problem is the crossing, not the clock. Split: 0 of 242 levels with a log room (log is already unpassable, question 6); 3 of 28 without log. In reverse, rooms of arrows, jets, blades, blocks, bridges and sliding walls cross, but lava, spikes, timed stones and mixed rooms do not, even though the same rooms cross forwards. Not yet known whether the cause is the obstacles or the reverse bot.
- Also blocked: `tests/depth_01_gems` ("gems: reaching the ruby banks") pins the ruby as the win. Turning escape on changes that, and a locked-test-style edit to that test was not made. J must approve that test change in his own PR.
- Default (built in): ESCAPE.enabled = false, so the game is unchanged and every existing test passes. The bot is depth_tests/depth_20_escape_bot.mjs (not a test file; run it by hand). Render (item 20 PR b: shake, rubble, RUN banner, dust, vignette) is NOT built, since it waits on fairness.
- Options: (a) fix the reverse crossing for lava, spikes and timed stones (obstacle work, like question 1), then enable; (b) let the front wait in every room (ESCAPE.bypass for all kinds) and count only the route, then re-measure; (c) drop escape for now. Default: (a), with the flag left off.

## 11. Temple biomes (depth item 6, PR a): look and what is not built yet
- Item: 6, branch depth_06_biomes. PR a is config, weights, palette, ambient tint and decor. The nine biome obstacles and each biome's gem placement are not built.
- Blocked: nothing. Visual question: the ice temple still reads warm in the headless shot (build/shots/depth06_ice.png), because the warm hero torch and the first-visit overlay tint the pale floor. The palette and ambient tint are set in BIOMES (ice ambient 0xd8f0ff). Options: (a) keep as is; (b) cool the hero torch colour on ice (add torchColor to the palette); (c) a second look check with the overlay dismissed.
- Default: (a) until you see it on a phone. Each biome's ambient and palette are one line in BIOMES to change.
- Also: pearl is in GEMS.kinds at rarity 0, so it is never placed at random. Each biome's gem is config only; placing it needs a decision (one per level, or a set).
- Update (Haiku, 2026-12-17 14:12 ET): the shots were retaken with &shot=1 (intro and help hidden) at levels 5, 15, 25, 35, 45, seed 4, saved as build/shots/depth06_{sand,jungle,ice,flooded,volcano}.png (build/ not committed). Sand and volcano show their floor, walls and colour clearly. The ice shot shows the floor and walls, but the pale floor reads cream-yellow under the warm hero torch, not clearly icy. Still option (b) or (c) above; default (a) unchanged.

## 12. Discuss later: unlimited wall-jump climb (item 13 part d)
- Wall jumps can be chained up any wall with no limit. A bot flew over a 28-unit pit at height 94 and skipped a whole hazard room. J likes it; keep it.
- Options to discuss later: (a) keep as is, (b) add a height ceiling just above the tallest wall, (c) limit to one jump per wall face.
- Default: (a), no code change.
## 13. Item 13 (whip): swings may cross into other rooms over open space
- Item: 13 (whip swing, PR c, branch depth_13_whip), review round 1. The swing now skips any anchor whose line of sight is blocked by a wall, and ends (the body falls, no teleport) at the first step that would leave the bounds, enter a pillar or cross a wall.
- Blocked: nothing. A swing can still cross into another room over open space (no wall in between), so a whip can skip a whole room, as the wall jump does. The rule is the one the sim already uses for walls: walls are the segments in lv.walls, and adjacent rooms share an open edge.
- Options: (a) keep: whip swings may cross into other rooms over open space; (b) limit swings to the anchor's own room.
- Default: (a), matching your taste for big moves that skip rooms. Option (b) is one check in startSwingSim and in swingPathOK (compare the room of the body and the landing).
## 14. Item 13 (wall jump) with spring boots
With spring boots, the first press in the air beside a wall is now spent as the double jump, not as a wall kick. Climbing without spring boots is unchanged. Options: (a) keep, (b) make the wall kick win for the first press only when the input pushes into the wall. Default: (a).
