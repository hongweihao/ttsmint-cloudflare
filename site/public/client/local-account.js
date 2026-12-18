const element = (id) => document.getElementById(id);
const status = element('local-status');
const credentials = element('local-credentials');
const title = element('local-title');
const description = element('local-description');
const username = credentials.elements.namedItem('username');
const password = credentials.elements.namedItem('password');
const tokenInput = credentials.elements.namedItem('token');
const requested = new URLSearchParams(location.search).get('return_to');
const returnTo = safeReturnPath(requested);
const modes = {
  login: { title: 'Sign in to TTSMint', description: 'Sign in to generate speech and subtitles.', submit: 'Sign in' },
  register: { title: 'Create a TTSMint account', description: 'Enter the invitation code from your administrator, then choose a username and password.', code: 'Invitation code', submit: 'Create account' },
  reset: { title: 'Reset password', description: 'Ask your administrator for a reset code, then choose a new password.', code: 'Reset code', submit: 'Reset password' },
  setup: { title: 'Create administrator account', description: 'Use the setup code from your deployment to create the first administrator account.', code: 'Setup code', submit: 'Create administrator account' },
};
let mode = 'login';
let busy = false;

function safeReturnPath(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/u.test(value)) return '/';
  const url = new URL(value, location.origin);
  if (url.origin !== location.origin || /^\/account\/local\/?$/u.test(url.pathname)) return '/';
  return url.pathname + url.search + url.hash;
}

async function request(action, data) {
  const headers = { 'X-TTSMint-Client': 'web' };
  const options = { headers, credentials: 'same-origin' };
  if (data !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(action.startsWith('/') ? action : `/auth/local/${action}`, options);
  const body = response.status === 204 ? {} : await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = modes[action]?.code;
    const message = code && body.error?.code === 'INVALID_TOKEN'
      ? `This ${code.toLowerCase()} is invalid, expired, or already used.`
      : body.error?.message || 'Something went wrong. Please try again.';
    throw new Error(message);
  }
  return body;
}

function showMode(nextMode) {
  mode = nextMode;
  const copy = modes[mode];
  const creatingAccount = mode === 'register' || mode === 'setup';
  const needsCode = Boolean(copy.code);
  title.textContent = copy.title;
  description.textContent = copy.description;
  description.hidden = false;
  element('local-submit').textContent = copy.submit;
  element('local-token-label').textContent = copy.code || '';
  element('token-label').hidden = !needsCode;
  tokenInput.disabled = !needsCode;
  tokenInput.required = needsCode;
  tokenInput.value = '';
  password.value = '';
  password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  element('local-password-label').textContent = mode === 'reset' ? 'New password' : 'Password';
  element('local-password-hint').hidden = mode === 'login';
  element('local-username-hint').hidden = !creatingAccount;
  username.setAttribute('aria-describedby', creatingAccount ? 'local-username-hint' : '');
  password.setAttribute('aria-describedby', mode === 'login' ? '' : 'local-password-hint');
  element('local-alternatives').hidden = mode !== 'login';
  element('local-back').hidden = mode === 'login' || mode === 'setup';
}

async function loadAccount() {
  const { initialized, account } = await request('status');
  element('local-sign-in').hidden = Boolean(account);
  element('local-manage').hidden = !account;
  element('local-admin').hidden = account?.role !== 'admin';
  element('local-username').textContent = account?.username || '';
  element('local-token').value = '';
  element('local-issued').hidden = true;
  if (account) {
    title.textContent = 'Manage account';
    description.hidden = true;
  } else {
    showMode(initialized ? 'login' : 'setup');
  }
  const back = element('local-return');
  back.hidden = !requested;
  back.href = returnTo;
}

async function run(button, action) {
  if (busy) return;
  busy = true;
  if (button) button.disabled = true;
  status.classList.remove('error');
  status.textContent = 'Working…';
  try { status.textContent = await action() || ''; }
  catch (error) {
    status.classList.add('error');
    status.textContent = error.message;
  }
  finally {
    busy = false;
    if (button) button.disabled = false;
  }
}

function showToken({ token, expires_at: expiresAt }, label, recipient) {
  element('local-issued-label').textContent = label;
  element('local-token').value = token;
  element('local-expires').textContent = `Share this ${label.toLowerCase()} with ${recipient}. It can be used once and expires on ${new Date(expiresAt * 1000).toLocaleString('en')}.`;
  element('local-issued').hidden = false;
  element('local-token').select();
}

function bindForm(form, action) {
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    void run(event.submitter, () => action(values));
  });
}

document.querySelectorAll('[data-account-mode]').forEach(button => {
  button.addEventListener('click', () => {
    if (busy) return;
    status.textContent = '';
    showMode(button.dataset.accountMode);
    title.focus();
  });
});
bindForm(credentials, async values => {
  const operation = mode;
  await request(operation, values);
  credentials.reset();
  if (operation === 'reset') {
    await loadAccount();
    username.value = values.username;
    password.focus();
    return 'Password reset. Sign in with your new password.';
  }
  if (requested || operation !== 'setup') location.replace(returnTo);
  else await loadAccount();
});
bindForm(element('local-change'), async (values) => {
  await request('change-password', values);
  element('local-change').reset();
  await loadAccount();
  return 'Password updated. Please sign in again.';
});
bindForm(element('local-reset'), async (values) => showToken(await request('reset-token', values), 'Reset code', 'the user who requested a password reset'));
element('local-invite').addEventListener('click', (event) => {
  void run(event.currentTarget, async () => showToken(await request('invite', {}), 'Invitation code', 'the person you want to invite'));
});
element('local-logout').addEventListener('click', (event) => {
  void run(event.currentTarget, async () => {
    await request('/auth/logout', {});
    await loadAccount();
    return 'You are signed out.';
  });
});
void run(null, loadAccount);
