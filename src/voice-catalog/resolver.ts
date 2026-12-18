import { normalizeVoice } from "../ssml";
import { LEGACY_PROVIDER_VOICES, resolveLegacyAlias } from "./legacy-aliases";
import { VOICE_CATALOG } from "./registry";
import type { PrivateVoiceRecord, VoiceBilling } from "./types";
export class UnknownVoiceError extends Error { constructor() { super("Unknown voice. Choose a voice returned by GET /v1/voices."); this.name = "UnknownVoiceError"; } }
export function isRawProviderVoiceId(value: string): boolean { return /^[a-z]{2,3}-[A-Z]{2}(?:-[A-Za-z]+)?-[A-Za-z0-9]+(?:Multilingual)?Neural$/i.test(value); }
export function resolveCatalogVoice(input: string, options: { legacySunsetAt?: string; now?: number } = {}): PrivateVoiceRecord {
  if (isRawProviderVoiceId(input)) throw new UnknownVoiceError();
  const legacy = resolveLegacyAlias(input, options.legacySunsetAt, options.now);
  const providerVoiceId = legacy ? LEGACY_PROVIDER_VOICES.get(input) : undefined;
  const voice = VOICE_CATALOG.find((record) => (providerVoiceId ? record.providerVoiceId === providerVoiceId : record.id === input) && record.status === "active");
  if (!voice) throw new UnknownVoiceError();
  return voice;
}
export function getVoiceBilling(input: string, options?: { legacySunsetAt?: string; now?: number }): VoiceBilling { const voice = resolveCatalogVoice(input, options); return { id: voice.id, tier: voice.tier, creditRate: voice.creditRate, previewEligible: voice.previewEligible }; }
export function resolveVoice(input: string, options?: { legacySunsetAt?: string; now?: number }): string { return normalizeVoice(resolveCatalogVoice(input, options).providerVoiceId); }
export function legacyAliasUsed(input: string, options?: { legacySunsetAt?: string; now?: number }): boolean { return !isRawProviderVoiceId(input) && Boolean(resolveLegacyAlias(input, options?.legacySunsetAt, options?.now)); }
