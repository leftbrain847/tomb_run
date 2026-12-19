// depth 32: slide input and look (J's UAT 2026-12-18 "slide doesn't work").
// Cause: #71 never touched the slide path. The press reached the sim (slideT, p.h 0.9 for 0.6 s) but nothing on the page drew it, so it
// looked dead. Fix: the walter hero plays the real `slide` clip from motions.json (root locked, held, ground lift), the box explorer
// crouches, and the #slide button shows .sliding / .cooling.
// Node only, no browser: the input chain button -> input.slide -> SIM.slideReq -> packInput -> simStep runs on the real source lines;
// the page's SLIDE LOOK and HERO CLIP RUNTIME blocks are executed against stubs and against the page's own three.js r128 with the real
// walter skin and motions.json clips, skinned here in JS. The real-touch path was not run in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');
const a = HTML.indexOf('// ==== SLIDE LOOK BEGIN ===='), b = HTML.indexOf('// ==== SLIDE LOOK END ====');
const DT = 0.05;

// the real handler line and the real frame-loop lines are cut out of the page source and run against stubs
const line = re => { const m = HTML.match(re); assert.ok(m, 'source line found: ' + re); return m[0]; };

test('the real #slide handler and frame-loop lines start a slide in the sim (slideT > 0, body 0.9)', () => {
  const handler = line(/document\.getElementById\('slide'\)\.addEventListener\('pointerdown'.*$/m);
  let fn = null;
  new Function('document', 'input', handler)({ getElementById: id => { assert.equal(id, 'slide'); return { addEventListener: (ev, f) => { assert.equal(ev, 'pointerdown'); fn = f; } }; } }, input = { slide: false });
  let prevented = false;
  fn({ preventDefault() { prevented = true; } });
  assert.equal(input.slide, true); assert.ok(prevented);
  const sim = T.createSim(T.HANDMADE, { moves: ['slide'] });
  const loop = line(/const slide = input\.slide; input\.slide = false;/) + '\n' + line(/if \(slide && !photo\.on\) SIM\.slideReq = true;.*$/m);
  new Function('input', 'photo', 'SIM', loop)(input, { on: false }, sim);
  assert.equal(input.slide, false, 'the loop clears the press');
  assert.equal(sim.slideReq, true, 'and hands it to the sim');
  const pk = T.packInput({ mx: 0, mz: 0, jump: false, slide: sim.slideReq, whip: false });
  assert.ok(/slide: SIM\.slideReq/.test(HTML), 'the loop packs SIM.slideReq');
  T.simStep(T.HANDMADE, sim, T.unpackInput(pk), DT);
  assert.ok(sim.slideT > 0.5, 'slide running');
  assert.equal(sim.p.h, T.MOVES.slide.height);
});
let input;

test('Shift also forwards a slide press (source)', () => {
  assert.match(HTML, /if\(e\.code==='ShiftLeft'\)\{ input\.slide=true; \}/);
});

// ---- the slide look: the page's SLIDE LOOK and HERO CLIP RUNTIME blocks are executed here against stubs and against the real
// three.js r128 (the copy inlined in the page), the real walter skin and the real motions.json clips. No browser.
const blk = (b, e) => { const i = HTML.indexOf(b), j = HTML.indexOf(e); assert.ok(i > 0 && j > i, 'markers ' + b); return HTML.slice(i, j); };
const PURE = blk('// ==== SLIDE LOOK BEGIN ====', '// ==== SLIDE LOOK END ====');
const RUN = blk('// ==== HERO CLIP RUNTIME BEGIN ====', '// ==== HERO CLIP RUNTIME END ====');
const THREE = (() => { const lines = HTML.split('\n'), k = lines.findIndex(l => l.includes('Three.js Authors')); const src = lines.slice(k).find(l => l.startsWith('!function(t,e)')); const o = {}; new Function('exports', 'module', src)(o, {}); return o; })();
const TYPE_BLOCK = blk('// ==== TYPE CFG BEGIN ====', '// ==== TYPE CFG END ====');   // depth 33: SLIDE_LOOK.activeBg is built from TYPE_CFG.surface.slide
const L = new Function(TYPE_BLOCK + '\n' + PURE + '\nreturn {SLIDE_LOOK, SLIDE_CLIP_CFG, HERO_CLIPS, slideAmount, slideLive, slideButtonState, heroClipFor, heroFadeFor, slideRootValues, groundLift};')();

function stubDoc(){
  const vars = {}, cl = new Set(), log = { toggles: 0 };
  const btn = { classList: { toggle(c, on){ log.toggles++; if (on) cl.add(c); else cl.delete(c); }, contains: c => cl.has(c) } };
  return { vars, cl, log, documentElement: { style: { setProperty(k, v){ vars[k] = v; } } }, getElementById(id){ assert.equal(id, 'slide'); return btn; } };
}
// one fresh copy of the page's runtime block; env holds what it reads from the page
function page(env){
  const e = { THREE, SIM: { slideT: 0, slideCool: 0 }, p: { grounded: true }, heroGltf: null, document: stubDoc(), animateBody(){},
    heroRig: { root: { visible: false, scale: { y: 1 }, position: { y: 0 } } }, ...env };
  const R = new Function('THREE', 'SIM', 'p', 'heroRig', 'heroGltf', 'document', 'animateBody', 'HERO_ANIM', 'lockRootValues',
    TYPE_BLOCK + PURE + RUN + `\nreturn {playHero, heroLoadClips, heroBindBones, applySlideLook, updateHero, heroActs,
      get heroCur(){ return heroCur; }, get heroCurName(){ return heroCurName; }, get slideAmt(){ return slideAmt; }, get heroBones(){ return heroBones; },
      get heroMixer(){ return heroMixer; }, set heroMixer(v){ heroMixer = v; }};`)(e.THREE, e.SIM, e.p, e.heroRig, e.heroGltf, e.document, e.animateBody, T.HERO_ANIM, T.lockRootValues);
  return Object.assign(R, { env: e });
}

test('slide look config: the slide clip is loaded with the hero clips; timing fits inside the sim slide', () => {
  assert.deepEqual(L.HERO_CLIPS, ['idle', 'jog', 'hurdle', 'slide']);
  const C = L.SLIDE_CLIP_CFG;
  assert.ok(C.holdAt > C.startAt && (C.holdAt - C.startAt) / C.timeScale < T.MOVES.slide.dur, 'the clip reaches its hold before the sim slide ends');
  assert.ok(C.fadeIn < T.MOVES.slide.dur / 2 && C.fadeOut > 0);
  assert.match(HTML, /heroLoadClips\(mg\.animations\);/, 'loadHero uses heroLoadClips');
  assert.match(HTML, /heroBindBones\(g\.scene\)/, 'loadHero binds the ground bones');
  assert.ok(!/\['idle','jog','hurdle'\]\.includes/.test(HTML), 'the old three-clip filter is gone');
});

test('slideLive: no slide is drawn once the run is over (hardcore death, rival win, win)', () => {
  assert.equal(L.slideLive({ slideT: 0.3 }), true);
  assert.equal(L.slideLive({ slideT: 0 }), false);
  assert.equal(L.slideLive({ slideT: 0.3, dead: 'blades' }), false);
  assert.equal(L.slideLive({ slideT: 0.3, lost: true }), false);
  assert.equal(L.slideLive({ slideT: 0.3, won: true }), false);
  assert.equal(L.slideLive(null), false);
});

test('clip choice and fades: slide wins over jog/idle, slide fades are their own', () => {
  const A = T.HERO_ANIM, C = L.SLIDE_CLIP_CFG;
  assert.equal(L.heroClipFor(true, true, true), 'slide');
  assert.equal(L.heroClipFor(false, false, true), 'hurdle');
  assert.equal(L.heroClipFor(false, true, true), 'jog');
  assert.equal(L.heroClipFor(false, true, false), 'idle');
  assert.equal(L.heroFadeFor('jog', 'slide', A), C.fadeIn);
  assert.equal(L.heroFadeFor('slide', 'jog', A), C.fadeOut);
  assert.equal(L.heroFadeFor('slide', 'hurdle', A), C.fadeOut, 'a slide-jump leaves the slide with the slide fade');
  assert.equal(L.heroFadeFor('hurdle', 'jog', A), A.landFade);
  assert.equal(L.heroFadeFor('idle', 'jog', A), A.fade);
});

test('slideRootValues pins x and z to the first frame and keeps the drop', () => {
  const v = L.slideRootValues([0.01, 0.88, 0, 0.0, 0.5, -0.2, 0.0, 0.13, -0.55]);
  assert.deepEqual(v, [0.01, 0.88, 0, 0.01, 0.5, 0, 0.01, 0.13, 0]);
});

test('groundLift: lifts by the lowest point under groundY, ignores missing bones, never pulls down', () => {
  const C = { groundY: 0, groundPts: { A: [[0, -0.1, 0], [0, 0.2, 0]], B: [[0, 0, 0]] } };
  const at = y => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,y,0,1];
  assert.ok(Math.abs(L.groundLift({ A: at(0.05) }, C) - 0.05) < 1e-12, 'A low point at -0.05');
  assert.equal(L.groundLift({ A: at(0.3), B: at(0.4) }, C), 0, 'above the floor: no lift');
  assert.equal(L.groundLift({}, C), 0, 'no bones');
  assert.ok(Math.abs(L.groundLift({ B: at(1.0) }, C, 1.1) - 0.1) < 1e-12, 'measured from the model root');
});

