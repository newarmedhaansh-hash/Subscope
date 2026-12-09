import { switchAccount, getState } from '../store.js';
import { googleConfigured, renderGoogleButton, startLocalSession, knownAccounts, getConfig, setGoogleClientId, CLIENT_ID_PATTERN } from '../auth.js';
import { esc, toast, modal } from '../ui.js';

export const autoRefresh = false;

const APPLE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.32.8-.69 0-1.74-.78-2.86-.76-1.47.02-2.83.86-3.59 2.17-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.25 2.73 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.08 2.65-2.14.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.3-.88-2.31-3.5zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.69-.92 2.69.97.07 1.96-.5 2.56-1.24z"/></svg>';

function afterSignIn(navigate) {
  switchAccount();
  navigate(getState().profile ? 'overview' : 'onboarding');
}

export function render(root, { navigate }) {
  const configured = googleConfigured();
  const accounts = knownAccounts();
  root.innerHTML = `<div class="onboard" style="max-width:460px">
    <div class="brand" style="justify-content:center;margin-bottom:18px"><svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="11" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="16" cy="16" r="4" fill="var(--accent-2)"/></svg><span>SUBSCOPE</span></div>
    <div class="card" style="padding:28px">
      <h1 style="text-align:center">Sign in</h1>
      <p class="muted mt-s" style="text-align:center">Each account keeps its own subscriptions on this device.</p>
      <div class="stack mt" style="align-items:center">
        ${configured ? '<div data-gbtn style="min-height:44px;display:flex;justify-content:center"><div class="skeleton" style="width:300px;height:40px;border-radius:20px"></div></div>'
          : '<button class="btn" style="width:300px;justify-content:center;border-radius:20px;padding:10px" data-gsetup><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg> Continue with Google</button><span class="small faint">One-time setup needed — free</span>'}
        <button class="btn" style="width:300px;justify-content:center;border-radius:20px;padding:10px" data-apple>${APPLE_ICON} Continue with Apple</button>
        <div class="row" style="width:100%;margin:6px 0"><span style="flex:1;height:1px;background:var(--line)"></span><span class="small faint">or</span><span style="flex:1;height:1px;background:var(--line)"></span></div>
        <button class="btn ghost" style="width:300px;justify-content:center" data-local>Continue without an account</button>
        <span class="small faint" style="text-align:center">Your data stays in this browser either way.</span>
      </div>
      ${accounts.length ? `<div class="mt"><h3 class="mb">Used on this device</h3><div class="stack">${accounts.map((a) => `<div class="row small">${a.picture ? `<img src="${esc(a.picture)}" alt="" width="24" height="24" style="border-radius:50%" referrerpolicy="no-referrer"/>` : ''}<span>${esc(a.name || a.email)}</span><span class="faint">${esc(a.email)}</span></div>`).join('')}</div><p class="small faint mt-s">Sign in with Google again to open one of these.</p></div>` : ''}
      <p class="small faint mt" style="text-align:center">${configured ? `<a href="#" data-gsetup>Google sign-in settings</a>` : ''}</p>
    </div></div>`;

  if (configured) {
    renderGoogleButton(root.querySelector('[data-gbtn]'), {
      onSuccess: (s) => { toast(`Signed in as ${s.email || s.name}`); afterSignIn(navigate); },
      onError: (msg) => toast(msg, 'error'),
    }).catch((e) => { root.querySelector('[data-gbtn]').innerHTML = `<p class="small bad">${esc(e.message)}</p>`; });
  }
  root.querySelectorAll('[data-gsetup]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); googleSetup(() => { const n = root.cloneNode(false); root.replaceWith(n); render(n, { navigate }); }); }));
  root.querySelector('[data-apple]').onclick = () => modal({
    title: 'Sign in with Apple', size: 'narrow',
    body: `<p class="muted">Apple only offers Sign in with Apple to members of the <b>Apple Developer Program</b>, which costs US$99 per year. It also needs a verified HTTPS website and a server to check Apple’s tokens.</p>
      <p class="muted mt">Because this edition of SUBSCOPE is free and runs without a server, Apple sign-in can’t be switched on here. Use Google sign-in (free) or continue without an account.</p>`,
    foot: '<button class="btn primary" data-close>OK</button>',
  });
  root.querySelector('[data-local]').onclick = () => { startLocalSession(); afterSignIn(navigate); };
}

export function googleSetup(onSaved) {
  const origin = location.origin;
  modal({
    title: 'Set up Google sign-in', size: 'wide',
    body: `<p class="muted">Google sign-in is free, but Google needs to know about your copy of SUBSCOPE. This takes about 5 minutes and is done once, with your own Google account. No billing is required.</p>
      <ol class="stack mt" style="padding-left:20px">
        <li>Open <b>console.cloud.google.com</b> and create a project (e.g. “SUBSCOPE”).</li>
        <li>Go to <b>APIs &amp; Services → OAuth consent screen</b>. Choose <b>External</b>, enter the app name and your email, and save. While it's in “Testing”, add the Google accounts that will sign in as <b>test users</b>.</li>
        <li>Go to <b>APIs &amp; Services → Credentials → Create credentials → OAuth client ID</b>. Choose <b>Web application</b>.</li>
        <li>Under <b>Authorised JavaScript origins</b>, add <code class="mono">${esc(origin)}</code> and also <code class="mono">http://localhost</code>. Leave redirect URIs empty.</li>
        <li>Click Create and copy the <b>Client ID</b> (it ends in <span class="mono">.apps.googleusercontent.com</span>). It isn't a secret — paste it below.</li>
      </ol>
      <label class="field mt">Google OAuth client ID<input class="input mono" data-cid placeholder="1234567890-abc123.apps.googleusercontent.com" value="${esc(getConfig().googleClientId || '')}"/></label>
      <p class="small faint mt-s">Never paste a <i>client secret</i> here — SUBSCOPE doesn't need one.</p>`,
    foot: `${getConfig().googleClientId ? '<button class="btn danger" data-remove style="margin-right:auto">Turn off Google sign-in</button>' : ''}<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>Save</button>`,
    onMount: (m, close) => {
      m.querySelector('[data-save]').onclick = () => {
        const v = m.querySelector('[data-cid]').value.trim();
        if (/secret|^GOCSPX-/i.test(v)) { toast('That looks like a client secret. Paste the client ID instead.', 'error'); return; }
        if (!CLIENT_ID_PATTERN.test(v)) { toast('That doesn’t look like a Google client ID (it ends in .apps.googleusercontent.com).', 'error'); return; }
        try { setGoogleClientId(v); toast('Google sign-in is set up'); close(); onSaved?.(); } catch (e) { toast(e.message, 'error'); }
      };
      m.querySelector('[data-remove]')?.addEventListener('click', () => { setGoogleClientId(''); toast('Google sign-in turned off'); close(); onSaved?.(); });
    },
  });
}
