# NEXT UP (written 2026-12-17 11:35 ET, after J's answers). Read this first, then 00_how_to_work.md.

J's decisions (2026-12-17): models are CC0 and public is fine; zone tests are right, so tune the obstacles and never change the tests; the deleted tests/level_generator.test.mjs stays deleted (T7 covers it); OK to fix the browser check; rare gems = risky spots.

Branches (all draft PRs, stacked; never merge, never force-push; carry fixes up with `git merge`, not rebase):
obstacles_v1 (#11, base main) <- depth_26_lighting (#12) <- depth_01_gems (#13) <- depth_08_stars (#14)

Do these in order, one at a time. Check the box when done, commit this file with it.

- [ ] **A. Tune the three obstacles on obstacles_v1 (PR #11).** The zone test failures, verbatim:
  - log N=4 orient=0 room seed=41: "no fair crossing from start offsets 0 .. 2.63s (period 3)". The log is sometimes impossible: give a real safe window (slower roll, longer gap, wider gap) inside docs/obstacle_rules.md.
  - boulder N=9 orient=0 hall seed=91: "no fair crossing ... (period 2.24)". Make dodging possible (alcove spacing or width, boulder speed, period).
  - sliding_wall N=8 orient=0 room seed=81: "never bites (0/20 careless deaths)". Its hit must kill a careless player.
  Read tests/obstacles_zone.test.mjs and tests/helpers/bots.mjs first to see what the bots do. Change only src/index.html (the obstacle's build/hit/params). Level 1 must play the same. Up to 3 attempts per obstacle; if still red, log the exact error in docs/depth_plan.md and docs/questions_for_j.md and go on. Rebuild live, run all tests, tick docs/obstacles_progress.md, commit, push. Then merge up: obstacles_v1 -> depth_26_lighting -> depth_01_gems -> depth_08_stars (run tests and push at each).
- [ ] **B. Browser check (own PR, risk high).** New branch browser_check_fix off obstacles_v1. scripts/browser_check.mjs gets zero frames when Node spawnSync starts Chrome, though the same command from a shell works. J approved changing the script, and its sha256 in tests/referee.lock.json if it is listed there, in this PR only. PR body: "Checks touched: scripts/browser_check.mjs (and its lock hash), approved by J 2026-12-17." Done when `node scripts/browser_check.mjs` prints "browser check OK". Independent review by a fresh agent, then fix real findings.
- [ ] **C. Rare = risky (depth_01_gems, PR #13).** In placeGems, stop downgrading rare tiers to topaz; give rare tiers first pick of risk-2 spots (or search more candidates) so the mix follows the configured rarity. New depth test: tier shares over levels 2,6,12,20,33,40 x seeds 1-10 within a stated tolerance of rarity, and every diamond and ruby_shard has risk 2. Merge up into depth_08_stars.
- [ ] **D. Continue the plan** from item 27 (sound cues), then 24, 25, 9, per docs/depth_steps/02_phase1_core_loop.md, each stacked on the last branch. High-risk items get an independent review.

Every item: run `node --test tests/*.test.mjs depth_tests/*.test.mjs`, rebuild live after src changes, append a Log line to docs/depth_plan.md, open or update the draft PR with the ship-pr skill (say "Using skill: ship-pr").
