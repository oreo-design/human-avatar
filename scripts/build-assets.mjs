// Builds every published asset from the Paper export snapshot:
//   avatars/<size>/<id>.<format>, manifest.json, src/data.ts, docs/preview.jpg
// Originals are read from .cache/originals (see scripts/download.mjs).
// Usage: node scripts/build-assets.mjs [--force]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { rgbaToThumbHash } from 'thumbhash';

const root = path.resolve(import.meta.dirname, '..');
const read = async (p) => JSON.parse(await fs.readFile(path.join(root, p), 'utf8'));
const source = await read('scripts/source/paper-export.json');
const catalog = await read('scripts/source/catalog.json');
const pkg = await read('package.json');
const force = process.argv.includes('--force');

export const SIZES = [128, 256, 512, 1024];
export const FORMATS = ['avif', 'webp'];
const MASTER = 1024;
const DIGITAL_SOURCE_TYPE = 'http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia';

const xmp = (id) => `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
 <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
  <rdf:Description rdf:about=""
    xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/"
    xmlns:dc="http://purl.org/dc/elements/1.1/"
    xmlns:xmpRights="http://ns.adobe.com/xap/1.0/rights/"
    Iptc4xmpExt:DigitalSourceType="${DIGITAL_SOURCE_TYPE}"
    xmpRights:Marked="False"
    xmpRights:WebStatement="https://creativecommons.org/publicdomain/zero/1.0/">
   <dc:title><rdf:Alt><rdf:li xml:lang="x-default">Human Avatar ${id}</rdf:li></rdf:Alt></dc:title>
   <dc:description><rdf:Alt><rdf:li xml:lang="x-default">Synthetic portrait generated with an OpenAI GPT image model. Depicts no real person.</rdf:li></rdf:Alt></dc:description>
   <dc:rights><rdf:Alt><rdf:li xml:lang="x-default">CC0 1.0 Universal (public domain dedication)</rdf:li></rdf:Alt></dc:rights>
  </rdf:Description>
 </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

/** Square crop that reproduces the Paper component: background-size cover × zoom, background-position x/y. */
async function squareMaster(ulid, look) {
  const file = path.join(root, '.cache/originals', `${ulid}.png`);
  const { width: w, height: h } = await sharp(file).metadata();
  const c = source.crop[look] ?? { zoom: 1, x: 0.5, y: 0.5 };
  const scale = Math.max(MASTER / w, MASTER / h) * c.zoom;
  const sw = Math.max(MASTER, Math.round(w * scale));
  const sh = Math.max(MASTER, Math.round(h * scale));
  const left = Math.round((sw - MASTER) * c.x);
  const top = Math.round((sh - MASTER) * c.y);
  return sharp(file).resize(sw, sh).extract({ left, top, width: MASTER, height: MASTER }).removeAlpha().toColourspace('srgb').png().toBuffer();
}

const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** Average color of the outer ring of the frame: what sits behind the circular crop's edge. */
async function backdropColor(master) {
  const n = 24;
  const { data } = await sharp(master).resize(n, n).raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, k = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (x > 1 && x < n - 2 && y > 1 && y < n - 2) continue;
    if (y > n * 0.6) continue; // shoulders and clothing dominate the bottom edge
    const i = (y * n + x) * 3; r += data[i]; g += data[i + 1]; b += data[i + 2]; k++;
  }
  return hex(r / k, g / k, b / k);
}

async function thumbhash(master) {
  const { data, info } = await sharp(master).resize(64, 64).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return Buffer.from(rgbaToThumbHash(info.width, info.height, data)).toString('base64');
}

const exists = (p) => fs.access(p).then(() => true, () => false);

const collections = catalog.collections;
const collectionById = Object.fromEntries(collections.map((c) => [c.id, c]));
const counters = Object.fromEntries(collections.map((c) => [c.id, 0]));
const lightPhrase = { natural: 'natural light', soft: 'soft light', hard: 'hard light', flash: 'direct flash', dappled: 'dappled light', 'golden-hour': 'golden-hour light', 'low-key': 'low-key light', window: 'window light', backlit: 'backlight', rim: 'rim light', flat: 'flat color' };
const tonePhrase = { color: 'color', monochrome: 'black-and-white', duotone: 'blue duotone', illustrated: 'illustrated' };

const avatars = [];
const masters = [];
for (const [i, [look, portrait]] of source.picks.entries()) {
  const meta = catalog.looks[look];
  if (!meta) throw new Error(`No catalog entry for look ${look}`);
  const ulid = source.looks[look][portrait - 1];
  const collection = meta.collection;
  const id = `${collection}-${String(++counters[collection]).padStart(2, '0')}`;
  const master = await squareMaster(ulid, look);
  masters.push(master);

  for (const size of SIZES) {
    await fs.mkdir(path.join(root, 'avatars', String(size)), { recursive: true });
    for (const format of FORMATS) {
      const out = path.join(root, 'avatars', String(size), `${id}.${format}`);
      if (!force && (await exists(out))) continue;
      let img = sharp(master).resize(size, size, { kernel: 'lanczos3' }).withXmp(xmp(id));
      img = format === 'avif' ? img.avif({ quality: size >= 512 ? 58 : 62, effort: 6 }) : img.webp({ quality: size >= 512 ? 82 : 86, effort: 6 });
      await img.toFile(out);
    }
  }

  avatars.push({
    id,
    collection,
    order: i + 1,
    tone: meta.tone,
    light: meta.light,
    setting: meta.setting,
    backdrop: await backdropColor(master),
    thumbhash: await thumbhash(master),
    alt: `AI-generated ${tonePhrase[meta.tone]} portrait with ${lightPhrase[meta.light]}${meta.setting === 'outdoor' ? ', outdoors' : meta.setting === 'indoor' ? ', indoors' : ''}`,
    source: { look, portrait, asset: ulid },
  });
  process.stdout.write(`\r${i + 1}/${source.picks.length} ${id}      `);
}
process.stdout.write('\n');

const manifest = {
  $schema: './schema/manifest.schema.json',
  name: pkg.name,
  version: pkg.version,
  license: 'CC0-1.0',
  generator: { vendor: 'OpenAI', model: 'GPT image', note: 'Every portrait is synthetic and depicts no real person.' },
  digitalSourceType: DIGITAL_SOURCE_TYPE,
  sizes: SIZES,
  formats: FORMATS,
  path: 'avatars/{size}/{id}.{format}',
  collections: collections.map((c) => ({ ...c, count: avatars.filter((a) => a.collection === c.id).length })),
  avatars: avatars.map(({ source: _s, ...a }) => a),
};
await fs.writeFile(path.join(root, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');

// Provenance stays in the repo, outside the public manifest.
await fs.writeFile(
  path.join(root, 'scripts/source/provenance.json'),
  JSON.stringify(Object.fromEntries(avatars.map((a) => [a.id, a.source])), null, 2) + '\n',
);

// Typed data module for the package entry point.
const lit = (v) => JSON.stringify(v);
await fs.writeFile(
  path.join(root, 'src/data.ts'),
  `// Generated by scripts/build-assets.mjs. Do not edit.
