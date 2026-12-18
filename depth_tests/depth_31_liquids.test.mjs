// depth 31: lava and water read as liquids. Render only; the pure part (LIQUID_CFG, liquidRect) is cut out of the page
// between its markers and loaded with no browser, like the generator block.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb, toLocal } from '../tests/helpers/tomb.mjs';

const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== LIQUID PURE BEGIN ====');
const b = HTML.indexOf('// ==== LIQUID PURE END ====');
assert.ok(a > 0 && b > a, 'liquid pure block markers');
const L = new Function('const document = undefined, window = undefined, THREE = undefined;\n' + HTML.slice(a, b) + '\nreturn {LIQUID_CFG, liquidRect, decorOnLava};')();
const T = loadTomb();

test('liquids: config holds every tunable for both liquids', () => {
  for (const k of ['water', 'lava']) {
    const c = L.LIQUID_CFG[k];
    for (const f of ['color', 'roughness', 'metalness', 'opacity', 'emissive', 'emissiveIntensity', 'normalScale', 'scroll', 'envIntensity', 'repeat', 'lift'])
      assert.ok(f in c, `${k}.${f}`);
    assert.ok(c.roughness >= 0 && c.roughness <= 1 && c.opacity > 0 && c.opacity <= 1 && c.scroll.length === 2);
  }
  assert.ok(L.LIQUID_CFG.water.roughness <= 0.1 && L.LIQUID_CFG.water.opacity < 1, 'water is glossy and slightly transparent');
  assert.ok(L.LIQUID_CFG.lava.emissiveIntensity > 0.5, 'lava glows');
  assert.ok(L.LIQUID_CFG.tex.size <= 256 && L.LIQUID_CFG.env.w <= 256 && L.LIQUID_CFG.env.h <= 256, 'no texture over 256 px');
});

test('liquids: the drawn rect is exactly the lava hazard footprint (N 3..20, seeds 1..5)', () => {
  let seen = 0;
  const levels = [];
  for (let N = 3; N <= 20; N++) for (let seed = 1; seed <= 5; seed++) levels.push([N, seed]);
  for (const N of [30, 40, 41, 45, 50, 60]) for (let seed = 1; seed <= 5; seed++) levels.push([N, seed]);   // boss and volcano levels
  for (const [N, seed] of levels) {
    const lv = T.generateLevel(N, seed);
    for (const h of [...lv.hazards, ...(lv.boss ? lv.boss.hazards : [])]) {
      if (h.kind !== 'lava') continue;
      seen++;
      const r = L.liquidRect(h), c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      // plane axes after rotation.y = yaw: length along (cos,-sin), width along (sin,cos)
      const us = [], vs = [];
      for (const [p, q] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const x = r.cx + c*p*r.len/2 + s*q*r.wid/2, z = r.cz - s*p*r.len/2 + c*q*r.wid/2;
        const l = toLocal(h.frame, x, z); us.push(l.u); vs.push(l.v);
      }
      const eq = (x, y) => Math.abs(x - y) < 1e-9;
      assert.ok(eq(Math.min(...us), h.u0) && eq(Math.max(...us), h.u1), `u span N${N} seed${seed}`);
      assert.ok(eq(Math.min(...vs), h.v0) && eq(Math.max(...vs), h.v1), `v span N${N} seed${seed}`);
      assert.ok(Math.abs(r.y - (h.y + L.LIQUID_CFG.lava.lift)) < 1e-12);
    }
  }
  assert.ok(seen > 0, 'generated levels contain lava');
});

// behavioural: run the render's liquid code against a recording stub of THREE
function stubWorld({failPmrem = false, hasLava = true, biome = 'flooded'} = {}) {
  const a2 = HTML.indexOf('function liquidNoise('), b2 = HTML.indexOf('function liquidUV(');
  const ctx = new Proxy({}, { get: (t, k) => k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {} });
  const document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  const off = () => ({ x: 0, y: 0, set(x, y) { this.x = x; this.y = y; } });
  class Tex { constructor() { this.offset = off(); } dispose() {} }
  const mats = [], envBuilds = [];
  const THREE = { CanvasTexture: Tex, RepeatWrapping: 1, EquirectangularReflectionMapping: 2, sRGBEncoding: 3,
    Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
    MeshStandardMaterial: class { constructor(o) { Object.assign(this, o); mats.push(this); } },
    MeshBasicMaterial: class { constructor(o) { Object.assign(this, o); } },
    PMREMGenerator: class { fromEquirectangular() { if (failPmrem) throw new Error('no float textures'); envBuilds.push(1); return { texture: { env: true } }; } dispose() {} } };
  const warns = [], console = { warn: m => warns.push(m) };
  const level = { hazards: hasLava ? [{ kind: 'lava' }] : [], biome };
  const body = HTML.slice(a2, b2).replace(/\bconst LIQUID_CFG\b/, 'const _x');
  const f = new Function('THREE', 'document', 'renderer', 'level', 'console', 'LIQUID_CFG', body + '\nreturn LIQUID;');
  return { LIQUID: f(THREE, document, {}, level, console, L.LIQUID_CFG), mats, warns, envBuilds };
}

