// depth item 7: world map. The graph is connected from the start node, the main path covers levels 1-60 once each,
// side routes sit inside their biome, and a node unlocks by a cleared neighbour or (side routes) by stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const M = T.MAP;
const byId = Object.fromEntries(M.nodes.map(n => [n.id, n]));

test('depth 7 map: node ids are unique and every edge joins two real nodes', () => {
  assert.equal(new Set(M.nodes.map(n => n.id)).size, M.nodes.length);
  for (const [a, b] of M.edges) {
    assert.ok(byId[a] && byId[b], `edge ${a}-${b}`);
  }
  assert.ok(M.nodes.length >= 15 && M.nodes.length <= 25, `${M.nodes.length} nodes`);
});

test('depth 7 map: the graph is connected from the start node s1', () => {
  const adj = {};
  for (const [a, b] of M.edges) { (adj[a] = adj[a] || []).push(b); (adj[b] = adj[b] || []).push(a); }
  const seen = new Set(['s1']), queue = ['s1'];
  while (queue.length) for (const nb of adj[queue.shift()] || []) if (!seen.has(nb)) { seen.add(nb); queue.push(nb); }
  assert.equal(seen.size, M.nodes.length, `unreached: ${M.nodes.map(n => n.id).filter(id => !seen.has(id))}`);
});

test('depth 7 map: the main path covers every level from 1 to 60 exactly once', () => {
  const count = new Array(61).fill(0);
  for (const n of M.nodes.filter(n => !n.side)) for (let N = n.levels[0]; N <= n.levels[1]; N++) count[N]++;
  for (let N = 1; N <= 60; N++) assert.equal(count[N], 1, `level ${N} on ${count[N]} main nodes`);
});

test('depth 7 map: side routes sit inside their biome and skip levels from the main path', () => {
  for (const n of M.nodes.filter(n => n.side)) {
    assert.ok(n.levels[0] <= n.levels[1]);
    const main = M.nodes.find(m => !m.side && m.biome === n.biome && m.levels[0] <= n.levels[0] && n.levels[1] <= m.levels[1]);
    assert.ok(main, `${n.id} is not inside a main node of ${n.biome}`);
  }
});

test('depth 7 map: a fresh save opens only the start node', () => {
  const st = T.mapState(0, 0);
  assert.deepEqual([...st.unlocked], ['s1']);
  assert.equal(st.cleared.size, 0);
});

test('depth 7 map: clearing a level opens the next main node, and a side route on the way', () => {
  const st = T.mapState(5, 0);
  assert.ok(st.cleared.has('s1'));
  assert.ok(st.unlocked.has('s2'), 's2 opens after s1 is cleared');
  assert.ok(st.unlocked.has('sd_s'), 'the sand side route opens from a cleared neighbour');
  assert.ok(!st.unlocked.has('j1'), 'j1 stays shut until s2 is cleared');
});

test('depth 7 map: a side route opens on its star bar even with no progress', () => {
  const side = byId.sd_s;
  assert.equal(T.mapState(0, side.stars - 1).unlocked.has('sd_s'), false);
  assert.equal(T.mapState(0, side.stars).unlocked.has('sd_s'), true);
});
