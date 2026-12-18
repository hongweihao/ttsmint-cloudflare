/** Legacy public aliases are accepted only through LEGACY_VOICE_SUNSET_AT. */
const entries = [
  ["mint-en-f1", "v_3dx8r5nt"], ["mint-en-f2", "v_7kq4m2p9"], ["mint-en-f3", "v_h6b2q9ws"], ["mint-en-m1", "v_m8t4z1kc"], ["mint-en-m2", "v_p5n7y3lf"], ["mint-en-m3", "v_c9r2w6ja"], ["mint-en-c1", "v_h6b2q9ws"],
  ["mint-zh-f1", "v_n4s8e2ui"], ["mint-zh-f2", "v_j7f3a6qo"], ["mint-zh-f3", "v_n4s8e2ui"], ["mint-zh-m1", "v_b2w9k4rv"], ["mint-zh-m2", "v_q6l1x8dm"], ["mint-zh-m3", "v_q6l1x8dm"], ["mint-zh-c1", "v_j7f3a6qo"], ["mint-zh-c2", "v_n4s8e2ui"],
  ["mint-ja-f1", "v_t3g7v5ph"], ["mint-ja-f2", "v_t3g7v5ph"], ["mint-ja-f3", "v_t3g7v5ph"], ["mint-ja-m1", "v_e9u2c6zs"], ["mint-ja-m2", "v_e9u2c6zs"], ["mint-ja-m3", "v_e9u2c6zs"], ["mint-ja-c1", "v_t3g7v5ph"], ["mint-ja-c2", "v_e9u2c6zs"],
  ["mint-ko-f1", "v_w5a8n3bj"], ["mint-ko-f2", "v_w5a8n3bj"], ["mint-ko-f3", "v_w5a8n3bj"], ["mint-ko-m1", "v_r1m6p8xd"], ["mint-ko-m2", "v_r1m6p8xd"], ["mint-ko-m3", "v_r1m6p8xd"], ["mint-ko-c1", "v_w5a8n3bj"], ["mint-ko-c2", "v_r1m6p8xd"],
  ["mint-es-f1", "v_z4c7h2ne"], ["mint-es-f2", "v_z4c7h2ne"], ["mint-es-f3", "v_f8y3d6ku"], ["mint-es-m1", "v_l2q5s9gw"], ["mint-es-m2", "v_a7v4j1mt"], ["mint-es-m3", "v_l2q5s9gw"], ["mint-es-c1", "v_f8y3d6ku"], ["mint-es-c2", "v_a7v4j1mt"],
] as const;
export const LEGACY_ALIASES: ReadonlyMap<string, string> = new Map(entries);
/** Private target identities used to rebind legacy aliases after a catalog snapshot refresh. */
export const LEGACY_PROVIDER_VOICES: ReadonlyMap<string, string> = new Map([
  ["mint-en-f1", "en-US-EmmaMultilingualNeural"], ["mint-en-f2", "en-US-AvaMultilingualNeural"], ["mint-en-f3", "en-US-JennyNeural"], ["mint-en-m1", "en-US-AndrewMultilingualNeural"], ["mint-en-m2", "en-US-BrianMultilingualNeural"], ["mint-en-m3", "en-US-GuyNeural"], ["mint-en-c1", "en-US-AnaNeural"],
  ["mint-zh-f1", "zh-CN-XiaoxiaoNeural"], ["mint-zh-f2", "zh-CN-XiaoyiNeural"], ["mint-zh-f3", "zh-CN-XiaoxiaoNeural"], ["mint-zh-m1", "zh-CN-YunxiNeural"], ["mint-zh-m2", "zh-CN-YunyangNeural"], ["mint-zh-m3", "zh-CN-YunjianNeural"], ["mint-zh-c1", "zh-CN-XiaoyiNeural"], ["mint-zh-c2", "zh-CN-XiaoxiaoNeural"],
  ["mint-ja-f1", "ja-JP-NanamiNeural"], ["mint-ja-f2", "ja-JP-NanamiNeural"], ["mint-ja-f3", "ja-JP-NanamiNeural"], ["mint-ja-m1", "ja-JP-KeitaNeural"], ["mint-ja-m2", "ja-JP-KeitaNeural"], ["mint-ja-m3", "ja-JP-KeitaNeural"], ["mint-ja-c1", "ja-JP-NanamiNeural"], ["mint-ja-c2", "ja-JP-KeitaNeural"],
  ["mint-ko-f1", "ko-KR-SunHiNeural"], ["mint-ko-f2", "ko-KR-SunHiNeural"], ["mint-ko-f3", "ko-KR-SunHiNeural"], ["mint-ko-m1", "ko-KR-InJoonNeural"], ["mint-ko-m2", "ko-KR-HyunsuMultilingualNeural"], ["mint-ko-m3", "ko-KR-InJoonNeural"], ["mint-ko-c1", "ko-KR-SunHiNeural"], ["mint-ko-c2", "ko-KR-HyunsuMultilingualNeural"],
  ["mint-es-f1", "es-ES-ElviraNeural"], ["mint-es-f2", "es-ES-XimenaNeural"], ["mint-es-f3", "es-MX-DaliaNeural"], ["mint-es-m1", "es-ES-AlvaroNeural"], ["mint-es-m2", "es-MX-JorgeNeural"], ["mint-es-m3", "es-ES-AlvaroNeural"], ["mint-es-c1", "es-MX-DaliaNeural"], ["mint-es-c2", "es-MX-JorgeNeural"],
]);
export function resolveLegacyAlias(alias: string, sunsetAt?: string, now = Date.now()): string | undefined {
  const canonical = LEGACY_ALIASES.get(alias);
  if (!canonical) return undefined;
  // Fail closed until E5 records the production migration window.
  if (!sunsetAt || !Number.isFinite(Date.parse(sunsetAt)) || now >= Date.parse(sunsetAt)) return undefined;
  return canonical;
}
