import { getState, saveProfile, loadSampleData, defaultNotificationPrefs } from '../store.js';
import { COUNTRIES } from '../core/catalog.js';
import { COMMON_CURRENCIES } from '../core/money.js';
import { esc, toast } from '../ui.js';
import { timeZones } from './settings.js';
import { getSession } from '../auth.js';

export const autoRefresh = false;

const GOALS = [['tracking', 'Tracking expenditure'], ['reducing', 'Reducing unnecessary subscriptions'], ['upcoming', 'Monitoring upcoming payments'], ['prices', 'Understanding price increases'], ['household', 'Managing household subscriptions']];
const START = [
  ['manual', 'Add subscriptions manually', 'Start with the services you know you pay for.'],
  ['csv', 'Import a CSV statement', 'Detect recurring charges from a bank or card export — processed in your browser.'],
  ['directory', 'Explore the provider directory', 'Pick from well-known services to pre-fill details.'],
  ['bank', 'Connect a financial data provider', 'Not available in the local edition.', true],
  ['sample', 'Explore with sample data', 'Clearly labelled demo subscriptions you can remove anytime.'],
];

function guessCountry() {
  const region = (navigator.language || 'en-US').split('-')[1];
  return COUNTRIES.find(([c]) => c === region) || COUNTRIES[0];
}

