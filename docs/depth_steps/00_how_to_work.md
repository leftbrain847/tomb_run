> **Start here:** read docs/depth_steps/06_next_up.md first; it lists the current work in order.

# How to work on any depth item (read this before every item)

## NEVER STOP RULES (these come first and override everything below)
1. **Never end a turn with a question to J.** Any decision J must make goes into `docs/questions_for_j.md` (one entry per question: item, what is blocked, the options, your default). Then move on to the next item that is not blocked.
2. **The only reasons to stop:** every item in the Suggested PR order has been attempted (done, or logged as blocked), or a hard rule below says stop (for example a locked file would need editing). In that case write the reason in the Log and in the questions file.
3. **Stacked branches.** Nothing waits on a merge. Each item branches off the **previous item's branch** (item 26 is off `obstacles_v1`, item 1 off `depth_26_lighting`, and so on). Name the base in the PR body ("stacked on #N").
4. **Concurrency.** After opening a PR, start the next item at once. Handle review findings and CI results when they arrive, between steps of the next item.
5. **Per-item cap.** After 3 failed attempts, or about 90 minutes on one item, log it, add it to the questions file, commit what is safe on its branch, and move on.
6. **Resume, don't redo.** On every wake-up message: run `git branch --show-current`, `git status --short`, and read the last 5 Log lines in `docs/depth_plan.md`. Continue from there.
7. **Wake-ups.** Hourly messages arrive saying "Continue the depth plan". Treat each one as "keep going". If you are mid-step, finish the step, commit, and carry on.
8. **Your last message in a turn is a status line, never an offer.** It says what you just finished and what you are doing next, and the next step must already be started. These are banned as the end of a turn, because each one stopped the run on 2026-12-17 and J had to poke it: "Should I ...?", "Do you want me to ...?", "Want me to ...?", "I can start X whenever you want", "Nothing is running on my side", "I'm waiting on you for ...". If you catch yourself writing one, delete it, put the decision in `docs/questions_for_j.md`, and start the next unblocked item in the same turn.
9. **When J asks "still working?" or similar,** answer in one line and keep working in the same turn. It is a status check, not a stop signal.
10. **A decision only J can make blocks one item, never the run.** Write it down, then pick the next unblocked item. There is always one until every item in the Suggested PR order is done or logged as blocked.


These are the rules for every item in `docs/depth_steps/*.md`. Each item file tells you **what** to build. This file tells you **how** to build it safely. Follow it exactly.

## 0. Map of the code (src/index.html)
- **Generator block**, between `// ==== LEVEL GEN BEGIN ====` and `// ==== LEVEL GEN END ====` (around lines 3678–4480). It is pure JavaScript and runs in Node for tests. Inside it, in order:
  - `PHYS`, `FAIR`, `RULES`: physics, fairness and level-scaling constants.
  - `HANDMADE`: Level 1, hand-built. **Never change how Level 1 plays.**
  - `OBSTACLES[kind] = {name, minLevel, roomTypes, harder, params(N), build(R, zs, N, rng, solid), hit(h, body, t), active?, warn?}`: the obstacle registry.
  - `genLayout(N, rng, relax)`: picks rooms and which obstacles go where.
  - `assemble(N, rng, rooms, opts)`: turns the layout into level data `{slabs, walls, bounds, checkpoints, hazards, rooms, attacker, ruby, pillars, torches}`.
  - `routeOK(lv)`: checks that the level can be finished.
  - `generateLevel(N, seed)` and `buildTestLevel(kind, N, seed, opts)`.
  - Sim: `createSim(lv, {respawn})`, `dieSim`, `simStep(lv, sim, {mx, mz, jump}, dt)`. Sim state is `{t, p, cp, dead, event, won, respawn, deaths, gone[], touch[], goneT[]}`.
  - `const TOMB = {...}` exports the block to tests. **Anything new that a test needs must be added to TOMB.**
- **Render side** (after END): `level` selection, `PROGRESS_KEY`, `clearedLevel()`, meshes built from `level.*`, `hazardViews` (one view per hazard with `update()`), `updateWorld()`, `frame(now)` (calls `simStep`; **must keep calling `simStep(` before the single `requestAnimationFrame(frame)` at its end**, because a locked test checks this), `levelInfo(N)`, `onWin()`.

