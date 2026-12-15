import { getState, saveProfile, setPlan, setFx, exportData, importData, exportEncrypted, importEncrypted, isEncryptedBackup, deleteAllData, loadSampleData, clearSampleData, addCustomCategory, removeCustomCategory, defaultNotificationPrefs } from '../store.js';
import { PLANS, FEATURES, limit } from '../core/entitlements.js';
import { fetchRates, FX_SOURCE, FX_EXTRA_SOURCE } from '../core/fx.js';
import { COUNTRIES } from '../core/catalog.js';
import { COMMON_CURRENCIES, isValidCurrency, minorToInput } from '../core/money.js';
import { describeInterval } from '../core/billing.js';
import { esc, ctx, toast, confirmDialog, downloadFile, toCSV, catLabel, pill, modal } from '../ui.js';
import { getSession, signOut, googleConfigured, forgetAccount } from '../auth.js';
import { switchAccount, isEncrypted, enableEncryption, changePasscode, disableEncryption, lock, autoLockMinutes, setAutoLock } from '../store.js';
import { googleSetup } from './signin.js';
import { LANGUAGES, getLanguage, setLanguage } from '../i18n.js';

export const autoRefresh = false;
const TABS = [['account', 'Account'], ['profile', 'Profile'], ['notifications', 'Notifications'], ['plan', 'Plan'], ['categories', 'Categories'], ['currency', 'Exchange rates'], ['integrations', 'Integrations'], ['data', 'Data & privacy'], ['audit', 'Audit log']];
let tab = 'account';

export function timeZones() {
  try { return Intl.supportedValuesOf('timeZone'); } catch { return [Intl.DateTimeFormat().resolvedOptions().timeZone, 'UTC']; }
}