const d = { step: 1, name: '', country: null, currency: null, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', notifications: defaultNotificationPrefs(), start: 'manual', goals: [] };

export function render(root, { navigate }) {
  if (getState().profile) { navigate('overview'); return; }
  if (!d.country) { const [code, , cur] = guessCountry(); d.country = code; d.currency = cur; }
  const ses = getSession();
  if (!d.name && ses?.name) d.name = ses.name;
  const steps = 5;
  let body = '';
  if (d.step === 1) body = `<h1>Welcome to SUBSCOPE</h1><p class="muted mt-s">Complete visibility, intelligence and control over your recurring commitments.</p>
    <div class="stack mt"><label class="field">What should we call you? *<input class="input" name="name" maxlength="60" value="${esc(d.name)}" autofocus/></label>
    <div class="note">${ses?.provider === 'google' ? `Signed in with Google as <b>${esc(ses.email)}</b>. Your subscriptions are kept separately for this account, in this browser on this device.` : 'You’re using a <b>local profile</b> with no account. Your data stays in this browser on this device.'}</div></div>`;
  if (d.step === 2) body = `<h1>Your region</h1><p class="muted mt-s">Used for currency, dates and payment timing.</p>
    <div class="form-grid mt"><label class="field">Country<select class="input" name="country">${COUNTRIES.map(([c, n]) => `<option value="${c}" ${d.country === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
    <label class="field">Preferred currency<select class="input" name="currency">${[...new Set([d.currency, ...COMMON_CURRENCIES])].map((c) => `<option ${c === d.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="field full">Time zone<select class="input" name="timeZone">${timeZones().map((z) => `<option ${z === d.timeZone ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
    <fieldset class="full"><legend>Notifications (in-app)</legend>
      <label class="check"><input type="checkbox" name="n_upcoming" ${d.notifications.upcoming ? 'checked' : ''}/> Remind me before payments (3 days and 1 day before)</label>
      <label class="check"><input type="checkbox" name="n_trial" ${d.notifications.trial ? 'checked' : ''}/> Warn me before free trials end</label>
      <label class="check"><input type="checkbox" name="n_price" ${d.notifications.priceIncrease ? 'checked' : ''}/> Alert me about price increases</label></fieldset></div>`;
  if (d.step === 3) body = `<h1>How would you like to start?</h1><p class="muted mt-s">You can use every option later.</p>
    <div class="stack mt">${START.map(([k, t, desc, off]) => `<div class="choice ${d.start === k ? 'sel' : ''} ${off ? 'unavailable' : ''}" data-start="${off ? '' : k}" role="radio" aria-checked="${d.start === k}" tabindex="0"><input type="radio" ${d.start === k ? 'checked' : ''} ${off ? 'disabled' : ''} tabindex="-1"/><div><b>${t}</b> ${off ? '<span class="tag-soon">Unavailable</span>' : ''}<div class="small muted">${desc}</div></div></div>`).join('')}</div>`;
  if (d.step === 4) body = `<h1>What matters most to you?</h1><p class="muted mt-s">Optional — choose any.</p>
    <div class="stack mt">${GOALS.map(([k, t]) => `<label class="choice ${d.goals.includes(k) ? 'sel' : ''}"><input type="checkbox" name="goal" value="${k}" ${d.goals.includes(k) ? 'checked' : ''}/><b>${t}</b></label>`).join('')}</div>`;
  if (d.step === 5) body = `<h1>You’re all set${d.name ? ', ' + esc(d.name.split(' ')[0]) : ''}</h1><p class="muted mt-s">Your dashboard is built from the subscriptions you add — no invented figures.</p>
    <div class="note mt">Tip: back up your data from Settings → Data & privacy. Because everything is stored in this browser, clearing site data would erase it.</div>`;

  root.innerHTML = `<div class="onboard"><div class="brand" style="justify-content:center;margin-bottom:18px"><svg viewBox="0 0 32 32" width="30" height="30"><circle cx="16" cy="16" r="11" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="16" cy="16" r="4" fill="var(--accent-2)"/></svg><span>SUBSCOPE</span></div>
    <div class="steps">${Array.from({ length: steps }, (_, i) => `<span class="${i < d.step ? 'on' : ''}"></span>`).join('')}</div>
    <div class="card" style="padding:28px"><form id="ob">${body}</form>
      <div class="spread mt"><div>${d.step > 1 ? '<button class="btn ghost" data-back>Back</button>' : ''}</div>
        <div class="row">${d.step === 2 || d.step === 4 ? '<button class="btn ghost" data-skip>Skip</button>' : ''}<button class="btn primary" data-next>${d.step === steps ? 'Go to my dashboard' : 'Continue'}</button></div></div></div>
    <p class="faint small mt" style="text-align:center">Step ${d.step} of ${steps}</p></div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n, { navigate }); };
  const f = root.querySelector('#ob');
  const collect = () => {
    if (d.step === 1) d.name = f.elements.name.value.trim();
    if (d.step === 2) {
      d.country = f.country.value; d.currency = f.currency.value; d.timeZone = f.timeZone.value;
      d.notifications = { ...d.notifications, upcoming: f.n_upcoming.checked, trial: f.n_trial.checked, priceIncrease: f.n_price.checked };
    }
    if (d.step === 4) d.goals = [...f.querySelectorAll('[name=goal]:checked')].map((x) => x.value);
  };
  if (f.country) f.country.onchange = () => { const row = COUNTRIES.find(([c]) => c === f.country.value); if (row) f.currency.value = row[2]; };
  f.onsubmit = (e) => { e.preventDefault(); root.querySelector('[data-next]').click(); };
  root.querySelectorAll('[data-start]').forEach((el) => { const pick = () => { if (el.dataset.start) { d.start = el.dataset.start; fresh(); } }; el.onclick = pick; el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } }; });
  root.querySelectorAll('[name=goal]').forEach((cb) => (cb.onchange = () => cb.closest('.choice').classList.toggle('sel', cb.checked)));
  root.querySelector('[data-back]')?.addEventListener('click', () => { collect(); d.step--; fresh(); });
  root.querySelector('[data-skip]')?.addEventListener('click', () => { d.step++; fresh(); });
  root.querySelector('[data-next]').addEventListener('click', () => {
    collect();
    if (d.step === 1 && !d.name) { toast('Please enter a name.', 'error'); f.elements.name.focus(); return; }
    if (d.step < steps) { d.step++; fresh(); return; }
    saveProfile({ name: d.name, country: d.country, currency: d.currency, timeZone: d.timeZone, locale: navigator.language || 'en-US', notifications: d.notifications, goals: d.goals, onboardingStart: d.start });
    if (d.start === 'sample') loadSampleData();
    const dest = { manual: 'subscriptions', csv: 'import', directory: 'providers', sample: 'overview' }[d.start] || 'overview';
    d.step = 1;
    navigate(dest);
    if (d.start === 'manual') setTimeout(() => import('./subform.js').then((m) => m.openSubscriptionForm()), 250);
  });
}
