// depth 31: look upgrade. Stone/cobble/vine textures are canvas-painted (config checked here), and real Poly Haven props are placed as
// decor. The placement is a pure function cut out of the page between its markers and loaded with no browser, like the liquids block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { loadTomb, worldRect, toLocal } from '../tests/helpers/tomb.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const HTML = readFileSync(join(ROOT, 'src/index.html'), 'utf8');
const a = HTML.indexOf('// ==== PROPS PURE BEGIN ====');
const b = HTML.indexOf('// ==== PROPS PURE END ====');
assert.ok(a > 0 && b > a, 'props pure block markers');
const P = new Function('const document = undefined, window = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {LOOK_CFG, PROPS_CFG, propsPlace, vinePick};')();
const T = loadTomb();
const levels = [];
for (let N = 1; N <= 20; N++) for (let seed = 1; seed <= 5; seed++) levels.push([N, seed]);

function walk(dir) {
  const out = [];
  for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) out.push(...walk(p)); else out.push(p); }
  return out;
}
function imageSize(buf) {                       // PNG IHDR or JPEG SOF
  if (buf.readUInt32BE(0) === 0x89504e47) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  assert.equal(buf.readUInt16BE(0), 0xffd8, 'a PNG or JPEG');
  let i = 2;
  while (i < buf.length) {
    assert.equal(buf[i], 0xff);
    const m = buf[i + 1], len = buf.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + len;
  }
  throw new Error('no SOF');
}

test('look: canvas textures are at most 256 px and live in config', () => {
  const C = P.LOOK_CFG;
  for (const k of ['stone', 'cobble']) { assert.ok(C[k].size <= 256, k); assert.ok(C[k].tile > 0 && C[k].rows > 0 && C[k].cols > 0, k + ' tile'); }
  assert.ok(C.vine.w <= 256 && C.vine.h <= 256);
  assert.ok(C.stone.crackCount > 0, 'walls have cracks');
  assert.ok(C.vine.share > 0 && C.vine.share < 0.5 && C.vine.max <= 32, 'vines are sparse');
});

