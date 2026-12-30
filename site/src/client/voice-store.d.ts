export interface PublicVoice { ShortName: string; FriendlyName: string; Locale: string; Languages: string[]; Gender: string; Audience: string; Traits: string[]; PreviewEligible: boolean; Revision: number; PreviewUrl?: string; Role?: string; RecommendedRank?: number; }
export const FALLBACK_VOICE: PublicVoice;
export const KOREAN_DEFAULT_VOICE: PublicVoice;
export const JAPANESE_DEFAULT_VOICE: PublicVoice;
export const SPANISH_DEFAULT_VOICE: PublicVoice;
export const FRENCH_DEFAULT_VOICE: PublicVoice;
export const GERMAN_DEFAULT_VOICE: PublicVoice;
export function defaultVoiceForLocale(locale: string): PublicVoice;
export function defaultVoiceById(id?: string): PublicVoice;
export function isPublicVoice(value: unknown): value is PublicVoice;
export function readCatalogCache(storage?: Storage): PublicVoice[];
export function loadVoiceCatalog(options?: { fetcher?: typeof fetch; storage?: Storage; force?: boolean }): Promise<{ voices: PublicVoice[]; source: string; stale: boolean; error?: unknown }>;