## 1. Locked files: never edit
`tests/obstacles_*.test.mjs`, `tests/smoke.test.mjs`, `tests/snapshot.test.mjs`, `tests/helpers/*`, `tests/referee.lock.json`, `docs/obstacle_rules.md`, `scripts/browser_check.mjs`, `snapshots/`.
You **may** add new test files named `tests/depth_<item>.test.mjs`. Import helpers from `./helpers/tomb.mjs` (`loadTomb`, `W`, `toLocal`, `KINDS`) and `./helpers/bots.mjs` (`DT`, `wait`, `moveTo`, `roomInfo`, `crossSmart`, `fairness`, `careless`). Do not change the helpers.

## 2. Hard rules
1. **Determinism.** New placement in the generator uses a **separate RNG stream** so existing obstacle layouts do not change: `const grng = makeRng((seed ^ 0x9e3779b9) >>> 0)` (gems), `0x85ebca6b` (secrets), `0xc2b2ae35` (keys), `0x27d4eb2f` (lore). Never call `Math.random` in the block.
2. **No browser globals in the block** (`document`, `window`, `localStorage`, `THREE`, `performance`). The test loader turns them into `undefined` and will crash.
3. **Settings are config objects.** Every tunable lives in a named object near the top of the block (e.g. `GEMS`, `RELICS`, `STARS`). Logic reads the object and never a bare number.
4. **One self-contained page.** No external fonts, scripts or images. Sounds are WebAudio-generated and art is three.js geometry or canvas textures.
5. **Save data.** Use one key, `tomb_run_save_v1`, through `loadSave()`/`writeSave()` on the render side (created in item 1). Always wrap in try/catch. Keep `PROGRESS_KEY` working, because older saves read it.
6. **Never work around a failing test or check.** If a test fails three times on one item: write a Log line (what failed, the evidence, what you tried), leave the item unticked and move on. Never loosen a number to make a test pass.

## 3. The loop for every item
1. `cd /home/claude/tomb_run_clone && git checkout main && git pull`, then `git checkout -b depth_<NN>_<name>` (lowercase with underscores).
2. Read the item file section fully. Read the code regions it names (grep for the function names).
3. **Config first:** add the config object(s) inside the generator block and export them in `TOMB`.
4. **Generator, then sim, then render**, in that order. After each step, syntax-check the page scripts:
   ```
   python3 -c "import re;s=open('src/index.html').read();[open(f'/tmp/blk{i}.js','w').write(b) for i,b in enumerate(re.findall(r'<script(?![^>]*src)[^>]*>(.*?)</script>',s,re.S))]"; for f in /tmp/blk*.js; do node --check $f || echo FAIL $f; done
   ```
5. Write the new test file `tests/depth_<NN>_<name>.test.mjs` with the tests listed in the item.
6. Run everything: `node --test tests/*.test.mjs` (`node --test tests/` alone does not work here). The existing 34 must still pass, and the new tests must pass.
7. Build and look: `node scripts/build_live.mjs`, then screenshot from a shell (not from Node, which hangs):
   ```
   cp build/tomb_run.html /tmp/probe.html
   google-chrome --headless=new --no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader --window-size=390,844 --virtual-time-budget=8000 --screenshot=/tmp/shot.png "file:///tmp/probe.html?level=5&seed=7&shot=1" </dev/null
   ```
   Open `/tmp/shot.png` with Read and check the feature is visible. To count frames, use `--dump-dom` and grep `data-frames`.
8. Add one Log line to `docs/depth_plan.md` and tick the item there.
9. Commit and push: `git add -A && git commit -m "depth <NN>: <name>" && git -c push.negotiate=true push -u origin HEAD`.
10. Open a PR with the ship-pr skill (tell J "Using skill: ship-pr"). The risk tier is in the item header. **Do not merge.** J approves.
11. Send J a screenshot of the feature with one line of context.

## 4. Writing a new test file (template)
```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from './helpers/tomb.mjs';
const T = loadTomb();
test('depth NN: <what>', () => {
  for (let N = 2; N <= 40; N++) for (let seed = 1; seed <= 10; seed++) {
    const lv = T.generateLevel(N, seed);
    // assertions
  }
});
```
Keep each test under about 20 s. Use seeds 1–10 unless the item says otherwise.
