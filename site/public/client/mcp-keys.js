import { authController, authFetch } from './auth.js';
import {
  buildMcpAgentInstructions,
  buildMcpConfig,
  buildSpeechCurl,
  formatMcpKeySummary,
  getMcpCopy,
  mcpEndpoint,
  mcpErrorMessage,
  normalizeMcpLocale,
  READER_MODEL,
  readerSpeechEndpoint,
} from './mcp-i18n.js';
import { FALLBACK_VOICE, isPublicVoice } from './voice-store.js';

export const MAX_MCP_KEYS = 10;

export function isCurrentMcpResponse(owner, version, currentOwner, currentVersion) {
  return Boolean(owner) && owner === currentOwner && version === currentVersion;
}

export function errorCode(body) {
  return typeof body?.error?.code === 'string' ? body.error.code : '';
}

export async function copyText(value, environment = {}) {
  if (typeof value !== 'string' || !value) return false;
  const browserNavigator = environment.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  const browserDocument = environment.document || (typeof document !== 'undefined' ? document : null);
  try {
    if (!browserNavigator?.clipboard?.writeText) throw new Error('clipboard unavailable');
    await browserNavigator.clipboard.writeText(value);
    return true;
  } catch {
    let input = null;
    try {
      if (!browserDocument?.createElement || !browserDocument.body) return false;
      input = browserDocument.createElement('textarea');
      input.value = value;
      input.setAttribute('readonly', '');
      input.setAttribute('aria-hidden', 'true');
      input.style.position = 'fixed';
      input.style.top = '0';
      input.style.left = '-9999px';
      input.style.opacity = '0';
      browserDocument.body.appendChild(input);
      input.focus();
      input.select();
      return browserDocument.execCommand?.('copy') === true;
    } catch {
      return false;
    } finally {
      if (input) {
        try {
          if (typeof input.remove === 'function') input.remove();
          else if (typeof browserDocument.body.removeChild === 'function') browserDocument.body.removeChild(input);
        } catch {
        }
      }
    }
  }
}

function isCurrent(owner, version, userId, sessionVersion, destroyed) {
  return !destroyed && isCurrentMcpResponse(owner, version, userId, sessionVersion);
}

