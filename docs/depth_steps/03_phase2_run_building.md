# Phase 2: building your run (items 3, 2, 4, 30, 29, 5, 28)

Read `00_how_to_work.md` first. This phase needs the gems and save system from item 1.

---
## Item 3: Relics (M, risk: high, because it touches the sim)
**Goal:** equippable perks with trade-offs. The player starts with 1 slot and earns more from stars.
1. **Config** in the block (export it):
   ```js
   const RELICS = {
     spring_boots:  {name:'Spring Boots',   mods:{jumpCount:2},            cost:{speedMult:0.92}, desc:'Double jump, slightly slower'},
     feather:       {name:'Feather Charm',  mods:{gravityMult:0.82},       cost:{},               desc:'Floatier jumps'},
     stonesight:    {name:'Stonesight',     mods:{crumbleDelayMult:1.6},   cost:{},               desc:'Crumbling stones hold longer'},
     magnet:        {name:'Gem Magnet',     mods:{gemMagnetR:2.2},         cost:{},               desc:'Pulls nearby gems'},
     hourglass:     {name:'Hourglass',      mods:{hazardTimeMult:0.85},    cost:{gemValueMult:0.8}, desc:'Hazards move slower, gems worth less'},
     ward:          {name:'Ward',           mods:{shields:1},              cost:{},               desc:'Survive one hit per checkpoint'},
     lantern:       {name:'Lantern',        mods:{torchRMult:1.6},         cost:{},               desc:'Bigger light radius'},
     sprint:        {name:'Sprinter Wraps', mods:{speedMult:1.12},         cost:{},               desc:'Faster'},
     greed:         {name:'Idol of Greed',  mods:{gemValueMult:1.5},       cost:{shields:-99, noCheckpointBank:true}, desc:'Gems worth more, but a death loses all gems'}
   };
   const SLOTS = { base:1, perStars:[12, 40, 90] }; // a new slot at each star total
   ```
2. **Sim modifiers:**
   1. `createSim(lv, {respawn, relics = []})` builds `sim.mods` by merging the defaults `{jumpCount:1, gravityMult:1, speedMult:1, crumbleDelayMult:1, gemMagnetR:0, hazardTimeMult:1, shields:0, gemValueMult:1, torchRMult:1}` with each relic's `mods` and `cost` (multiply `*Mult`, add counts).
   2. In `simStep`: use `PHYS.SPEED*mods.speedMult` and `PHYS.G*mods.gravityMult`. Jump: track `sim.jumpsLeft`, reset to `jumpCount` on landing, and allow a jump when airborne if `jumpsLeft > 0`.
   3. **Hazard time:** call hit and active functions with `ht = sim.t*mods.hazardTimeMult` (add `sim.ht`) instead of `sim.t`. The render side must use `SIM.ht` for hazard visuals too, otherwise what you see won't match what kills you.
   4. Crumble delay: multiply `s.crumble.delay` when checking the touch time.
   5. Shields: on a hit, if `sim.shieldsLeft > 0`, decrement it, set a 1 s invulnerability window, and don't die. Reset `shieldsLeft` at each checkpoint.
   6. Magnet: in gem pickup, gems within `gemMagnetR` move toward the player at 8 u/s (store the moved position in the sim, not in `lv`).
3. **The default must be unchanged:** with `relics: []`, every existing test must pass byte-for-byte. Run the full suite.
4. **Render:** pass `save.relics.equipped` into `createSim`. Add a "Relics" screen (from the level select): owned relics as cards, tap to equip into a free slot, slot count from total stars per `SLOTS`.
5. **Unlocks:** relics come from gem sets (item 2), trial rooms (item 30) and the camp workshop (item 12). For now, give `spring_boots` at 5 stars and `stonesight` at 10.
6. **Tests** `tests/depth_03_relics.test.mjs`:
   1. `createSim(lv)` with no relics gives `mods` equal to the defaults.
   2. Spring boots: from the ground, jump, step 0.2 s, jump again; the second jump raises `vy`.
   3. Speed: walking 1 s with `sprint` moves 1.12× as far (±2%).
   4. Shields: place the body in a jets flame while it is on; with `ward` you survive once, then die on the second hit after the invulnerability window.
   5. Hourglass: `sim.ht` advances at 0.85× `sim.t`.
   6. Fairness still holds with each relic (run `fairness(T, lv)` from bots for each kind with each relic equipped, using seeds 1–5). It can be easier but must never be harder, except `greed`, which is skipped.

---
## Item 2: Gem sets (S, risk: medium)
1. Config: `const SETS = { sand_sapphires:{gem:'sapphire', count:5, levels:[3,7,11,15,19], reward:'feather'}, ... }`. Make 6 sets now. Later add one per biome (item 6).
2. Generator: in `placeGems`, if `N` is in a set's `levels`, add **one extra set gem** `{id:'set_'+setId+'_'+N, kind: set.gem, set: setId}` at a fixed risk-1 spot. Use seed `1` for the set gem position regardless of the run seed, so players can find it again: `makeRng((N*7919) ^ 0x51ed)`.
3. Save: `save.sets[setId] = [levels found]`. When the count is reached, grant `reward` into `save.relics.owned` and show a toast.
4. Journal Gems tab: show set progress as `●●○○○`.
5. Tests: the set gem appears on its levels for every seed, at the same position across seeds; it does not appear on other levels; it sits over solid ground.

