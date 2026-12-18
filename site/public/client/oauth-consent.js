const RENEWAL_CONSENT_VERSION = '2026-11-03';

export const OAUTH_SCOPE_LABELS = Object.freeze({
  'voices:read': 'Browse voices',
  'speech:generate': 'Generate speech',
  'generations:read': 'View recent audio',
  offline_access: 'Stay connected',
});

const ERRORS = {
  generic: 'The authorization request could not be processed. Please try again.',
  invalidRequest: 'This authorization request is invalid or expired. Start the connection again from ChatGPT.',
  accountDisabled: 'This TTSMint account is disabled.',
  serviceUnavailable: 'Sign-in is temporarily unavailable. Please try again later.',
  authorizeFailed: 'Authorization failed. Please try again.',
  denyFailed: 'The authorization request could not be declined. Please try again.',
};

export function authFetch(path, options = {}) {
  const headers = { ...(options.headers || {}), 'X-TTSMint-Client': 'web' };
  return fetch(path, { ...options, headers, credentials: 'same-origin' });
}

export const consentFetch = authFetch;

/** @param {Pick<Location, 'pathname' | 'search'> | null} [locationLike] */
export function consentReturnPath(locationLike = typeof window !== 'undefined' ? window.location : null) {
  const pathname = typeof locationLike?.pathname === 'string' && locationLike.pathname.startsWith('/') && !locationLike.pathname.startsWith('//')
    ? locationLike.pathname
    : '/oauth/consent/';
  const search = typeof locationLike?.search === 'string' ? locationLike.search : '';
  return `${pathname}${search}`;
}

export function isCurrentConsentResponse(version, currentVersion, requestId, currentRequestId) {
  return version === currentVersion && Boolean(requestId) && requestId === currentRequestId;
}

function bodyErrorCode(body) {
  return typeof body?.error?.code === 'string' ? body.error.code : typeof body?.error === 'string' ? body.error : '';
}

function errorKeyFor(code, context = 'generic', status = 0) {
  if (code === 'ACCOUNT_DISABLED') return 'accountDisabled';
  if (code === 'invalid_request' || code === 'invalid_client' || code === 'invalid_scope' || code === 'invalid_target' || code === 'OAUTH_REQUEST_INVALID') return 'invalidRequest';
  if (status === 503 || code === 'temporarily_unavailable' || code === 'AUTH_UNAVAILABLE' || code === 'OAUTH_UNAVAILABLE') return 'serviceUnavailable';
  if (context === 'allow') return 'authorizeFailed';
  if (context === 'deny') return 'denyFailed';
  return 'generic';
}

function requestedConsentScopes(rawScopes) {
  const scopes = Array.isArray(rawScopes) ? rawScopes
    : typeof rawScopes === 'string' ? rawScopes.split(' ').filter(Boolean) : [];
  return scopes.every(scope => typeof scope === 'string' && /^[\x21\x23-\x5b\x5d-\x7e]+$/.test(scope)) ? scopes : [];
}

function validRedirect(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 4096) return false;
  try {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://ttsmint.test';
    const target = new URL(value, origin);
    return target.protocol === 'https:' || target.origin === origin;
  } catch {
    return false;
  }
}

/**
 * Self-hosted OAuth consent controller. Keeps the authorization flow isolated
 * from third-party resources and delegates login to `/account/local/`.
 */
