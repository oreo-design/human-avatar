// Downloads the curated originals into .cache/originals (sequentially polite, resumable).
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const curation = JSON.parse(await fs.readFile(path.join(root, 'scripts/source/curation.json'), 'utf8'));
const out = path.join(root, '.cache/originals');
await fs.mkdir(out, { recursive: true });

const queue = curation.picks.map((p) => p.asset);
let done = 0;
async function worker() {
  for (let asset; (asset = queue.shift()); ) {
    const file = path.join(out, `${asset}.png`);
    const have = await fs.stat(file).then((s) => s.size > 0, () => false);
    for (let attempt = 1; !have; attempt++) {
      try {
        const res = await fetch(curation.assetBase + asset + '.png');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
        break;
      } catch (err) {
        if (attempt >= 4) throw new Error(`${asset}: ${err.message}`);
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
    done++;
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log(`originals ready: ${done}/${curation.picks.length}`);