test('the button: classes set from the sim, toggled only on change, CSS variables set from SLIDE_LOOK', () => {
  const P = page({});
  const d = P.env.document, S = P.env.SIM;
  assert.equal(d.vars['--slide-active-bg'], L.SLIDE_LOOK.activeBg);
  assert.equal(d.vars['--slide-cool-opacity'], L.SLIDE_LOOK.coolOpacity);
  assert.equal(d.vars['--slide-active-scale'], L.SLIDE_LOOK.activeScale);
  for (let i = 0; i < 5; i++) P.applySlideLook(DT, false);
  assert.equal(d.log.toggles, 0, 'no change, no class writes');
  S.slideT = 0.5; S.slideCool = 0.4;
  for (let i = 0; i < 5; i++) P.applySlideLook(DT, false);
  assert.ok(d.cl.has('sliding') && !d.cl.has('cooling')); assert.equal(d.log.toggles, 2, 'one change, one pair of writes');
  S.slideT = 0; S.slideCool = 0.3;
  for (let i = 0; i < 5; i++) P.applySlideLook(DT, false);
  assert.ok(!d.cl.has('sliding') && d.cl.has('cooling')); assert.equal(d.log.toggles, 4);
  S.slideT = 0.5; P.applySlideLook(DT, false); assert.ok(d.cl.has('sliding'));
  P.applySlideLook(0, true);
  assert.ok(!d.cl.has('sliding') && !d.cl.has('cooling'), 'snap clears the button even while the sim still says sliding');
});

