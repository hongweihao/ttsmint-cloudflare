import { authFetch, authController } from './auth.js';
import { loadVoiceCatalog, FALLBACK_VOICE, defaultVoiceById } from './voice-store.js';
import { readVoicePreferences as readVoicePreferencesUnsafe, saveVoicePreferences as saveVoicePreferencesUnsafe, migrateVoicePreferences as migrateVoicePreferencesUnsafe } from './voice-preferences.js';
import { restoreComposerDraft, saveComposerDraft } from './login-draft.js';

const byId = (id) => typeof document === 'undefined' ? null : document.getElementById(id);

const COPY = {
  checking: 'Checking generation access…',
  checkingFailed: 'Could not confirm your session. Sign in or try again.',
  retry: 'Retry',
  signIn: 'Sign in',
  count: (count, max) => `${count.toLocaleString()} / ${max.toLocaleString()} characters`,
  longText: (max) => `Up to ${max.toLocaleString()} characters per generation. Your text is saved here.`,
  loading: 'Loading voices…',
  unavailable: 'Voice library is unavailable. Try again.',
  empty: 'No voices match the selected filters.',
  preview: 'Preview',
  previewUnavailable: 'This preview is temporarily unavailable. Please try again.',
  needText: 'Enter some text first.',
  generating: 'Generating…',
  done: 'Your audio is ready to play or download.',
  failed: (m) => `Generation failed: ${m}`,
  result: 'Result',
  download: 'Download MP3',
  subtitleFile: 'Download subtitles',
  copySubtitle: 'Copy',
  copiedSubtitle: 'Copied',
  subtitleDownload: 'Download',
};

const countUnicodeCodePoints = (value) => Array.from(String(value ?? '')).length;
const languageName = (value) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(value) || value; } catch { return value; } };
const regionName = (value) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(value) || value; } catch { return value; } };
const voiceRegion = (voice) => { try { return new Intl.Locale(voice.Locale).region || ''; } catch { return ''; } };
const voiceName = (voice) => String(voice?.FriendlyName || 'Voice');
const initial = (voice) => voiceName(voice).slice(0, 1).toUpperCase();
const previewUrl = (voice) => voice?.PreviewUrl || `/v1/voice-previews/${encodeURIComponent(voice?.ShortName || '')}/r${Number(voice?.Revision || 1)}.mp3`;

export { previewUrl as voicePreviewUrl };

export function base64Blob(base64, type = 'application/octet-stream') {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  return new Blob([bytes], { type });
}

export function resolveInitialVoice(voices = [], { defaultVoiceId, restoredVoiceId, requestedVoiceId, preferences = {} } = {}, fallback = FALLBACK_VOICE) {
  const find = id => id ? voices.find(voice => voice.ShortName === id) : null;
  const requestedVoice = /^v_[a-z0-9]+$/i.test(requestedVoiceId || '') ? find(requestedVoiceId) : null;
  const savedVoice = find(preferences.voiceId);
  const pageDefault = fallback?.ShortName === defaultVoiceId ? fallback : null;
  return find(restoredVoiceId) || requestedVoice || savedVoice || find(defaultVoiceId) || pageDefault || voices[0] || fallback;
}

export function voiceIdForLoginDraft({ selectedVoiceId, selectionLocked = false, restoredVoiceId, requestedVoiceId, catalogResolved = false } = {}) {
  if (selectionLocked || catalogResolved) return selectedVoiceId;
  if (/^v_[a-z0-9]+$/i.test(restoredVoiceId || '')) return restoredVoiceId;
  if (/^v_[a-z0-9]+$/i.test(requestedVoiceId || '')) return requestedVoiceId;
  return selectedVoiceId;
}

export function shouldLoadInitialCatalog({ initialVoiceId, fallbackVoiceId = FALLBACK_VOICE.ShortName, savedVoiceId, restoredVoiceId, requestedVoiceId } = {}) {
  return initialVoiceId !== fallbackVoiceId || Boolean(savedVoiceId || restoredVoiceId || /^v_[a-z0-9]+$/i.test(requestedVoiceId || ''));
}

