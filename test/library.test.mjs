import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { avatars, collections, getAvatar, listAvatars, pickAvatar, avatarUrl, avatarSrcSet, sizes, formats } from '../dist/index.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url)));
const schema = JSON.parse(fs.readFileSync(new URL('../schema/manifest.schema.json', import.meta.url)));

test('manifest matches its schema', () => {
  const validate = new Ajv2020({ strict: false }).compile(schema);
  assert.ok(validate(manifest), JSON.stringify(validate.errors));
});

test('ids are unique, prefixed by their collection and every file exists', () => {
  assert.equal(new Set(avatars.map((a) => a.id)).size, avatars.length);
  for (const c of collections) {
    const ids = avatars.filter((a) => a.collection === c.id).map((a) => a.id);
    assert.equal(ids.length, c.count);
    ids.forEach((id) => assert.match(id, new RegExp(`^${c.id}-\\d{2,}$`)));
  }
  for (const a of avatars) for (const s of sizes) for (const f of formats)
    assert.ok(fs.existsSync(new URL(`../avatars/${s}/${a.id}.${f}`, import.meta.url)), `${s}/${a.id}.${f}`);
});

test('registry is append-only and covers every avatar', () => {
  const registry = JSON.parse(fs.readFileSync(new URL('../scripts/source/registry.json', import.meta.url)));
  const live = Object.entries(registry.ids).filter(([, r]) => !r.retired);
  assert.deepEqual(live.map(([id]) => id).sort(), avatars.map((a) => a.id).sort());
  assert.equal(new Set(Object.values(registry.ids).map((r) => r.asset)).size, Object.keys(registry.ids).length, 'one id per asset');
});

test('package data mirrors manifest', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(avatars)), manifest.avatars);
});

test('pickAvatar is deterministic and respects filters', () => {
  assert.equal(pickAvatar('ada@example.com').id, pickAvatar('ada@example.com').id);
  const seen = new Set(Array.from({ length: 2000 }, (_, i) => pickAvatar(`user-${i}`).id));
  assert.ok(seen.size > avatars.length * 0.9, `spread ${seen.size}`);
  for (let i = 0; i < 50; i++) assert.equal(pickAvatar(i, { collection: 'bold' }).collection, 'bold');
  assert.throws(() => pickAvatar('x', { tone: 'illustrated', setting: 'outdoor' }), RangeError);
});

test('pickAvatar keeps seeds stable when the pool grows', () => {
  const older = avatars.slice(0, -10).map((a) => a.id);
  let moved = 0;
  for (let i = 0; i < 2000; i++) {
    const now = pickAvatar(`s${i}`).id;
    const before = pickAvatar(`s${i}`, { ids: older }).id;
    if (now !== before) { moved++; assert.ok(!older.includes(now), 'only seeds won by a newcomer may move'); }
  }
  assert.ok(moved < 250, `moved ${moved}`);
});

test('urls snap to published sizes', () => {
  assert.equal(avatarUrl('bold-01'), 'https://cdn.jsdelivr.net/gh/oreo-design/human-avatar@1/avatars/256/bold-01.webp');
  assert.equal(avatarUrl(getAvatar('bold-01'), { size: 300, format: 'avif', baseUrl: 'https://x.dev' }), 'https://x.dev/avatars/512/bold-01.avif');
  assert.equal(avatarUrl('bold-01', { size: 9999 }).includes('/1024/'), true);
  assert.equal(avatarSrcSet('bold-01', { baseUrl: '/' }), '/avatars/128/bold-01.webp 128w, /avatars/256/bold-01.webp 256w, /avatars/512/bold-01.webp 512w, /avatars/1024/bold-01.webp 1024w');
});
