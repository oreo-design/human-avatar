# human-avatar

[![A grid of all 200 human-avatar portraits](docs/preview.jpg)](https://human-avatar.bymona.dev)

**200 synthetic portrait avatars, generated with OpenAI's GPT image model and hand-picked into 5 collections.** Free under CC0. Nobody in these images exists.

[human-avatar.bymona.dev](https://human-avatar.bymona.dev) · [manifest.json](manifest.json) · [JSON Schema](schema/manifest.schema.json)

> [!IMPORTANT]
> **Every image here is AI-generated** (OpenAI GPT image model) and depicts no real person. Each file carries the IPTC `DigitalSourceType` value [`trainedAlgorithmicMedia`](https://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia) in its XMP metadata. Use them as placeholders, demo data and default avatars. Do not use them to impersonate anyone, as real identities, or in identity verification.

## Collections

Avatars are grouped by who they suit, not by camera technique.

### Everyday · `everyday` · 64

Natural light, real places, easy expressions. For consumer apps, communities and social products.

<img src="avatars/128/everyday-01.webp" width="56" height="56" alt="everyday-01"> <img src="avatars/128/everyday-02.webp" width="56" height="56" alt="everyday-02"> <img src="avatars/128/everyday-03.webp" width="56" height="56" alt="everyday-03"> <img src="avatars/128/everyday-11.webp" width="56" height="56" alt="everyday-11"> <img src="avatars/128/everyday-05.webp" width="56" height="56" alt="everyday-05"> <img src="avatars/128/everyday-06.webp" width="56" height="56" alt="everyday-06"> <img src="avatars/128/everyday-07.webp" width="56" height="56" alt="everyday-07"> <img src="avatars/128/everyday-08.webp" width="56" height="56" alt="everyday-08"> <img src="avatars/128/everyday-09.webp" width="56" height="56" alt="everyday-09"> <img src="avatars/128/everyday-10.webp" width="56" height="56" alt="everyday-10">

### Professional · `professional` · 38

Clean backdrops and composed gazes. For team pages, testimonials and B2B products.

<img src="avatars/128/professional-01.webp" width="56" height="56" alt="professional-01"> <img src="avatars/128/professional-02.webp" width="56" height="56" alt="professional-02"> <img src="avatars/128/professional-03.webp" width="56" height="56" alt="professional-03"> <img src="avatars/128/professional-04.webp" width="56" height="56" alt="professional-04"> <img src="avatars/128/professional-05.webp" width="56" height="56" alt="professional-05"> <img src="avatars/128/professional-06.webp" width="56" height="56" alt="professional-06"> <img src="avatars/128/professional-07.webp" width="56" height="56" alt="professional-07"> <img src="avatars/128/professional-08.webp" width="56" height="56" alt="professional-08"> <img src="avatars/128/professional-11.webp" width="56" height="56" alt="professional-11"> <img src="avatars/128/professional-10.webp" width="56" height="56" alt="professional-10">

### Bold · `bold` · 44

Saturated color fields, hard light and graphic crops. For brands that want to be noticed.

<img src="avatars/128/bold-01.webp" width="56" height="56" alt="bold-01"> <img src="avatars/128/bold-02.webp" width="56" height="56" alt="bold-02"> <img src="avatars/128/bold-03.webp" width="56" height="56" alt="bold-03"> <img src="avatars/128/bold-04.webp" width="56" height="56" alt="bold-04"> <img src="avatars/128/bold-05.webp" width="56" height="56" alt="bold-05"> <img src="avatars/128/bold-06.webp" width="56" height="56" alt="bold-06"> <img src="avatars/128/bold-07.webp" width="56" height="56" alt="bold-07"> <img src="avatars/128/bold-08.webp" width="56" height="56" alt="bold-08"> <img src="avatars/128/bold-09.webp" width="56" height="56" alt="bold-09"> <img src="avatars/128/bold-10.webp" width="56" height="56" alt="bold-10">

### Cinematic · `cinematic` · 27

Low-key, warm and film-graded. For storytelling, media and premium products.

<img src="avatars/128/cinematic-01.webp" width="56" height="56" alt="cinematic-01"> <img src="avatars/128/cinematic-02.webp" width="56" height="56" alt="cinematic-02"> <img src="avatars/128/cinematic-03.webp" width="56" height="56" alt="cinematic-03"> <img src="avatars/128/cinematic-04.webp" width="56" height="56" alt="cinematic-04"> <img src="avatars/128/cinematic-05.webp" width="56" height="56" alt="cinematic-05"> <img src="avatars/128/cinematic-06.webp" width="56" height="56" alt="cinematic-06"> <img src="avatars/128/cinematic-07.webp" width="56" height="56" alt="cinematic-07"> <img src="avatars/128/cinematic-08.webp" width="56" height="56" alt="cinematic-08"> <img src="avatars/128/cinematic-09.webp" width="56" height="56" alt="cinematic-09"> <img src="avatars/128/cinematic-10.webp" width="56" height="56" alt="cinematic-10">

### Editorial · `editorial` · 27

Black and white with sculpted light. For magazines, portfolios and quiet luxury.

<img src="avatars/128/editorial-01.webp" width="56" height="56" alt="editorial-01"> <img src="avatars/128/editorial-02.webp" width="56" height="56" alt="editorial-02"> <img src="avatars/128/editorial-03.webp" width="56" height="56" alt="editorial-03"> <img src="avatars/128/editorial-04.webp" width="56" height="56" alt="editorial-04"> <img src="avatars/128/editorial-05.webp" width="56" height="56" alt="editorial-05"> <img src="avatars/128/editorial-06.webp" width="56" height="56" alt="editorial-06"> <img src="avatars/128/editorial-07.webp" width="56" height="56" alt="editorial-07"> <img src="avatars/128/editorial-08.webp" width="56" height="56" alt="editorial-08"> <img src="avatars/128/editorial-09.webp" width="56" height="56" alt="editorial-09"> <img src="avatars/128/editorial-10.webp" width="56" height="56" alt="editorial-10">

## Install

```sh
npm i human-avatar
```

[![npm](https://img.shields.io/npm/v/human-avatar)](https://www.npmjs.com/package/human-avatar)

The package ships metadata and a tiny API (no images, ~9 kB gzipped). Images load from jsDelivr by default, or from any host that serves the `avatars/` folder.

```ts
import { pickAvatar, avatarUrl, avatarSrcSet, listAvatars, getAvatar } from 'human-avatar';

// Same seed → same face, on every device. No database, no network call.
const avatar = pickAvatar(user.id, { collection: 'everyday' });

avatarUrl(avatar, { size: 96 });           // …/avatars/128/<id>.webp (snaps up to a published size)
avatarUrl(avatar, { size: 96, format: 'avif', baseUrl: 'https://human-avatar.bymona.dev' });
avatarSrcSet(avatar);                      // "…/128/<id>.webp 128w, …/256/<id>.webp 256w, …"

listAvatars({ collection: ['bold', 'cinematic'], setting: 'outdoor' });
getAvatar('editorial-07');
```

```tsx
<img src={avatarUrl(a, { size: 96 })} srcSet={avatarSrcSet(a)} sizes="48px" width={48} height={48} alt={a.alt}
     style={{ borderRadius: '50%', background: a.backdrop }} />
```

`pickAvatar` uses rendezvous hashing: when later versions add avatars, existing seeds keep their face unless a newcomer wins that seed. Filters (`collection`, `tone`, `light`, `setting`, `ids`) narrow the pool.

### Plain URLs

```
https://cdn.jsdelivr.net/gh/oreo-design/human-avatar@1/avatars/{size}/{id}.{format}
https://human-avatar.bymona.dev/avatars/{size}/{id}.{format}
```

| | |
|---|---|
| `size` | 128 · 256 · 512 · 1024 (square, cropped for a centered circle) |
| `format` | avif · webp |
| `id` | `<collection>-<nn>`, e.g. `bold-07` |

## Metadata

Each entry in [`manifest.json`](manifest.json):

| Field | Values |
|---|---|
| `id` | Stable and append-only (see [`scripts/source/registry.json`](scripts/source/registry.json)). An id is never renumbered or reused. |
| `collection` | `everyday` `professional` `bold` `cinematic` `editorial` |
| `order` | Position in the curated order |
| `tone` | `color` `monochrome` `duotone` `illustrated` |
| `light` | `natural` `soft` `hard` `flash` `dappled` `golden-hour` `low-key` `window` `backlit` `rim` `flat` |
| `setting` | `studio` `indoor` `outdoor` |
| `backdrop` | Average color around the subject, as hex. Use it behind the circle while the image loads. |
| `thumbhash` | Base64 [ThumbHash](https://github.com/evanw/thumbhash) placeholder |
| `alt` | Generic alt text |

The schema is published at [`schema/manifest.schema.json`](schema/manifest.schema.json) (JSON Schema 2020-12).

## How it was made

1. Portraits were generated with OpenAI's GPT image model across a few dozen photographic looks.
2. The best 200 were hand-picked on a [Paper](https://paper.design) canvas.
3. `scripts/build-assets.mjs` assigns ids from an append-only registry, crops each to a square (matching the curation canvas), encodes AVIF/WebP at 4 sizes, embeds IPTC/XMP disclosure, and computes backdrop colors and ThumbHashes.

```sh
pnpm install
pnpm download        # fetch the curated originals into .cache/
pnpm build:assets    # avatars/, manifest.json, src/data.ts, docs/preview.jpg
pnpm build && pnpm test
pnpm site:dev        # the intro site in site/
```

## License

Images, metadata and code are dedicated to the public domain under [CC0 1.0](LICENSE). Attribution is appreciated but not required.
