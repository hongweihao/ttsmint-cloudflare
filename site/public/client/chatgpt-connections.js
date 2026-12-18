import { authController, authFetch } from './auth.js';
import {
  CHATGPT_LOCALES,
  CHATGPT_DEFAULT_LOCALE,
  CHATGPT_COPY,
  OAUTH_SCOPES,
  chatgptCopyFor,
  normalizeChatGptLocale,
} from './chatgpt-i18n.js';

export const MAX_CONNECTIONS = 5;
export { CHATGPT_COPY, CHATGPT_LOCALES, OAUTH_SCOPES, chatgptCopyFor, normalizeChatGptLocale };

export function clientIdFor(client) {
  if (!client || typeof client !== 'object') return '';
  const value = client.id ?? client.client_id ?? client.clientId;
  return typeof value === 'string' ? value.trim() : '';
}

export function isCurrentConnectionResponse(owner, version, currentOwner, currentVersion) {
  return Boolean(owner) && owner === currentOwner && version === currentVersion;
}

function dateValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date((value < 10 ** 12 ? value * 1000 : value));
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return new Date(numeric < 10 ** 12 ? numeric * 1000 : numeric);
    return new Date(value);
  }
  return null;
}

export function formatChatGptDate(value, locale = CHATGPT_DEFAULT_LOCALE) {
  const date = dateValue(value);
  if (!date || Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(normalizeChatGptLocale(locale), {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '—';
  }
}

// 保留这个名字，便于已有浏览器测试和调用方继续使用。
export const formatDate = formatChatGptDate;

function errorCode(body) {
  if (typeof body?.error?.code === 'string') return body.error.code;
  if (typeof body?.error === 'string') return body.error;
  return '';
}

export function friendlyError(code, fallback, copy = chatgptCopyFor(CHATGPT_DEFAULT_LOCALE)) {
  if (code === 'OAUTH_DISABLED' || code === 'OAUTH_NOT_ENABLED' || code === 'OAUTH_UNAVAILABLE' || code === 'temporarily_unavailable') return copy.oauthDisabled;
  if (code === 'OAUTH_CLIENT_LIMIT') return copy.limit;
  if (code === 'INVALID_REDIRECT_URI' || code === 'INVALID_PARAM') return copy.invalidRedirect;
  return fallback;
}

export function oauthDisabled(code) {
  return code === 'OAUTH_DISABLED' || code === 'OAUTH_NOT_ENABLED' || code === 'OAUTH_UNAVAILABLE' || code === 'temporarily_unavailable';
}

function normalizeOrigin(value) {
  const candidate = String(value || '').trim();
  if (!candidate) return '';
  try {
    return new URL(candidate).origin;
  } catch {
    return candidate.replace(/\/+$/, '');
  }
}

function endpoint(origin, pathname) {
  return `${normalizeOrigin(origin)}${pathname}`;
}

/**
 * 生成可直接交给 Agent 的配置说明。
 * 这里只放公开配置和 client_id，绝不放 API key、token 或授权码。
 */
export function buildAgentInstructions({ origin = '', clientId = '', locale = CHATGPT_DEFAULT_LOCALE, scopes = OAUTH_SCOPES } = {}) {
  const copy = chatgptCopyFor(locale);
  const mcpUrl = endpoint(origin, '/mcp');
  const authorizationUrl = endpoint(origin, '/oauth/authorize');
  const tokenUrl = endpoint(origin, '/oauth/token');
  const id = typeof clientId === 'string' ? clientId.trim() : '';
  return [
    copy.agentTitle,
    copy.agentServer(mcpUrl),
    copy.agentAuthMethod,
    copy.agentAuthorization(authorizationUrl),
    copy.agentToken(tokenUrl),
    copy.agentSecret,
    copy.agentScope(scopes),
    id ? copy.agentClientId(id) : copy.agentClientIdMissing,
    '',
    copy.agentStepsTitle,
    ...copy.agentSteps.map((step, index) => `${index + 1}. ${step}`),
    copy.agentNoDirect,
  ].join('\n');
}

export async function copyText(value) {
  if (!value || typeof document === 'undefined') return false;
  try {
    if (!globalThis.navigator?.clipboard?.writeText) throw new Error('clipboard unavailable');
    await globalThis.navigator.clipboard.writeText(value);
    return true;
  } catch {
    let field;
    try {
      field = document.createElement('textarea');
      field.value = value;
      field.setAttribute('readonly', '');
      field.setAttribute('aria-hidden', 'true');
      field.style.position = 'fixed';
      field.style.top = '0';
      field.style.left = '0';
      field.style.width = '1px';
      field.style.height = '1px';
      field.style.opacity = '0';
      document.body?.appendChild(field);
      field.focus?.();
      field.select?.();
      return typeof document.execCommand === 'function' && document.execCommand('copy') === true;
    } catch {
      return false;
    } finally {
      field?.remove();
    }
  }
}

function redirectUriFor(client) {
  const value = client?.redirectUri ?? client?.redirect_uri;
  return typeof value === 'string' && value.trim() ? value : '';
}

function createdAtFor(client) {
  return client?.createdAt ?? client?.created_at;
}

function lastUsedAtFor(client) {
  return client?.lastUsedAt ?? client?.last_used_at;
}

/**
 * 账单页使用常规认证控制器。依赖注入让浏览器模块可以在测试中明确晚响应
 * 的归属规则，也避免为这个卡片引入额外的 DOM 库。
 */
export function createChatGptConnectionsController(root, dependencies = {}) {
  if (!root) return null;
  const auth = dependencies.auth === undefined ? authController : dependencies.auth;
  const fetcher = dependencies.fetcher || authFetch;
  const origin = normalizeOrigin(dependencies.origin || (typeof window !== 'undefined' ? window.location.origin : ''));
  const locale = normalizeChatGptLocale(root.dataset?.locale || (typeof document !== 'undefined' ? document.documentElement?.dataset?.locale : '') || CHATGPT_DEFAULT_LOCALE);
  const copy = chatgptCopyFor(locale);
  const query = (selector) => root.querySelector(selector);
  const queryAll = (selector) => Array.from(root.querySelectorAll(selector));
  const status = query('[data-chatgpt-status]');
  const content = query('[data-chatgpt-content]');
  const form = query('[data-chatgpt-create]');
  const list = query('[data-chatgpt-list]');
  const empty = query('[data-chatgpt-empty]');
  const count = query('[data-chatgpt-count]');
  const config = query('[data-chatgpt-config]');
  const retry = query('[data-chatgpt-retry]');
  const fallback = query('[data-chatgpt-copy-fallback]');
  const fallbackText = query('[data-chatgpt-copy-fallback-text]');
  let userId = null;
  let sessionVersion = 0;
  let copyRevision = 0;
  let destroyed = false;
  let unsubscribe = null;

  function setStatus(message, isError = false) {
    if (!status) return;
    status.textContent = message;
    status.classList?.toggle('error', isError);
  }

  function clearFallback() {
    if (fallbackText) fallbackText.value = '';
    if (fallback) fallback.hidden = true;
  }

  function invalidateCopy() {
    copyRevision += 1;
    clearFallback();
  }

  function showFallback(value) {
    if (!fallbackText || !fallback) return;
    fallbackText.value = value;
    fallback.hidden = false;
    try {
      fallbackText.focus?.();
      fallbackText.select?.();
    } catch {
      // 某些浏览器禁止脚本聚焦时仍保留可选择文本区域。
    }
  }

  function clearConfig() {
    invalidateCopy();
    if (config) config.hidden = true;
    const idNode = query('[data-chatgpt-client-id]');
    if (idNode) idNode.textContent = '';
    const authorization = query('[data-chatgpt-authorization-url]');
    if (authorization) authorization.textContent = '—';
    const token = query('[data-chatgpt-token-url]');
    if (token) token.textContent = '—';
  }

  function setPublicEndpoint() {
    const endpointNode = query('[data-chatgpt-mcp-url]');
    if (endpointNode) endpointNode.textContent = endpoint(origin, '/mcp');
  }

  function clearView() {
    list?.replaceChildren();
    if (empty) empty.hidden = false;
    if (count) count.textContent = '';
    clearConfig();
    clearFallback();
    setPublicEndpoint();
    if (content) content.hidden = true;
    if (retry) retry.hidden = true;
  }

  function updateLoadedStatus(size) {
    if (size >= MAX_CONNECTIONS) setStatus(copy.limit);
    else if (size > 0) setStatus(copy.loaded(size));
    else setStatus('');
  }

  function renderConfig(clientId) {
    if (!config || !clientId) return;
    const idNode = query('[data-chatgpt-client-id]');
    const authorization = query('[data-chatgpt-authorization-url]');
    const token = query('[data-chatgpt-token-url]');
    if (idNode) idNode.textContent = clientId;
    if (authorization) authorization.textContent = endpoint(origin, '/oauth/authorize');
    if (token) token.textContent = endpoint(origin, '/oauth/token');
    config.hidden = false;
  }

  function isCurrent(owner, version) {
    return !destroyed && isCurrentConnectionResponse(owner, version, userId, sessionVersion);
  }

  async function copyAndAnnounce(value, label, guard = {}) {
    if (!value || value === '—') return false;
    const operation = ++copyRevision;
    clearFallback();
    const copied = await copyText(value);
    if (destroyed || operation !== copyRevision || (guard.owner && !isCurrent(guard.owner, guard.version))) return copied;
    if (copied) {
      clearFallback();
      setStatus(copy.copied(label));
    } else {
      showFallback(value);
      setStatus(copy.copyFailed, true);
    }
    return copied;
  }

  function renderClients(rawClients, owner, version, options = {}) {
    if (!list) return;
    const clients = Array.isArray(rawClients)
      ? rawClients.filter((client) => client && typeof client === 'object' && !client.revokedAt && !client.revoked_at)
      : [];
    list.replaceChildren();
    for (const client of clients) {
      const clientId = clientIdFor(client);
      if (!clientId) continue;
      const item = document.createElement('li');
      const details = document.createElement('div');
      details.className = 'chatgpt-connection-copy';
      const name = document.createElement('strong');
      const nameValue = typeof client.name === 'string' && client.name.trim() ? client.name.trim() : copy.unnamedConnection;
      name.textContent = nameValue;
      const id = document.createElement('span');
      id.className = 'chatgpt-connection-id';
      id.textContent = copy.connectionId(clientId);
      const callback = document.createElement('span');
      callback.textContent = copy.callback(redirectUriFor(client) || copy.notAvailable);
      const usage = document.createElement('span');
      const created = formatChatGptDate(createdAtFor(client), locale);
      const lastUsed = lastUsedAtFor(client);
      usage.textContent = lastUsed
        ? `${copy.createdAt(created)} · ${copy.lastUsedAt(formatChatGptDate(lastUsed, locale))}`
        : `${copy.createdAt(created)} · ${copy.neverUsed}`;
      details.append(name, id, callback, usage);

      const actions = document.createElement('div');
      actions.className = 'chatgpt-connection-actions';
      const copyButton = document.createElement('button');
      copyButton.type = 'button';
      copyButton.className = 'secondary-button';
      copyButton.textContent = copy.copyId;
      copyButton.setAttribute('aria-label', `${copy.copyId}: ${clientId}`);
      copyButton.addEventListener('click', () => {
        void copyAndAnnounce(clientId, copy.clientIdCopiedLabel, { owner, version });
      });

      const revokeButton = document.createElement('button');
      revokeButton.type = 'button';
      revokeButton.className = 'secondary-button';
      revokeButton.textContent = copy.revoke;
      revokeButton.setAttribute('aria-label', copy.revokeAria(nameValue));
      revokeButton.addEventListener('click', async () => {
        if (!isCurrent(owner, version) || revokeButton.disabled) return;
        revokeButton.disabled = true;
        revokeButton.setAttribute('aria-busy', 'true');
        try {
          const response = await fetcher(`/account/oauth-clients/${encodeURIComponent(clientId)}`, { method: 'DELETE' });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) throw Object.assign(new Error('revoke failed'), { code: errorCode(body) });
          if (!isCurrent(owner, version)) return;
          setStatus(copy.revoked);
          await load({ quiet: true, preserveConfig: true, preserveStatus: true });
        } catch (error) {
          if (isCurrent(owner, version)) {
            setStatus(friendlyError(error?.code, copy.revokeError, copy), true);
            revokeButton.disabled = false;
            revokeButton.removeAttribute('aria-busy');
          }
        }
      });
      actions.append(copyButton, revokeButton);
      item.append(details, actions);
      list.append(item);
    }
    const size = list.children.length;
    if (empty) empty.hidden = size > 0;
    if (count) count.textContent = copy.count(size, MAX_CONNECTIONS);
    if (form) {
      const submit = form.querySelector('[data-chatgpt-create-submit]');
      if (submit) submit.disabled = size >= MAX_CONNECTIONS;
    }
    if (!options.preserveStatus) updateLoadedStatus(size);
  }

  async function load(options = {}) {
    if (!userId || destroyed) return;
    const owner = userId;
    const version = sessionVersion;
    if (!options.quiet) {
      clearView();
      if (content) content.hidden = true;
      setStatus(copy.loading);
    }
    if (retry) retry.hidden = true;
    try {
      const response = await fetcher('/account/oauth-clients');
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error('load failed'), { code: errorCode(body) });
      if (!isCurrent(owner, version)) return;
      if (content) content.hidden = false;
      if (form) form.hidden = false;
      renderClients(body.clients, owner, version, options);
      if (body.enabled === false) {
        if (form) form.hidden = true;
        setStatus(copy.oauthDisabled);
      }
    } catch (error) {
      if (!isCurrent(owner, version)) return;
      if (content) content.hidden = true;
        if (retry) retry.hidden = oauthDisabled(error?.code);
      setStatus(friendlyError(error?.code, copy.loadError, copy), true);
    }
  }

  function currentOwnerGuard() {
    return { owner: userId, version: sessionVersion };
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!userId || destroyed) return;
      const owner = userId;
      const version = sessionVersion;
      const submit = form.querySelector('[data-chatgpt-create-submit]');
      const name = String(form.elements?.name?.value || '').trim();
      const redirectUri = String(form.elements?.redirect_uri?.value || '').trim();
      if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); }
      setStatus(copy.registering);
      try {
        const response = await fetcher('/account/oauth-clients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, redirect_uri: redirectUri }),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(new Error('create failed'), { code: errorCode(body) });
        const clientId = typeof body.client_id === 'string' ? body.client_id.trim() : clientIdFor(body.client);
        const authMethod = body.token_endpoint_auth_method ?? body.tokenEndpointAuthMethod;
        if (!clientId || authMethod !== 'none') throw Object.assign(new Error('unexpected response'), { code: 'UNEXPECTED_RESPONSE' });
        if (!isCurrent(owner, version)) return;
        renderConfig(clientId);
        form.reset();
        setStatus(copy.created);
        await load({ quiet: true, preserveConfig: true, preserveStatus: true });
      } catch (error) {
        if (isCurrent(owner, version)) {
          const fallbackMessage = error?.code === 'UNEXPECTED_RESPONSE' ? copy.unexpectedResponse : copy.createError;
          setStatus(friendlyError(error?.code, fallbackMessage, copy), true);
        }
      } finally {
        if (isCurrent(owner, version) && submit) {
          submit.removeAttribute('aria-busy');
          submit.disabled = Number(list?.children?.length || 0) >= MAX_CONNECTIONS;
        }
      }
    });
  }

  query('[data-chatgpt-copy-mcp]')?.addEventListener('click', () => {
    void copyAndAnnounce(endpoint(origin, '/mcp'), copy.mcpCopiedLabel);
  });

  queryAll('[data-chatgpt-copy-value="authorization"]').forEach((button) => {
    button.addEventListener('click', () => {
      const value = query('[data-chatgpt-authorization-url]')?.textContent?.trim() || '';
      void copyAndAnnounce(value, copy.authorizationCopiedLabel, currentOwnerGuard());
    });
  });
  queryAll('[data-chatgpt-copy-value="token"]').forEach((button) => {
    button.addEventListener('click', () => {
      const value = query('[data-chatgpt-token-url]')?.textContent?.trim() || '';
      void copyAndAnnounce(value, copy.tokenCopiedLabel, currentOwnerGuard());
    });
  });
  query('[data-chatgpt-copy]')?.addEventListener('click', () => {
    const value = query('[data-chatgpt-client-id]')?.textContent?.trim() || '';
    void copyAndAnnounce(value, copy.clientIdCopiedLabel, currentOwnerGuard());
  });
  queryAll('[data-chatgpt-copy-instructions]').forEach((button) => {
    button.addEventListener('click', () => {
      const value = buildAgentInstructions({
        origin,
        clientId: query('[data-chatgpt-client-id]')?.textContent?.trim() || '',
        locale,
      });
      void copyAndAnnounce(value, copy.instructionsCopiedLabel, currentOwnerGuard());
    });
  });
  query('[data-chatgpt-hide-config]')?.addEventListener('click', clearConfig);
  retry?.addEventListener('click', () => { void load(); });
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', clearView);
    window.addEventListener('pageshow', (event) => {
      if (!event.persisted || destroyed) return;
      setPublicEndpoint();
      if (userId) void load();
      else setStatus(copy.signIn);
    });
  }

  function onAuthState(state) {
    const nextUserId = state?.status === 'authenticated' && state.user?.id ? String(state.user.id) : null;
    if (nextUserId === userId) return;
    userId = nextUserId;
    sessionVersion += 1;
    clearView();
    if (userId) void load();
    else setStatus(copy.signIn);
  }

  setPublicEndpoint();
  if (auth?.subscribe) unsubscribe = auth.subscribe(onAuthState);
  else onAuthState({ status: 'anonymous' });

  return {
    load,
    destroy() {
      destroyed = true;
      unsubscribe?.();
      clearView();
    },
    getUserId: () => userId,
  };
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-chatgpt-connections]');
  if (root) createChatGptConnectionsController(root);
}
