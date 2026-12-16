// App shell: routing, navigation, global search, notifications and profile menu.

import { getState, subscribe, setFx, clearSampleData, markNotifications, switchAccount, isLocked, lock, isEncrypted, autoLockMinutes, hasPendingWrites } from './store.js';
import { getSession, signOut } from './auth.js';
import { can, requiredPlan, PLANS } from './core/entitlements.js';
import { fetchRates } from './core/fx.js';
import { searchProviders } from './core/catalog.js';
import { esc, $, ctx, initTooltips, toast, money, logo, catLabel } from './ui.js';
import { computeNotifications } from './notifications.js';
import { openSubscriptionForm } from './views/subform.js';
import { initI18n, t } from './i18n.js';
import { initTheme } from './theme.js';
import { initShortcuts, showShortcuts } from './shortcuts.js';

const I = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ROUTES = [
  { id: 'overview', label: 'Overview', icon: I('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'), load: () => import('./views/overview.js') },
  { id: 'subscriptions', label: 'Subscriptions', icon: I('<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'), load: () => import('./views/subscriptions.js') },
  { id: 'calendar', label: 'Calendar', icon: I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'), load: () => import('./views/calendar.js'), feature: 'calendar' },
  { id: 'analytics', label: 'Analytics', icon: I('<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/>'), load: () => import('./views/analytics.js'), feature: 'basicAnalytics' },
  { id: 'prices', label: 'Price Intelligence', icon: I('<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'), load: () => import('./views/prices.js'), feature: 'priceHistory' },
  { id: 'usage', label: 'Usage Intelligence', icon: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'), load: () => import('./views/usage.js'), feature: 'usageIntelligence' },
  { id: 'savings', label: 'Savings Centre', icon: I('<path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z"/><path d="M2 9v1c0 1.1.9 2 2 2h1"/>'), load: () => import('./views/savings.js'), feature: 'savings' },
  { id: 'household', label: 'Household', icon: I('<path d="M3 10.5 12 3l9 7.5V21H3z"/><path d="M9 21v-6h6v6"/>'), load: () => import('./views/household.js'), feature: 'household' },
  { id: 'advisor', label: 'AI Advisor', icon: I('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z"/>'), load: () => import('./views/advisor.js'), feature: 'advisor' },
  { id: 'reports', label: 'Reports', icon: I('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'), load: () => import('./views/reports.js') },
  { id: 'settings', label: 'Settings', icon: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'), load: () => import('./views/settings.js') },
];
const HIDDEN_ROUTES = [
  { id: 'import', label: 'Import transactions', load: () => import('./views/import.js'), feature: 'csvImport' },
  { id: 'providers', label: 'Provider directory', load: () => import('./views/providers.js') },
  { id: 'onboarding', label: 'Welcome', load: () => import('./views/onboarding.js') },
  { id: 'signin', label: 'Sign in', load: () => import('./views/signin.js') },
  { id: 'unlock', label: 'Unlock', load: () => import('./views/unlock.js') },
];
const ALL = [...ROUTES, ...HIDDEN_ROUTES];

let current = null; // { id, mod, cleanup }

function routeId() {
  const h = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ALL.some((r) => r.id === h) ? h : 'overview';
}

export function navigate(id) { location.hash = '#/' + id; }

function renderNav() {
  const s = getState();
  const id = routeId();
  $('#nav').innerHTML = ROUTES.map((r) => `<a class="nav-item ${r.id === id ? 'active' : ''}" href="#/${r.id}" ${r.id === id ? 'aria-current="page"' : ''}>${r.icon}<span>${r.label}</span>${r.feature && !can(s.plan, r.feature) ? `<span class="lock">${requiredPlan(r.feature)}</span>` : ''}</a>`).join('');
  $('#sidebar-foot').innerHTML = `<div>Free · every feature included</div><div class="mt-s">Data stays on this device.</div>`;
}

function renderBanner() {
  const s = getState();
  $('#banner').innerHTML = s.sampleData
    ? `<div class="banner no-print"><span><b>Sample data is loaded.</b> Figures from sample subscriptions are for demonstration only and are not your real finances.</span><button class="btn sm" id="clear-sample">Remove sample data</button></div>`
    : '';
  $('#clear-sample')?.addEventListener('click', () => { clearSampleData(); toast('Sample data removed'); });
}

function renderProfile() {
  const p = getState().profile;
  const ses = getSession();
  const btn = $('#profile-btn');
  if (ses?.picture) btn.innerHTML = `<img src="${esc(ses.picture)}" alt="" width="36" height="36" style="border-radius:50%;display:block" referrerpolicy="no-referrer"/>`;
  else btn.textContent = (p?.name || ses?.name || '?').trim().slice(0, 1).toUpperCase();
}

function renderNotifBadge() {
  const n = computeNotifications(ctx()).filter((x) => !x.read).length;
  const b = $('#notif-count');
  b.hidden = !n;
  b.textContent = n > 99 ? '99+' : n;
}

function lockedView(route) {
  return `<div class="card empty" style="max-width:640px;margin:40px auto">
    <div class="icon">🔒</div><h2>${esc(route.label)} is part of the ${esc(requiredPlan(route.feature))} plan</h2>
    <p>Your current plan is ${esc(PLANS[getState().plan].label)}. SUBSCOPE has no payment provider, so changing plan is free and takes effect immediately.</p>
    <div class="row"><a class="btn primary" href="#/settings">Change plan in Settings</a></div></div>`;
}

async function render() {
  const s = getState();
  let id = routeId();
  if (!getSession()) { if (id !== 'signin') { navigate('signin'); return; } }
  else if (isLocked()) { if (id !== 'unlock') { navigate('unlock'); return; } }
  else if (id === 'signin' || id === 'unlock') { navigate(s.profile ? 'overview' : 'onboarding'); return; }
  else if (!s.profile && id !== 'onboarding') { navigate('onboarding'); return; }
  const bare = id === 'onboarding' || id === 'signin' || id === 'unlock';
  document.body.classList.toggle('onboarding', bare);
  $('#sidebar').style.display = bare ? 'none' : '';
  $('.topbar').style.display = bare ? 'none' : '';
  $('#app').style.gridTemplateColumns = bare ? '1fr' : '';
  renderNav(); renderBanner(); renderProfile(); renderNotifBadge();
  const route = ALL.find((r) => r.id === id);
  let view = $("#view");
  if (current?.id !== id) { current?.cleanup?.(); current = null; view.innerHTML = '<div class="grid g4">' + '<div class="card"><div class="skeleton"></div><div class="skeleton mt"></div></div>'.repeat(4) + '</div>'; }
  if (route.feature && !can(s.plan, route.feature)) { view.innerHTML = lockedView(route); current = { id }; return; }
  try {
    const mod = current?.mod || (await route.load());
    if (routeId() !== id) return;
    current?.cleanup?.();
    // Fresh element per render so event listeners never accumulate.
    const fresh = view.cloneNode(false);
    view.replaceWith(fresh);
    const cleanup = mod.render(fresh, { navigate, openSubscriptionForm });
    current = { id, mod, cleanup };
    document.title = `${t(route.label)} · SUBSCOPE`;
  } catch (e) {
    console.error(e);
    if (window.__recoverStale?.(e.message)) { view.innerHTML = '<div class="card empty"><p>Updating SUBSCOPE…</p></div>'; return; }
    view.innerHTML = `<div class="card empty"><div class="icon">⚠️</div><h2>Something went wrong</h2><p>${esc(e.message)}</p><div class="row"><button class="btn" onclick="location.reload()">Reload</button></div></div>`;
  }
}

/* ---------------- Global search ---------------- */
function initSearch() {
  const input = $('#global-search');
  const box = $('#search-results');
  let focus = -1, items = [];
  const show = () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { box.hidden = true; return; }
    const s = getState();
    const subs = s.subscriptions.filter((x) => [x.name, x.description, x.notes, catLabel(x.category), x.paymentMethod].join(' ').toLowerCase().includes(q)).slice(0, 8)
      .map((x) => ({ html: `<span class="row" style="gap:8px">${logo(x, true)}${esc(x.name)}</span><span class="faint small">${money(x.amountMinor, x.currency)} · ${esc(x.status)}</span>`, go: () => navigate('subscriptions?id=' + x.id) }));
    const pages = ALL.filter((r) => r.id !== 'onboarding' && r.label.toLowerCase().includes(q)).map((r) => ({ html: `<span>${esc(r.label)}</span><span class="faint small">Page</span>`, go: () => navigate(r.id) }));
    const provs = searchProviders(q).slice(0, 5).map((p) => ({ html: `<span>${esc(p.name)}</span><span class="faint small">Add from directory</span>`, go: () => openSubscriptionForm(null, { name: p.name, providerId: p.id, category: p.category }) }));
    items = [...subs, ...pages, ...provs];
    box.innerHTML = items.length ? items.map((it, i) => `<div class="sr ${i === focus ? 'focus' : ''}" data-i="${i}">${it.html}</div>`).join('') : '<div class="sr faint">No matches</div>';
    box.hidden = false;
  };
  input.addEventListener('input', () => { focus = -1; show(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { focus = Math.min(items.length - 1, focus + 1); show(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { focus = Math.max(0, focus - 1); show(); e.preventDefault(); }
    if (e.key === 'Enter' && items[Math.max(0, focus)]) { items[Math.max(0, focus)].go(); input.value = ''; box.hidden = true; }
    if (e.key === 'Escape') { box.hidden = true; input.blur(); }
  });
  box.addEventListener('mousedown', (e) => { const el = e.target.closest('[data-i]'); if (el) { e.preventDefault(); items[+el.dataset.i].go(); input.value = ''; box.hidden = true; } });
  input.addEventListener('blur', () => setTimeout(() => (box.hidden = true), 120));
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); input.focus(); } });
}

/* ---------------- Notification centre ---------------- */
function renderNotifPanel() {
  const panel = $('#notif-panel');
  const list = computeNotifications(ctx());
  const icon = { upcoming: '💳', trial: '⏳', renewal: '🔁', price: '📈', failed: '⚠️', unusual: '🔎', backup: '💾' };
  panel.innerHTML = `<div class="spread" style="padding:6px 8px 10px"><b>Notifications</b>${list.length ? '<button class="btn sm ghost" data-readall>Mark all read</button>' : ''}</div>` +
    (list.length ? list.map((n) => `<div class="insight ${n.read ? '' : 'info'}" style="margin:4px 2px;${n.read ? 'opacity:.6' : ''}">
      <div>${icon[n.kind] || '•'}</div><div style="flex:1"><a href="${n.href}" data-key="${esc(n.key)}"><b>${esc(n.title)}</b></a><div class="small muted">${esc(n.text)}</div></div>
      <button class="btn sm ghost" data-dismiss="${esc(n.key)}" aria-label="Dismiss">✕</button></div>`).join('')
      : '<div class="empty" style="padding:24px"><p>You’re all caught up.</p><p class="small faint mt-s">Alerts follow your preferences in Settings.</p></div>');
}

function initChrome() {
  const np = $('#notif-panel'), pm = $('#profile-menu');
  $('#notif-btn').addEventListener('click', (e) => { e.stopPropagation(); pm.hidden = true; np.hidden = !np.hidden; if (!np.hidden) renderNotifPanel(); });
  np.addEventListener('click', (e) => {
    e.stopPropagation();
    const d = e.target.closest('[data-dismiss]');
    if (d) { markNotifications([d.dataset.dismiss], 'dismissed'); renderNotifPanel(); return; }
    if (e.target.closest('[data-readall]')) { markNotifications(computeNotifications(ctx()).map((n) => n.key)); renderNotifPanel(); return; }
    const a = e.target.closest('a[data-key]');
    if (a) { markNotifications([a.dataset.key]); np.hidden = true; }
  });
  $('#profile-btn').addEventListener('click', (e) => {
    e.stopPropagation(); np.hidden = true;
    const p = getState().profile || {};
    const ses = getSession() || {};
    pm.innerHTML = `<div style="padding:8px 10px"><b>${esc(p.name || 'Your profile')}</b><div class="small faint">${ses.provider === 'google' ? `Google · ${esc(ses.email)}` : 'Profile on this device'}</div><div class="small faint">${esc(p.country || '')} · ${esc(p.currency || '')} · ${esc(p.timeZone || '')}</div></div>
      <a href="#/settings?tab=account">Account</a><a href="#/settings">Profile & preferences</a><a href="#/settings?tab=data">Export my data</a><a href="#/providers">Provider directory</a><a href="#/import">Import transactions</a><button data-keys>Keyboard shortcuts</button>
      ${isEncrypted() ? '<button data-lock>Lock now</button>' : ''}<button data-signout>${ses.provider === 'google' ? 'Sign out' : 'Switch profile'}</button>`;
    pm.hidden = !pm.hidden;
  });
  pm.addEventListener('click', (e) => {
    pm.hidden = true;
    if (e.target.closest('[data-keys]')) { showShortcuts(); return; }
    if (e.target.closest('[data-lock]')) { lock(); navigate('unlock'); return; }
    if (e.target.closest('[data-signout]')) { signOut(); switchAccount(); navigate('signin'); }
  });
  document.addEventListener('click', () => { np.hidden = true; pm.hidden = true; });
  $('#menu-btn').addEventListener('click', () => $('#app').classList.add('nav-open'));
  $('#scrim').addEventListener('click', () => $('#app').classList.remove('nav-open'));
  $('#nav').addEventListener('click', () => $('#app').classList.remove('nav-open'));
}

let fxInFlight = false, fxFailedAt = 0;
async function refreshRatesIfStale() {
  const s = getState();
  if (!s.profile || fxInFlight || Date.now() - fxFailedAt < 5 * 60 * 1000) return;
  // Older caches predate the extra currency source, so refresh them once.
  const age = s.fx && 'extraCodes' in s.fx ? Date.now() - Date.parse(s.fx.fetchedAt) : Infinity;
  if (age < 12 * 3600 * 1000) return;
  fxInFlight = true;
  try { const fx = await fetchRates(); fxInFlight = false; setFx(fx); }
  catch { fxInFlight = false; fxFailedAt = Date.now(); if (!s.fx) toast('Exchange rates are unavailable offline. Amounts in other currencies are excluded from totals until rates load.', 'error'); }
}

initTheme();
initI18n();
initTooltips();
initSearch();
initChrome();
initShortcuts({
  ready: () => !!getState().profile && !isLocked() && !['signin', 'unlock', 'onboarding'].includes(routeId()),
  navigate,
  addSubscription: () => openSubscriptionForm(),
  focusSearch: () => $('#global-search').focus(),
});
window.addEventListener('hashchange', () => { $('#view').scrollTop = 0; window.scrollTo(0, 0); render(); });
subscribe(() => {
  refreshRatesIfStale();
  if (current?.mod?.autoRefresh === false && routeId() === current.id) { renderNav(); renderBanner(); renderProfile(); renderNotifBadge(); current.mod.onState?.(); return; }
  render();
});
render().then(() => {
  sessionStorage.removeItem('subscope.recovered');
  refreshRatesIfStale();
  // Ask the browser not to clear SUBSCOPE's data when space runs low.
  if (getState().profile) navigator.storage?.persist?.().catch(() => {});
});

// Device notifications on open and every 30 minutes while open.
const deviceNotify = () => { const s = getState(); if (s.profile && !isLocked()) import('./notifications.js').then((m) => m.pushDeviceNotifications(ctx())).catch(() => {}); };
setTimeout(deviceNotify, 3000);
setInterval(deviceNotify, 30 * 60 * 1000);

// Encrypted saves finish asynchronously (usually within milliseconds); ask
// before closing the tab if one is still in progress.
window.addEventListener('beforeunload', (e) => { if (hasPendingWrites()) { e.preventDefault(); e.returnValue = ''; } });

// Auto-lock after inactivity when encryption is on.
let lastActivity = Date.now();
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => (lastActivity = Date.now()), { passive: true }));
setInterval(() => {
  const min = autoLockMinutes();
  if (isEncrypted() && !isLocked() && min > 0 && Date.now() - lastActivity > min * 60000) {
    document.querySelectorAll('.modal-back').forEach((m) => m.remove());
    lock(); navigate('unlock');
  }
}, 15000);

// Offline support / install as an app (service workers need localhost or HTTPS).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then(() => { window.__offline = 'ready'; })
    .catch((e) => { window.__offline = 'unavailable'; console.warn('Offline support unavailable in this browser:', e.message); });
}
