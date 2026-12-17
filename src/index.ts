import { AVATARS, AVATAR_IDS, COLLECTIONS, COLLECTION_IDS, FORMATS, LIGHTS, SETTINGS, SIZES, TONES } from './data.js';

export type AvatarId = (typeof AVATAR_IDS)[number];
export type CollectionId = (typeof COLLECTION_IDS)[number];
export type AvatarSize = (typeof SIZES)[number];
export type AvatarFormat = (typeof FORMATS)[number];
export type Tone = (typeof TONES)[number];
export type Light = (typeof LIGHTS)[number];
export type Setting = (typeof SETTINGS)[number];

export interface Avatar {
  /** Stable, append-only identifier, e.g. `bold-07`. */
  readonly id: AvatarId;
  readonly collection: CollectionId;
  /** Position in the curated order (1-based). */
  readonly order: number;
  readonly tone: Tone;
  readonly light: Light;
  readonly setting: Setting;
  /** Average color around the subject, handy as a background behind the circle. */
  readonly backdrop: `#${string}`;
  /** Base64 ThumbHash placeholder (https://github.com/evanw/thumbhash). */
  readonly thumbhash: string;
  readonly alt: string;
}

export interface Collection {
  readonly id: CollectionId;
  readonly name: string;
  readonly description: string;
  readonly count: number;
}

export interface AvatarFilter {
  /** Restrict to an explicit allow-list of ids. */
  ids?: readonly AvatarId[];
  collection?: CollectionId | readonly CollectionId[];
  tone?: Tone | readonly Tone[];
  light?: Light | readonly Light[];
  setting?: Setting | readonly Setting[];
}

export interface UrlOptions {
  /** Rendered size in CSS pixels × device pixel ratio. Snaps up to the nearest published size. Default 256. */
  size?: number;
  /** Default `webp`. */
  format?: AvatarFormat;
  /** Where the `avatars/` folder is served from. Defaults to jsDelivr pinned to this major version. */
  baseUrl?: string;
}

export const avatars: readonly Avatar[] = AVATARS as readonly Avatar[];
export const collections: readonly Collection[] = COLLECTIONS as readonly Collection[];
export const sizes: readonly AvatarSize[] = SIZES;
export const formats: readonly AvatarFormat[] = FORMATS;
export const tones: readonly Tone[] = TONES;
export const lights: readonly Light[] = LIGHTS;
export const settings: readonly Setting[] = SETTINGS;

export const DEFAULT_BASE_URL = 'https://cdn.jsdelivr.net/gh/oreo-design/human-avatar@1/';

const byId = new Map<string, Avatar>(avatars.map((a) => [a.id, a]));

export function isAvatarId(value: string): value is AvatarId {
  return byId.has(value);
}

export function getAvatar(id: AvatarId): Avatar;
export function getAvatar(id: string): Avatar | undefined;
export function getAvatar(id: string): Avatar | undefined {
  return byId.get(id);
}

const asList = <T>(v: T | readonly T[] | undefined): readonly T[] | undefined =>
  v === undefined ? undefined : Array.isArray(v) ? (v as readonly T[]) : [v as T];

export function listAvatars(filter: AvatarFilter = {}): Avatar[] {
  const c = asList(filter.collection);
  const t = asList(filter.tone);
  const l = asList(filter.light);
  const s = asList(filter.setting);
  const ids = filter.ids ? new Set<string>(filter.ids) : undefined;
  return avatars.filter(
    (a) =>
      (!ids || ids.has(a.id)) &&
      (!c || c.includes(a.collection)) &&
      (!t || t.includes(a.tone)) &&
      (!l || l.includes(a.light)) &&
      (!s || s.includes(a.setting)),
  );
}

/** 32-bit FNV-1a. */
function hash(input: string): number {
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
export function pickAvatar(seed: string | number, filter: AvatarFilter = {}): Avatar {
  const pool = listAvatars(filter);
  if (pool.length === 0) throw new RangeError('human-avatar: no avatar matches the given filter');
  const key = String(seed);
  let best = pool[0]!;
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

function snapSize(size: number): AvatarSize {
  return sizes.find((s) => s >= size) ?? sizes[sizes.length - 1]!;
}

export function avatarUrl(avatar: Avatar | AvatarId, options: UrlOptions = {}): string {
  const id = typeof avatar === 'string' ? avatar : avatar.id;
  const base = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/?$/, '/');
  return `${base}avatars/${snapSize(options.size ?? 256)}/${id}.${options.format ?? 'webp'}`;
}

/**
 * `srcset` with width descriptors for every published size. Pair it with a
 * `sizes` attribute (e.g. `sizes="48px"`) and the browser picks the right file
 * for the screen's pixel density.
 */
export function avatarSrcSet(avatar: Avatar | AvatarId, options: Omit<UrlOptions, 'size'> = {}): string {
  return sizes.map((size) => `${avatarUrl(avatar, { ...options, size })} ${size}w`).join(', ');
}
