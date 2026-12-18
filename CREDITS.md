# Credits

Third-party assets and adapted code in tomb_run. Everything here is free to ship in a public repo.

## Poly Haven (CC0), https://polyhaven.com
Models copied from leftbrain847/world_builder `public/street/models/<name>/` (world_builder's `public/street/CREDITS.md` lists them under "Poly Haven (CC0), https://polyhaven.com"). Edits made to the copies (nothing else was changed; geometry and textures are untouched):
- All four: the glTF is the `*_1k.s.gltf` (small, 256 px textures) variant, renamed to `<name>.gltf`; texture uris are flattened from `textures/s/<file>` to `textures/<file>`; the `.bin` was re-packed by a one-off script (accessors copied into a fresh 4-byte-aligned buffer, `byteLength` and bufferView offsets rewritten), which is why `barrel_03.bin` is 44870 bytes (source 44872: trailing padding trimmed) and `byteLength` was edited to match.
- `wooden_barrels_01`: trimmed to the `wooden_barrels_01_barrel01` mesh and its three textures (the second barrel and the loose-piece meshes are dropped), and that node's translation was zeroed so the barrel sits at the origin.
- At runtime the game swaps each prop's glTF material for its own toon material that uses the same diffuse and normal maps (src/index.html `propToon`).

- `src/props/wooden_barrels_01/wooden_barrels_01.gltf` (source: `public/street/models/wooden_barrels_01/wooden_barrels_01_1k.s.gltf`, trimmed)
- `src/props/wooden_barrels_01/wooden_barrels_01.bin` (source: `public/street/models/wooden_barrels_01/wooden_barrels_01.bin`, trimmed)
- `src/props/wooden_barrels_01/textures/wooden_barrels_01_barrel01_arm_1k.jpg` (source: `public/street/models/wooden_barrels_01/textures/s/`)
- `src/props/wooden_barrels_01/textures/wooden_barrels_01_barrel01_diff_1k.jpg` (source: `public/street/models/wooden_barrels_01/textures/s/`)
- `src/props/wooden_barrels_01/textures/wooden_barrels_01_barrel01_nor_gl_1k.jpg` (source: `public/street/models/wooden_barrels_01/textures/s/`)
- `src/props/barrel_03/barrel_03.gltf` (source: `public/street/models/barrel_03/barrel_03_1k.s.gltf`)
- `src/props/barrel_03/barrel_03.bin` (source: `public/street/models/barrel_03/barrel_03.bin`)
- `src/props/barrel_03/textures/barrel_03_arm_1k.jpg` (source: `public/street/models/barrel_03/textures/s/`)
- `src/props/barrel_03/textures/barrel_03_diff_1k.jpg` (source: `public/street/models/barrel_03/textures/s/`)
- `src/props/barrel_03/textures/barrel_03_nor_gl_1k.jpg` (source: `public/street/models/barrel_03/textures/s/`)
- `src/props/wooden_crate_01/wooden_crate_01.gltf` (source: `public/street/models/wooden_crate_01/wooden_crate_01_1k.s.gltf`)
- `src/props/wooden_crate_01/wooden_crate_01.bin` (source: `public/street/models/wooden_crate_01/wooden_crate_01.bin`)
- `src/props/wooden_crate_01/textures/wooden_crate_01_arm_1k.jpg` (source: `public/street/models/wooden_crate_01/textures/s/`)
- `src/props/wooden_crate_01/textures/wooden_crate_01_diff_1k.jpg` (source: `public/street/models/wooden_crate_01/textures/s/`)
- `src/props/wooden_crate_01/textures/wooden_crate_01_nor_gl_1k.jpg` (source: `public/street/models/wooden_crate_01/textures/s/`)
- `src/props/wooden_crate_02/wooden_crate_02.gltf` (source: `public/street/models/wooden_crate_02/wooden_crate_02_1k.s.gltf`)
- `src/props/wooden_crate_02/wooden_crate_02.bin` (source: `public/street/models/wooden_crate_02/wooden_crate_02.bin`)
- `src/props/wooden_crate_02/textures/wooden_crate_02_arm_1k.jpg` (source: `public/street/models/wooden_crate_02/textures/s/`)
- `src/props/wooden_crate_02/textures/wooden_crate_02_diff_1k.jpg` (source: `public/street/models/wooden_crate_02/textures/s/`)
- `src/props/wooden_crate_02/textures/wooden_crate_02_nor_gl_1k.jpg` (source: `public/street/models/wooden_crate_02/textures/s/`)

## leftbrain847/3D_engine
- Stone, cobble and vine textures in `src/index.html` (`LOOK_CFG`, `lookCourses`, `lookVineTexture`): adapted from leftbrain847/3D_engine `src/lot_materials.js` (seeded canvas recipes: courses of blocks in running bond, recessed joints, grain, a height canvas used as the bump map). Painted at runtime, no image files.

## leftbrain847/world_builder (web/town.js)
- The reflective lava and water materials in `src/index.html` (`LIQUID_CFG`, `LIQUID PURE` block) are adapted from leftbrain847/world_builder `web/town.js` (Boomtown water).

## three.js (MIT)
- r128 and its loaders are vendored in `src/index.html`, with the three.js licence header kept in that file.

## Characters
- `src/walter`, `src/amos` and `src/motions`: J answered on 2026-12-17 (docs/questions_for_j.md, entry 3, models): "Yes. src/amos, src/walter and src/motions were built from CC0 materials and all can go public."

## Made here
The game code is this project's own.
