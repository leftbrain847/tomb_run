# Phase 1: core loop and retention (items 26, 1, 8, 27, 24, 25, 9)

Read `00_how_to_work.md` first. Do the items in the order below.

---
## Item 26: Darkness and torch radius (S, risk: medium)
**Goal:** deeper levels get darker. The hero carries a torch with a light radius, which adds tension and fixes the flat look.
1. In the generator block, add `const LIGHTING = { bands: [ {from: 1, ambient: 1.0, fog: 0, torchR: 0}, {from: 6, ambient: 0.7, fog: 0.02, torchR: 9}, {from: 12, ambient: 0.45, fog: 0.04, torchR: 7}, {from: 20, ambient: 0.25, fog: 0.06, torchR: 6} ], at(N){ let b = this.bands[0]; for (const x of this.bands) if (N >= x.from) b = x; return b; } };` and export `LIGHTING` in TOMB.
2. In `generateLevel`, set `lv.lighting = LIGHTING.at(N)` (data only). HANDMADE gets `lighting: LIGHTING.at(1)`, which is unchanged.
3. Render: after the lights are built, read `level.lighting || LIGHTING.at(1)`. Multiply every ambient and hemi light intensity by `ambient`. Set `scene.fog = new THREE.FogExp2(0x120a06, fog)` when `fog > 0`.
4. Add a hero torch: `const heroTorch = new THREE.PointLight(0xffb060, torchR ? 2.2 : 0, torchR, 1.6)`, attached to `hero` at (0.3, 1.6, 0.2). In `frame`, flicker it: `heroTorch.intensity = base + 0.15*Math.sin(t*13)`.
5. Test file `tests/depth_26_lighting.test.mjs`: (a) `LIGHTING.at(1).ambient === 1` and `torchR === 0`; (b) ambient never increases as N grows from 1 to 40; (c) `generateLevel(N, s).lighting` equals `LIGHTING.at(N)`.
6. Screenshots: levels 1, 6, 12 and 20 (seed 7). Check that level 1 looks the same as before and level 20 is dark but the hazards near the hero are visible.
7. **Pitfall:** fog must not hide hazards within 6 units of the hero. If it does, lower the fog density.

---
## Item 1: Gem tiers (M, risk: high, because it touches the sim)
**Goal:** collectible gems of five tiers. Rarer gems sit in riskier spots. The ruby stays the level goal.
1. **Config** in the block:
   ```js
   const GEMS = {
     kinds: { topaz:{value:1,color:0xffc23a,rarity:0.45,risk:0}, emerald:{value:3,color:0x2fd27a,rarity:0.28,risk:1}, sapphire:{value:5,color:0x3a7bff,rarity:0.17,risk:1}, diamond:{value:12,color:0xe8f6ff,rarity:0.08,risk:2}, ruby_shard:{value:8,color:0xff2a4a,rarity:0.02,risk:2} },
     perRoom(N){ return Math.min(4, 1 + Math.floor(N/6)); },
     R: 0.55,          // pickup radius
     keepOnDeath: false // gems since the last checkpoint are lost on death
   };
   ```
   Export `GEMS`.
2. **Placement** (new function `placeGems(lv, N, seed)` inside the block, called at the end of `generateLevel` after `routeOK` passes, so it never changes the layout):
   1. `const grng = makeRng((seed ^ 0x9e3779b9) >>> 0)`.
   2. For each room index `i >= 1` in `lv.rooms`, pick `GEMS.perRoom(N)` spots in room coords `(u, v)`.
   3. Risk score for a spot: 0 = safe floor away from hazards; 1 = on the floor within 1.5 units of a hazard zone; 2 = inside a hazard zone (between its `u0`/`u1`) on a solid slab.
   4. Pick the tier with `grng()` weighted by `rarity`, then **move the spot** to one with risk ≥ the tier's `risk` (search up to 20 candidates; if none, downgrade the tier).
   5. A spot must be standable: `groundAtSim(lv, createSim(lv), x, z)` returns a floor height (not null or −Infinity) and the spot is not inside a wall or pillar. Gem `y` = floor + 0.9 (reachable without jumping) or + 2.2 (needs a jump) with 25% chance when risk ≥ 1.
   6. Push `{id: 'g'+k, kind, x, y, z, room: i, risk}` to `lv.gems`.
   7. HANDMADE gets a fixed `gems` array of 3: a topaz on the start floor, an emerald beside the stone pit, a sapphire between the blades. Choose positions on existing floor, so Level 1 still **plays** the same (gems are optional).
