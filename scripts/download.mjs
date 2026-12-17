import fs from 'node:fs/promises';
const src = JSON.parse(await fs.readFile(new URL('./source/paper-export.json', import.meta.url)));
const out = new URL('../.cache/originals/', import.meta.url);
const jobs = src.picks.map(([look, n]) => src.looks[look][n - 1]);
let done = 0;
await Promise.all(jobs.map(async (ulid) => {
  const file = new URL(`${ulid}.png`, out);
  try { await fs.access(file); done++; return; } catch {}
  const res = await fetch(src.assetBase + ulid + '.png');
  if (!res.ok) throw new Error(`${ulid} ${res.status}`);
  await fs.writeFile(file, Buffer.from(await res.arrayBuffer()));
  done++;
}));
console.log('downloaded', done, 'of', jobs.length, 'unique', new Set(jobs).size);