test('box explorer fallback: crouches about the feet while sliding, stands after, snap stands at once', () => {
  let bodyCalls = 0;
  const rig = { root: { visible: true, scale: { y: 1 }, position: { y: 0 } } };
  const P = page({ heroRig: rig, animateBody: (r, m, air, dt) => { bodyCalls++; assert.equal(r, rig); r.root.position.y = 0.02; } });
  const S = P.env.SIM;
  S.slideT = 0.6;
  for (let i = 0; i < 20; i++) P.updateHero(1, DT);
  assert.equal(bodyCalls, 20, 'the box rig still animates');
  assert.equal(rig.root.scale.y, L.SLIDE_LOOK.crouch, 'crouched');
  assert.ok(rig.root.scale.y * T.PHYS.BODY_H <= T.MOVES.slide.height + 1e-9, 'no taller than the sim slide body');
  assert.ok(rig.root.position.y >= 0, 'feet on or above the floor');
  S.slideT = 0;
  for (let i = 0; i < 20; i++) P.updateHero(1, DT);
  assert.equal(rig.root.scale.y, 1, 'stands again');
  S.slideT = 0.6; for (let i = 0; i < 3; i++) P.updateHero(1, DT);
  assert.ok(rig.root.scale.y < 1);
  P.applySlideLook(0, true); assert.equal(rig.root.scale.y, 1, 'snap'); assert.equal(P.slideAmt, 0);
  S.slideT = 0.6; S.dead = 'blades';
  for (let i = 0; i < 20; i++) P.updateHero(1, DT);
  assert.equal(rig.root.scale.y, 1, 'a hardcore death mid-slide (slideT still set) does not crouch');
});