test('look: the page multiplies textures into the biome colours and keeps the wall fade untouched', () => {
  assert.match(HTML, /const stoneMat = toon\(\{color: BIOME \? BIOME\.palette\.wall/);
  assert.match(HTML, /stoneMat\.map = st\.map/);
  assert.match(HTML, /adapted from leftbrain847\/3D_engine src\/lot_materials\.js/);
  assert.match(HTML, /wallMeshes\.forEach\(\(w, i\) => \{[^\n]*lookWall\(w\.m,/);
});

test('props: deterministic per seed, and the seed changes the layout', () => {
  let total = 0, differ = 0;
  for (const [N, seed] of levels) {
    const lv = T.generateLevel(N, seed);
    const p1 = P.propsPlace(lv, seed), p2 = P.propsPlace(T.generateLevel(N, seed), seed);
    assert.deepEqual(p1, p2, `N${N} seed${seed}`);
    total += p1.length;
    if (JSON.stringify(P.propsPlace(lv, seed + 100)) !== JSON.stringify(p1)) differ++;
  }
  assert.ok(total > 200, 'props are placed (got ' + total + ')');
  assert.ok(differ > levels.length / 2, 'a different seed gives a different layout');
});

test('props: none on a hazard footprint, a route slab, an opening, a pickup or the hero line (N 1..20 x seeds 1..5)', () => {
  let checked = 0;
  for (const [N, seed] of levels) {
    const lv = T.generateLevel(N, seed);
    const props = P.propsPlace(lv, seed);
    let tris = 0;
    for (const p of props) {
      checked++;
      const tag = `N${N} seed${seed} ${p.kind}@${p.room}`, r = p.r;
      assert.ok(P.PROPS_CFG.kinds[p.kind], 'known kind ' + tag);
      tris += P.PROPS_CFG.kinds[p.kind].tris;
      for (const h of [...lv.hazards, ...(lv.boss ? lv.boss.hazards : [])]) {
        if (!h.frame || !Number.isFinite(h.u0)) continue;
        const q = worldRect(h.frame, h.u0, h.u1, h.v0, h.v1);
        assert.ok(!(p.x > q.x0 - r && p.x < q.x1 + r && p.z > q.z0 - r && p.z < q.z1 + r), 'hazard footprint ' + tag);
      }
      for (const h of lv.hazards.filter(h => h.room === p.room)) {
        const l = toLocal(lv.rooms[p.room], p.x, p.z);
        assert.ok(h.zs !== 0 && (l.u < h.zs - 0.5 || l.u > h.zs + 6 + 0.5), 'hazard zone ' + tag);
      }
      for (const s of lv.slabs) {
        if (!(s.stone || s.plank || s.crumble || s.timed || s.stair || s.moving)) continue;
        assert.ok(!(p.x > s.x0 - r && p.x < s.x1 + r && p.z > s.z0 - r && p.z < s.z1 + r), 'route slab ' + tag);
      }
      const plain = lv.slabs.some(s => !(s.stone || s.plank || s.crumble || s.timed || s.stair || s.moving) && p.x - r >= s.x0 && p.x + r <= s.x1 && p.z - r >= s.z0 && p.z + r <= s.z1 && Math.abs(s.y - p.y) < 1e-6);
      assert.ok(plain, 'stands on a plain floor slab ' + tag);
      lv.rooms.forEach((R, j) => {                       // openings sit where another room's footprint touches this one
        if (j === p.room) return;
        const rr = worldRect(R, 0, R.l, -R.w / 2, R.w / 2);
        assert.ok(!(p.x > rr.x0 - 1 - r && p.x < rr.x1 + 1 + r && p.z > rr.z0 - 1 - r && p.z < rr.z1 + 1 + r), `within 1 u of an opening/neighbour room ${j}: ` + tag);
      });
      const pts = [...lv.checkpoints, ...lv.gems, ...lv.cursed, ...lv.keys, lv.tablet, lv.ruby, ...lv.pillars, ...lv.anchors].filter(Boolean);
      for (const q of pts) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) >= r + 0.8, 'pickup/checkpoint clearance ' + tag);
      for (const s of lv.secrets) for (const g of s.gems) assert.ok(Math.hypot(g.x - p.x, g.z - p.z) >= r + 0.8, 'secret gem ' + tag);
      for (const d of lv.doors) {
        const vx = d.b.x - d.a.x, vz = d.b.z - d.a.z, t = Math.max(0, Math.min(1, ((p.x - d.a.x) * vx + (p.z - d.a.z) * vz) / (vx * vx + vz * vz)));
        assert.ok(Math.hypot(p.x - (d.a.x + vx * t), p.z - (d.a.z + vz * t)) >= r + 0.8, 'door ' + tag);
      }
      const l = toLocal(lv.rooms[p.room], p.x, p.z);
      assert.ok(Math.abs(l.v) - r >= P.PROPS_CFG.routeHalf - 1e-9, 'hero line ' + tag);
      assert.notEqual(p.room, lv.rooms.length - 1, 'last room (ruby / arena) stays clear');
      if (lv.puzzle) assert.notEqual(p.room, lv.puzzle.room);
      if (lv.beams) assert.notEqual(p.room, lv.beams.room);
    }
    assert.ok(tris <= P.PROPS_CFG.maxTris, 'triangle budget');
    for (let i = 0; i < props.length; i++) for (let j = i + 1; j < props.length; j++)
      assert.ok(Math.hypot(props[i].x - props[j].x, props[i].z - props[j].z) >= props[i].r + props[j].r, 'props do not overlap each other');
  }
  assert.ok(checked > 200, 'checked ' + checked + ' props');
});

test('props: hand-built and missing levels place nothing and never throw; a disabled config places nothing', () => {
  assert.deepEqual(P.propsPlace(null, 1), []);
  assert.deepEqual(P.propsPlace({ N: 1, slabs: [] }, 1), []);
  assert.deepEqual(P.propsPlace(T.generateLevel(10, 3), 3, { ...P.PROPS_CFG, enabled: false }), []);
});

test('props: no texture under src/props is over 256 px, and every file referenced by a glTF exists', () => {
  const files = walk(join(ROOT, 'src/props'));
  assert.ok(files.length > 0);
  let imgs = 0, bytes = 0;
  for (const f of files) {
    bytes += statSync(f).size;
    if (/\.(png|jpe?g)$/i.test(f)) { const [w, h] = imageSize(readFileSync(f)); imgs++; assert.ok(w <= 256 && h <= 256, `${relative(ROOT, f)} is ${w}x${h}`); }
    if (f.endsWith('.json')) {
      const g = JSON.parse(readFileSync(f, 'utf8'));
      for (const x of g.buffers || []) assert.ok(x.uri.startsWith('data:application/octet-stream;base64,'), `${relative(ROOT, f)} embeds its buffer (the artifact host serves no .bin)`);
      for (const x of g.images || []) assert.ok(existsSync(join(f, '..', x.uri)), `${relative(ROOT, f)} references ${x.uri}`);
    }
    assert.ok(/\.(json|png|jpe?g)$/i.test(f), `${relative(ROOT, f)} is a type the UAT artifact host serves (.json, .png, .jpg)`);
  }
  assert.ok(imgs >= 3 * Object.keys(P.PROPS_CFG.kinds).length);   // three textures per prop (barrel_03 dropped 2026-12-18)
  assert.ok(bytes < 1.5e6, 'props add under 1.5 MB (got ' + bytes + ')');
});

test('credits: CREDITS.md lists every file under src/props, names Poly Haven CC0 and the 3D_engine adaptation', () => {
  const credits = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8');
  for (const f of walk(join(ROOT, 'src/props'))) assert.ok(credits.includes(relative(ROOT, f)), `CREDITS.md lists ${relative(ROOT, f)}`);
  assert.ok(credits.includes('Poly Haven (CC0), https://polyhaven.com'));
  assert.ok(credits.includes('leftbrain847/3D_engine') && credits.includes('src/lot_materials.js'));
  assert.ok(credits.includes('leftbrain847/world_builder'));
});

test('build: build_live MODELS holds every prop and the page loads each by a literal path', () => {
  const build = readFileSync(join(ROOT, 'scripts/build_live.mjs'), 'utf8');
  for (const d of readdirSync(join(ROOT, 'src/props'))) {
    assert.ok(build.includes(`'${d}'`), `build_live lists ${d}`);
    assert.ok(HTML.includes(`L.load('props/${d}/${d}.json', `), `page loads props/${d}/${d}.json with a literal path`);
    assert.ok(existsSync(join(ROOT, `src/props/${d}/${d}.json`)));
  }
  assert.match(build, /\.\.\.PROP_NAMES\.map\(n => `props\/\$\{n\}\/\$\{n\}\.json`\)/);
  assert.ok(Object.keys(P.PROPS_CFG.kinds).every(k => build.includes(`'${k}'`)), 'every configured kind is built in');
});

test('look: base wall cracks are sparse and faint, so the secret-wall decal stands out', () => {
  const m = HTML.match(/const SECRET_LOOK = \{alpha: ([\d.]+), lineWidth: (\d+)/);
  assert.ok(m, 'SECRET_LOOK carries alpha and lineWidth');
  const secret = { alpha: +m[1], lineWidth: +m[2] }, base = P.LOOK_CFG.stone;
  assert.ok(base.crackCount <= 3, 'few base cracks');
  assert.ok(base.crackAlpha <= 0.4 && secret.alpha >= 2 * base.crackAlpha, 'secret decal is far higher contrast');
  assert.ok(secret.lineWidth >= 2 * base.crackWidth, 'secret decal lines are at least twice as thick');
});

test('props: config footprint radius and triangle count match the glTF data', () => {
  for (const [k, K] of Object.entries(P.PROPS_CFG.kinds)) {
    const d = join(ROOT, 'src/props', k), g = JSON.parse(readFileSync(join(d, k + '.json'), 'utf8')), bin = Buffer.from(g.buffers[0].uri.split(',')[1], 'base64');
    let tris = 0, rad = 0;
    for (const n of g.nodes) {
      const tr = n.translation || [0, 0, 0];
      for (const p of g.meshes[n.mesh].primitives) {
        const a = g.accessors[p.attributes.POSITION], bv = g.bufferViews[a.bufferView];
        for (let i = 0; i < a.count; i++) { const o = (bv.byteOffset || 0) + i * 12; rad = Math.max(rad, Math.hypot(bin.readFloatLE(o) + tr[0], bin.readFloatLE(o + 8) + tr[2])); }
        tris += g.accessors[p.indices].count / 3;
      }
    }
    assert.equal(K.tris, tris, k + ' tris');
    assert.ok(K.r >= rad, `${k}: r ${K.r} covers the model's ${rad.toFixed(3)} radius`);
    assert.ok(K.r <= rad + 0.1, `${k}: r is not wildly oversized`);
  }
});

test('props: no prop stands on the walking line entry -> room centre -> exit, also in turn rooms', () => {
  let checked = 0;
  for (const [N, seed] of levels) {
    const lv = T.generateLevel(N, seed);
    const foot = lv.rooms.map(R => worldRect(R, 0, R.l, -R.w / 2, R.w / 2));
    const mid = (i, j) => { const A = foot[i], B = foot[j], g = 0.35, x0 = Math.max(A.x0, B.x0 - g), x1 = Math.min(A.x1, B.x1 + g), z0 = Math.max(A.z0, B.z0 - g), z1 = Math.min(A.z1, B.z1 + g); return x1 > x0 && z1 > z0 ? { x: (x0 + x1) / 2, z: (z0 + z1) / 2 } : null; };
    for (const p of P.propsPlace(lv, seed)) {
      const R = lv.rooms[p.room], c = { x: R.O.x + R.dir.x * R.l / 2, z: R.O.z + R.dir.z * R.l / 2 };
      const pts = [p.room > 0 ? mid(p.room, p.room - 1) : { x: lv.checkpoints[0].x, z: lv.checkpoints[0].z }, c, mid(p.room, p.room + 1)].filter(Boolean);
      for (let i = 0; i + 1 < pts.length; i++) {
        const A = pts[i], B = pts[i + 1], vx = B.x - A.x, vz = B.z - A.z, t = Math.max(0, Math.min(1, ((p.x - A.x) * vx + (p.z - A.z) * vz) / (vx * vx + vz * vz || 1)));
        assert.ok(Math.hypot(p.x - A.x - vx * t, p.z - A.z - vz * t) >= p.r + 0.9 - 1e-9, `N${N} seed${seed} room ${p.room} on the walking line`);
      }
      checked++;
    }
  }
  assert.ok(checked > 200);
});

test('look: the vine cap is spread across the whole level, not filled in wall order', () => {
  let spread = 0, n = 0;
  for (const [N, seed] of levels) {
    const lv = T.generateLevel(N, seed), pick = [...P.vinePick(lv.walls, seed)];
    assert.ok(pick.length <= P.LOOK_CFG.vine.max);
    assert.deepEqual(pick.slice().sort(), [...P.vinePick(lv.walls, seed)].sort(), 'deterministic');
    if (lv.walls.length > 100 && pick.length >= 8) { n++; if (Math.max(...pick) > lv.walls.length / 2 && Math.min(...pick) < lv.walls.length / 4 && pick.some(i => i > lv.walls.length * 0.75)) spread++; }
  }
  assert.ok(n > 20 && spread / n > 0.9, `vines span the level (${spread}/${n})`);
});

test('build: the single-file build leaves no L.load, embeds every prop, uses image/jpeg for jpg textures and passes errors on', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts/build_live.mjs')], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const out = readFileSync(join(ROOT, 'build/tomb_run.html'), 'utf8');
  assert.ok(!/L\.load\(/.test(out), 'no L.load left');
  for (const k of Object.keys(P.PROPS_CFG.kinds)) assert.ok(out.includes(`embedLoad(L, 'props/${k}/${k}.json', `), k + ' swapped');
  assert.ok(out.includes('data:image/jpeg;base64,'));
  assert.match(out, /function embedLoad\(L, path, ok, progress, bad\)/);
});

test('credits: CREDITS.md describes the edits and names the other adaptations', () => {
  const c = readFileSync(join(ROOT, 'CREDITS.md'), 'utf8');
  for (const w of ['wooden_barrels_01.bin', 'translation was zeroed', 'three.js (MIT)', 'web/town.js', 'entry 3', '2026-12-17']) assert.ok(c.includes(w), w);
});
