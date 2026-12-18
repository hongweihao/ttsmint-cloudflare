import { sampleForLanguage } from "./samples";
import type { PrivateVoiceRecord } from "./types";

export class VoiceCatalogError extends Error {}

export function validateVoiceCatalog(records: readonly PrivateVoiceRecord[]): void {
  const ids = new Set<string>(); const aliases = new Set<string>(); const providerKeys = new Set<string>(); const names = new Set<string>();
  const recommendations = new Map<string, number>();
  for (const voice of records) {
    if (!/^v_[a-z0-9]{8}$/.test(voice.id)) throw new VoiceCatalogError("Invalid public voice ID");
    if (!/^[A-Za-z][A-Za-z -]{1,31}$/.test(voice.alias) || voice.alias !== voice.displayName) throw new VoiceCatalogError("Invalid public voice alias");
    if (ids.has(voice.id) || aliases.has(voice.alias)) throw new VoiceCatalogError("Duplicate public voice identity");
    const providerKey = `${voice.provider}:${voice.providerVoiceId}`;
    if (voice.status === "active" && providerKeys.has(providerKey)) throw new VoiceCatalogError("Duplicate active provider voice");
    if (names.has(`${voice.displayName}:${voice.locale}`)) throw new VoiceCatalogError("Duplicate display name and locale");
    if (!voice.languages.length || (voice.previewEligible && voice.languages.some((language) => !sampleForLanguage(language)))) throw new VoiceCatalogError("Missing fixed preview sample");
    if (voice.creditRate !== 1 || voice.tier !== "legacy" || voice.revision < 1) throw new VoiceCatalogError("Invalid billing configuration");
    if (voice.audience === "Child" && voice.role !== "Character") throw new VoiceCatalogError("Child voices require reviewed character evidence");
    ids.add(voice.id); aliases.add(voice.alias); providerKeys.add(providerKey); names.add(`${voice.displayName}:${voice.locale}`);
    if (voice.recommendedRank) recommendations.set(voice.languages[0], (recommendations.get(voice.languages[0]) || 0) + 1);
  }
  for (const count of recommendations.values()) if (count < 2 || count > 6) throw new VoiceCatalogError("Recommendations must be 0 or 2-6 per language");
}
