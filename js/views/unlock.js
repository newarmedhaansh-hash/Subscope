import { unlock, eraseLockedData, getState } from '../store.js';
import { getSession, signOut } from '../auth.js';
import { switchAccount } from '../store.js';
import { esc, toast, confirmDialog } from '../ui.js';

export const autoRefresh = false;

// Slow down repeated guesses (on top of PBKDF2's cost): 0,0,0,1,2,4,8… seconds.
const FAIL_KEY = 'subscope.unlockFails';
const fails = () => Number(sessionStorage.getItem(FAIL_KEY) || 0);
const waitFor = (n) => (n < 3 ? 0 : Math.min(60, 2 ** (n - 3)));

export function render(root, { navigate }) {
  const ses = getSession() || {};
  root.innerHTML = `<div class="onboard" style="max-width:420px">
    <div class="brand" style="justify-content:center;margin-bottom:18px"><svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="11" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="16" cy="16" r="4" fill="var(--accent-2)"/></svg><span>SUBSCOPE</span></div>
    <div class="card" style="padding:28px;text-align:center">
      <div style="font-size:34px">🔒</div><h1 class="mt-s">Locked</h1>
      <p class="muted mt-s">${ses.provider === 'google' ? `${esc(ses.email)} — ` : ses.name ? `<b data-no-i18n>${esc(ses.name)}</b> — ` : ''}your data is encrypted. Enter your passcode to unlock.</p>
      <form class="stack mt" data-form><input class="input" type="password" name="pass" autocomplete="current-password" placeholder="Passcode" aria-label="Passcode" autofocus/>
        <button class="btn primary" style="justify-content:center" data-go>Unlock</button><p class="small bad" data-msg></p></form>
      <div class="row mt" style="justify-content:center"><button class="btn sm ghost" data-switch>Switch profile</button><button class="btn sm ghost" data-forgot>Forgot passcode?</button></div>
    </div></div>`;
  const f = root.querySelector('[data-form]');
  const msg = root.querySelector('[data-msg]');
  const btn = root.querySelector('[data-go]');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const wait = waitFor(fails());
    const last = Number(sessionStorage.getItem(FAIL_KEY + '.at') || 0);
    const left = Math.ceil((last + wait * 1000 - Date.now()) / 1000);
    if (left > 0) { msg.textContent = `Too many attempts. Try again in ${left}s.`; return; }
    btn.disabled = true; btn.textContent = 'Unlocking…'; msg.textContent = '';
    try {
      await unlock(f.pass.value);
      sessionStorage.removeItem(FAIL_KEY);
      navigate(getState().profile ? 'overview' : 'onboarding');
    } catch (err) {
      sessionStorage.setItem(FAIL_KEY, fails() + 1);
      sessionStorage.setItem(FAIL_KEY + '.at', Date.now());
      msg.textContent = err.message;
      btn.disabled = false; btn.textContent = 'Unlock';
      f.pass.select();
    }
  };
  root.querySelector('[data-switch]').onclick = () => { signOut(); switchAccount(); navigate('signin'); };
  root.querySelector('[data-forgot]').onclick = async () => {
    if (await confirmDialog({ title: 'Forgot your passcode?', text: 'Your passcode can’t be recovered — SUBSCOPE never stores it. The only option is to <b>permanently erase this account’s encrypted data</b> on this device and start again (you can restore a backup file afterwards if you exported one). This cannot be undone.', confirm: 'Erase and start over', danger: true })) {
      eraseLockedData(); sessionStorage.removeItem(FAIL_KEY); toast('Encrypted data erased'); navigate('onboarding');
    }
  };
}
