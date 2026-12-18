const DRAFT_KEY = 'ttsmint:login-draft';
const DRAFT_TTL_MS = 10 * 60 * 1000;
const MAX_TEXT_LENGTH = 100000;

function tabStorage() {
  try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; }
}
function currentPath() {
  return typeof location === 'undefined' ? '/' : location.pathname;
}
function validPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//');
}
function validVoiceId(value) { return typeof value === 'string' && /^v_[a-z0-9]+$/i.test(value); }
function validNumber(value, min, max, step) {
  if (value == null) return true;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max && Math.abs((number - min) / step - Math.round((number - min) / step)) < 1e-8;
}
function validDraft(draft) {
  return draft && typeof draft.text === 'string' && draft.text.length <= MAX_TEXT_LENGTH
    && (draft.voice == null || validVoiceId(draft.voice))
    && validNumber(draft.rate, 0.5, 2, 0.1)
    && validNumber(draft.volume, 0, 200, 5)
    && validNumber(draft.pitch, -50, 50, 1)
    && (draft.subtitles == null || typeof draft.subtitles === 'boolean')
    && (draft.subtitleFormat == null || draft.subtitleFormat === 'srt' || draft.subtitleFormat === 'vtt');
}
function cleanDraft(draft) {
  return {
    text: draft.text,
    ...(draft.voice == null ? {} : { voice: draft.voice }),
    ...(draft.rate == null ? {} : { rate: String(draft.rate) }),
    ...(draft.volume == null ? {} : { volume: String(draft.volume) }),
    ...(draft.pitch == null ? {} : { pitch: String(draft.pitch) }),
    ...(draft.subtitles == null ? {} : { subtitles: draft.subtitles }),
    ...(draft.subtitleFormat == null ? {} : { subtitleFormat: draft.subtitleFormat }),
  };
}

/** Temporarily stores the composer draft in sessionStorage across the sign-in redirect. */
export function saveComposerDraft(draft, pathname = currentPath(), now = Date.now(), storage = tabStorage()) {
  if (!storage || !validPath(pathname) || !validDraft(draft)) return false;
  try {
    storage.setItem(DRAFT_KEY, JSON.stringify({ ...cleanDraft(draft), pathname, savedAt: now }));
    return true;
  } catch { return false; }
}

export function restoreComposerDraft(pathname = currentPath(), now = Date.now(), storage = tabStorage()) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(DRAFT_KEY);
    if (!raw) return null;
    storage.removeItem(DRAFT_KEY);
    const draft = JSON.parse(raw);
    if (!validPath(pathname) || draft.pathname !== pathname || !Number.isFinite(draft.savedAt)
      || now < draft.savedAt || now - draft.savedAt > DRAFT_TTL_MS
      || !validDraft(draft)) return null;
    return { ...cleanDraft(draft), pathname, savedAt: draft.savedAt };
  } catch {
    try { storage.removeItem(DRAFT_KEY); } catch { /* Ignore storage errors */ }
    return null;
  }
}
