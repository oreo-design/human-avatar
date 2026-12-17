// Copies library assets into site/public and generates discovery files.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const site = path.resolve(import.meta.dirname, '..');
const root = path.resolve(site, '..');
const pub = path.join(site, 'public');
const require = createRequire(path.join(root, 'package.json'));
const sharp = require('sharp');

export const SITE_URL = (process.env.SITE_URL ?? 'https://human-avatar.bymona.dev').replace(/\/$/, '');
const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.json'), 'utf8'));

await fs.mkdir(pub, { recursive: true });
await fs.cp(path.join(root, 'avatars'), path.join(pub, 'avatars'), { recursive: true });
await fs.copyFile(path.join(root, 'manifest.json'), path.join(pub, 'manifest.json'));
await fs.mkdir(path.join(pub, 'schema'), { recursive: true });
await fs.copyFile(path.join(root, 'schema/manifest.schema.json'), path.join(pub, 'schema/manifest.schema.json'));
await fs.mkdir(path.join(pub, 'fonts'), { recursive: true });
// Subset the variable fonts to what an English page needs (keeps the weight axis).
const { default: subsetFont } = await import(path.join(site, 'node_modules/subset-font/index.js'));
const GLYPHS = [[0x20, 0x7e], [0xa0, 0xff], [0x2013, 0x2014], [0x2018, 0x201d], [0x2026, 0x2026], [0x2190, 0x2193], [0x2197, 0x2197], [0x2713, 0x2713]]
  .flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCodePoint(a + i)))
  .join('');
for (const f of ['geist-sans/Geist-Variable.woff2', 'geist-mono/GeistMono-Variable.woff2']) {
  const src = await fs.readFile(path.join(site, 'node_modules/geist/dist/fonts', f));
  const out = await subsetFont(src, GLYPHS, { targetFormat: 'woff2' });
  await fs.writeFile(path.join(pub, 'fonts', path.basename(f)), out);
  console.log('font', path.basename(f), `${Math.round(src.length / 1024)}kB -> ${Math.round(out.length / 1024)}kB`);
}

// Favicon: one of the library's own faces (Bold collection), chosen because it still
// reads at 16px — flat yellow ground, dark bob and glasses, frontal.
const FAVICON_ID = 'bold-12';
const faviconSrc = path.join(root, 'avatars/1024', `${FAVICON_ID}.webp`);
const circle = (n) => Buffer.from(`<svg width="${n}" height="${n}"><circle cx="${n / 2}" cy="${n / 2}" r="${n / 2}"/></svg>`);
const roundIcon = (n) => sharp(faviconSrc).resize(n, n, { kernel: 'lanczos3' }).composite([{ input: circle(n), blend: 'dest-in' }]).png({ compressionLevel: 9 }).toBuffer();
await fs.rm(path.join(pub, 'favicon.svg'), { force: true });
await fs.writeFile(path.join(pub, 'icon-192.png'), await roundIcon(192));
// iOS masks the tile itself, so the touch icon is full-bleed
await sharp(faviconSrc).resize(180, 180, { kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toFile(path.join(pub, 'apple-touch-icon.png'));
// favicon.ico with PNG-encoded 16/32/48 entries (ICO allows embedded PNG since Vista)
{
  const sizes = [16, 32, 48];
  const pngs = await Promise.all(sizes.map(roundIcon));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((n, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(n, e); header.writeUInt8(n, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(pngs[i].length, e + 8); header.writeUInt32LE(offset, e + 12);
    offset += pngs[i].length;
  });
  await fs.writeFile(path.join(pub, 'favicon.ico'), Buffer.concat([header, ...pngs]));
}

// Open Graph image: a dense, edge-bleeding circle grid with one hard headline.
const W = 1200, H = 630, cell = 92, gap = 14, step = cell + gap;
const mask = Buffer.from(`<svg width="${cell}" height="${cell}"><circle cx="${cell / 2}" cy="${cell / 2}" r="${cell / 2}"/></svg>`);
const tiles = [];
const cols = Math.ceil(W / step) + 1, rows = Math.ceil(H / step) + 1;
let k = 0;
for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
  const a = manifest.avatars[(k++ * 7) % manifest.avatars.length];
  const left = c * step - 30 + (r % 2 ? step / 2 : 0), top = r * step - 40;
  if (left + cell <= 0 || top + cell <= 0 || left >= W || top >= H) continue;
  const img = await sharp(path.join(root, 'avatars/128', `${a.id}.webp`)).resize(cell, cell).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  // clip partially visible tiles to the canvas
  const x = Math.max(0, Math.round(left)), y = Math.max(0, Math.round(top));
  const cx = x - Math.round(left), cy = y - Math.round(top);
  const w = Math.min(cell - cx, W - x), h = Math.min(cell - cy, H - y);
  if (w <= 0 || h <= 0) continue;
  tiles.push({ input: await sharp(img).extract({ left: cx, top: cy, width: w, height: h }).toBuffer(), left: x, top: y });
}
const plate = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0.35" stop-color="#fff" stop-opacity="0"/><stop offset="0.72" stop-color="#fff" stop-opacity="1"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <text x="56" y="520" font-family="Helvetica Neue, Helvetica, Arial" font-weight="700" font-size="88" letter-spacing="-3" fill="#0a0a0a">${manifest.avatars.length} faces. None real.</text>
  <text x="60" y="572" font-family="Menlo, monospace" font-size="24" fill="#0a0a0a">human-avatar · GPT-generated portrait avatars · CC0</text>
</svg>`);
await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
  .composite([...tiles, { input: plate, left: 0, top: 0 }]).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(pub, 'og.jpg'));

const today = new Date().toISOString().slice(0, 10);
await fs.writeFile(path.join(pub, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
await fs.writeFile(path.join(pub, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${SITE_URL}/</loc>
    <lastmod>${today}</lastmod>
${manifest.avatars.map((a) => `    <image:image><image:loc>${SITE_URL}/avatars/512/${a.id}.webp</image:loc></image:image>`).join('\n')}
  </url>
</urlset>
`);
await fs.writeFile(path.join(pub, 'llms.txt'), `# human-avatar

> ${manifest.avatars.length} synthetic portrait avatars generated with OpenAI's GPT image model, curated into ${manifest.collections.length} collections. CC0 (public domain). No real people are depicted.

- Source: https://github.com/oreo-design/human-avatar
- Manifest (JSON, all metadata): ${SITE_URL}/manifest.json
- JSON Schema: ${SITE_URL}/schema/manifest.schema.json
- Image URL pattern: ${SITE_URL}/avatars/{size}/{id}.{format} or https://cdn.jsdelivr.net/gh/oreo-design/human-avatar@1/avatars/{size}/{id}.{format}
- Sizes: ${manifest.sizes.join(', ')}. Formats: ${manifest.formats.join(', ')}.

## Collections
${manifest.collections.map((c) => `- ${c.id} (${c.count}): ${c.description}`).join('\n')}

## Install
\`npm i github:oreo-design/human-avatar\`

\`\`\`js
import { pickAvatar, avatarUrl } from 'human-avatar';
const avatar = pickAvatar('user-42', { collection: 'everyday' });
avatarUrl(avatar, { size: 128 }); // deterministic for the same seed
\`\`\`
`);

console.log('prepared public/ for', SITE_URL);