export function revealResultIfOutsideViewport(form, resultSlot, view = window) {
  if (form?.dataset?.revealResultOnSuccess !== 'true' || typeof resultSlot?.querySelector !== 'function') return false;
  const viewportHeight = Number(view?.innerHeight || document.documentElement?.clientHeight || 0);
  const operations = [resultSlot.querySelector('audio'), resultSlot.querySelector('.result-actions')]
    .filter(operation => operation && typeof operation.getBoundingClientRect === 'function' && typeof operation.scrollIntoView === 'function')
    .map(operation => ({ element: operation, bounds: operation.getBoundingClientRect() }));
  if (!operations.length) return false;
  const lastBelow = operations.filter(({ bounds }) => bounds.bottom > viewportHeight).at(-1);
  const firstAbove = operations.find(({ bounds }) => bounds.top < 0);
  const target = lastBelow?.element || firstAbove?.element;
  if (!target) return false;
  const reducedMotion = Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  target.scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' });
  return true;
}

const copyText = async (value) => {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(value);
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Copy failed');
};

const readVoicePreferences = () => { try { return readVoicePreferencesUnsafe(localStorage); } catch { return {}; } };
const saveVoicePreferences = value => { try { saveVoicePreferencesUnsafe(value, localStorage); } catch { /* Optional storage */ } };
const migrateVoicePreferences = voices => {
  try { return migrateVoicePreferencesUnsafe(voices, localStorage); }
  catch (error) { if (error?.name === 'SecurityError') return {}; throw error; }
};
const escapeHtml = value => String(value || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function initComposer() {
  const form = byId('composerForm');
  const text = byId('synthesisText');
  if (!form || !text) return;

  const defaultVoice = defaultVoiceById(form.dataset.defaultVoiceId);
  const initialVoice = form.dataset.defaultVoiceName ? { ...defaultVoice, FriendlyName: form.dataset.defaultVoiceName } : defaultVoice;
  const rawRequestedVoiceId = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('voice') || '';
  const requestedVoiceId = /^v_[a-z0-9]+$/i.test(rawRequestedVoiceId) ? rawRequestedVoiceId : '';

  const state = {
    voices: [initialVoice],
    selectedVoice: initialVoice,
    restoredVoiceId: null,
    requestedVoiceId,
    selectionLocked: false,
    catalogResolved: false,
    catalogFailed: false,
    catalogPromise: null,
    preview: null,
    previewId: null,
    audioUrl: null,
    subtitleUrl: null,
    accessMode: 'checking',
    identityReady: false,
    generating: false,
    validationError: false,
  };

  let accountLimit = 2000;
  const generateButton = byId('generateSpeech');
  const accessPanel = byId('guestUsagePanel');
  const accessMessage = byId('guestUsageMessage');
  const accessCountdown = byId('guestUsageCountdown');
  const retryButton = byId('guestRetryButton');
  const signInButton = byId('guestAccountButton');

  const status = (message, kind = '') => {
    const target = byId('generationStatus');
    if (target) {
      target.className = `status-box ${kind}`;
      target.textContent = message;
    }
  };

  const renderCharacterCount = () => {
    const counter = byId('charCount');
    if (!counter) return;
    const count = countUnicodeCodePoints(text.value);
    counter.textContent = !state.identityReady ? COPY.checking : COPY.count(count, accountLimit);
    counter.classList?.toggle('danger', state.identityReady && count > accountLimit);
  };

  const syncGenerationControls = () => {
    if (!generateButton) return;
    const count = countUnicodeCodePoints(text.value);
    const eligible = state.identityReady && state.accessMode === 'account' && count <= accountLimit;
    generateButton.disabled = state.generating || !eligible;
  };

  const setChecking = (failed = false) => {
    state.accessMode = 'checking';
    state.identityReady = false;
    if (accessPanel) accessPanel.hidden = false;
    if (accessMessage) { accessMessage.textContent = failed ? COPY.checkingFailed : COPY.checking; accessMessage.hidden = false; }
    if (accessCountdown) accessCountdown.hidden = true;
    if (retryButton) { retryButton.textContent = COPY.retry; retryButton.hidden = !failed; retryButton.disabled = false; }
    if (signInButton) { signInButton.textContent = COPY.signIn; signInButton.hidden = false; signInButton.disabled = false; }
    renderCharacterCount();
    syncGenerationControls();
  };

  const setSignedOut = () => {
    state.accessMode = 'sign-in';
    state.identityReady = true;
    if (accessPanel) accessPanel.hidden = false;
    if (accessMessage) { accessMessage.textContent = ''; accessMessage.hidden = true; }
    if (accessCountdown) accessCountdown.hidden = true;
    if (retryButton) retryButton.hidden = true;
    if (signInButton) { signInButton.textContent = COPY.signIn; signInButton.hidden = false; signInButton.disabled = false; }
    renderCharacterCount();
    syncGenerationControls();
  };

  const setAccountAccess = () => {
    const changed = state.accessMode !== 'account';
    state.accessMode = 'account';
    state.identityReady = true;
    if (accessPanel) accessPanel.hidden = true;
    if (retryButton) retryButton.hidden = true;
    if (signInButton) signInButton.hidden = true;
    if (changed) status('');
    renderCharacterCount();
    syncGenerationControls();
  };

  const applyIdentity = (snapshot) => {
    if (snapshot?.freeMaxCharacters) accountLimit = snapshot.freeMaxCharacters;
    if (snapshot?.status === 'authenticated') { setAccountAccess(); return; }
    if (snapshot?.status === 'anonymous') { setSignedOut(); return; }
    if (snapshot?.status === 'error') { setChecking(true); return; }
    setChecking(false);
  };

  authController?.subscribe?.(applyIdentity);
  const initializeAccess = async (force = false) => {
    try { await authController?.restore?.(force ? { force: true } : undefined); }
    catch { setChecking(true); return; }
    if (authController?.getState?.()?.status === 'error') { setChecking(true); return; }
    if (authController?.isAuthenticated?.()) setAccountAccess();
    else setSignedOut();
  };
  void initializeAccess();

  if (generateButton) generateButton.disabled = true;
  if (accessPanel) accessPanel.hidden = true;
  renderCharacterCount();
  retryButton?.addEventListener('click', () => { void initializeAccess(true); });
  signInButton?.addEventListener('click', () => authController?.requireLogin?.());

  const playableAudioUrl = (blob) => new Promise((resolve, reject) => {
    if (!(blob instanceof Blob) || blob.size < 32) {
      return reject(new Error('The voice service returned an empty audio file. Please try again.'));
    }
    const url = URL.createObjectURL(blob);
    const probe = new Audio();
    let settled = false;
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      probe.removeAttribute('src');
      if (error) { URL.revokeObjectURL(url); reject(error); }
      else resolve(url);
    };
    probe.preload = 'metadata';
    probe.addEventListener('loadedmetadata', () => Number.isFinite(probe.duration) && probe.duration > 0 ? finish() : finish(new Error('The generated audio could not be decoded. Please try again.')), { once: true });
    probe.addEventListener('error', () => finish(new Error('The generated audio could not be decoded. Please try again.')), { once: true });
    const timer = setTimeout(() => finish(new Error('The generated audio took too long to load. Please try again.')), 8000);
    probe.src = url;
  });

  const renderSelected = () => {
    const voice = state.selectedVoice;
    const avatar = document.querySelector('#openVoiceModal .voice-avatar');
    if (byId('selectedVoiceName')) byId('selectedVoiceName').textContent = voiceName(voice);
    if (byId('selectedVoiceMeta')) byId('selectedVoiceMeta').textContent = `${voice.Locale} · ${voice.Gender}${voice.Role ? ` · ${voice.Role}` : ''}`;
    if (avatar) avatar.textContent = initial(voice);
  };

  const select = (voice, manual = true) => {
    if (!voice) return;
    state.selectedVoice = voice;
    if (manual) {
      state.restoredVoiceId = null;
      state.selectionLocked = true;
      saveVoicePreferences({ ...readVoicePreferences(), voiceId: voice.ShortName, manualVoice: true });
    }
    renderSelected();
  };

  const compactFilters = [
    { select: byId('voiceRegionFilter'), selection: 'all', values: voice => [voiceRegion(voice)], label: regionName },
    { select: byId('voiceLanguageFilter'), selection: 'all', values: voice => voice.Languages || [], label: languageName },
    { select: byId('voiceGenderFilter'), selection: 'all', values: voice => [voice.Gender], label: value => value },
  ];

  const renderCompactFilters = () => {
    let matching = state.voices;
    for (const filter of compactFilters) {
      const available = [...new Set(matching.flatMap(filter.values).filter(Boolean))];
      const options = available.map(value => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = filter.label(value);
        return option;
      }).sort((a, b) => a.textContent.localeCompare(b.textContent, 'en'));
      if (!available.includes(filter.selection)) filter.selection = 'all';
      if (filter.select) {
        filter.select.replaceChildren(filter.select.options[0], ...options);
        filter.select.value = filter.selection;
      }
      if (filter.selection !== 'all') matching = matching.filter(voice => filter.values(voice).includes(filter.selection));
    }
    return matching;
  };

  const updatePreviewButtons = () => document.querySelectorAll('[data-preview-voice]').forEach(button => {
    const playing = button.dataset.previewVoice === state.previewId;
    button.classList.toggle('playing', playing);
    button.querySelector('[aria-hidden]').textContent = playing ? '■' : '▶';
  });

  const stopPreview = () => {
    state.preview?.pause();
    state.preview = null;
    state.previewId = null;
    updatePreviewButtons();
  };

  async function togglePreview(voice) {
    if (!voice) return;
    if (state.previewId === voice.ShortName) return stopPreview();
    stopPreview();
    const audio = new Audio(previewUrl(voice));
    state.preview = audio;
    state.previewId = voice.ShortName;
    const fail = () => {
      stopPreview();
      const target = byId('voiceCatalogState');
      if (target) target.textContent = COPY.previewUnavailable;
    };
    audio.addEventListener('ended', stopPreview, { once: true });
    audio.addEventListener('error', fail, { once: true });
    updatePreviewButtons();
    try {
      const target = byId('voiceCatalogState');
      if (target) target.textContent = '';
      await audio.play();
    } catch { fail(); }
  }

  const renderModal = () => {
    const library = byId('voiceLibrary');
    if (!library) return;
    const items = renderCompactFilters();
    library.innerHTML = items.length ? items.map(v => `<article class="library-voice ${v.ShortName === state.selectedVoice.ShortName ? 'selected' : ''}"><button type="button" class="library-voice-select" data-select-voice="${escapeHtml(v.ShortName)}" aria-pressed="${v.ShortName === state.selectedVoice.ShortName}"><span class="voice-avatar">${escapeHtml(initial(v))}</span><span class="voice-copy"><strong>${escapeHtml(voiceName(v))}</strong><span>${escapeHtml(v.Locale)} · ${escapeHtml(v.Gender)}${v.Role ? ` · ${escapeHtml(v.Role)}` : ''}</span></span></button>${v.PreviewEligible ? `<button type="button" class="voice-preview-button" data-preview-voice="${escapeHtml(v.ShortName)}" aria-label="${COPY.preview} ${escapeHtml(voiceName(v))}"><span aria-hidden="true">▶</span></button>` : ''}</article>`).join('') : `<div class="empty-state" role="status">${COPY.empty}</div>`;
    library.querySelectorAll('[data-select-voice]').forEach(button => button.addEventListener('click', () => {
      select(state.voices.find(v => v.ShortName === button.dataset.selectVoice));
      closeModal();
    }));
    library.querySelectorAll('[data-preview-voice]').forEach(button => button.addEventListener('click', () => togglePreview(state.voices.find(v => v.ShortName === button.dataset.previewVoice))));
    if (byId('voiceCount')) byId('voiceCount').textContent = `${items.length} ${items.length === 1 ? 'voice' : 'voices'}`;
    updatePreviewButtons();
  };

  for (const filter of compactFilters) {
    filter.select?.addEventListener('change', () => {
      filter.selection = filter.select.value;
      renderModal();
      const library = byId('voiceLibrary');
      if (library) library.scrollTop = 0;
    });
  }

  const closeModal = () => {
    stopPreview();
    const modal = byId('voiceModal');
    if (modal) modal.hidden = true;
    document.body.classList.remove('modal-open');
    byId('openVoiceModal')?.focus();
  };

  const applyCatalog = catalog => {
    state.voices = form.dataset.defaultVoiceName && catalog.source === 'fallback' ? [initialVoice] : catalog.voices;
    const prefs = migrateVoicePreferences(state.voices);
    if (!state.selectionLocked) {
      select(resolveInitialVoice(state.voices, {
        defaultVoiceId: initialVoice.ShortName,
        restoredVoiceId: state.restoredVoiceId,
        requestedVoiceId: state.requestedVoiceId,
        preferences: prefs,
      }, initialVoice), false);
    }
    state.catalogResolved = catalog?.source === 'network' || catalog?.source === 'cache';
    state.catalogFailed = !state.catalogResolved;
    return catalog;
  };

  const openModal = async (force = false) => {
    const modal = byId('voiceModal');
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('modal-open');
    const catalogStatus = byId('voiceCatalogState');
    const retry = byId('retryVoiceCatalog');
    catalogStatus.textContent = COPY.loading;
    let stale = true;
    try {
      const catalog = force ? await loadVoiceCatalog({ force: true }) : await (state.catalogPromise ||= loadVoiceCatalog());
      applyCatalog(catalog);
      stale = catalog.stale;
    } catch {
      state.catalogFailed = true;
      state.voices = [initialVoice];
    }
    catalogStatus.textContent = stale ? COPY.unavailable : '';
    if (retry) retry.hidden = !stale;
    renderModal();
    byId('voiceRegionFilter')?.focus();
  };

  text.addEventListener('input', () => {
    renderCharacterCount();
    syncGenerationControls();
    const count = countUnicodeCodePoints(text.value);
    if (state.identityReady && count > accountLimit) {
      state.validationError = true;
      status(COPY.longText(accountLimit), 'error');
    } else if (state.validationError) {
      state.validationError = false;
      status('');
    }
  });

  const inputValue = id => byId(id)?.value;
  const saveDraftBeforeSignIn = () => saveComposerDraft({
    text: text.value,
    voice: voiceIdForLoginDraft({
      selectedVoiceId: state.selectedVoice.ShortName,
      selectionLocked: state.selectionLocked,
      restoredVoiceId: state.restoredVoiceId,
      requestedVoiceId: state.requestedVoiceId,
      catalogResolved: state.catalogResolved,
    }),
    rate: inputValue('rate'),
    volume: inputValue('volume'),
    pitch: inputValue('pitch'),
    subtitles: Boolean(byId('subtitlesToggle')?.checked),
    subtitleFormat: inputValue('subtitleFormat'),
  }, location.pathname);

  window.addEventListener?.('ttsmint:before-password-redirect', saveDraftBeforeSignIn);
  const savedDraft = restoreComposerDraft(location.pathname);
  if (savedDraft) {
    text.value = savedDraft.text;
    for (const id of ['rate', 'volume', 'pitch']) if (typeof savedDraft[id] === 'string' && byId(id)) byId(id).value = savedDraft[id];
    if (byId('subtitlesToggle')) byId('subtitlesToggle').checked = Boolean(savedDraft.subtitles);
    if (byId('subtitleFormat') && typeof savedDraft.subtitleFormat === 'string') {
      byId('subtitleFormat').value = savedDraft.subtitleFormat;
      byId('subtitleFormat').disabled = !savedDraft.subtitles;
    }
    if (typeof savedDraft.voice === 'string' && /^v_[a-z0-9]+$/i.test(savedDraft.voice)) {
      state.restoredVoiceId = savedDraft.voice;
    }
    text.dispatchEvent(new Event('input'));
  }

  const savedVoicePreference = readVoicePreferences();
  if (shouldLoadInitialCatalog({ initialVoiceId: initialVoice.ShortName, savedVoiceId: savedVoicePreference.voiceId, restoredVoiceId: state.restoredVoiceId, requestedVoiceId: state.requestedVoiceId })) {
    state.catalogPromise = loadVoiceCatalog().then(applyCatalog).catch(() => { state.catalogFailed = true; return null; });
  }

  const updateRange = id => {
    const input = byId(id);
    const output = byId(`${id}Output`);
    if (!input || !output) return;
    const value = Number(input.value);
    output.textContent = id === 'rate' ? `${value.toFixed(1)}×` : id === 'volume' ? `${value}%` : `${value > 0 ? '+' : ''}${value}Hz`;
    input.style.setProperty('--range-progress', `${((value - input.min) / (input.max - input.min)) * 100}%`);
  };

  async function generate() {
    if (!text.value.trim()) return status(COPY.needText, 'error');
    if (state.generating || generateButton?.disabled) return;
    state.generating = true;
    syncGenerationControls();
    try {
      await authController?.restore?.();
      if (!authController?.isAuthenticated?.()) {
        setSignedOut();
        return authController?.requireLogin?.();
      }
      setAccountAccess();
      const characterCount = countUnicodeCodePoints(text.value);
      if (characterCount > accountLimit) {
        state.validationError = true;
        return status(COPY.longText(accountLimit), 'error');
      }
      if (!state.selectionLocked && state.catalogPromise) {
        try { await state.catalogPromise; } catch { /* Fall back to default voice. */ }
      }
      if (!state.selectionLocked && /^v_[a-z0-9]+$/i.test(state.requestedVoiceId || '') && (state.catalogFailed || !state.catalogResolved)) {
        status(COPY.unavailable, 'error');
        return;
      }
      const voice = state.selectedVoice;
      const subtitles = Boolean(byId('subtitlesToggle')?.checked);
      const val = id => Number(byId(id)?.value || 0);
      const ratePercent = Math.round((val('rate') - 1) * 100);
      const payload = {
        input: text.value,
        voice: voice.ShortName,
        rate: `${ratePercent >= 0 ? '+' : ''}${ratePercent}%`,
        volume: `${val('volume') - 100 >= 0 ? '+' : ''}${val('volume') - 100}%`,
        pitch: `${val('pitch') >= 0 ? '+' : ''}${val('pitch')}Hz`,
      };
      if (subtitles) payload.subtitle_format = byId('subtitleFormat')?.value || 'srt';
      status(COPY.generating);
      const endpoint = subtitles ? '/v1/audio/speech_subtitles' : '/v1/audio/speech';
      const response = await authFetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      const errorBody = response.ok ? {} : await response.json().catch(() => ({}));
      const errorCode = errorBody?.error?.code;
      if (response.status === 401 || errorCode === 'SESSION_EXPIRED') {
        authController?.markExpired?.();
        return authController?.requireLogin?.();
      }
      if (!response.ok) throw new Error(errorBody?.error?.message || `HTTP ${response.status}`);

      let audio;
      let subtitle = '';
      let format = payload.subtitle_format || 'srt';
      if (subtitles) {
        const body = await response.json();
        audio = base64Blob(body.audio_content_base64, 'audio/mpeg');
        subtitle = body.subtitle_content || '';
        format = body.subtitle_format || format;
      } else {
        audio = await response.blob();
      }
      const nextAudioUrl = await playableAudioUrl(audio);
      if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
      if (state.subtitleUrl) URL.revokeObjectURL(state.subtitleUrl);
      state.audioUrl = nextAudioUrl;
      state.subtitleUrl = subtitle ? URL.createObjectURL(new Blob([subtitle], { type: 'text/plain;charset=utf-8' })) : null;

      const resultSlot = byId('resultSlot');
      resultSlot.innerHTML = `<div class="result-card"><div class="result-head"><strong>✓ ${COPY.result}</strong></div><audio controls src="${state.audioUrl}"></audio><div class="result-actions"><a data-result-download="mp3" href="${state.audioUrl}" download="ttsmint.mp3">↓ ${COPY.download}</a>${state.subtitleUrl ? `<a data-result-download="subtitle" href="${state.subtitleUrl}" download="ttsmint.${format}">↓ ${COPY.subtitleFile}</a>` : ''}</div>${subtitle ? `<div class="subtitle-preview"><div class="subtitle-preview-actions"><button type="button" data-copy-subtitle>${escapeHtml(COPY.copySubtitle)}</button><a data-subtitle-preview-download href="${state.subtitleUrl}" download="ttsmint.${format}">↓ ${escapeHtml(COPY.subtitleDownload)}</a></div><pre class="subtitle-output">${escapeHtml(subtitle)}</pre></div>` : ''}</div>`;
      resultSlot.querySelector('[data-copy-subtitle]')?.addEventListener('click', async (event) => {
        const button = event.currentTarget;
        try {
          await copyText(subtitle);
          button.textContent = COPY.copiedSubtitle;
          setTimeout(() => { if (button.isConnected) button.textContent = COPY.copySubtitle; }, 1800);
        } catch {
          button.textContent = COPY.copySubtitle;
        }
      });
      status(COPY.done, 'success');
      revealResultIfOutsideViewport(form, resultSlot);
    } catch (error) {
      status(COPY.failed(error instanceof Error ? error.message : String(error)), 'error');
    } finally {
      state.generating = false;
      syncGenerationControls();
    }
  }

  byId('openVoiceModal')?.addEventListener('click', () => openModal());
  document.querySelectorAll('[data-close-modal]').forEach(button => button.addEventListener('click', closeModal));
  byId('retryVoiceCatalog')?.addEventListener('click', () => openModal(true));
  byId('clearText')?.addEventListener('click', () => { text.value = ''; text.dispatchEvent(new Event('input')); text.focus(); });
  byId('resetControls')?.addEventListener('click', () => [['rate', '1'], ['volume', '100'], ['pitch', '0']].forEach(([id, value]) => { byId(id).value = value; updateRange(id); }));
  ['rate', 'volume', 'pitch'].forEach(id => { byId(id)?.addEventListener('input', () => updateRange(id)); updateRange(id); });
  byId('subtitlesToggle')?.addEventListener('change', event => { byId('subtitleFormat').disabled = !event.target.checked; });
  form.addEventListener('submit', event => { event.preventDefault(); return generate(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !byId('voiceModal')?.hidden) closeModal(); });
  text.dispatchEvent(new Event('input'));
  renderSelected();
}

export { initComposer };
if (typeof document !== 'undefined') initComposer();
