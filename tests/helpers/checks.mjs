// Shared placement check (docs/obstacle_rules.md R3, R4).
import assert from 'node:assert/strict';
import { segPointDist } from './tomb.mjs';

export function checkContainment(T, lv, h, where) {
  const R = lv.rooms[h.room], F = T.FAIR;
  assert.ok(R && R.type !== 'stairs' && R.type !== 'plaza', `${where}: ${h.kind} in a ${R && R.type}`);
  assert.ok(T.OBSTACLES[h.kind].roomTypes.includes(R.type), `${where}: ${h.kind} not allowed in a ${R.type}`);
  assert.ok(h.u0 < h.u1 && h.v0 < h.v1, `${where}: ${h.kind} footprint is empty`);
  assert.ok(h.v0 >= -R.w / 2 - 1e-6 && h.v1 <= R.w / 2 + 1e-6, `${where}: ${h.kind} leaves the room's width`);
  if (h.kind === 'boulder') {
    assert.equal(h.zs, 0, `${where}: boulder zs`);
    assert.ok(h.u0 >= 1 - 1e-6 && h.u1 <= R.l - 0.5 + 1e-6, `${where}: boulder runs past the hall`);
  } else {
    assert.ok(h.u0 >= h.zs + F.EDGE - 1e-6 && h.u1 <= h.zs + F.ZONE - F.EDGE + 1e-6, `${where}: ${h.kind} leaves its zone [${h.zs + F.EDGE}, ${h.zs + F.ZONE - F.EDGE}] with [${h.u0}, ${h.u1}]`);
    assert.ok(h.zs >= 1 - 1e-6 && h.zs + F.ZONE <= R.l + 1e-6, `${where}: ${h.kind} zone outside the room`);
  }
  for (const m of h.mounts || []) {
    const d = Math.min(...lv.walls.map(w => segPointDist(w[0], w[1], w[2], w[3], m.x, m.z)));
    assert.ok(d <= 0.2, `${where}: ${h.kind} mount at (${m.x.toFixed(2)}, ${m.z.toFixed(2)}) is not on a wall piece`);
  }
}

