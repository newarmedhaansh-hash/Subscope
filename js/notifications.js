// In-app notifications derived from the user's data and filtered by their
// notification preferences. There is no server, so alerts appear in the app
// and (optionally) as device notifications while SUBSCOPE is open.

import { getState } from './store.js';
import { addDays, diffDays } from './core/dates.js';
import * as A from './core/analysis.js';
import { formatMoney, formatPct } from './core/money.js';

export function computeNotifications(ctx) {
  const s = getState();
  const prefs = s.profile?.notifications;
  if (!prefs || !prefs.inApp) return [];
  const out = [];
  const lead = (prefs.leadDays || []).map(Number);
  const maxLead = Math.max(0, ...lead);
  const f = (m, c) => formatMoney(m, c, ctx.locale);

  if (prefs.upcoming && lead.length) {
    const charges = A.chargesInRange(s, ctx.today, addDays(ctx.today, maxLead), A.billableSubs(s));
    for (const c of charges) {
      const d = diffDays(ctx.today, c.date);
      if (!lead.some((l) => d <= l)) continue;
      if (c.sub.status === 'trial' && c.sub.trialEndDate === c.date) continue; // covered by trial alert
      out.push({ key: `pay:${c.subId}:${c.date}`, kind: 'upcoming', date: c.date, title: `${c.sub.name} — ${f(c.amountMinor, c.currency)}`, text: d === 0 ? 'Payment due today' : `Payment due in ${d} day${d === 1 ? '' : 's'}`, href: '#/calendar' });
    }
  }
  if (prefs.trial) {
    for (const t of A.trialsEnding(s, ctx, Math.max(7, maxLead))) {
      const d = diffDays(ctx.today, t.trialEndDate);
      out.push({ key: `trial:${t.id}:${t.trialEndDate}`, kind: 'trial', date: t.trialEndDate, title: `${t.name} trial ends ${d === 0 ? 'today' : `in ${d} day${d === 1 ? '' : 's'}`}`, text: `It converts to ${f(t.amountMinor, t.currency)} unless you cancel.`, href: '#/subscriptions' });
    }
  }
  if (prefs.renewal) {
    for (const r of A.upcomingRenewals(s, ctx, 30)) out.push({ key: `renew:${r.sub.id}:${r.date}`, kind: 'renewal', date: r.date, title: `Annual renewal: ${r.sub.name}`, text: `Renews on ${r.date} for ${f(r.sub.amountMinor, r.sub.currency)}.`, href: '#/calendar' });
  }
  if (prefs.priceIncrease) {
    for (const p of A.priceChanges(s, ctx)) {
      if (p.diffMinor <= 0 || diffDays(p.effectiveDate, ctx.today) > 45) continue;
      out.push({ key: `price:${p.id}`, kind: 'price', date: p.effectiveDate, title: `${p.sub.name} price ${p.upcoming ? 'rising' : 'increased'} ${formatPct(p.pct)}`, text: `${f(p.oldMinor, p.currency)} → ${f(p.newMinor, p.currency)} from ${p.effectiveDate}`, href: '#/prices' });
    }
  }
  if (prefs.failed) {
    for (const p of s.payments.filter((x) => (x.status === 'failed' || x.status === 'overdue') && diffDays(x.date, ctx.today) <= 30)) {
      const sub = s.subscriptions.find((x) => x.id === p.subId);
      if (sub) out.push({ key: `failed:${p.id}`, kind: 'failed', date: p.date, title: `${sub.name} payment ${p.status}`, text: `Recorded for ${p.date}. Check your payment method with the provider.`, href: '#/calendar' });
    }
  }
  if (prefs.unusual) {
    for (const imp of s.imports) {
      for (const u of imp.unusual || []) out.push({ key: `unusual:${imp.id}:${u.date}:${u.description}`, kind: 'unusual', date: u.date, title: 'Unusual recurring charge', text: `${u.description} — ${u.reason}`, href: '#/import' });
    }
  }
  // Data only lives in this browser, so nudge for a backup once there is
  // something worth losing: never backed up after a week, or every 30 days.
  const subs = s.subscriptions.filter((x) => !x.sample);
  if (subs.length >= 3) {
    const since = s.lastBackupAt ? s.lastBackupAt.slice(0, 10) : subs.map((x) => (x.createdAt || '').slice(0, 10)).filter(Boolean).sort()[0];
    const age = since ? diffDays(since, ctx.today) : 0;
    if (age >= (s.lastBackupAt ? 30 : 7)) out.push({ key: `backup:${ctx.today.slice(0, 7)}`, kind: 'backup', date: ctx.today, title: s.lastBackupAt ? `Last backup was ${age} days ago` : 'Back up your subscriptions', text: 'Your data is stored only in this browser. Download a backup in Settings → Data.', href: '#/settings?tab=data' });
  }
  const dismissed = new Set(s.notifications.dismissed);
  const read = new Set(s.notifications.read);
  return out.filter((n) => !dismissed.has(n.key)).map((n) => ({ ...n, read: read.has(n.key) })).sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* ---------------- Device notifications ----------------
 * Uses the browser's Notification API (free). Fires on app open and every
 * 30 minutes while open; there is no server, so nothing arrives while closed.
 * Each alert is shown at most once per device (keys remembered locally).
 */
const SHOWN_KEY = 'subscope.deviceNotified';
const URGENT = new Set(['upcoming', 'trial', 'failed', 'renewal', 'price']);

export async function pushDeviceNotifications(ctx, { test = false } = {}) {
  const s = getState();
  if (!s.profile?.notifications?.device || !('Notification' in window) || Notification.permission !== 'granted') return 0;
  let shown;
  try { shown = new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) || '[]')); } catch { shown = new Set(); }
  const due = computeNotifications(ctx).filter((n) => URGENT.has(n.kind) && !n.read && !shown.has(n.key) && diffDays(ctx.today, n.date) <= 3);
  const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
  const show = (title, body, tag) => {
    const opts = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' };
    if (reg?.showNotification) return reg.showNotification(title, opts);
    try { new Notification(title, opts); } catch { /* some mobile browsers only allow SW notifications */ }
  };
  if (test && !due.length) show('SUBSCOPE notifications are on', 'You’ll be alerted about payments due in the next 3 days when you open SUBSCOPE.', 'subscope-test');
  for (const n of due.slice(0, 5)) { await show(n.title, n.text, n.key); shown.add(n.key); }
  if (due.length > 5) await show(`${due.length - 5} more SUBSCOPE alerts`, 'Open SUBSCOPE to see them all.', 'subscope-more');
  localStorage.setItem(SHOWN_KEY, JSON.stringify([...shown].slice(-500)));
  return due.length;
}