export function render(root) {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('tab')) { tab = q.get('tab'); history.replaceState(null, '', '#/settings'); }
  const s = getState();
  const p = s.profile || {};
  const n = p.notifications || defaultNotificationPrefs();
  const c = ctx();
  const used = [...new Set(s.subscriptions.map((x) => x.currency).concat(c.currency))];
  const activeCount = s.subscriptions.filter((x) => x.status !== 'archived').length;

  const ses = getSession() || {};
  const panels = {
    account: `<div class="stack" style="max-width:640px">
      <div class="card" style="background:var(--bg-2)"><div class="row">${ses.picture ? `<img src="${esc(ses.picture)}" alt="" width="44" height="44" style="border-radius:50%" referrerpolicy="no-referrer"/>` : ''}
        <div><b>${ses.provider === 'google' ? esc(ses.name || ses.email) : 'Local profile'}</b><div class="small muted">${ses.provider === 'google' ? `Signed in with Google · ${esc(ses.email)}` : 'No account — data belongs to whoever uses this browser'}</div>
        ${ses.signedInAt ? `<div class="small faint">Signed in ${new Date(ses.signedInAt).toLocaleString(c.locale)} · session lasts 30 days</div>` : ''}</div></div>
        <div class="row mt"><button class="btn" data-signout>${ses.provider === 'google' ? 'Sign out' : 'Switch account'}</button></div></div>
      <div class="card"><div class="spread"><b>Passcode lock & encryption</b>${isEncrypted() ? pill('active', 'On — AES-256') : pill('archived', 'Off')}</div>
        <p class="small muted mt-s">${isEncrypted() ? 'Your data is encrypted in this browser. It can only be read after entering your passcode.' : 'Encrypt everything SUBSCOPE stores for this account with a passcode only you know. Without it, the data can’t be read — even by someone with access to this browser.'}</p>
        ${isEncrypted() ? `<form class="form-grid mt-s" data-pchange>
            <label class="field">Current passcode<input class="input" type="password" name="old" autocomplete="current-password"/></label>
            <label class="field">New passcode<input class="input" type="password" name="new1" autocomplete="new-password"/></label>
            <div class="full row"><button class="btn sm">Change passcode</button><button class="btn sm" type="button" data-locknow>Lock now</button><button class="btn sm danger" type="button" data-pdisable>Turn off encryption</button></div></form>
          <label class="field mt-s" style="max-width:260px">Auto-lock after inactivity<select class="input" data-autolock>${[[5, '5 minutes'], [15, '15 minutes'], [30, '30 minutes'], [60, '1 hour'], [0, 'Never']].map(([v, l]) => `<option value="${v}" ${autoLockMinutes() === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
        : `<form class="form-grid mt-s" data-penable>
            <label class="field">New passcode (min 6 characters)<input class="input" type="password" name="p1" autocomplete="new-password"/></label>
            <label class="field">Confirm passcode<input class="input" type="password" name="p2" autocomplete="new-password"/></label>
            <label class="check full"><input type="checkbox" name="ack"/> I understand a forgotten passcode can’t be recovered and the data would have to be erased.</label>
            <div class="full"><button class="btn sm primary">Turn on encryption</button></div></form>`}
        <p class="small faint mt-s">PBKDF2 (310,000 rounds) + AES-256-GCM via your browser’s built-in Web Crypto. The passcode and key are never stored.</p></div>
      <div class="card"><div class="spread"><b>Google sign-in</b>${googleConfigured() ? pill('active', 'Set up') : pill('archived', 'Not set up')}</div>
        <p class="small muted mt-s">Free. Needs a one-time OAuth client ID from your own Google Cloud project.</p><div class="row mt-s"><button class="btn sm" data-gsetup>${googleConfigured() ? 'Change settings' : 'Set up Google sign-in'}</button></div></div>
      <div class="card unavailable"><div class="spread"><b>Sign in with Apple</b><span class="tag-soon">Needs paid Apple Developer membership</span></div>
        <p class="small muted mt-s">Apple requires a US$99/year developer membership, an HTTPS domain and a verifying server, so it can’t be offered in this free edition.</p></div>
      <div class="note">How sign-in works here: Google confirms who you are, and SUBSCOPE keeps each account’s subscriptions separate in this browser. There is no server, so data is not synced between devices and isn’t encrypted — anyone with access to this browser’s storage could read it. Only your Google account id, name, email and picture are kept; the sign-in token itself is discarded.</div></div>`,
    profile: `<form class="form-grid" id="pf" style="max-width:720px">
      <label class="field">Name<input class="input" name="name" maxlength="60" value="${esc(p.name || '')}" required/></label>
      <label class="field">Country<select class="input" name="country">${COUNTRIES.map(([code, name]) => `<option value="${code}" ${p.country === code ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></label>
      <label class="field">Preferred display currency<select class="input" name="currency">${[...new Set([p.currency || 'USD', ...COMMON_CURRENCIES])].map((x) => `<option ${x === p.currency ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label class="field">Time zone<select class="input" name="timeZone">${timeZones().map((z) => `<option ${z === p.timeZone ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
      <label class="field">Language<select class="input" data-lang data-no-i18n>${LANGUAGES.map(([code, label]) => `<option value="${code}" ${code === getLanguage() ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select><span class="faint small">Translates menus, buttons and headings on this device. Longer explanations stay in English.</span></label>
      <label class="field">Number & date format<select class="input" name="locale">${['en-US', 'en-GB', 'en-IN', 'en-AU', 'en-CA', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL', 'sv-SE', 'pl-PL', 'pt-BR', 'ja-JP', 'ko-KR', 'zh-CN', 'hi-IN'].map((l) => `<option ${l === (p.locale || c.locale) ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="full"><button class="btn primary">Save profile</button></div></form>`,
    notifications: `<form id="nf" class="stack" style="max-width:640px">
      <fieldset><legend>Channels</legend>
        <label class="check"><input type="checkbox" name="inApp" ${n.inApp ? 'checked' : ''}/> In-app notifications</label>
        <label class="check unavailable"><input type="checkbox" disabled/> Email notifications <span class="tag-soon">Unavailable — needs a mail server</span></label>
        <label class="check ${'Notification' in window ? '' : 'unavailable'}"><input type="checkbox" name="device" ${n.device && 'Notification' in window && Notification.permission === 'granted' ? 'checked' : ''} ${'Notification' in window ? '' : 'disabled'}/> Device notifications ${'Notification' in window ? (Notification.permission === 'denied' ? '<span class="tag-soon">Blocked in your browser settings</span>' : '') : '<span class="tag-soon">Not supported in this browser</span>'}</label>
        <p class="small faint">Device notifications appear when SUBSCOPE is opened or while it’s open — there’s no server to send them while it’s closed. For reminders that always arrive, use <a href="#/calendar">Calendar → Add to my calendar</a>. On iPhone, add SUBSCOPE to your Home Screen first.</p>
        <label class="check unavailable"><input type="checkbox" disabled/> Background push notifications <span class="tag-soon">Unavailable — needs a push server</span></label></fieldset>
      <fieldset><legend>Alert types</legend>${[['upcoming', 'Upcoming payments'], ['trial', 'Trial expirations'], ['renewal', 'Annual renewals'], ['priceIncrease', 'Price increases'], ['failed', 'Failed or overdue payments'], ['unusual', 'Unusual recurring charges (from imports)']].map(([k, l]) => `<label class="check"><input type="checkbox" name="${k}" ${n[k] ? 'checked' : ''}/> ${l}</label>`).join('')}</fieldset>
      <fieldset><legend>Remind me before payments</legend>${[[7, 'Seven days before'], [3, 'Three days before'], [1, 'One day before'], [0, 'On the payment date']].map(([d, l]) => `<label class="check"><input type="checkbox" name="lead" value="${d}" ${(n.leadDays || []).map(Number).includes(d) ? 'checked' : ''}/> ${l}</label>`).join('')}</fieldset>
      <div><button class="btn primary">Save preferences</button></div></form>`,
    plan: `<div class="note mb">SUBSCOPE is free to run. There is no payment provider — switching plan is free and instant. Plans exist so features can be packaged later; every gate in the app checks the plan below.</div>
      <div class="grid g4">${Object.entries(PLANS).map(([k, pl]) => `<div class="card" style="${s.plan === k ? 'border-color:var(--accent)' : ''}"><div class="spread"><h2>${pl.label}</h2>${s.plan === k ? pill('active', 'Current') : ''}</div>
        <div class="small muted mt-s">${pl.limits.subscriptions === Infinity ? 'Unlimited' : pl.limits.subscriptions} subscriptions · ${pl.limits.householdMembers} household member${pl.limits.householdMembers === 1 ? '' : 's'}</div>
        <ul class="small" style="padding-left:18px">${Object.entries(FEATURES).map(([f, l]) => `<li class="${pl.features.includes(f) ? '' : 'faint'}" style="${pl.features.includes(f) ? '' : 'text-decoration:line-through'}">${l}</li>`).join('')}</ul>
        ${s.plan !== k ? `<button class="btn ${k === 'premium' || k === 'family' ? 'primary' : ''}" data-plan="${k}">Switch to ${pl.label}</button>` : ''}</div>`).join('')}</div>
      <div class="card mt unavailable"><div class="spread"><b>Business</b><span class="tag-soon">Future expansion</span></div><p class="small muted mt-s">Software subscription management, employee tracking, department spend, SaaS intelligence, vendor management and renewal monitoring.</p></div>`,
    categories: `<div style="max-width:640px"><form class="row mb" id="cf"><input class="input" style="flex:1" name="label" maxlength="40" placeholder="New category name" required/><button class="btn primary">Add category</button></form>
      ${s.customCategories.length ? `<table><tbody>${s.customCategories.map((k) => `<tr><td>${esc(k.label)}</td><td class="r muted small">${s.subscriptions.filter((x) => x.category === k.id).length} subscriptions</td><td class="r"><button class="btn sm ghost" data-rmcat="${k.id}">Remove</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted">No custom categories. Built-in categories cover entertainment, technology, lifestyle, education, finance, household and professional services.</p>'}</div>`,
    currency: `<div style="max-width:720px"><p class="muted">Totals are shown in <b>${esc(c.currency)}</b>. Amounts in other currencies are converted with ${esc(FX_SOURCE)}; currencies the ECB doesn’t publish come from the ${esc(FX_EXTRA_SOURCE)}. Both are free, key-less public sources. Original amounts and currencies are always stored unchanged; converted totals are labelled “≈”.</p>
      <div class="card mt" style="background:var(--bg-2)">${s.fx ? `<div class="spread"><div>Rates published <b>${esc(s.fx.rateDate)}</b><div class="small faint">Fetched ${new Date(s.fx.fetchedAt).toLocaleString(c.locale)} · base ${esc(s.fx.base)} · ${Object.keys(s.fx.rates).length} currencies</div></div><button class="btn" data-fx>Refresh now</button></div>
        <table class="mt"><thead><tr><th>Currency</th><th>Source</th><th class="r">1 ${esc(c.currency)} =</th></tr></thead><tbody>${used.filter((x) => x !== c.currency).map((x) => `<tr><td>${x}</td><td class="small muted">${s.fx.rates[x] ? (s.fx.extraCodes?.includes(x) ? 'currency-api' : 'ECB') : '—'}</td><td class="r">${s.fx.rates[x] && s.fx.rates[c.currency] ? (s.fx.rates[x] / s.fx.rates[c.currency]).toFixed(4) + ' ' + x : '<span class="bad">not available</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="muted">All your subscriptions use your display currency.</td></tr>'}</tbody></table>
        ${used.filter((x) => !s.fx.rates[x]).length ? `<p class="small bad mt-s">No rate available for: ${used.filter((x) => !s.fx.rates[x]).join(', ')}. These are excluded from converted totals.</p>` : ''}`
        : '<div class="spread"><span class="muted">No exchange rates loaded yet.</span><button class="btn primary" data-fx>Load rates</button></div>'}</div></div>`,
    integrations: `<div class="grid g2">${[
      ['Open banking / account aggregation', 'Connect bank accounts through a regulated provider to detect recurring payments automatically. SUBSCOPE never asks for banking passwords or card security codes.', 'Not connected'],
      ['Card & payment notifications', 'Receive charge notifications from payment providers.', 'Not connected'],
      ['Provider price monitoring', 'Watch official provider pricing pages for announced changes.', 'Not connected'],
      ['Email notifications', 'Send reminders by email.', 'Needs a mail server'],
      ['Cloud sync & multi-device', 'Sync data via a Supabase backend (schema provided in supabase/schema.sql, free tier compatible).', 'Not configured'],
      ['Provider usage data', 'Import usage from providers that expose it with your consent.', 'Not connected'],
    ].map(([t, d, st]) => `<div class="card unavailable"><div class="spread"><b>${t}</b><span class="tag-soon">${st}</span></div><p class="small muted mt-s">${d}</p></div>`).join('')}</div>
      <div class="card mt"><b>Available now</b><p class="small muted mt-s">CSV statement import with recurring-payment detection works today, entirely in your browser. <a href="#/import">Import transactions →</a></p></div>`,
    data: `<div class="stack" style="max-width:720px">
      <div class="note">Everything is stored only in this browser (localStorage) on this device. Nothing is uploaded. Clearing your browser data will erase it — export regularly. Exchange-rate requests to ${esc(FX_SOURCE)} and the ${esc(FX_EXTRA_SOURCE)} contain no personal data.</div>
      <div class="card" data-offline-card><div class="spread"><b>Offline mode</b><span data-offline>${pill('archived', 'Checking…')}</span></div><p class="small muted mt-s">When ready, SUBSCOPE opens without internet on this device. Exchange rates and Google sign-in still need a connection.</p></div>
      <div class="card"><b>Export</b><p class="small muted mt-s">Download a full backup (JSON) or your subscriptions as a spreadsheet (CSV). To move SUBSCOPE to another device, use a <b>passcode-protected backup</b>: send the file to yourself (AirDrop, email, cloud drive) and restore it on the other device — nobody can read it without the passcode.</p><div class="row mt-s"><button class="btn primary" data-exportenc>🔒 Passcode-protected backup</button><button class="btn" data-export>Export full backup (JSON)</button><button class="btn" data-exportcsv>Export subscriptions (CSV)</button></div></div>
      <div class="card"><b>Restore</b><p class="small muted mt-s">Replace all current data with a SUBSCOPE backup file. The file is validated before anything is changed.</p><div class="row mt-s"><input type="file" accept="application/json,.json" data-importfile class="input" style="width:auto"/></div></div>
      <div class="card"><b>Sample data</b><p class="small muted mt-s">Clearly labelled demonstration subscriptions. They are marked as sample data everywhere and can be removed in one click.</p><div class="row mt-s">${s.sampleData ? '<button class="btn" data-clearsample>Remove sample data</button>' : `<button class="btn" data-sample ${activeCount + 11 > limit(s.plan, 'subscriptions') ? 'disabled title="Exceeds your plan limit"' : ''}>Load sample data</button>`}</div></div>
      <div class="card" style="border-color:rgba(248,113,113,.4)"><b class="bad">Delete account & all data</b><p class="small muted mt-s">Permanently erases your profile, subscriptions, history and settings from this browser. This cannot be undone.</p><div class="row mt-s"><button class="btn danger" data-wipe>Delete everything</button></div></div></div>`,
    audit: `<p class="muted mb">A record of changes made in SUBSCOPE (last 500).</p>${s.audit.length ? `<div class="table-wrap"><table><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead><tbody>${s.audit.slice(0, 200).map((a) => `<tr><td class="small">${new Date(a.at).toLocaleString(c.locale)}</td><td class="mono small">${esc(a.action)}</td><td class="small muted">${esc(a.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No activity yet.</p>'}`,
  };

  root.innerHTML = `<div class="page-head"><div><h1>Settings</h1><p>Profile, preferences, plan and your data.</p></div></div>
    <div class="seg mb" style="flex-wrap:wrap">${TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="card">${panels[tab] || panels.profile}</div>`;

  const fresh = () => { const el = root.cloneNode(false); root.replaceWith(el); render(el); };
  root.querySelector('[data-signout]')?.addEventListener('click', () => { signOut(); switchAccount(); location.hash = '#/signin'; toast('Signed out'); });
  root.querySelector('[data-gsetup]')?.addEventListener('click', () => googleSetup(fresh));
  const busy = (form, on) => form.querySelectorAll('button').forEach((b) => (b.disabled = on));
  const pe = root.querySelector('[data-penable]');
  if (pe) pe.onsubmit = async (e) => {
    e.preventDefault();
    if (pe.p1.value !== pe.p2.value) { toast('Passcodes don’t match.', 'error'); return; }
    if (!pe.ack.checked) { toast('Please confirm you understand the passcode can’t be recovered.', 'error'); return; }
    busy(pe, true);
    try { await enableEncryption(pe.p1.value); toast('Encryption turned on'); fresh(); } catch (err) { toast(err.message, 'error'); busy(pe, false); }
  };
  const pc = root.querySelector('[data-pchange]');
  if (pc) {
    pc.onsubmit = async (e) => {
      e.preventDefault(); busy(pc, true);
      try { await changePasscode(pc.old.value, pc.new1.value); toast('Passcode changed'); fresh(); } catch (err) { toast(err.message, 'error'); busy(pc, false); }
    };
    root.querySelector('[data-locknow]').onclick = () => { lock(); location.hash = '#/unlock'; };
    root.querySelector('[data-pdisable]').onclick = async () => {
      if (!pc.old.value) { toast('Enter your current passcode to turn off encryption.', 'error'); pc.old.focus(); return; }
      if (!(await confirmDialog({ title: 'Turn off encryption?', text: 'Your data will be stored unencrypted in this browser again.', confirm: 'Turn off', danger: true }))) return;
      busy(pc, true);
      try { await disableEncryption(pc.old.value); toast('Encryption turned off'); fresh(); } catch (err) { toast(err.message, 'error'); busy(pc, false); }
    };
    root.querySelector('[data-autolock]').onchange = async (e) => { await setAutoLock(Number(e.target.value)); toast('Auto-lock updated'); };
  }
  root.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { tab = b.dataset.tab; fresh(); }));
  const pf = root.querySelector('#pf');
  const langSel = root.querySelector('[data-lang]');
  if (langSel) langSel.onchange = () => { setLanguage(langSel.value); location.reload(); };
  if (pf) pf.onsubmit = (e) => {
    e.preventDefault();
    if (!pf.elements.name.value.trim()) { toast('Name is required.', 'error'); return; }
    if (!isValidCurrency(pf.currency.value)) { toast('Invalid currency.', 'error'); return; }
    saveProfile({ name: pf.elements.name.value.trim(), country: pf.country.value, currency: pf.currency.value, timeZone: pf.timeZone.value, locale: pf.locale.value });
    toast('Profile saved'); fresh();
  };
  const nf = root.querySelector('#nf');
  if (nf) nf.onsubmit = async (e) => {
    e.preventDefault();
    let device = nf.device?.checked || false;
    if (device && Notification.permission !== 'granted') {
      device = (await Notification.requestPermission()) === 'granted';
      if (!device) toast('Notifications weren’t allowed, so device notifications stay off.', 'error');
    }
    const prefs = { ...n, device, inApp: nf.inApp.checked, leadDays: [...nf.querySelectorAll('[name=lead]:checked')].map((x) => Number(x.value)) };
    ['upcoming', 'trial', 'renewal', 'priceIncrease', 'failed', 'unusual'].forEach((k) => (prefs[k] = nf[k].checked));
    saveProfile({ notifications: prefs }); toast('Notification preferences saved');
    if (device) { const { pushDeviceNotifications } = await import('../notifications.js'); pushDeviceNotifications(ctx(), { test: true }); }
  };
  root.querySelectorAll('[data-plan]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.plan;
    if (activeCount > limit(k, 'subscriptions')) toast(`Note: you have ${activeCount} subscriptions; ${PLANS[k].label} allows ${limit(k, 'subscriptions')}. Existing ones are kept but you can’t add more.`, 'error');
    setPlan(k); toast(`Plan changed to ${PLANS[k].label}`); fresh();
  }));
  const cf = root.querySelector('#cf');
  if (cf) cf.onsubmit = (e) => { e.preventDefault(); const l = cf.label.value.trim(); if (!l) return; addCustomCategory(l); toast('Category added'); fresh(); };
  root.querySelectorAll('[data-rmcat]').forEach((b) => (b.onclick = async () => {
    if (await confirmDialog({ title: 'Remove category?', text: 'Subscriptions in this category will move to “Software”. Nothing is deleted.', confirm: 'Remove' })) { removeCustomCategory(b.dataset.rmcat); fresh(); }
  }));
  root.querySelector('[data-fx]')?.addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Loading…';
    try { setFx(await fetchRates()); toast('Exchange rates updated'); } catch (err) { toast('Could not load exchange rates: ' + err.message, 'error'); }
    fresh();
  });
  const off = root.querySelector('[data-offline]');
  if (off) (async () => {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration().catch(() => null) : null;
    const cached = reg?.active ? (await caches.keys()).some((k) => k.startsWith('subscope-')) : false;
    off.innerHTML = reg?.active && cached ? pill('active', 'Ready')
      : !('serviceWorker' in navigator) || !window.isSecureContext ? pill('bad', 'Not supported here') + '<div class="small faint">Needs HTTPS and a browser with service workers.</div>'
      : window.__offline === 'unavailable' ? pill('bad', 'Blocked by this browser') + '<div class="small faint">Try Safari, Chrome, Edge or Firefox directly.</div>'
      : pill('info', 'Setting up…');
  })();
  root.querySelector('[data-exportenc]')?.addEventListener('click', () => askPasscode('Choose a passcode for this backup', 'Download backup', async (p) => {
    downloadFile(`subscope-backup-${c.today}.subscope.json`, await exportEncrypted(p), 'application/json');
    toast('Passcode-protected backup downloaded');
  }, true));
  root.querySelector('[data-export]')?.addEventListener('click', () => { downloadFile(`subscope-backup-${c.today}.json`, exportData(), 'application/json'); toast('Backup downloaded'); });
  root.querySelector('[data-exportcsv]')?.addEventListener('click', () => {
    const rows = [['Name', 'Category', 'Price', 'Currency', 'Billing', 'First billing date', 'Status', 'Payment method', 'Trial end', 'Ended', 'Notes']]
      .concat(s.subscriptions.map((x) => [x.name, catLabel(x.category), minorToInput(x.amountMinor, x.currency), x.currency, describeInterval(x), x.startDate, x.status, x.paymentMethod || '', x.trialEndDate || '', x.endDate || '', x.notes || '']));
    downloadFile(`subscope-subscriptions-${c.today}.csv`, toCSV(rows), 'text/csv'); toast('CSV downloaded');
  });
  root.querySelector('[data-importfile]')?.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { toast('That file is too large (max 10 MB).', 'error'); return; }
    if (!(await confirmDialog({ title: 'Replace all data?', text: `Restoring “${esc(file.name)}” replaces everything currently in SUBSCOPE. Export a backup first if unsure.`, confirm: 'Restore backup', danger: true }))) { e.target.value = ''; return; }
    const text = await file.text();
    if (isEncryptedBackup(text)) { e.target.value = ''; askPasscode('Enter the backup’s passcode', 'Unlock & restore', async (p) => { await importEncrypted(text, p); toast('Backup restored'); location.hash = '#/overview'; }); return; }
    try { importData(text); toast('Backup restored'); location.hash = '#/overview'; } catch (err) { toast('Restore failed: ' + err.message, 'error'); }
  });
  root.querySelector('[data-sample]')?.addEventListener('click', () => { try { loadSampleData(); toast('Sample data loaded'); fresh(); } catch (err) { toast(err.message, 'error'); } });
  root.querySelector('[data-clearsample]')?.addEventListener('click', () => { clearSampleData(); toast('Sample data removed'); fresh(); });
  root.querySelector('[data-wipe]')?.addEventListener('click', async () => {
    if (await confirmDialog({ title: 'Delete everything?', text: 'Your profile, all subscriptions, payment records, price history, household, imports and settings will be permanently erased from this browser. This cannot be undone.', confirm: 'Delete permanently', danger: true })) {
      deleteAllData();
      if (ses.provider === 'google') forgetAccount('google', ses.sub);
      signOut(); switchAccount(); location.hash = '#/signin';
    }
  });
}

/** Small passcode prompt; `confirm` asks for it twice (when creating). */
function askPasscode(title, action, run, confirm = false) {
  modal({
    title, size: 'narrow',
    body: `<form class="stack" id="pp"><input class="input" type="password" name="p1" placeholder="Passcode (min 6 characters)" autocomplete="${confirm ? 'new-password' : 'current-password'}"/>
      ${confirm ? '<input class="input" type="password" name="p2" placeholder="Repeat passcode" autocomplete="new-password"/><p class="small faint">You’ll need this passcode to restore the backup. It can’t be recovered.</p>' : ''}<p class="small bad" data-msg></p></form>`,
    foot: `<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>${action}</button>`,
    onMount: (m, close) => {
      const f = m.querySelector('#pp'), msg = m.querySelector('[data-msg]'), ok = m.querySelector('[data-ok]');
      f.p1.focus();
      const go = async (e) => {
        e?.preventDefault();
        if (confirm && f.p1.value !== f.p2.value) { msg.textContent = 'Passcodes don’t match.'; return; }
        ok.disabled = true; ok.textContent = 'Working…';
        try { await run(f.p1.value); close(); } catch (err) { msg.textContent = err.message; ok.disabled = false; ok.textContent = action; }
      };
      f.onsubmit = go; ok.onclick = go;
    },
  });
}