3. **Sim:**
   1. In `createSim`, add `got: new Set(), bank: new Set()` (`got` = since the last checkpoint, `bank` = safe).
   2. In `simStep`, after movement, for each gem not in `got` or `bank`: if `hypot(dx, dz) < GEMS.R` and `|p.y + 0.9 - g.y| < 1.0`, add it to `got` and set `sim.gemEvent = g.id`.
   3. When the checkpoint index increases, move everything from `got` into `bank`. On win, do the same.
   4. In `dieSim`, if `!GEMS.keepOnDeath`, clear `got` (those gems reappear).
4. **Render:**
   1. Build a mesh per gem: `OctahedronGeometry(0.28)` (diamond: `IcosahedronGeometry`), `MeshStandardMaterial({color, emissive: color, emissiveIntensity: 0.35, metalness: 0.3, roughness: 0.2})`, plus a small halo sprite (reuse `haloTex`).
   2. In `updateWorld`, spin and bob each gem, and hide it when its id is in `SIM.got` or `SIM.bank`.
   3. On `SIM.gemEvent`: play a sparkle burst (6 sprites flying up for 0.4 s), show `+value` text in `#room` for 1 s, then clear the event.
   4. HUD: a small gem counter top-right: `💎 <run total>`.
5. **Save** (create the save system now; later items reuse it):
   ```js
   const SAVE_KEY = 'tomb_run_save_v1';
   function loadSave(){ try { return Object.assign(defaultSave(), JSON.parse(localStorage.getItem(SAVE_KEY)) || {}); } catch(e){ return defaultSave(); } }
   function defaultSave(){ return {v:1, gems:{}, wallet:0, levels:{}, badges:{}, relics:{owned:[], equipped:[]}, cosmetics:{owned:[], worn:{}}, stats:{deaths:{}, runs:0}}; }
   function writeSave(s){ try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch(e){} }
   ```
   On win: add the banked gems to `save.gems[kind]` counts, add their value to `wallet`, and record `levels[N].bestGems` as a set of gem ids per seed key `N:seed`.
6. **Tests** `tests/depth_01_gems.test.mjs`:
   1. Determinism: `generateLevel(N, s).gems` is deep-equal across two calls, for N 2–40 and seeds 1–10.
   2. **The layout does not change:** slabs, hazards and rooms are deep-equal to the same output with gem placement stubbed out. Implement this by exporting `generateLevelNoGems` or by comparing `JSON.stringify` of `lv.hazards` against a run where you delete `lv.gems`.
   3. Every gem sits over solid ground (`groundAtSim` finite) and outside walls.
   4. Risk: no gem with `kind.risk === 2` has `risk < 2`.
   5. Pickup: build a sim, teleport `sim.p` onto a gem, run `simStep` once, and check it's in `got`. Then `dieSim`, and check it's gone from `got`. Reach a checkpoint, and check it's in `bank`.
   6. Level 1: `HANDMADE.gems.length === 3`.
7. Screenshot level 5 seed 7, check that the gems are visible, and send it to J.

---
## Item 8: Mastery stars (S, risk: medium)
1. Config: `const STARS = { parTime(N, lv){ return Math.round(12 + lv.rooms.length*7 + N*0.4); }, list: ['finish','allGems','noDeath','par'] };` Export it.
2. Sim: add `sim.t` (it exists) and `sim.deaths` (it exists). Add a pure function `starsFor(lv, sim)`, which returns `{finish: sim.won, allGems: bank.size === lv.gems.length, noDeath: sim.deaths === 0, par: sim.t <= STARS.parTime(N, lv)}`. `lv.N` must be set in `generateLevel`, so add it.
3. Render: on win, compute the stars, merge them into `save.levels[N+':'+seed].stars` (keep the best of each), and show 4 star icons on the win overlay with labels.
4. Level select: show the total stars per level number (the best across seeds).
5. Tests `tests/depth_08_stars.test.mjs`: (a) `starsFor` with a fake sim gives the expected flags; (b) `parTime` is positive and increasing in N for a fixed room count.

