// Builds the self-contained game page from src/ into build/tomb_run.html.
// The page loads its glTF models with GLTFLoader; a published page must be one file, so this
// inlines each model (its JSON, binary buffer and PNG textures as data URIs) into EMBED_GLTF and
// swaps every L.load('<model>.json', ...) call for embedLoad(L, '<model>.json', ...).
// Then publish the living version with:
//   node scripts/snapshot.mjs build/tomb_run.html --project tomb_run --live --public
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src');
const OUT = join(root, 'build', 'tomb_run.html');
const PROP_NAMES = ['wooden_barrels_01', 'barrel_03', 'wooden_crate_01', 'wooden_crate_02'];   // tomb props (src/props/<name>/<name>.json, glTF with its buffer embedded)
const MODELS = ['walter/walter.json', 'amos/amos.json', 'motions/motions.json', ...PROP_NAMES.map(n => `props/${n}/${n}.json`)];

function embed(path) {
  const gltf = JSON.parse(readFileSync(join(SRC, path), 'utf8'));
  const dir = dirname(join(SRC, path));
  for (const b of gltf.buffers || []) {
    if (b.uri && !b.uri.startsWith('data:')) b.uri = 'data:application/octet-stream;base64,' + readFileSync(join(dir, b.uri)).toString('base64');
  }
  for (const im of gltf.images || []) {
    if (im.uri && !im.uri.startsWith('data:')) im.uri = (/\.jpe?g$/i.test(im.uri) ? 'data:image/jpeg;base64,' : 'data:image/png;base64,') + readFileSync(join(dir, im.uri)).toString('base64');
  }
  return gltf;
}

let html = readFileSync(join(SRC, 'index.html'), 'utf8');
const table = Object.fromEntries(MODELS.map(m => [m, embed(m)]));
const block = '<script>\nconst EMBED_GLTF = ' + JSON.stringify(table) + ';\n' +
  'function embedLoad(L, path, ok, progress, bad){ const fail = e => { console.error(e); if (bad) bad(e); }; if (!EMBED_GLTF[path]) return fail(new Error("no embedded model " + path)); const buf = new TextEncoder().encode(JSON.stringify(EMBED_GLTF[path])).buffer; L.parse(buf, "", ok, fail); }\n</script>\n';
let swaps = 0;
for (const m of MODELS) {
  const re = new RegExp("L\\.load\\('" + m.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') + "', ", 'g');
  html = html.replace(re, () => { swaps++; return "embedLoad(L, '" + m + "', "; });
}
if (/L\.load\(/.test(html)) { console.error('build: an L.load call was not swapped; every model load must use one of ' + MODELS.join(', ')); process.exit(1); }
const at = html.indexOf('</head>');
if (at < 0) { console.error('build: no </head> in src/index.html'); process.exit(1); }
html = html.slice(0, at) + block + html.slice(at);
if (!existsSync(dirname(OUT))) mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
console.log(`build: ${OUT} (${(html.length / 1e6).toFixed(1)} MB, ${swaps} model loads embedded)`);