export const SIZES = ${lit(SIZES)} as const;
export const FORMATS = ${lit(FORMATS)} as const;
export const COLLECTION_IDS = ${lit(collections.map((c) => c.id))} as const;
export const AVATAR_IDS = [
${avatars.map((a) => `  ${lit(a.id)},`).join('\n')}
] as const;
export const COLLECTIONS = ${JSON.stringify(manifest.collections, null, 2)} as const;
export const AVATARS = [
${manifest.avatars.map((a) => `  ${JSON.stringify(a)},`).join('\n')}
] as const;
`,
);

// README / social preview: a dense circular grid in curated order.
const cols = 17, cell = 96, gap = 12, pad = 40;
const rows = Math.ceil(masters.length / cols);
const W = pad * 2 + cols * cell + (cols - 1) * gap;
const H = pad * 2 + rows * cell + (rows - 1) * gap;
const mask = Buffer.from(`<svg width="${cell}" height="${cell}"><circle cx="${cell / 2}" cy="${cell / 2}" r="${cell / 2}"/></svg>`);
const tiles = await Promise.all(masters.map(async (m, i) => ({
  input: await sharp(m).resize(cell, cell).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer(),
  left: pad + (i % cols) * (cell + gap),
  top: pad + Math.floor(i / cols) * (cell + gap),
})));
await fs.mkdir(path.join(root, 'docs'), { recursive: true });
await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } }).composite(tiles).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(root, 'docs/preview.jpg'));

console.log('avatars', avatars.length, Object.entries(counters).map(([k, v]) => `${k}:${v}`).join(' '));
