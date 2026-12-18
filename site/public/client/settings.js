import { authController } from './auth.js';

const SETTINGS_TABS = new Set(['mcp', 'oauth', 'api']);
export function resolveSettingsTab(value) {
  const normalized = String(value || '').replace(/^#/, '').toLowerCase();
  return SETTINGS_TABS.has(normalized) ? normalized : 'mcp';
}

export function applySettingsTab({ tabs, panels, sharedKeys, privateContent }, value) {
  const active = resolveSettingsTab(value);
  if (privateContent) privateContent.dataset.activeTab = active;
  if (sharedKeys) sharedKeys.hidden = active === 'oauth';
  for (const tab of tabs) {
    const selected = tab.dataset.settingsTab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.setAttribute('tabindex', selected ? '0' : '-1');
  }
  for (const panel of panels) {
    panel.hidden = panel.dataset.settingsPanel !== active;
    panel.setAttribute('aria-hidden', String(panel.dataset.settingsPanel !== active));
  }
  return active;
}

const page = typeof document !== 'undefined' ? document.querySelector('[data-settings-page]') : null;
if (!page) {
  // The shared client bundle is loaded on every page. Settings has no work elsewhere.
} else {
  const anonymous = page.querySelector('[data-settings-anonymous]');
  const loading = page.querySelector('[data-settings-loading]');
  const privateContent = page.querySelector('[data-settings-private]');
  const signIn = page.querySelector('[data-settings-sign-in]');
  const tabs = [...page.querySelectorAll('[data-settings-tab]')];
  const panels = [...page.querySelectorAll('[data-settings-panel]')];
  const sharedKeys = page.querySelector('[data-settings-shared-keys]');
  const tabList = page.querySelector('[role="tablist"]');
  const mobileTabs = window.matchMedia?.('(max-width: 760px)');
  const pendingTabStorageKey = 'ttsmint:settings-tab';

  function updateOrientation() {
    tabList?.setAttribute('aria-orientation', mobileTabs?.matches ? 'horizontal' : 'vertical');
  }
  updateOrientation();
  mobileTabs?.addEventListener?.('change', updateOrientation);

  function tabFromHash() {
    return resolveSettingsTab(window.location.hash);
  }

  function setTab(value, updateHash = false) {
    const active = applySettingsTab({ tabs, panels, sharedKeys, privateContent }, value);
    document.querySelectorAll('#languageMenu a[href]').forEach((link) => {
      const target = new URL(link.href, window.location.origin);
      if (target.pathname.endsWith('/account/settings/')) {
        target.hash = active;
        link.href = `${target.pathname}${target.search}${target.hash}`;
      }
    });
    if (updateHash && window.location.hash !== `#${active}`) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${active}`);
  }

  function rememberTabForAuth() {
    try { window.sessionStorage?.setItem(pendingTabStorageKey, tabFromHash()); } catch { /* 存储不可用时仍可正常登录 */ }
  }

  function restoreTabAfterAuthRedirect() {
    if (window.location.hash) return;
    let pending = '';
    try {
      pending = window.sessionStorage?.getItem(pendingTabStorageKey) || '';
      window.sessionStorage?.removeItem(pendingTabStorageKey);
    } catch { pending = ''; }
    if (SETTINGS_TABS.has(pending)) setTab(pending, true);
  }

  function renderAuth(state) {
    const authenticated = state?.status === 'authenticated' && state.user;
    const checking = state?.status === 'unknown' || state?.status === 'restoring' || state?.status === 'authenticating';
    if (loading) loading.hidden = !checking;
    if (anonymous) anonymous.hidden = checking || Boolean(authenticated);
    if (privateContent) privateContent.hidden = !authenticated;
    if (signIn) signIn.disabled = checking;
  }

  setTab(tabFromHash());
  restoreTabAfterAuthRedirect();
  if (!window.location.hash) setTab('mcp', true);
  window.addEventListener('hashchange', () => setTab(tabFromHash()));

  for (const tab of tabs) {
    tab.addEventListener('click', () => setTab(tab.dataset.settingsTab || 'mcp'));
  }
  tabList?.addEventListener('keydown', (event) => {
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = Math.max(0, tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true'));
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length;
    const tab = tabs[next];
    tab?.focus();
    if (tab) { setTab(tab.dataset.settingsTab || 'mcp', true); }
  });
  signIn?.addEventListener('click', () => { rememberTabForAuth(); authController?.requireLogin?.(); });
  document.getElementById('googleSignInButton')?.addEventListener('click', rememberTabForAuth, { capture: true });
  if (authController) authController.subscribe(renderAuth);
  else renderAuth({ status: 'anonymous', user: null });
}
