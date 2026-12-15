import { switchAccount, getState, isLocked } from '../store.js';
import { monogram } from '../core/catalog.js';
import { googleConfigured, renderGoogleButton, knownAccounts, getConfig, setGoogleClientId, CLIENT_ID_PATTERN, listProfiles, createProfile, openProfile, isProfileLocked } from '../auth.js';
import { esc, toast, modal } from '../ui.js';

export const autoRefresh = false;

const GOOGLE_ICON = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';

function afterSignIn(navigate) {
  switchAccount();
  // switchAccount() loads the profile; an encrypted one starts locked.
  navigate(isLocked() ? 'unlock' : getState().profile ? 'overview' : 'onboarding');
}

const avatar = (name) => { const m = monogram(name); return `<div class="mono-logo" style="background:${m.bg};flex:none" aria-hidden="true">${esc(m.letters)}</div>`; };

export function render(root, { navigate }) {
  const profiles = listProfiles();
  const google = googleConfigured();
  const gAccounts = google ? knownAccounts().filter((a) => a.provider === 'google') : [];
  const creating = !profiles.length;
  root.innerHTML = `<div class="onboard" style="max-width:460px">
    <div class="brand" style="justify-content:center;margin-bottom:18px"><svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="11" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="16" cy="16" r="4" fill="var(--accent-2)"/></svg><span>SUBSCOPE</span></div>
    <div class="card" style="padding:28px">
      <h1 style="text-align:center">${profiles.length ? 'Who’s using SUBSCOPE?' : 'Get started'}</h1>
      <p class="muted mt-s" style="text-align:center">${profiles.length ? 'Choose your profile.' : 'Create a profile to keep your subscriptions on this device. No email or password needed.'}</p>
      ${profiles.length ? `<div class="stack mt" data-list>${profiles.map((p) => `<button class="btn" style="justify-content:flex-start;gap:12px;padding:10px 14px;width:100%" data-open="${esc(p.id)}">${avatar(p.name)}<span style="flex:1;text-align:left"><b data-no-i18n>${esc(p.name)}</b>${p.lastUsed ? `<span class="small faint" style="display:block">Last opened ${new Date(p.lastUsed).toLocaleDateString()}</span>` : ''}</span>${isProfileLocked(p.id) ? '<span title="Protected with a passcode" aria-label="Protected with a passcode">🔒</span>' : ''}</button>`).join('')}</div>` : ''}
      <form class="stack mt" data-create ${creating ? '' : 'hidden'}>
        <label class="field">Your name<input class="input" name="pname" maxlength="40" autocomplete="given-name" placeholder="e.g. Alex" ${creating ? 'autofocus' : ''}/></label>
        <button class="btn primary" style="justify-content:center">Create profile</button>
        <p class="small faint">You can protect it with a passcode afterwards in Settings → Account.</p>
      </form>
      ${creating ? '' : '<button class="btn ghost mt" style="width:100%;justify-content:center" data-new>+ Create a new profile</button>'}
      ${google ? `<div class="row" style="width:100%;margin:14px 0 6px"><span style="flex:1;height:1px;background:var(--line)"></span><span class="small faint">or</span><span style="flex:1;height:1px;background:var(--line)"></span></div>
        <div data-gbtn style="min-height:44px;display:flex;justify-content:center"><div class="skeleton" style="width:300px;height:40px;border-radius:20px"></div></div>
        ${gAccounts.length ? `<p class="small faint mt-s" style="text-align:center">Google accounts used here: ${gAccounts.map((a) => esc(a.email || a.name)).join(', ')}</p>` : ''}` : ''}
      <p class="small faint mt" style="text-align:center">Everything stays on this device. Profiles keep each person’s data separate.</p>
    </div></div>`;

  root.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => {
    try { openProfile(b.dataset.open); afterSignIn(navigate); } catch (e) { toast(e.message, 'error'); }
  }));
  const form = root.querySelector('[data-create]');
  root.querySelector('[data-new]')?.addEventListener('click', (e) => { form.hidden = false; e.target.hidden = true; form.pname.focus(); });
  form.onsubmit = (e) => {
    e.preventDefault();
    try { const p = createProfile(form.pname.value); openProfile(p.id); toast(`Profile “${p.name}” created`); afterSignIn(navigate); }
    catch (err) { toast(err.message, 'error'); form.pname.focus(); }
  };
  if (google) {
    renderGoogleButton(root.querySelector('[data-gbtn]'), {
      onSuccess: (s) => { toast(`Signed in as ${s.email || s.name}`); afterSignIn(navigate); },
      onError: (msg) => toast(msg, 'error'),
    }).catch(() => { root.querySelector('[data-gbtn]').innerHTML = `<p class="small faint" style="text-align:center">${GOOGLE_ICON} Google sign-in needs an internet connection.</p>`; });
  }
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
