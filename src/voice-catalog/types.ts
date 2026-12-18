export type VoiceTier = "legacy" | "standard" | "premium";

export type VoiceGender = "Female" | "Male" | "Neutral";
export type VoiceAudience = "Adult" | "Child" | "Character";
export type VoiceStatus = "active" | "unavailable" | "pending";

/** Internal-only record. Do not send this type over an HTTP boundary. */
export interface PrivateVoiceRecord {
  id: string;
  alias: string;
  displayName: string;
  locale: string;
  languages: readonly string[];
  gender: VoiceGender;
  audience: VoiceAudience;
  role?: "Narration" | "Conversational" | "Character";
  traits: readonly string[];
  recommendedRank?: number;
  previewEligible: boolean;
  revision: number;
  status: VoiceStatus;
  tier: VoiceTier;
  creditRate: number;
  /** Provider details are intentionally kept private to this module family. */
  provider: "edge";
  providerVoiceId: string;
}

/** Additive, public and provider-neutral voice API contract. */
export interface PublicVoice {
  ShortName: string;
  FriendlyName: string;
  Locale: string;
  Languages: readonly string[];
  Gender: VoiceGender;
  Audience: VoiceAudience;
  Role?: string;
  Traits: readonly string[];
  RecommendedRank?: number;
  Tier: VoiceTier;
  CreditRate: number;
  PreviewEligible: boolean;
  PreviewUrl?: string;
  Revision: number;
}

export interface VoiceBilling {
  id: string;
  tier: VoiceTier;
  creditRate: number;
  previewEligible: boolean;
}
