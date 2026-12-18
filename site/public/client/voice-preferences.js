const KEY = 'ttsmint-voice-preferences-v2';

export function readVoicePreferences(storage = globalThis.localStorage) {
  try { return JSON.parse(storage?.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

export function saveVoicePreferences(value, storage = globalThis.localStorage) {
  try { storage?.setItem(KEY, JSON.stringify(value)); } catch { /* Optional storage */ }
}

export function migrateVoicePreferences(voices, storage = globalThis.localStorage) {
  const current = readVoicePreferences(storage);
  if (current.voiceId || current.migrated) return current;
  const legacy = storage?.getItem('ttsmint-voice');
  const match = voices.find((voice) => voice.ShortName === legacy || voice.FriendlyName === legacy);
  const next = { ...current, voiceId: match?.ShortName, migrated: true, manualVoice: Boolean(match) };
  saveVoicePreferences(next, storage);
  return next;
}