export function createMcpKeysController(root, dependencies = {}) {
  if (!root) return null;
  const auth = dependencies.auth === undefined ? authController : dependencies.auth;
  const fetcher = dependencies.fetcher || authFetch;
  const origin = dependencies.origin || (typeof window !== 'undefined' ? window.location.origin : '');
  const documentRef = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const locale = normalizeMcpLocale(root.dataset?.locale || (typeof document !== 'undefined' ? document.documentElement?.dataset?.locale : 'en'));
  const copy = getMcpCopy(locale);
  let selfHosted = root.dataset?.selfHosted === "true";
  let loadedVoices = null;
  const query = (selector) => root.querySelector(selector);
  const status = query('[data-mcp-status]');
  const form = query('[data-mcp-create]');
  const list = query('[data-mcp-list]');
  const secret = query('[data-mcp-secret]');
  const token = query('[data-mcp-token]');
  const retry = query('[data-mcp-retry]');
  const fallbackWrap = query('[data-mcp-copy-fallback-wrap]');
  const fallback = query('[data-mcp-copy-fallback]');
  const endpoint = mcpEndpoint(origin);
  const readerEndpoint = readerSpeechEndpoint(origin);
  const readerVoice = query('[data-reader-voice]');
  const currentVoiceId = () => readerVoice?.value || FALLBACK_VOICE.ShortName;
  const speechExample = query('[data-reader-example]');
  const renderSpeechExample = () => {
    if (speechExample) speechExample.textContent = buildSpeechCurl(readerEndpoint, currentVoiceId());
  };
  let userId = null;
  let sessionVersion = 0;
  let transientRevision = 0;
  let destroyed = false;
  let unsubscribe = null;

  root.querySelectorAll('[data-mcp-endpoint], [data-mcp-endpoint-inline]').forEach((node) => {
    node.textContent = endpoint;
  });
  if (query('[data-reader-url]')) query('[data-reader-url]').textContent = readerEndpoint;
  readerVoice?.addEventListener('change', renderSpeechExample);
  renderSpeechExample();

  async function loadReaderVoices() {
    if (!readerVoice || !documentRef?.createElement) return;
    try {
      const response = await fetcher('/v1/voices');
      if (!response.ok) throw new Error('Voice catalog unavailable');
      const voices = await response.json();
      if (!Array.isArray(voices) || !voices.length || !voices.every(isPublicVoice)) throw new Error('Voice catalog invalid');
      if (destroyed) return;
      loadedVoices = voices;
      renderReaderVoiceOptions(voices);
    } catch {
      if (!destroyed) setStatus(copy.readerVoiceUnavailable, true);
    }
  }

  function renderReaderVoiceOptions(voices) {
    if (!readerVoice || !documentRef?.createElement || !Array.isArray(voices) || !voices.length) return;
    const selected = readerVoice.value;
    readerVoice.replaceChildren();
    for (const voice of voices) {
      const option = documentRef.createElement('option');
      option.value = voice.ShortName;
      option.textContent = selfHosted ? voice.FriendlyName
        : `${voice.FriendlyName} · ${voice.ShortName}${Number.isFinite(voice.CreditRate) ? ` · ×${voice.CreditRate}` : ''}`;
      readerVoice.append(option);
    }
    readerVoice.value = voices.some((voice) => voice.ShortName === selected) ? selected : voices.some((voice) => voice.ShortName === FALLBACK_VOICE.ShortName) ? FALLBACK_VOICE.ShortName : voices[0].ShortName;
    renderSpeechExample();
  }

  function setStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.classList?.toggle('error', isError);
  }

  function clearFallbackFields() {
    if (fallback) fallback.value = '';
    if (fallbackWrap) fallbackWrap.hidden = true;
  }

  function clearSecret() {
    transientRevision += 1;
    if (token) token.value = '';
    if (secret) secret.hidden = true;
    clearFallbackFields();
  }

  function clearView() {
    transientRevision += 1;
    list?.replaceChildren();
    if (form) form.hidden = true;
    if (retry) retry.hidden = true;
    clearSecret();
    clearFallbackFields();
  }

  function showManualCopy(value) {
    if (!fallback || !fallbackWrap) return false;
    fallback.value = value;
    fallbackWrap.hidden = false;
    fallback.focus?.();
    fallback.select?.();
    return true;
  }

  function selectSecretForManualCopy() {
    if (!token) return false;
    token.focus?.();
    token.select?.();
    return true;
  }

  async function copyWithFeedback(value, successMessage, fallbackMessage, options = {}) {
    if (!value) {
      setStatus(copy.copyEmpty, true);
      return false;
    }
    const operationRevision = ++transientRevision;
    clearFallbackFields();
    const copied = await copyText(value, dependencies);
    if (operationRevision !== transientRevision || destroyed) return false;
    if (copied) {
      setStatus(successMessage);
      return true;
    }
    if (options.secret) selectSecretForManualCopy();
    else showManualCopy(value);
    setStatus(fallbackMessage, true);
    return false;
  }

  async function api(path = '', options) {
    let response;
    try {
      response = await fetcher(`/account/mcp-keys${path}`, options);
    } catch (cause) {
      throw Object.assign(new Error('MCP request failed'), { code: 'MCP_UNAVAILABLE', cause });
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = errorCode(body) || (response.status === 401 ? 'UNAUTHORIZED' : response.status === 503 ? 'MCP_UNAVAILABLE' : '');
      throw Object.assign(new Error('MCP request failed'), { code, status: response.status });
    }
    return body;
  }

  function renderKeys(rawKeys, owner, version, options = {}) {
    if (!list || !documentRef?.createElement) return;
    const keys = Array.isArray(rawKeys)
      ? rawKeys.filter((key) => key && typeof key === 'object' && !key.revokedAt)
      : [];
    list.replaceChildren();
    for (const key of keys) {
      const item = documentRef.createElement('li');
      const label = documentRef.createElement('p');
      label.textContent = formatMcpKeySummary(key, locale);
      const button = documentRef.createElement('button');
      button.type = 'button';
      button.className = 'secondary-button';
      button.textContent = copy.revoke;
      const name = typeof key.name === 'string' && key.name.trim() ? key.name.trim() : copy.unnamedKey;
      button.setAttribute('aria-label', copy.revokeAria(name));
      button.addEventListener('click', async () => {
        if (!isCurrent(owner, version, userId, sessionVersion, destroyed) || button.disabled) return;
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        button.textContent = copy.revoking;
        setStatus(copy.statuses.revoking);
        try {
          await api(`/${encodeURIComponent(key.id)}`, { method: 'DELETE' });
          if (!isCurrent(owner, version, userId, sessionVersion, destroyed)) return;
          clearSecret();
          setStatus(copy.statuses.revoked);
          await load({ quiet: true, preserveStatus: true });
        } catch (error) {
          if (isCurrent(owner, version, userId, sessionVersion, destroyed)) {
            setStatus(mcpErrorMessage(error?.code, locale), true);
            button.disabled = false;
            button.textContent = copy.revoke;
            button.removeAttribute('aria-busy');
          }
        }
      });
      const template = documentRef.createElement('button');
      template.type = 'button';
      template.className = 'secondary-button';
      template.textContent = copy.readerCopyTemplate;
      template.addEventListener('click', () => {
        if (!isCurrent(owner, version, userId, sessionVersion, destroyed)) return;
        void copyWithFeedback(buildSpeechCurl(readerEndpoint, currentVoiceId()), copy.readerCopySuccess, copy.copyFallback);
      });
      const actions = documentRef.createElement('div');
      actions.className = 'mcp-key-actions';
      actions.append(template, button);
      item.append(label, actions);
      list.append(item);
    }
    const size = list.children.length;
    if (!options.preserveStatus) {
      if (size >= MAX_MCP_KEYS) setStatus(copy.keyLimit);
      else if (size) setStatus(copy.keyCount(size));
      else setStatus(copy.keyEmpty);
    }
    const submit = form?.querySelector('[data-mcp-create-submit]');
    if (submit) submit.disabled = size >= MAX_MCP_KEYS;
  }

  async function load(options = {}) {
    if (!userId || destroyed) return;
    const owner = userId;
    const version = sessionVersion;
    if (!options.quiet) {
      list?.replaceChildren();
      if (form) form.hidden = true;
        if (retry) retry.hidden = true;
      clearSecret();
      setStatus(copy.loading);
    }
    try {
      const body = await api();
      if (!isCurrent(owner, version, userId, sessionVersion, destroyed)) return;
      if (form) form.hidden = false;
      renderKeys(body.keys, owner, version, options);
    } catch (error) {
      if (!isCurrent(owner, version, userId, sessionVersion, destroyed)) return;
      if (form) form.hidden = true;
        list?.replaceChildren();
      if (retry) retry.hidden = false;
      setStatus(mcpErrorMessage(error?.code, locale), true);
    }
  }

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!userId) return;
    const owner = userId;
    const version = sessionVersion;
    const submit = form.querySelector('[data-mcp-create-submit]');
    const name = String(form.elements?.name?.value || '').trim();
    if (!name) {
      setStatus(mcpErrorMessage('INVALID_PARAM', locale), true);
      return;
    }
    if (submit) {
      submit.disabled = true;
      submit.setAttribute('aria-busy', 'true');
      submit.textContent = copy.creating;
    }
    clearSecret();
    setStatus(copy.statuses.creating);
    try {
      const body = await api('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      if (!isCurrent(owner, version, userId, sessionVersion, destroyed)) return;
      if (typeof body.token !== 'string' || !body.token) throw Object.assign(new Error('MCP response invalid'), { code: 'MCP_UNAVAILABLE' });
      if (token) token.value = body.token;
      if (secret) secret.hidden = false;
      form.reset();
      setStatus(copy.statuses.created);
      await load({ quiet: true, preserveStatus: true });
    } catch (error) {
      if (isCurrent(owner, version, userId, sessionVersion, destroyed)) setStatus(mcpErrorMessage(error?.code, locale), true);
    } finally {
      if (isCurrent(owner, version, userId, sessionVersion, destroyed) && submit) {
        submit.removeAttribute('aria-busy');
        submit.textContent = copy.create;
        submit.disabled = Number(list?.children?.length || 0) >= MAX_MCP_KEYS;
      }
    }
  });

  query('[data-mcp-copy]')?.addEventListener('click', () => {
    const value = token?.value?.trim() || '';
    void copyWithFeedback(value, copy.copyKeySuccess, copy.copyKeyFallback, { secret: true });
  });
  query('[data-mcp-copy-endpoint]')?.addEventListener('click', () => {
    void copyWithFeedback(endpoint, copy.copyEndpointSuccess, copy.copyFallback);
  });
  query('[data-mcp-copy-config]')?.addEventListener('click', () => {
    void copyWithFeedback(buildMcpConfig(endpoint), copy.copyConfigSuccess, copy.copyFallback);
  });
  query('[data-mcp-copy-agent]')?.addEventListener('click', () => {
    void copyWithFeedback(buildMcpAgentInstructions(endpoint, locale, selfHosted), copy.copyAgentSuccess, copy.copyFallback);
  });
  query('[data-reader-copy-url]')?.addEventListener('click', () => {
    void copyWithFeedback(readerEndpoint, copy.readerCopySuccess, copy.copyFallback);
  });
  query('[data-reader-copy-model]')?.addEventListener('click', () => {
    void copyWithFeedback(READER_MODEL, copy.readerCopySuccess, copy.copyFallback);
  });
  query('[data-reader-copy-voice]')?.addEventListener('click', () => {
    void copyWithFeedback(currentVoiceId(), copy.readerCopySuccess, copy.copyFallback);
  });
  query('[data-reader-copy-template]')?.addEventListener('click', () => {
    void copyWithFeedback(buildSpeechCurl(readerEndpoint, currentVoiceId()), copy.readerCopySuccess, copy.copyFallback);
  });
  query('[data-reader-copy-once]')?.addEventListener('click', () => {
    if (!userId || secret?.hidden || !token?.value) return;
    void copyWithFeedback(buildSpeechCurl(readerEndpoint, currentVoiceId(), token.value), copy.readerCopySuccess, copy.copyFallback);
  });
  query('[data-mcp-hide]')?.addEventListener('click', clearSecret);
  retry?.addEventListener('click', () => { void load(); });

  const onPageHide = () => clearSecret();
  const onPageShow = (event) => {
    if (event?.persisted && userId && !destroyed) void load();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
  }

  function onAuthState(state) {
    const profileSelfHosted = root.dataset?.selfHosted === "true" || state?.deploymentProfile === 'self-hosted';
    if (profileSelfHosted !== selfHosted) {
      selfHosted = profileSelfHosted;
      if (loadedVoices) renderReaderVoiceOptions(loadedVoices);
    }
    const next = state?.status === 'authenticated' && state.user?.id ? String(state.user.id) : null;
    if (next === userId) return;
    userId = next;
    sessionVersion += 1;
    clearView();
    if (userId) void load();
    else setStatus(copy.signIn);
  }

  if (auth?.subscribe) unsubscribe = auth.subscribe(onAuthState);
  else onAuthState({ status: 'anonymous' });
  void loadReaderVoices();

  return {
    load,
    destroy() {
      destroyed = true;
      unsubscribe?.();
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', onPageHide);
        window.removeEventListener('pageshow', onPageShow);
      }
      clearView();
    },
    getUserId: () => userId,
    getSessionVersion: () => sessionVersion,
  };
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-mcp-keys]');
  if (root) createMcpKeysController(root);
}
