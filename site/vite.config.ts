import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const SITE_URL = (process.env.SITE_URL ?? 'https://human-avatar.bymona.dev').replace(/\/$/, '');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

type ManifestAvatar = { id: string; collection: string; tone: string; light: string; setting: string; backdrop: string; alt: string };
type ManifestCollection = { id: string; name: string; description: string; count: number };

/** Tiles render at ≤96px on desktop and ~60px on phones. */
const SIZES_ATTR = '(max-width: 860px) 64px, 96px';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Server-renders the avatar grid and structured data so the page works and indexes without JavaScript. */
function prerender(): Plugin {
  return {
    name: 'human-avatar-prerender',
    transformIndexHtml(html) {
      const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')) as {
        avatars: ManifestAvatar[];
        collections: ManifestCollection[];
      };
      const names = Object.fromEntries(manifest.collections.map((c) => [c.id, c.name]));
      const grid = manifest.avatars
        .map(
          (a, i) =>
            `<li class="tile" data-id="${a.id}" data-collection="${a.collection}" style="--bg:${a.backdrop}">` +
            `<a class="face" href="/avatars/1024/${a.id}.webp" aria-haspopup="dialog" aria-label="${esc(`${a.id}, ${names[a.collection]}. ${a.alt}`)}">` +
            `<picture><source type="image/avif" srcset="/avatars/128/${a.id}.avif 128w, /avatars/256/${a.id}.avif 256w" sizes="${SIZES_ATTR}">` +
            `<img src="/avatars/256/${a.id}.webp" srcset="/avatars/128/${a.id}.webp 128w, /avatars/256/${a.id}.webp 256w" sizes="${SIZES_ATTR}" width="256" height="256" alt="${esc(a.alt)}" decoding="async"${i < 36 ? '' : ' loading="lazy"'}></picture>` +
            `</a></li>`,
        )
        .join('');
      const filters = [
        `<button class="chip" aria-pressed="true" data-filter="all">All<sup>${manifest.avatars.length}</sup></button>`,
        ...manifest.collections.map(
          (c) => `<button class="chip" aria-pressed="false" data-filter="${c.id}" title="${esc(c.description)}">${esc(c.name)}<sup>${c.count}</sup></button>`,
        ),
      ].join('');
      const ld = {
        '@context': 'https://schema.org',
        '@graph': [
          { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, url: `${SITE_URL}/`, name: 'human-avatar', inLanguage: 'en' },
          {
            '@type': 'Dataset',
            name: 'human-avatar',
            description: `${manifest.avatars.length} synthetic portrait avatars generated with OpenAI's GPT image model, curated into ${manifest.collections.length} collections.`,
            url: `${SITE_URL}/`,
            license: 'https://creativecommons.org/publicdomain/zero/1.0/',
            isAccessibleForFree: true,
            creator: { '@type': 'Person', name: 'Mona', url: 'https://x.com/mona_biasia', sameAs: ['https://github.com/BIAsia'] },
            keywords: ['avatars', 'AI-generated portraits', 'placeholder avatars', 'CC0', ...manifest.collections.map((c) => c.name)],
            distribution: [
              { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: `${SITE_URL}/manifest.json` },
              { '@type': 'DataDownload', encodingFormat: 'application/zip', contentUrl: `https://github.com/oreo-design/human-avatar/archive/refs/tags/v${pkg.version}.zip` },
            ],
          },
          {
            '@type': 'SoftwareSourceCode',
            name: 'human-avatar',
            codeRepository: 'https://github.com/oreo-design/human-avatar',
            programmingLanguage: 'TypeScript',
            license: 'https://creativecommons.org/publicdomain/zero/1.0/',
            version: pkg.version,
          },
        ],
      };
      return html
        .replaceAll('%SITE_URL%', SITE_URL)
        .replaceAll('%VERSION%', pkg.version)
        .replaceAll('%COUNT%', String(manifest.avatars.length))
        .replace('<!--grid-->', grid)
        .replace('<!--filters-->', filters)
        .replace('<!--jsonld-->', `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    },
  };
}

export default defineConfig({
  resolve: { alias: { 'human-avatar': path.join(root, 'src/index.ts') } },
  plugins: [prerender()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  server: { fs: { allow: [root] } },
});
