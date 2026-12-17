import { AVATAR_IDS, COLLECTION_IDS, FORMATS, SIZES } from './data.js';
export type AvatarId = (typeof AVATAR_IDS)[number];
export type CollectionId = (typeof COLLECTION_IDS)[number];
export type AvatarSize = (typeof SIZES)[number];
export type AvatarFormat = (typeof FORMATS)[number];
export type Tone = 'color' | 'monochrome' | 'duotone' | 'illustrated';
export type Light = 'natural' | 'soft' | 'hard' | 'flash' | 'dappled' | 'golden-hour' | 'low-key' | 'window' | 'backlit' | 'rim' | 'flat';
export type Setting = 'studio' | 'indoor' | 'outdoor';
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
export declare const avatars: readonly Avatar[];
export declare const collections: readonly Collection[];
export declare const sizes: readonly AvatarSize[];
export declare const formats: readonly AvatarFormat[];
export declare const DEFAULT_BASE_URL = "https://cdn.jsdelivr.net/gh/BIAsia/human-avatar@1/";
export declare function isAvatarId(value: string): value is AvatarId;
export declare function getAvatar(id: AvatarId): Avatar;
export declare function getAvatar(id: string): Avatar | undefined;
export declare function listAvatars(filter?: AvatarFilter): Avatar[];
/**
 * Deterministically maps any seed (user id, email, name…) to one avatar.
 *
 * Uses rendezvous hashing, so the same seed keeps the same face when new
 * avatars are added in later versions (only seeds the newcomer wins move).
 */
export declare function pickAvatar(seed: string | number, filter?: AvatarFilter): Avatar;
export declare function avatarUrl(avatar: Avatar | AvatarId, options?: UrlOptions): string;
/** `srcset` for a rendered CSS size, covering 1x and 2x screens. */
export declare function avatarSrcSet(avatar: Avatar | AvatarId, cssSize: number, options?: Omit<UrlOptions, 'size'>): string;
