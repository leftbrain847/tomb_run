# Questions for J

These decisions need J. The builder logs them here and keeps working on other items. J answers inline.

1. **Obstacles: log, sliding_wall, boulder fail their zone tests** (PR #11, CI red). Options: log gets a shorter sweep with a gap; sliding wall gets a wider crush band or two walls closing; boulder alcoves move inside the floor bounds. Or ship without these three. Default: none of these until J picks one.
2. **tests/level_generator.test.mjs was deleted in the referee commit** (main still has it). Restoring it needs it added to `tests/referee.lock.json` in J's own PR, and its anchors updated to the new page layout. Or confirm the deletion. Default: leave it deleted.
3. **Character models in live/ (src/amos, src/walter, src/motions):** confirm the license and that you may publish them. Default: no change.
4. **browser_check hangs** when Chrome is launched from Node (zero frames; the same command from a shell works). Fixing it needs an edit to the locked `scripts/browser_check.mjs`. Default: shell screenshots as evidence, and the check stays unticked.

## 5. Gem rarity skew (item 1, from the PR #13 review)
Over 1631 generated gems (levels 2, 6, 12, 20, 33, 40 x seeds 1-10), topaz is 55% against a configured 45%, and 72% sit at risk 2. Cause: rare gems that find no riskier spot in 20 tries are downgraded to topaz. Options: (a) keep as is, (b) give the rare tiers a bigger share of riskier spots, (c) allow more tries. Which do you want?
