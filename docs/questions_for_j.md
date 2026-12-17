
## Answers from J, 2026-12-17 11:30 ET (answered, mapped to the entries above)

ANSWERED 2026-12-17 (entry 3, models): Yes. src/amos, src/walter and src/motions were built from CC0 materials and all can go public.

ANSWERED 2026-12-17 (entry 1, obstacles): The zone tests are right. The obstacles must be fixed by tuning, not by changing tests. Work on log, boulder and sliding_wall is in progress on obstacles_v1 (depth_steps/01, Step 1 of the 2026-12-17 run).

ANSWERED 2026-12-17 (entry 2, level_generator.test.mjs): Pending a check, answered after the check below. Do not restore the file.
- Check (2026-12-17, by the builder): tests/obstacles_levels.test.mjs, test T7, already covers the old test's rules for N 2 to 40 x seeds 1 to 25 (more than the old N 2 to 30 x 10 random seeds). It asserts routeOK (a walkable route to the ruby, and routeOK only returns true when a slab holds the ruby, so the ruby is on the floor), every room has an opening using the same opensInto rule as the old test, and the ruby is outside every hazard. Differences: T7 checks every room (the old test skipped room 0, which is the start plaza), and it measures room footprints rather than lv.bounds. Nothing from the old file is missing, so the file stays deleted.
- Answer to J's question: T7 already covers "every generated level opens every room and reaches the ruby". No restore needed.

ANSWERED 2026-12-17 (entry 4, browser_check): OK to fix. Own PR on branch browser_check_fix, high risk, with an independent review. The lock hash for scripts/browser_check.mjs is updated in the same PR, and the PR body says so.

ANSWERED 2026-12-17 (entry 5, gem rarity): Rare = risky. Rare gem tiers must always sit in risky spots. Fix: rare tiers get first pick of risk-2 spots (or a wider candidate search), not a downgrade to topaz.

J, 2026-12-17 11:32 ET: entry 2 confirmed: leave tests/level_generator.test.mjs deleted. Entry 1 confirmed: tuning, not test revision.
