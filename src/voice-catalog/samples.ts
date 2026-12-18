export type SampleReviewStatus = "candidate" | "approved";

export interface VoiceSample {
  language: string;
  /** A fixed, neutral text; candidates require E3 language/content QA before prewarm. */
  text: string;
  reviewStatus: SampleReviewStatus;
}

/**
 * One fixed preview candidate per active base language. Candidate rows are intentionally
 * short and neutral until E3 validates pronunciation/content; only approved rows are
 * eligible for production prewarm. The lazy route stays disabled by default.
 */
export const VOICE_SAMPLES: readonly VoiceSample[] = [
  { language: "af", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "am", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ar", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "az", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "bg", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "bn", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "bs", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ca", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "cs", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "cy", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "da", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "de", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "el", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "en", text: "Hello. This is a short voice preview from TTSMint.", reviewStatus: "approved" },
  { language: "es", text: "Hola. Esta es una breve muestra de voz de TTSMint.", reviewStatus: "approved" },
  { language: "et", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "fa", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "fi", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "fil", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "fr", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ga", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "gl", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "gu", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "he", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "hi", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "hr", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "hu", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "id", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "is", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "it", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "iu", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ja", text: "こんにちは。これは TTSMint の短い音声サンプルです。", reviewStatus: "approved" },
  { language: "jv", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ka", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "kk", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "km", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "kn", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ko", text: "안녕하세요. 이것은 TTSMint의 짧은 음성 미리듣기입니다.", reviewStatus: "approved" },
  { language: "lo", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "lt", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "lv", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "mk", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ml", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "mn", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "mr", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ms", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "mt", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "my", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "nb", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ne", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "nl", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "pl", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ps", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "pt", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ro", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ru", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "si", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sk", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sl", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "so", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sq", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sr", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "su", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sv", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "sw", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ta", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "te", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "th", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "tr", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "uk", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "ur", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "uz", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "vi", text: "TTSMint.", reviewStatus: "candidate" },
  { language: "zh", text: "你好，这是 TTSMint 的简短声音试听。", reviewStatus: "approved" },
  { language: "zu", text: "TTSMint.", reviewStatus: "candidate" },
];

export function sampleForLanguage(language: string): string | undefined {
  return VOICE_SAMPLES.find((sample) => sample.language === language)?.text;
}

export function isSampleApproved(language: string): boolean {
  return VOICE_SAMPLES.find((sample) => sample.language === language)?.reviewStatus === "approved";
}
