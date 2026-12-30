const CACHE_KEY = 'ttsmint-voice-catalog-v2';
const ETAG_KEY = `${CACHE_KEY}:etag`;
const PUBLIC_FIELDS = new Set(['ShortName', 'FriendlyName', 'Locale', 'Languages', 'Gender', 'Audience', 'Role', 'Traits', 'RecommendedRank', 'Tier', 'CreditRate', 'PreviewEligible', 'PreviewUrl', 'Revision']);

// This is a frozen opaque product ID, deliberately unrelated to its provider record.
export const FALLBACK_VOICE = Object.freeze({ ShortName: 'v_a7140b65', FriendlyName: 'Fern Oasis', Locale: 'en-US', Languages: ['en'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: false, Revision: 1 });
// 此默认值需与 registry.ts 中公开音色目录的中性记录保持一致。
export const KOREAN_DEFAULT_VOICE = Object.freeze({ ShortName: 'v_ceb75c7a', FriendlyName: 'Juno North', Locale: 'ko-KR', Languages: ['ko'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: true, Revision: 1, RecommendedRank: 1 });
export const JAPANESE_DEFAULT_VOICE = Object.freeze({ ShortName: 'v_19190392', FriendlyName: 'Juno Cove', Locale: 'ja-JP', Languages: ['ja'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: true, Revision: 1, RecommendedRank: 1 });
export const SPANISH_DEFAULT_VOICE = Object.freeze({ ShortName: 'v_caf707cf', FriendlyName: 'Nova Vale', Locale: 'es-ES', Languages: ['es'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: true, Revision: 1, RecommendedRank: 1 });
export const FRENCH_DEFAULT_VOICE = Object.freeze({ ShortName: 'v_02249229', FriendlyName: 'Grove Stone', Locale: 'fr-FR', Languages: ['fr'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: false, Revision: 1 });
export const GERMAN_DEFAULT_VOICE = Object.freeze({ ShortName: 'v_a2ddddf6', FriendlyName: 'Harbor North', Locale: 'de-DE', Languages: ['de'], Gender: 'Female', Audience: 'Adult', Traits: [], PreviewEligible: false, Revision: 1 });

export function defaultVoiceForLocale(locale) {
  return ({ ko: KOREAN_DEFAULT_VOICE, ja: JAPANESE_DEFAULT_VOICE, es: SPANISH_DEFAULT_VOICE })[locale] || FALLBACK_VOICE;
}

export function defaultVoiceById(id) {
  return [KOREAN_DEFAULT_VOICE, JAPANESE_DEFAULT_VOICE, SPANISH_DEFAULT_VOICE, FRENCH_DEFAULT_VOICE, GERMAN_DEFAULT_VOICE].find((voice) => voice.ShortName === id) || FALLBACK_VOICE;
}

export function isPublicVoice(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.keys(value).every((key) => PUBLIC_FIELDS.has(key)) && typeof value.ShortName === 'string' && /^v_[a-z0-9]+$/i.test(value.ShortName) && typeof value.FriendlyName === 'string' && typeof value.Locale === 'string' && Array.isArray(value.Languages);
}

export function readCatalogCache(storage = globalThis.localStorage) {
  try { const data = JSON.parse(storage?.getItem(CACHE_KEY) || '[]'); return Array.isArray(data) ? data.filter(isPublicVoice) : []; } catch { return []; }
}
function writeCatalogCache(voices, etag, storage = globalThis.localStorage) {
  try { storage?.setItem(CACHE_KEY, JSON.stringify(voices)); if (etag) storage?.setItem(ETAG_KEY, etag); } catch { /* storage is optional */ }
}

export async function loadVoiceCatalog({ fetcher = globalThis.fetch, storage = globalThis.localStorage, force = false } = {}) {
  const cached = readCatalogCache(storage);
  const etag = !force ? storage?.getItem(ETAG_KEY) : null;
  try {
    const response = await fetcher('/v1/voices', { headers: etag ? { 'if-none-match': etag } : {} });
    if (response.status === 304 && cached.length) return { voices: cached, source: 'cache', stale: false };
    if (!response.ok) throw new Error(`VOICE_CATALOG_${response.status}`);
    const voices = await response.json();
    if (!Array.isArray(voices) || !voices.length || !voices.every(isPublicVoice)) throw new Error('VOICE_CATALOG_INVALID');
    writeCatalogCache(voices, response.headers.get('etag'), storage);
    return { voices, source: 'network', stale: false };
  } catch (error) {
    return { voices: cached.length ? cached : [FALLBACK_VOICE], source: cached.length ? 'cache' : 'fallback', stale: true, error };
  }
}
