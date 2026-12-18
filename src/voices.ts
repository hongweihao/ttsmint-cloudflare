/** Compatibility facade for callers while the catalog lives in voice-catalog/. */
import { edgeVoiceName, LEGACY_PUBLIC_VOICE_CATALOG, PUBLIC_VOICE_CATALOG } from "./voice-catalog/public";
import { getVoiceBilling, resolveCatalogVoice, resolveVoice, UnknownVoiceError } from "./voice-catalog/resolver";
import type { PublicVoice } from "./voice-catalog/types";
export type { PublicVoice, VoiceAudience, VoiceGender } from "./voice-catalog/types";
export { getVoiceBilling, resolveVoice, UnknownVoiceError };
export function getVoices(v2Enabled = true, previewsEnabled = true, useEdgeNames = false): readonly PublicVoice[] {
  const catalog = v2Enabled ? PUBLIC_VOICE_CATALOG : LEGACY_PUBLIC_VOICE_CATALOG;
  if (!useEdgeNames && (previewsEnabled || !v2Enabled)) return catalog;
  return catalog.map((voice) => {
    const projected = { ...voice, FriendlyName: useEdgeNames ? edgeVoiceName(voice.ShortName) ?? voice.FriendlyName : voice.FriendlyName };
    if (!previewsEnabled) {
      delete projected.PreviewUrl;
      projected.PreviewEligible = false;
    }
    return projected;
  });
}
export function resolveVoiceSettings(voiceId: string, rate: string, pitch: string, options?: { legacySunsetAt?: string; now?: number }): { voice: string; rate: string; pitch: string } {
  resolveCatalogVoice(voiceId, options);
  return { voice: resolveVoice(voiceId, options), rate, pitch };
}
