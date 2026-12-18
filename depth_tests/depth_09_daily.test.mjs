// depth item 9: daily seed tomb. Pure date logic in the generator block; the page wiring is checked in source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadTomb } from '../tests/helpers/tomb.mjs';

const T = loadTomb();
const HTML = readFileSync(new URL('../src/index.html', import.meta.url), 'utf8');

function addDays(ymd, n){
  const d = new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10)) + n * 86400000);
  return d.toISOString().slice(0, 10);
}

test('daily: dailySpec is deterministic, seed is yyyymmdd, level follows the day of year', () => {
  const a = T.dailySpec('2026-12-17'), b = T.dailySpec('2026-12-17');
  assert.deepEqual(a, b);
  assert.equal(a.seed, 20261217);
  assert.equal(a.level, T.DAILY.levelMin + (T.dayOfYear('2026-12-17') % T.DAILY.levelSpan));
  assert.equal(T.dayOfYear('2026-01-01'), 0);
  assert.equal(T.dayOfYear('2026-12-31'), 364);
});

test('daily: the level is always between 8 and 32, over two years including a leap year', () => {
  let day = '2027-12-31';
  for (let i = 0; i < 2 * 366; i++){
    const spec = T.dailySpec(day);
    assert.ok(spec.level >= 8 && spec.level <= 32, `${day} level ${spec.level}`);
    day = addDays(day, 1);
  }
  assert.equal(T.dailySpec('2028-02-29').level >= 8, true);
});

test('daily: generateLevel of the daily spec passes routeOK for 60 consecutive days', () => {
  let day = '2026-12-17';
  for (let i = 0; i < 60; i++){
    const spec = T.dailySpec(day);
    const lv = T.generateLevel(spec.level, spec.seed);
    assert.equal(T.routeOK(lv), true, `${day} level ${spec.level} seed ${spec.seed}`);
    day = addDays(day, 1);
  }
});

test('daily: prevDay crosses months and leap days', () => {
  assert.equal(T.prevDay('2026-01-01'), '2025-12-31');
  assert.equal(T.prevDay('2028-03-01'), '2028-02-29');
  assert.equal(T.prevDay('2026-12-17'), '2026-12-16');
});

test('daily: the streak continues only when yesterday was cleared', () => {
  let d = T.dailyUpdate(null, '2026-12-17', 83);
  assert.equal(d.streak, 1);
  d = T.dailyUpdate(d, '2026-12-18', 70);
  assert.equal(d.streak, 2);
  d = T.dailyUpdate(d, '2026-12-20', 60);
  assert.equal(d.streak, 1, 'a missed day resets the streak');
});

test('daily: a second win on the same day keeps the streak and keeps the best time', () => {
  let d = T.dailyUpdate(null, '2026-12-17', 90);
  d = T.dailyUpdate(d, '2026-12-17', 100);
  assert.equal(d.streak, 1);
  assert.equal(d.best['2026-12-17'], 90);
  d = T.dailyUpdate(d, '2026-12-17', 75);
  assert.equal(d.best['2026-12-17'], 75);
});

test('daily: share text matches the spec format', () => {
  assert.equal(T.dailyShare('2026-12-17', 3, 83, 4), 'tomb_run daily 2026-12-17 \u2b50\u2b50\u2b50 1:23 \u{1F525}4');
  assert.equal(T.dailyShare('2026-12-17', 0, 5, 1), 'tomb_run daily 2026-12-17 0:05 \u{1F525}1');
});

test('daily: the leaderboard is off by default', () => {
  assert.equal(T.LEADERBOARD.enabled, false);
});

test('daily: the page has the daily button, the daily flag, the save record and the win panel', () => {
  assert.match(HTML, /<button id="lvldaily" type="button" class="lvlbtn">Daily tomb<\/button>/);
  assert.match(HTML, /const DAILY_RUN = QS\.get\('daily'\) === '1';/);
  assert.match(HTML, /daily:\{last:'', streak:0, best:\{\}\}/);
  assert.match(HTML, /function showDaily\(d\)/);
  assert.match(HTML, /if \(!DAILY_RUN && progressWritesAllowed\(unlockState\)\) \{ try \{ localStorage\.setItem\(PROGRESS_KEY/, 'the cleared level is written off the daily run, and not while the unlock testing toggle is on (depth 32)');
});