export function createOAuthConsentController(root, dependencies = {}) {
  if (!root) return null;
  const fetcher = dependencies.fetcher || authFetch;
  const locationLike = dependencies.location || (typeof window !== 'undefined' ? window.location : null);
  const documentLike = dependencies.document || root.ownerDocument || (typeof document !== 'undefined' ? document : null);
  const requestId = new URLSearchParams(locationLike?.search || '').get('request_id') || '';
  const query = (selector) => root.querySelector(selector);
  const loading = query('[data-oauth-loading]');
  const summary = query('[data-oauth-summary]');
  const login = query('[data-oauth-login]');
  const authorize = query('[data-oauth-authorize]');
  const ineligible = query('[data-oauth-ineligible]');
  const errorNode = query('[data-oauth-error]');
  const retry = query('[data-oauth-retry]');

  let version = 0;
  let destroyed = false;
  let eligible = false;
  let consentBody = null;

  function setError(key = '', showRetry = false) {
    if (errorNode) {
      const message = key ? (ERRORS[key] || ERRORS.generic) : '';
      errorNode.textContent = message;
      errorNode.hidden = !message;
    }
    if (retry) retry.hidden = !showRetry;
  }

  function hideSections() {
    if (summary) summary.hidden = true;
    if (login) login.hidden = true;
    if (authorize) authorize.hidden = true;
    if (ineligible) ineligible.hidden = true;
  }

  function showLoading() {
    hideSections();
    if (loading) loading.hidden = false;
    setError('');
  }

  function renderScopes(rawScopes) {
    const node = query('[data-oauth-scopes]');
    if (!node) return;
    const requested = requestedConsentScopes(rawScopes);
    const ownerDocument = node.ownerDocument || documentLike;
    if (!ownerDocument?.createElement) return;
    node.replaceChildren();
    for (const scope of requested) {
      const label = OAUTH_SCOPE_LABELS[scope];
      if (!label) continue;
      const item = ownerDocument.createElement('li');
      item.textContent = label;
      node.append(item);
    }
  }

  function renderBodyCopy() {
    if (!consentBody) return;
    renderScopes(consentBody.scopes);
    const scopes = requestedConsentScopes(consentBody.scopes);
    const durableConsent = consentBody.renewalConsentVersion === RENEWAL_CONSENT_VERSION;
    const renewal = durableConsent || scopes.includes('offline_access');
    const renewalNote = query('[data-oauth-renewal-note]');
    if (renewalNote) {
      renewalNote.textContent = durableConsent
        ? 'You can disconnect in settings at any time.'
        : renewal
          ? 'Stay connected for up to 15 days. Reconnect when it expires. Disconnect at any time in settings.'
          : 'Connect for 2 hours. Reconnect when it expires.';
      renewalNote.dataset.mode = renewal ? 'renewal' : 'short-term';
    }
    const allow = query('[data-oauth-allow]');
    if (allow) allow.textContent = renewal ? 'Allow and keep connected' : 'Allow short-term connection';
    const note = query('[data-oauth-eligibility]');
    if (note) {
      const canGenerate = eligible && scopes.includes('speech:generate');
      note.hidden = !canGenerate;
      note.textContent = canGenerate ? 'Speech generation shares your free allowance with the website and API.' : '';
    }
  }

  function renderSummary(body) {
    consentBody = body;
    if (summary) summary.hidden = false;
    const name = query('[data-oauth-client-name]');
    if (name) name.textContent = typeof body.clientName === 'string' && body.clientName.trim() ? body.clientName : 'ChatGPT';
    renderBodyCopy();
  }

  async function loadConsent() {
    if (!requestId || destroyed) {
      hideSections();
      if (loading) loading.hidden = true;
      setError('invalidRequest');
      return;
    }
    const currentVersion = ++version;
    showLoading();
    try {
      const response = await fetcher(`/oauth/consent?request_id=${encodeURIComponent(requestId)}`);
      const payload = await response.json().catch(() => ({}));
      const body = payload && typeof payload === 'object' ? payload : {};
      if (!response.ok) throw Object.assign(new Error('consent load failed'), { code: bodyErrorCode(body), status: response.status });
      if (!isCurrentConsentResponse(currentVersion, version, requestId, requestId)) return;
      if (loading) loading.hidden = true;
      renderSummary(body);
      const authenticated = body.authenticated === true && body.user && typeof body.user.email === 'string';
      eligible = body.eligible === true;
      if (!authenticated) {
        const passwordLink = query('[data-oauth-password]');
        if (passwordLink) {
          passwordLink.hidden = false;
          passwordLink.href = `/account/local/?return_to=${encodeURIComponent(consentReturnPath(locationLike))}`;
        }
        if (login) login.hidden = false;
        return;
      }
      const account = query('[data-oauth-account-email]');
      if (account) account.textContent = body.user.displayName || body.user.email;
      if (eligible) {
        if (authorize) authorize.hidden = false;
      } else if (ineligible) {
        ineligible.hidden = false;
      }
      renderBodyCopy();
    } catch (error) {
      if (!isCurrentConsentResponse(currentVersion, version, requestId, requestId)) return;
      if (loading) loading.hidden = true;
      hideSections();
      setError(errorKeyFor(error?.code, 'generic', error?.status), true);
    }
  }

  root.querySelectorAll('[data-oauth-switch]').forEach((button) => button.addEventListener('click', async (event) => {
    event.preventDefault();
    const currentVersion = ++version;
    showLoading();
    try { await fetcher('/auth/logout', { method: 'POST' }); } catch { /* Ignore logout error */ }
    if (current(currentVersion)) await loadConsent();
  }));

  function current(versionAtStart) {
    return !destroyed && versionAtStart === version;
  }

  root.querySelectorAll('[data-oauth-allow], [data-oauth-deny]').forEach((button) => button.addEventListener('click', async () => {
    const decision = button.hasAttribute('data-oauth-allow') ? 'allow' : 'deny';
    if (destroyed || button.disabled || (decision === 'allow' && !eligible)) return;
    const decisionBody = { request_id: requestId, decision };
    if (decision === 'allow' && consentBody?.renewalConsentVersion === RENEWAL_CONSENT_VERSION) {
      decisionBody.connection_duration = 'long';
      decisionBody.consent_version = consentBody.renewalConsentVersion;
    }
    const currentVersion = version;
    root.querySelectorAll('[data-oauth-allow], [data-oauth-deny]').forEach((item) => { item.disabled = true; item.setAttribute('aria-busy', 'true'); });
    setError('');
    try {
      const response = await fetcher('/oauth/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(decisionBody),
      });
      const payload = await response.json().catch(() => ({}));
      const body = payload && typeof payload === 'object' ? payload : {};
      if (!response.ok || !validRedirect(body.redirectUrl)) throw Object.assign(new Error('consent decision failed'), { code: bodyErrorCode(body), status: response.status });
      if (!isCurrentConsentResponse(currentVersion, version, requestId, requestId)) return;
      window.location.assign(body.redirectUrl);
    } catch (error) {
      if (!isCurrentConsentResponse(currentVersion, version, requestId, requestId)) return;
      setError(errorKeyFor(error?.code, decision, error?.status));
      root.querySelectorAll('[data-oauth-allow], [data-oauth-deny]').forEach((item) => { item.disabled = false; item.removeAttribute('aria-busy'); });
    }
  }));

  retry?.addEventListener('click', () => { void loadConsent(); });
  query('[data-oauth-theme]')?.addEventListener('click', () => {
    const html = document.documentElement;
    const next = html.dataset.theme === 'dark' ? 'light' : 'dark';
    html.dataset.theme = next;
    try { localStorage.setItem('ttsmint-theme', next); } catch { /* Theme preference is optional */ }
  });
  try {
    const stored = localStorage.getItem('ttsmint-theme');
    if (stored === 'dark' || stored === 'light') document.documentElement.dataset.theme = stored;
  } catch { /* Theme preference is optional */ }

  void loadConsent();
  return {
    loadConsent,
    destroy() { destroyed = true; version += 1; hideSections(); },
    getRequestId: () => requestId,
  };
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-oauth-consent]');
  if (root) createOAuthConsentController(root);
}
