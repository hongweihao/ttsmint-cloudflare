import { VOICE_CATALOG } from "./registry";
import { validateVoiceCatalog } from "./validators";
import type { PrivateVoiceRecord, PublicVoice } from "./types";

validateVoiceCatalog(VOICE_CATALOG);

const edgeNamesById = new Map(VOICE_CATALOG.map(({ id, providerVoiceId }) => [id, providerVoiceId]));

export function edgeVoiceName(id: string): string | undefined {
  return edgeNamesById.get(id);
}

export function publicVoiceProjection(record: PrivateVoiceRecord): PublicVoice {
  const value: PublicVoice = { ShortName: record.id, FriendlyName: record.alias, Locale: record.locale, Languages: record.languages, Gender: record.gender, Audience: record.audience, Traits: record.traits, Tier: record.tier, CreditRate: record.creditRate, PreviewEligible: record.previewEligible, Revision: record.revision };
  if (record.role) value.Role = record.role;
  if (record.recommendedRank) value.RecommendedRank = record.recommendedRank;
  if (record.previewEligible) value.PreviewUrl = `/v1/voice-previews/${record.id}/r${record.revision}.mp3`;
  return Object.freeze(value);
}

export const PUBLIC_VOICE_CATALOG: readonly PublicVoice[] = Object.freeze(VOICE_CATALOG.filter((voice) => voice.status === "active").map(publicVoiceProjection));
export const CATALOG_REVISION = "2026-08-21.1";
/** Rollback-safe projection: IDs remain resolvable while optional discovery fields can be withdrawn. */
export const LEGACY_PUBLIC_VOICE_CATALOG: readonly PublicVoice[] = Object.freeze(PUBLIC_VOICE_CATALOG.map((voice) => Object.freeze({ ShortName: voice.ShortName, FriendlyName: voice.FriendlyName, Locale: voice.Locale, Gender: voice.Gender, Audience: voice.Audience, Tier: voice.Tier, CreditRate: voice.CreditRate, PreviewEligible: false, Revision: voice.Revision, Languages: [voice.Locale.split("-")[0].toLowerCase()], Traits: [] })));
