// Loads the game's generator block (docs/obstacle_rules.md section 4.1) into Node.
// TOMB_SRC can point at another copy of the page; the default is src/index.html.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = process.env.TOMB_SRC || join(ROOT, 'src', 'index.html');
export const BEGIN = '// ==== LEVEL GEN BEGIN ====';
export const END = '// ==== LEVEL GEN END ====';

export const KINDS = ['stones', 'blades', 'lava', 'spikes', 'log', 'bridge', 'timed_stones', 'arrows', 'jets', 'blocks', 'sliding_wall', 'boulder'];
export const MIN_LEVEL = { stones: 2, blades: 2, lava: 3, spikes: 3, jets: 4, log: 4, bridge: 5, timed_stones: 5, arrows: 6, blocks: 7, sliding_wall: 8, boulder: 9 };
export const TIMED = ['spikes', 'jets', 'arrows', 'blocks'];

export function pageSource() { return readFileSync(SRC, 'utf8'); }

export function genBlock(html = pageSource()) {
  const a = html.indexOf(BEGIN), b = html.indexOf(END);
  if (a < 0 || b < 0 || b < a) throw new Error('generator block markers not found in ' + SRC);
  return html.slice(a + BEGIN.length, b);
}

let cached = null;
export function loadTomb() {
  if (cached) return cached;
  const block = genBlock();
  // shadow browser globals so a stray use fails loudly instead of reading Node's
  const shadow = 'const document = undefined, window = undefined, location = undefined, localStorage = undefined, THREE = undefined, performance = undefined;\n';
  const T = new Function(shadow + block + '\nreturn TOMB;')();
  cached = T;
  return T;
}

// room frame helpers
export const W = (R, u, v) => ({ x: R.O.x + R.dir.x * u + R.perp.x * v, z: R.O.z + R.dir.z * u + R.perp.z * v });
export const toLocal = (R, x, z) => {
  const dx = x - R.O.x, dz = z - R.O.z;
  return { u: dx * R.dir.x + dz * R.dir.z, v: dx * R.perp.x + dz * R.perp.z };
};
export function worldRect(R, u0, u1, v0, v1) {
  const pts = [W(R, u0, v0), W(R, u1, v0), W(R, u0, v1), W(R, u1, v1)];
  return { x0: Math.min(...pts.map(p => p.x)), x1: Math.max(...pts.map(p => p.x)), z0: Math.min(...pts.map(p => p.z)), z1: Math.max(...pts.map(p => p.z)) };
}
export const hazardRect = (lv, h) => worldRect(lv.rooms[h.room], h.u0, h.u1, h.v0, h.v1);
export const rectsOverlap = (a, b, pad = 0) => a.x0 < b.x1 - pad && b.x0 < a.x1 - pad && a.z0 < b.z1 - pad && b.z0 < a.z1 - pad;
export const inRect = (r, x, z, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

export function segPointDist(ax, az, bx, bz, px, pz) {
  const vx = bx - ax, vz = bz - az, wx = px - ax, wz = pz - az;
  const L = vx * vx + vz * vz || 1;
  const h = Math.max(0, Math.min(1, (wx * vx + wz * vz) / L));
  return Math.hypot(wx - vx * h, wz - vz * h);
}

// openings between rooms, the same rule the generator used before the registry
export function opensInto(a, b) {
  const g = 0.35;
  const ix = Math.min(a.x1 + g, b.x1) - Math.max(a.x0 - g, b.x0);
  const iz = Math.min(a.z1 + g, b.z1) - Math.max(a.z0 - g, b.z0);
  return ix > 0 && iz > 0 && Math.max(ix, iz) >= 1.5 && Math.min(ix, iz) <= 1.0;
}
