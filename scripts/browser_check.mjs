// T9 browser smoke (docs/obstacle_rules.md): builds the page, opens every obstacle's test level and a few
// generated levels in headless Chrome, fails on console errors or too few frames, and writes
// build/shots/*.png plus build/contact_sheet.png for J. Usage: node scripts/browser_check.mjs
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const KINDS = { stones: 2, blades: 2, lava: 3, spikes: 3, jets: 4, log: 4, bridge: 5, timed_stones: 5, arrows: 6, blocks: 7, sliding_wall: 8, boulder: 9 };
const b = spawnSync('node', [join(root, 'scripts', 'build_live.mjs')], { stdio: 'inherit' });
if (b.status !== 0) process.exit(1);
const page = readFileSync(join(root, 'build', 'tomb_run.html'));
const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(page); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const shots = join(root, 'build', 'shots');
rmSync(shots, { recursive: true, force: true }); mkdirSync(shots, { recursive: true });

const chrome = ['google-chrome', '--headless=new', '--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=390,844', '--virtual-time-budget=8000', '--enable-logging=stderr', '--v=0'];
const targets = [
  ...Object.entries(KINDS).map(([k, N]) => ({ name: k, q: `?test=${k}&level=${N}&seed=1&shot=1`, kind: k })),
  ...[1, 2, 5, 10, 20].map(N => ({ name: `level_${N}`, q: `?level=${N}&seed=7&shot=1`, minHazards: N >= 2 ? 1 : 0 }))
];
const failures = [];
for (const t of targets) {
  const r = spawnSync(chrome[0], [...chrome.slice(1), '--dump-dom', base + t.q], { encoding: 'utf8', timeout: 120000, maxBuffer: 64 << 20 });
  const errs = (r.stderr || '').split('\n').filter(l => /:CONSOLE/.test(l) && (/ERROR:CONSOLE/.test(l) || /Uncaught/.test(l)));
  const tag = ((r.stdout || '').match(/<html[^>]*>/) || [''])[0];
  const attr = n => (tag.match(new RegExp(`data-${n}="([^"]*)"`)) || [])[1];
  const frames = +attr('frames') || 0, hazards = +attr('hazards') || 0, kinds = (attr('kinds') || '').split(',');
  const bad = [];
  if (errs.length) bad.push('console errors: ' + errs.map(e => e.replace(/^.*CONSOLE[^\]]*\] /, '')).join(' | '));
  if (frames < 30) bad.push(`only ${frames} frames drawn`);
  if (t.kind && !kinds.includes(t.kind)) bad.push(`kinds is "${attr('kinds')}", expected ${t.kind}`);
  if (t.minHazards && hazards < t.minHazards) bad.push(`${hazards} hazards`);
  spawnSync(chrome[0], [...chrome.slice(1), `--screenshot=${join(shots, t.name + '.png')}`, base + t.q], { timeout: 120000 });
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${t.name} frames=${frames} hazards=${hazards}${bad.length ? ' : ' + bad.join('; ') : ''}`);
  if (bad.length) failures.push(t.name);
}
server.close();
spawnSync('montage', [join(shots, '*.png'), '-tile', '6x', '-geometry', '195x422+4+4', '-label', '%t', join(root, 'build', 'contact_sheet.png')], { shell: false });
console.log('contact sheet: build/contact_sheet.png');
if (failures.length) { console.log('browser check FAILED: ' + failures.join(', ')); process.exit(1); }
console.log('browser check OK');
