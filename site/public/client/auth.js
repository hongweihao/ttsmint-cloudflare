const AUTH_COPY = {
  en: {
    signIn: 'Sign in',
    account: 'Account',
    checking: 'Checking session…',
    signOut: 'Sign out',
    failed: 'Could not check your session. Please try again.',
    unavailable: 'Authentication service is temporarily unavailable.',
    expired: 'Your session expired. Sign in again to continue.',
  },
};

function webHeaders(headers = {}) {
  return { ...headers, 'X-TTSMint-Client': 'web' };
}

export async function authFetch(path, options = {}) {
  const headers = webHeaders(options.headers || {});
  return fetch(path, { ...options, headers, credentials: 'same-origin' });
}

export function createAuthController() {
  const state = {
    session: 'unknown',
    user: null,
    passwordLogin: true,
    deploymentProfile: 'self-hosted',
    freeMaxCharacters: 2000,
    error: null,
  };
  const listeners = new Set();
  let restorePromise = null;

  const ui = {
    accountButton: () => document.getElementById('accountButton'),
    accountLabel: () => document.getElementById('accountLabel'),
    accountAvatar: () => document.getElementById('accountAvatar'),
    accountMenuName: () => document.getElementById('accountMenuName'),
    accountMenuEmail: () => document.getElementById('accountMenuEmail'),
    menu: () => document.getElementById('accountMenu'),
    logout: () => document.getElementById('logoutButton'),
  };

  function getState() {
    let status = 'anonymous';
    if (state.user) status = 'authenticated';
    else if (state.session === 'unknown' || state.session === 'restoring') status = state.session;
    else if (state.error) status = 'error';
    return {
      status,
      user: state.user,
      deploymentProfile: state.deploymentProfile,
      freeMaxCharacters: state.freeMaxCharacters,
      error: state.error,
      locale: 'en',
    };
  }

  function render() {
    const snapshot = getState();
    const copy = AUTH_COPY.en;
    const checking = snapshot.status === 'unknown' || snapshot.status === 'restoring';
    const accountText = checking ? copy.checking : state.user ? (state.user.displayName || state.user.email) : copy.signIn;
    const accountButton = ui.accountButton();
    const accountLabel = ui.accountLabel();
    const accountAvatar = ui.accountAvatar();
    const accountMenuName = ui.accountMenuName();
    const accountMenuEmail = ui.accountMenuEmail();
    const logout = ui.logout();
    if (accountButton) {
      accountButton.hidden = false;
      accountButton.disabled = checking;
      accountButton.setAttribute('aria-busy', String(checking));
      accountButton.setAttribute('aria-label', checking ? copy.checking : state.user ? `${copy.account}: ${accountText}` : copy.signIn);
    }
    if (accountLabel) accountLabel.textContent = accountText;
    const localAccountLink = document.getElementById('localAccountLink');
    if (localAccountLink) localAccountLink.hidden = !state.passwordLogin;
    if (accountAvatar) {
      accountAvatar.textContent = checking ? '…' : state.user ? (state.user.displayName || state.user.email || 'T').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || 'T' : 'T';
    }
    if (logout) logout.textContent = copy.signOut;
    if (accountMenuName) accountMenuName.textContent = state.user ? (state.user.displayName || copy.account) : copy.account;
    if (accountMenuEmail) accountMenuEmail.textContent = state.user?.email || '';
    for (const listener of listeners) listener(snapshot);
  }

  function restore({ force = false } = {}) {
    if (force) restorePromise = null;
    if (restorePromise) return restorePromise;
    state.session = 'restoring';
    state.error = null;
    render();
    restorePromise = (async () => {
      try {
        const response = await authFetch('/auth/session');
        if (response.status === 503) throw Object.assign(new Error('SESSION_UNAVAILABLE'), { status: 503 });
        if (!response.ok) {
          state.user = null;
          state.session = 'anonymous';
          return;
        }
        const body = await response.json();
        state.passwordLogin = body.passwordLogin !== false;
        state.deploymentProfile = body.deploymentProfile || 'self-hosted';
        state.freeMaxCharacters = Number.isInteger(body.freeMaxCharacters) ? body.freeMaxCharacters : 2000;
        state.user = body.user || null;
        state.session = state.user ? 'authenticated' : 'anonymous';
        state.error = null;
      } catch (error) {
        state.user = null;
        state.session = 'anonymous';
        state.error = error?.status === 503 ? AUTH_COPY.en.unavailable : AUTH_COPY.en.failed;
      } finally {
        render();
      }
    })();
    return restorePromise;
  }

  function requireLogin(action) {
    if (state.user) return action?.();
    try { window.dispatchEvent?.(new CustomEvent('ttsmint:before-password-redirect')); } catch { /* Draft saving is optional. */ }
    const returnTo = window.location.pathname + window.location.search + window.location.hash;
    window.location.assign(`/account/local/?return_to=${encodeURIComponent(returnTo)}`);
  }

  async function logout() {
    try { await authFetch('/auth/logout', { method: 'POST' }); } catch { /* Clear client state anyway. */ }
    state.session = 'anonymous';
    state.user = null;
    state.error = null;
    const menu = ui.menu();
    if (menu) menu.hidden = true;
    ui.accountButton()?.setAttribute('aria-expanded', 'false');
    render();
  }

  function subscribe(listener) {
    listeners.add(listener);
    listener(getState());
    return () => listeners.delete(listener);
  }

  function isAuthenticated() {
    return Boolean(state.user);
  }

  function markExpired() {
    state.session = 'anonymous';
    state.user = null;
    state.error = AUTH_COPY.en.expired;
    render();
  }

  ui.accountButton()?.addEventListener('click', () => {
    if (!state.user) return requireLogin();
    const menu = ui.menu();
    if (menu) {
      menu.hidden = !menu.hidden;
      ui.accountButton()?.setAttribute('aria-expanded', String(!menu.hidden));
    }
  });
  ui.logout()?.addEventListener('click', () => { void logout(); });
  render();

  return { restore, requireLogin, logout, subscribe, isAuthenticated, markExpired, getState };
}

export const authController = typeof document !== 'undefined' ? createAuthController() : null;
if (authController) void authController.restore();