---
## Item 27: Sound cues (S, risk: low)
1. On the render side, create `const AUDIO = {ctx: null, vol: 0.5, muted: false}`. Create the context on the first user tap (iOS requires that).
2. Write `tone({freq, type, dur, attack, decay, gain, slide})` with an OscillatorNode and GainNode, and `noise({dur, filterFreq, gain})` with a noise buffer and a BiquadFilter.
3. Config: `const SOUNDS = { jets:{warn:{freq:140,type:'sawtooth',dur:0.4}, hit:'noise'}, blades:{warn:{freq:600,type:'triangle',dur:0.08}}, spikes:{warn:{freq:900,type:'square',dur:0.05}}, arrows:{warn:{freq:1200,type:'triangle',dur:0.04}}, blocks:{warn:{freq:80,type:'sine',dur:0.3}}, gem:{freq:1320,type:'sine',dur:0.15,slide:1760}, death:{freq:220,type:'sawtooth',dur:0.5,slide:80}, win:[523,659,784,1046] };`
4. In `updateWorld`, for each hazard with `OBSTACLES[kind].warn`, detect the rising edge of `warn(h, t)` (keep the last value per view) and play the warn sound, with volume scaled by distance to the hero (`gain *= clamp(1 - d/14)`).
5. Hook the gem, death and win events.
6. Add a mute toggle (🔇/🔊) top-right, stored in the save as `settings.muted`.
7. There's no Node test (render only). Check that the page has no console errors (`--enable-logging=stderr`, grep `Uncaught`).

---
## Item 24: Explorer journal (S, risk: low)
1. Add a "Journal" button on the level select screen that opens an overlay with tabs: **Gems** (each kind with count owned; kinds never found show as a grey silhouette with "?"), **Levels** (a table of level number with best stars, best time and gems found out of total), and **Deaths** (counts per obstacle kind, sorted).
2. Record deaths: in `respawn(reason)`, map the reason to the obstacle kind (the sim's `dieSim` reason must include the kind; if it doesn't, add `sim.lastKill = h.kind` where hits are detected) and increment `save.stats.deaths[kind]`.
3. Use only system fonts and plain DOM. Make it scrollable on the phone.
4. Test (Node): `dieSim` sets `lastKill` to the hazard kind, using a jets test level.

---
## Item 25: Badges (S, risk: low)
1. Render side: `const BADGES = [ {id:'first_gem', name:'Shiny', desc:'Pick up any gem', test:(run, save)=> run.gems>0}, ... ]`. Write 30. Examples: first diamond; 10 levels three-starred; cross a bridge without touching a plank (needs `run.touchedPlank === false` on a bridge level); no deaths on levels 10–20; 1000 wallet; every gem kind; die to every obstacle once ("Thorough"); finish under half par.
2. Collect run stats in a `RUN` object during play (`gems`, `deaths`, `touchedPlank`, `kills by kind`, `time`).
3. At run end, test each unearned badge, store it in `save.badges[id] = date`, and show a toast "Badge: <name>" for 2 s.
4. Add a Badges tab in the Journal showing earned badges and locked ones (name shown, description hidden as "???").

---
## Item 9: Daily seed tomb (S→M, risk: medium)
1. Function `dailySpec(date)`: the seed is `Number(yyyymmdd)` and the level is `8 + (dayOfYear % 25)`. Put it in the block (pure; pass the date in) and export it.
2. Level select gets a "Daily tomb" button. It loads `?level=<N>&seed=<seed>&daily=1`.
3. Save `save.daily = {last: 'yyyy-mm-dd', streak, best: {date: time}}`. The streak continues only if yesterday was cleared.
4. On the win screen, show today's time, the streak, and a share text: `tomb_run daily 2026-12-17 ⭐⭐⭐ 1:23 🔥4`, with a copy button.
5. Leaderboard: add `const LEADERBOARD = {enabled: false, url: ''}`. Leave it off. It needs a Cloudflare Worker, which is J's decision later.
6. Tests: `dailySpec` is deterministic, and the level is always between 8 and 32. `generateLevel` of the daily spec passes `routeOK` for 60 consecutive days.
