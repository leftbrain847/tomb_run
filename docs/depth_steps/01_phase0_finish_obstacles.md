# Phase 0: finish the obstacle build (do this before any depth item)

Branch: stay on `obstacles_v1`. Risk: high. Read `00_how_to_work.md` first.

## P0.1 Lighting pass (the floor and hazards are washed out in yellow)
1. Grep the render side for `toon(`, `AmbientLight`, `PointLight`, `HemisphereLight`, `emissive` and the floor material (`stoneMat`, floor slab materials). List every light and its intensity in a comment block at the top of the render code as a config object `LIGHT = {ambient, hemi, torch, floorEmissive, ...}`, and make every light read from it.
2. Lower the floor's brightness: cut the floor emissive to 0 and darken the floor colour by about 35%. Keep the walls warm.
3. Cut torch light intensity by about 30% and raise its decay so pools of light form, rather than an even yellow wash.
4. Make hazards pop: blades and spikes get a metal colour (`0x9aa3ad`) with a small emissive rim. Lava keeps a strong emissive. Jets stay as they are (J likes them).
5. Screenshot `?test=<kind>&level=<minLevel>&seed=1&shot=1` for all 12 kinds and build a contact sheet:
   `montage <12 pngs> -tile 4x3 -geometry 390x844+8+8 -background '#222' build/contact_fixed.png`
6. Check every tile with Read. **Pass bar:** each hazard is clearly visible against the floor at a glance. Redo steps 2–4 until it is.
7. Run all tests, then send J the contact sheet.

## P0.2 Blocks and sliding wall visuals (J: "just walls")
1. In `E_hazards`-style code (search `h.kind === 'blocks'` and `'sliding_wall'` in the render side), replace the plain `boxMat` with a carved stone look: `toon({color: 0x6e5a46, map: rockTexes[1]})`.
2. **Blocks:** add a darker bottom face plate (a thin box, 0.08 high, under each block) and a dust ring that shows 0.3 s before the drop (a flat ring that fades in when `OBSTACLES.blocks.stage(h, t)` is between 0.4 and 0.7). Add a shadow decal on the floor under each block while it is up, so the player sees where it lands.
3. **Sliding wall:** add grind rails on the floor along its travel (two long thin boxes, colour `0x3a2c20`), metal studs on its face (small cylinders), and a red glow strip on its leading edge that brightens when it starts moving.
4. Screenshot both test levels, check them with Read, and send them to J.

## P0.3 The three failing zone tests (log, sliding_wall, boulder)
These are **design problems, not code bugs**. Do not change the tests.
1. Run `node --test tests/obstacles_zone.test.mjs` and copy the exact failure messages.
2. Write a Log line in `docs/obstacles_progress.md` for each one: what fails, the numbers, and the reason:
   - log: the swing band always covers the walking path, so no safe crossing window exists under the referee bot.
   - sliding_wall: the careless walker gets 0 deaths out of 20, because the wall only crushes inside a 0.6-deep band crossed in about 0.1 s.
   - boulder: alcoves sit off the hall floor, so the referee bot's straight walk between alcoves leaves the floor.
3. Leave these three unticked. In the PR body, ask J to choose a design for each (e.g. log: shorter sweep with a gap; sliding wall: wider band or two walls closing; boulder: alcoves inside the floor bounds).

## P0.4 Browser check
1. Run `node scripts/browser_check.mjs` once in the background with a 30-minute limit. Record what it prints.
2. If it still times out, write in the Log: "browser_check: Chrome launched via spawnSync times out at 120 s per page; the same command from a shell takes ~6 s and draws frames (evidence: frames=49 for jets, 71 for stones over HTTP). Script is locked; needs J." Do not edit the script and do not count shell screenshots as passing the check.

## P0.5 Progress file, commit, PR
1. In `docs/obstacles_progress.md`, tick only items whose tests pass: framework, stones, blades, jets, lava, spikes, bridge, timed_stones, arrows, blocks, T7. **Do not tick** log, sliding_wall, boulder, or browser check (unless it passed).
2. Add Log lines for the render rewrite, the camera change (pitch 0.55 to 0.95, max 1.3 to 1.45), and the spikes and bridge visuals.
3. Rebuild the living page: `node scripts/build_live.mjs && node scripts/snapshot.mjs build/tomb_run.html --project tomb_run --live --public`.
4. Commit and push to `obstacles_v1`, then open the PR with ship-pr (first line `Risk: high`, body includes `Skill: ship-pr`, independent review, fix real findings). **Do not merge.**
5. Send J the PR link and a plain list of what's green and what isn't.