---
## Item 4: Cursed gems (M, risk: high)
1. Config:
   ```js
   const CURSES = {
     haste:   {name:'Curse of Haste',   mod:{attackerSpeedMult:1.4}, payout:1.5},
     dark:    {name:'Curse of Night',   mod:{torchRMult:0.5, ambientMult:0.5}, payout:1.5},
     brittle: {name:'Brittle Curse',    mod:{crumbleDelayMult:0.6}, payout:1.75},
     exile:   {name:'Curse of Exile',   mod:{noCheckpoints:true}, payout:2.5},
     frenzy:  {name:'Frenzy Curse',     mod:{hazardTimeMult:1.2}, payout:1.75}
   };
   const CURSE_RULES = { minLevel:6, chance:0.35 };
   ```
2. Generator: from level 6, with chance 0.35 per level (from the gems RNG stream), place one cursed gem (obsidian look) in room 1 near the start, off the main line. Data: `{id:'curse', curse: <id>, x, y, z}`.
3. Sim: picking it up pushes the curse into `sim.curses`, applies its `mod` into `sim.mods` immediately (same merge as relics), and sets `sim.payout *= curse.payout`. `noCheckpoints`: checkpoint progress is not updated (deaths return to the start).
4. Render: an obsidian octahedron (`0x1a0f1f`) with a purple halo, and a warning toast before pickup ("Cursed gem: Curse of Haste ×1.5. Walk in to accept."). Show the active curses as icons in the HUD.
5. On win, gem value × `sim.payout` goes into the wallet.
6. Tests: the curse gem is deterministic; picking it up changes `mods`; `noCheckpoints` sends a death back to checkpoint 0; the level is still finishable with each curse (`routeOK` plus a fairness run with that curse on).

---
## Item 30: Trial rooms (M, risk: medium)
1. Config: `const TRIALS = { blades:{need:{crossings:3, deaths:0, time:9}, reward:'ward'}, jets:{...}, ... }`. Make one per obstacle kind, each rewarding a relic or a cosmetic.
2. Use `buildTestLevel(kind, N = minLevel+4, seed = 1)` with a loop: on reaching the room's end checkpoint, teleport back to the start and count a crossing.
3. Add a "Trials" screen listing each kind (locked until the player has reached its `minLevel`). Show the requirements and a best result.
4. Run state lives in a render-side `TRIAL` object. On success, grant the reward and record the result in the save.
5. Tests: `buildTestLevel` for each kind at `minLevel+4` with seed 1 passes the fairness bot (this proves every trial is beatable).

---
## Item 29: Assist and hardcore (S, risk: medium)
1. Config: `const MODES = { normal:{}, assist:{hazardTimeMult:0.75, shields:2, label:'Assist'}, hardcore:{permadeath:true, label:'Hardcore'} };`
2. Mode select on the level select screen, stored in the save.
3. Assist feeds its mods into `createSim` like a relic. Hardcore: the first death ends the run, shows "Run over" and returns to the level select. Hardcore keeps separate records, `save.hc`.
4. Stars and badges earned in assist mode are marked with a small "A" and don't count toward hardcore records.
5. Test: `createSim` with the assist mods gives `hazardTimeMult 0.75` and `shields 2`.

---
## Item 5: Cosmetics (M, risk: low)
1. Config on the render side: `const COSMETICS = { hat:{fedora:{cost:0}, pith:{cost:40, color:0xe6dcc0}, crown:{cost:400}}, whip:{...}, outfit:{explorer:{cost:0}, desert:{cost:60, shirt:0xd8c49a, pants:0x7a5c3a}, jungle:{...}, night:{...}}, trail:{none:{cost:0}, dust:{cost:30}, sparkle:{cost:150}, embers:{cost:200}} };`
2. Hero changes: hats are simple three.js meshes attached to the head bone (find the head bone in the glTF hero by name; log `hero.traverse` names once to find it). Outfits recolour existing materials by name. Trails are sprites spawned behind the hero while moving.
3. Add a wardrobe screen with buy (deducts from the wallet) and wear. Store it in the save.
4. Rule: cosmetics never change `sim.mods`. Check this in the code review.

---
## Item 28: Photo mode (S, risk: low)
1. Add a camera button in the HUD. It pauses (frame skips `simStep` while `PHOTO.on`), hides the HUD, and lets the joysticks orbit and zoom the camera within 3–18 units of the hero.
2. A shutter button saves an image: `renderer.render(scene, cam); const url = renderer.domElement.toDataURL('image/png')`, then creates a download link. The renderer needs `preserveDrawingBuffer: true`, or render right before the read.
3. Exit restores the camera and resumes. **Pitfall:** `frame` must still contain `simStep(` before its single `requestAnimationFrame(frame)`, so guard with `if (!PHOTO.on) simStep(...)`.