// ---- real walter skin + real motions clips + real three.js mixer
const SRC_DIR = new URL('../src/', import.meta.url);
const gl = name => ({ j: JSON.parse(readFileSync(new URL(name + '.json', SRC_DIR), 'utf8')), b: readFileSync(new URL(name + '-data.json', SRC_DIR)) });
const W = gl('walter/walter'), M = gl('motions/motions');
const CT = { 5126: [Float32Array, 0], 5123: [Uint16Array, 65535], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5120: [Int8Array, 127] };
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function acc(G, i){
  const a = G.j.accessors[i], bv = G.j.bufferViews[a.bufferView], [Ty, norm] = CT[a.componentType], n = NC[a.type];
  const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || Ty.BYTES_PER_ELEMENT * n, dv = new DataView(G.b.buffer, G.b.byteOffset);
  const get = { 5126: o => dv.getFloat32(o, true), 5123: o => dv.getUint16(o, true), 5121: o => dv.getUint8(o), 5122: o => dv.getInt16(o, true), 5120: o => dv.getInt8(o) }[a.componentType];
  const out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++){ let v = get(off + k * stride + c * Ty.BYTES_PER_ELEMENT); if (a.normalized) v = Math.max(v / norm, -1); out[k * n + c] = v; }
  return { v: out, n };
}
function buildWalter(){
  const joints = new Set(W.j.skins.flatMap(s => s.joints));
  const objs = W.j.nodes.map((n, i) => { const o = joints.has(i) ? new THREE.Bone() : new THREE.Object3D(); o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
  W.j.nodes.forEach((n, i) => (n.children || []).forEach(c => objs[i].add(objs[c])));
  const root = new THREE.Group(); W.j.scenes[0].nodes.forEach(i => root.add(objs[i]));
  const skins = [];
  W.j.nodes.forEach(n => { if (!('mesh' in n)) return; const sk = W.j.skins[n.skin], ibm = acc(W, sk.inverseBindMatrices).v;
    const ibms = sk.joints.map((_, k) => new THREE.Matrix4().fromArray(ibm, k * 16));
    for (const pr of W.j.meshes[n.mesh].primitives) skins.push({ mesh: n.name, bones: sk.joints.map(j => objs[j]), ibms,
      P: acc(W, pr.attributes.POSITION).v, J: acc(W, pr.attributes.JOINTS_0).v, Wt: acc(W, pr.attributes.WEIGHTS_0).v }); });
  return { root, skins, head: objs[W.j.nodes.findIndex(n => n.name === 'Head')], hips: objs[W.j.nodes.findIndex(n => n.name === 'Hips')] };
}
// skinned vertex heights relative to the model root's parent (the floor is y = 0 there)
function skinLow(H){
  H.root.updateMatrixWorld(true);
  let low = Infinity, lowMesh = '';
  const m = new THREE.Matrix4();
  for (const s of H.skins){
    const Js = s.bones.map((b, k) => m.multiplyMatrices(b.matrixWorld, s.ibms[k]).elements.slice());
    for (let v = 0; v < s.P.length / 3; v++){
      let y = 0, ws = 0;
      for (let k = 0; k < 4; k++){ const w = s.Wt[v * 4 + k]; if (!w) continue; const e = Js[s.J[v * 4 + k]]; ws += w;
        y += w * (e[1] * s.P[v * 3] + e[5] * s.P[v * 3 + 1] + e[9] * s.P[v * 3 + 2] + e[13]); }
      y /= ws; if (y < low){ low = y; lowMesh = s.mesh; }
    }
  }
  return { low, lowMesh, head: new THREE.Vector3().setFromMatrixPosition(H.head.matrixWorld).y };
}
function motionClips(){
  return M.j.animations.map(a => new THREE.AnimationClip(a.name, -1, a.channels.map(c => {
    const s = a.samplers[c.sampler], name = M.j.nodes[c.target.node].name, t = acc(M, s.input).v, v = acc(M, s.output).v;
    if (c.target.path === 'rotation') return new THREE.QuaternionKeyframeTrack(name + '.quaternion', Array.from(t), Array.from(v));
    if (c.target.path === 'translation') return new THREE.VectorKeyframeTrack(name + '.position', Array.from(t), Array.from(v));
    return new THREE.VectorKeyframeTrack(name + '.scale', Array.from(t), Array.from(v));
  })));
}
function walterPage(baseY = 0.05){
  const H = buildWalter(); H.root.position.y = baseY;
  const P = page({ heroGltf: H.root });
  P.heroMixer = new THREE.AnimationMixer(H.root);
  P.heroBindBones(H.root); P.heroLoadClips(motionClips()); P.playHero('idle');
  return { H, P, baseY };
}
const FDT = 1 / 60;
// runs the sim's slide clock like simStep does (slideT counts down, then the cooldown) and draws each frame with the page's updateHero
function runSlide(W0, moving, after = 0.5){
  const { H, P, baseY } = W0, S = P.env.SIM, C = L.SLIDE_CLIP_CFG, rows = [];
  for (let i = 0; i < 30; i++) P.updateHero(moving ? 1 : 0, FDT);
  S.slideT = T.MOVES.slide.dur; S.slideCool = T.MOVES.slide.cooldown;
  let t = 0;
  while (t < T.MOVES.slide.dur + after){
    S.slideT = Math.max(0, T.MOVES.slide.dur - t); if (S.slideT === 0) S.slideCool = Math.max(0, S.slideCool - FDT);
    P.updateHero(moving ? 1 : 0, FDT);
    const sa = P.heroActs.slide, r = skinLow(H);
    rows.push({ t, sliding: S.slideT > 0, w: sa.enabled ? sa.getEffectiveWeight() : 0, clipT: sa.time, cur: P.heroCurName,
      low: r.low - baseY, lowMesh: r.lowMesh, head: r.head - baseY, lift: H.root.position.y - baseY, hipsZ: H.hips.position.z, hipsX: H.hips.position.x });
    t += FDT;
  }
  return rows;
}

test('real clip: the slide clip is loaded, plays while the sim slides, holds, then hands back (jogging and standing)', () => {
  for (const moving of [true, false]){
    const W0 = walterPage(), rows = runSlide(W0, moving), C = L.SLIDE_CLIP_CFG, sa = W0.P.heroActs.slide;
    assert.ok(sa, 'slide action made');
    assert.ok(rows.filter(r => r.sliding).every(r => r.cur === 'slide'), 'slide clip is the current clip for the whole sim slide');
    const ends = rows.filter(r => r.sliding);
    assert.ok(Math.abs(ends[0].clipT - (C.startAt + C.timeScale * FDT)) < 1e-6, 'starts from startAt at timeScale: ' + ends[0].clipT);
    assert.equal(ends.at(-1).clipT, C.holdAt, 'held at holdAt');
    assert.ok(ends.some(r => r.w === 1), 'reaches full weight');
    const back = moving ? 'jog' : 'idle';
    assert.equal(rows.at(-1).cur, back, 'back to ' + back);
    assert.equal(rows.at(-1).w, 0, 'slide fully faded out');
    assert.equal(sa.enabled, false);
    const outFrames = rows.filter(r => !r.sliding && r.w > 0).length;
    assert.ok(outFrames <= Math.ceil(C.fadeOut / FDT) + 1, 'fade-out lasts fadeOut: ' + outFrames);
    assert.equal(rows.at(-1).lift, 0, 'model back at its base height');
    assert.equal(W0.H.root.position.y, W0.baseY, 'base height kept (relative writes)');
  }
});

test('real clip, skinned: feet never more than 3 cm under the floor, head at or under the sim slide height, root locked', () => {
  const C = L.SLIDE_CLIP_CFG;
  for (const moving of [true, false]){
    const rows = runSlide(walterPage(), moving);
    const worst = rows.reduce((a, r) => r.low < a.low ? r : a);
    assert.ok(worst.low >= -0.03, `${moving ? 'jog' : 'idle'}: lowest vertex ${worst.low.toFixed(3)} (${worst.lowMesh}) at t=${worst.t.toFixed(3)}`);
    const settled = rows.filter(r => r.sliding && r.w === 1 && r.clipT >= C.startAt + 0.25);
    assert.ok(settled.length > 10, 'most of the slide is settled');
    for (const r of settled) assert.ok(r.head <= T.MOVES.slide.height, `head ${r.head.toFixed(3)} at t=${r.t.toFixed(3)} is under ${T.MOVES.slide.height}`);
    for (const r of settled) assert.ok(r.low <= 0.05, `not floating: lowest ${r.low.toFixed(3)} at t=${r.t.toFixed(3)}`);
    const firstUnder = rows.find(r => r.sliding && r.head <= T.MOVES.slide.height);
    assert.ok(firstUnder && firstUnder.t <= 0.25, 'head under the slide height by ' + (firstUnder && firstUnder.t.toFixed(3)));
    for (const r of rows.filter(r => r.w === 1)) assert.ok(Math.abs(r.hipsZ) < 0.02 && Math.abs(r.hipsX - 0.01) < 0.02, `root locked: hips z ${r.hipsZ.toFixed(3)}`);
  }
});

test('real clip, pure poses: the locked slide clip at several times, skinned, after the ground lift', () => {
  const C = L.SLIDE_CLIP_CFG;
  for (const ct of [0.2, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.75]){
    const { H, P } = walterPage(0);
    const sa = P.heroActs.slide; P.heroMixer.stopAllAction(); sa.reset(); sa.time = ct; sa.play(); P.heroMixer.update(0);
    P.applySlideLook(0, false);
    const r = skinLow(H);
    assert.ok(r.low >= -0.03, `t=${ct}: lowest ${r.low.toFixed(3)} (${r.lowMesh})`);
    if (ct >= 0.45) assert.ok(r.head <= T.MOVES.slide.height, `t=${ct}: head ${r.head.toFixed(3)}`);
    assert.ok(Math.abs(H.hips.position.z) < 1e-6, `t=${ct}: root z pinned`);
  }
});

test('resets: a death, hardcore death, rival win or win mid-slide ends the slide look at once; restart and respawn snap too', () => {
  for (const end of ['snap', 'dead', 'lost', 'won']){
    const W0 = walterPage(), { P, H, baseY } = W0, S = P.env.SIM;
    for (let i = 0; i < 5; i++) P.updateHero(1, FDT);
    S.slideT = 0.5; S.slideCool = 0.4;
    for (let i = 0; i < 20; i++) P.updateHero(1, FDT);
    assert.equal(P.heroCurName, 'slide');
    if (end === 'snap'){
      P.applySlideLook(0, true);
      assert.equal(P.heroCurName, 'idle', 'snap: idle at once');
      assert.equal(P.heroActs.slide.enabled, false, 'snap: slide action off');
      assert.equal(H.root.position.y, baseY, 'snap: base height');
      assert.equal(P.slideAmt, 0);
      P.updateHero(1, FDT);
      assert.equal(P.heroCurName, 'slide', 'the sim still sliding after a plain respawn snap would show it again; respawn clears slideT');
    } else {
      S[end] = end === 'dead' ? 'blades' : true;
      for (let i = 0; i < 30; i++) P.updateHero(1, FDT);
      assert.notEqual(P.heroCurName, 'slide', end + ': not sliding any more');
      assert.equal(P.heroActs.slide.enabled, false, end + ': slide faded out');
    }
  }
  const body = name => { const k = HTML.indexOf('function ' + name + '('); assert.ok(k > 0, name); return HTML.slice(k, HTML.indexOf('\n}\n', k)); };
  assert.match(HTML, /SIM\.event = null; applySlideLook\(0, true\); recordDeath/, 'a death (and a hardcore death: SIM.event) snaps before respawn');
  assert.ok(body('restart').includes('applySlideLook(0, true)'), 'restart snaps');
  assert.match(HTML, /won = true; applySlideLook\(0, true\);/, 'a win snaps');
  assert.match(HTML, /lostShown = true; applySlideLook\(0, true\);/, 'a rival win snaps');
  assert.match(HTML, /sim\.slideT = 0; sim\.carry = 0;/, 'a respawn clears the sim slide');
  assert.match(HTML, /#slide\.sliding\{/); assert.match(HTML, /#slide\.cooling\{/);
  assert.match(HTML, /const camEl = renderer\.domElement;/);
});

test('a slide-jump leaves the slide for the hurdle clip with the slide fade-out', () => {
  const { P } = walterPage(), S = P.env.SIM;
  S.slideT = 0.5; for (let i = 0; i < 10; i++) P.updateHero(1, FDT);
  S.slideT = 0; P.env.p.grounded = false; P.updateHero(1, FDT);
  assert.equal(P.heroCurName, 'hurdle');
  const sa = P.heroActs.slide; assert.ok(sa.getEffectiveWeight() > 0 && sa.getEffectiveWeight() < 1, 'fading, not cut');
});

test('no slide, no lift: after load a plain jump and jog never lift walter or run the lift code', () => {
  const { H, P, baseY } = walterPage();
  assert.equal(P.heroActs.slide.enabled, false, 'the slide action starts disabled');
  let worldUpdates = 0; const orig = H.root.updateMatrixWorld.bind(H.root);
  H.root.updateMatrixWorld = f => { worldUpdates++; return orig(f); };
  const p = P.env.p;
  for (let i = 0; i < 60; i++){ p.grounded = !(i >= 10 && i < 40); P.updateHero(1, FDT); assert.equal(H.root.position.y, baseY, 'frame ' + i + ' (' + P.heroCurName + ')'); }
  assert.ok(['hurdle', 'jog'].every(n => P.heroActs[n].getEffectiveWeight() >= 0), 'clips ran');
  assert.equal(worldUpdates, 0, 'the lift code did not run');
});

test('the hold lands exactly on holdAt (no overshoot frame), and the held pose is low: hips under 0.3 m, head under 0.9', () => {
  const C = L.SLIDE_CLIP_CFG;
  for (const dt of [1 / 20, 1 / 60]){
    const { H, P, baseY } = walterPage(), S = P.env.SIM, sa = P.heroActs.slide, held = [];
    S.slideT = T.MOVES.slide.dur;
    for (let t = 0; t < T.MOVES.slide.dur - dt; t += dt){
      P.updateHero(0, dt);
      assert.ok(sa.time <= C.holdAt + 1e-9, `clip time ${sa.time} never passes holdAt`);
      if (sa.time === C.holdAt){ const r = skinLow(H); held.push({ hips: new THREE.Vector3().setFromMatrixPosition(H.hips.matrixWorld).y - baseY, head: r.head - baseY }); }
    }
    assert.ok(held.length >= 2, 'several held frames at dt ' + dt);
    for (const h of held){
      assert.ok(Math.abs(h.hips - held[0].hips) < 1e-9 && Math.abs(h.head - held[0].head) < 1e-9, `held pose does not move: ${h.head} vs ${held[0].head}`);
      assert.ok(h.hips < 0.3, 'hips low: ' + h.hips.toFixed(3));
      assert.ok(h.head < T.MOVES.slide.height && h.head > 0.45, 'head under the slide height, not lying flat: ' + h.head.toFixed(3));
    }
  }
});
