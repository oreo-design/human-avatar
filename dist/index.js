import { AVATARS, COLLECTIONS, FORMATS, LIGHTS, SETTINGS, SIZES, TONES } from './data.js';
export const avatars = AVATARS;
export const collections = COLLECTIONS;
export const sizes = SIZES;
export const formats = FORMATS;
export const tones = TONES;
export const lights = LIGHTS;
export const settings = SETTINGS;
export const DEFAULT_BASE_URL = 'https://cdn.jsdelivr.net/gh/oreo-design/human-avatar@1/';
const byId = new Map(avatars.map((a) => [a.id, a]));
export function isAvatarId(value) {
    return byId.has(value);
}
export function getAvatar(id) {
    return byId.get(id);
}
const asList = (v) => v === undefined ? undefined : Array.isArray(v) ? v : [v];
export function listAvatars(filter = {}) {
    const c = asList(filter.collection);
    const t = asList(filter.tone);
    const l = asList(filter.light);
    const s = asList(filter.setting);
    const ids = filter.ids ? new Set(filter.ids) : undefined;
    return avatars.filter((a) => (!ids || ids.has(a.id)) &&
        (!c || c.includes(a.collection)) &&
        (!t || t.includes(a.tone)) &&
        (!l || l.includes(a.light)) &&
        (!s || s.includes(a.setting)));
}
/** 32-bit FNV-1a. */
function hash(input) {
    let h = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
        h ^= input.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    // final avalanche (murmur3 fmix32) so neighbouring seeds spread out
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    return h >>> 0;
}
/**
 * Deterministically maps any seed (user id, email, name…) to one avatar.
 *
 * Uses rendezvous hashing, so the same seed keeps the same face when new
 * avatars are added in later versions (only seeds the newcomer wins move).
 */
export function pickAvatar(seed, filter = {}) {
    const pool = listAvatars(filter);
    if (pool.length === 0)
        throw new RangeError('human-avatar: no avatar matches the given filter');
    const key = String(seed);
    let best = pool[0];
    let bestScore = -1;
    for (const a of pool) {
        const score = hash(`${key}\u0000${a.id}`);
        if (score > bestScore) {
            bestScore = score;
            best = a;
        }
    }
    return best;
}
function snapSize(size) {
    return sizes.find((s) => s >= size) ?? sizes[sizes.length - 1];
}
export function avatarUrl(avatar, options = {}) {
    const id = typeof avatar === 'string' ? avatar : avatar.id;
    const base = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/?$/, '/');
    return `${base}avatars/${snapSize(options.size ?? 256)}/${id}.${options.format ?? 'webp'}`;
}
/**
 * `srcset` with width descriptors for every published size. Pair it with a
 * `sizes` attribute (e.g. `sizes="48px"`) and the browser picks the right file
 * for the screen's pixel density.
 */
export function avatarSrcSet(avatar, options = {}) {
    return sizes.map((size) => `${avatarUrl(avatar, { ...options, size })} ${size}w`).join(', ');
}