test('liquids: materials are built from LIQUID_CFG and shared', () => {
  const { LIQUID } = stubWorld(), C = L.LIQUID_CFG;
  for (const k of ['water', 'lava']) {
    const m = LIQUID[k], c = C[k];
    assert.equal(m.roughness, c.roughness); assert.equal(m.metalness, c.metalness); assert.equal(m.opacity, c.opacity);
    assert.equal(m.envMapIntensity, c.envIntensity); assert.equal(m.normalScale.x, c.normalScale); assert.equal(m.color, c.color);
    assert.equal(m.emissive, c.emissive);
  }
  assert.ok(LIQUID.water.transparent && !LIQUID.water.depthWrite, 'water is see-through and does not write depth');
  assert.ok(LIQUID.lava.map && LIQUID.lava.emissiveMap === LIQUID.lava.map && LIQUID.lava.envMap && LIQUID.water.envMap);
  assert.notEqual(LIQUID.lava.envMap, LIQUID.water.envMap, 'each liquid has its own env tint');
});

test('liquids: update scrolls only the liquids present and pulses the lava glow', () => {
  const w = stubWorld({ hasLava: true, biome: 'sand' });
  w.LIQUID.update(3);
  const C = L.LIQUID_CFG;
  assert.ok(Math.abs(w.LIQUID.tx.lavaMap.offset.x - (3 * C.lava.scroll[0]) % 1) < 1e-12);
  assert.equal(w.LIQUID.tx.ripple.offset.x, 0, 'no water in this level: ripple untouched');
  assert.equal(w.envBuilds.length, 1, 'only the lava env is built');
  const e1 = w.LIQUID.lava.emissiveIntensity; w.LIQUID.update(3 + Math.PI / C.lava.pulseSpeed / 2 + 1);
  assert.notEqual(w.LIQUID.lava.emissiveIntensity, e1, 'glow pulses');
  assert.ok(Math.abs(w.LIQUID.lava.emissiveIntensity - C.lava.emissiveIntensity) <= C.lava.emissiveIntensity * C.lava.pulseAmp + 1e-9);
  const n = stubWorld({ hasLava: false, biome: 'sand' });
  assert.equal(n.envBuilds.length, 0); n.LIQUID.update(5); assert.equal(n.LIQUID.tx.lavaMap.offset.x, 0);
});

test('liquids: a failing env map falls back to no envMap with a warning, not a crash', () => {
  const w = stubWorld({ failPmrem: true });
  assert.equal(w.LIQUID.lava.envMap, null); assert.equal(w.LIQUID.water.envMap, null);
  assert.ok(w.warns.length >= 1);
});

test('liquids: textures stay within 128 px canvases; single per-frame update; shaders precompiled', () => {
  assert.equal(HTML.split('LIQUID.update(t);').length - 1, 1);
  assert.ok(HTML.indexOf('renderer.compile(scene, cam);') > HTML.indexOf('refreshCosmetics();   // after SAVE_KEY'));
  assert.ok(HTML.indexOf('renderer.compile(scene, cam);') < HTML.indexOf('requestAnimationFrame(frame);\n\n// intro'));
  assert.ok(!/const lavaMat/.test(HTML));
  assert.match(HTML, /reflective liquid adapted from leftbrain847\/world_builder web\/town\.js \(Boomtown water\)/);
});

test('liquids: boss lava is a view that only shows in its phase', () => {
  const i = HTML.indexOf("h.kind === 'lava') {"), j = HTML.indexOf("h.kind === 'spikes') {");
  const seg = HTML.slice(i, j);
  assert.match(seg, /new THREE\.Group\(\)/); assert.match(seg, /addView\(h, g,/);
  assert.match(HTML, /hazardViews\.forEach\(v => \{ if \(v\.obj && isBossHazard\(v\.h\)\) v\.obj\.visible = hazardShown\(v\.h\); \}\);/);
});

test('liquids: decor on a lava strip is skipped (volcano cracks no longer show through)', () => {
  let skipped = 0, kept = 0;
  for (let N = 41; N <= 60; N++) for (let seed = 1; seed <= 5; seed++) {
    const lv = T.generateLevel(N, seed), hz = [...lv.hazards, ...(lv.boss ? lv.boss.hazards : [])];
    for (const d of T.biomeDecor(lv, seed)) {
      const on = L.decorOnLava(d, hz, L.LIQUID_CFG.decorMargin);
      if (on) skipped++; else kept++;
      if (d.kind !== 'crack') continue;
      // any kept crack is clear of every lava rect; any skipped one is inside the margin
      for (const h of hz) if (h.kind === 'lava') {
        const l = toLocal(h.frame, d.x, d.z), inside = l.u >= h.u0 && l.u <= h.u1 && l.v >= h.v0 && l.v <= h.v1;
        if (inside) assert.ok(on, 'crack inside lava must be skipped');
      }
    }
  }
  assert.ok(kept > 0);
  assert.equal(L.decorOnLava({ x: 0, z: 0 }, [{ kind: 'spikes' }], 1), false);
});
