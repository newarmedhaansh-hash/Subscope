// Expense analytics and forecasting. Every figure is derived from the user's
// stored subscriptions, billing schedules, price history and payment records.
// Results carry `converted` (true when FX conversion was needed, so the figure is
// an estimate) and `missing` (currencies excluded for lack of a rate).

import { addDays, addMonths, monthKey, startOfMonth, endOfMonth, monthsBetween, diffDays } from './dates.js';
import { chargesBetween, monthlyEquivalent, annualEquivalent, priceAt, isBillable, nextPaymentDate, periodsPerYear, effectivePrice } from './billing.js';
import { sumIn, convertMinor } from './fx.js';
import { categoryLabel } from './catalog.js';
import { pctChange, scale } from './money.js';

export function liveSubs(state) {
  return state.subscriptions.filter((s) => s.status !== 'archived');
}
export function billableSubs(state) {
  return state.subscriptions.filter(isBillable);
}

const merge = (a, b) => ({ minor: a.minor + b.minor, converted: a.converted || b.converted, missing: [...new Set([...a.missing, ...b.missing])] });
const ZERO = { minor: 0, converted: false, missing: [] };

/** Monthly-equivalent recurring spend of billable subscriptions. */
export function monthlyRecurring(state, ctx, subs = billableSubs(state)) {
  return sumIn(subs.map((s) => ({ amountMinor: monthlyEquivalent(s, effectivePrice(s, ctx.today)), currency: s.currency })), ctx.currency, ctx.fx);
}

/** Annual run-rate from billing intervals (monthly equivalent × 12, unrounded). */
export function annualRunRate(state, ctx, subs = billableSubs(state)) {
  return sumIn(subs.map((s) => ({ amountMinor: annualEquivalent(s, effectivePrice(s, ctx.today)), currency: s.currency })), ctx.currency, ctx.fx);
}

/** Payment record lookup keyed by "subId|date". */
export function recordFor(state, subId, date) {
  return state.payments.find((p) => p.subId === subId && p.date === date) || null;
}

/** All scheduled charges for subscriptions in a window (inclusive). */
export function chargesInRange(state, from, to, subs = state.subscriptions) {
  const out = [];
  for (const s of subs) {
    for (const c of chargesBetween(s, from, to)) {
      const rec = recordFor(state, s.id, c.date);
      if (rec?.status === 'refunded') {
        // A refund nets off the charge; refundMinor blank = full refund.
        const charged = c.amountMinor;
        const refund = Math.min(charged, rec.refundMinor ?? charged);
        out.push({ ...c, amountMinor: charged - refund, grossMinor: charged, refundMinor: refund, record: rec, sub: s });
      } else {
        out.push({ ...c, amountMinor: rec?.amountMinor ?? c.amountMinor, record: rec, sub: s });
      }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function paymentStatus(charge, today) {
  if (charge.record?.status) return charge.record.status; // paid | failed | overdue
  if (charge.date > today) return 'upcoming';
  if (charge.date === today) return 'due';
  return 'unconfirmed';
}

/** Forecast of upcoming payments for billable subscriptions over `days`. */
export function forecast(state, ctx, days) {
  const to = addDays(ctx.today, days - 1);
  const charges = chargesInRange(state, ctx.today, to, billableSubs(state));
  return { charges, total: sumIn(charges, ctx.currency, ctx.fx), from: ctx.today, to };
}

/** Projected spend from the real calendar over the next 12 months. */
export function annualProjected(state, ctx) {
  return forecast(state, ctx, 365).total;
}

/** Group billable subscriptions by a key and sum their monthly equivalents. */
export function groupMonthly(state, ctx, keyFn, labelFn = (k) => k, subs = billableSubs(state)) {
  const groups = new Map();
  for (const s of subs) {
    const k = keyFn(s);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const rows = [...groups.entries()].map(([key, list]) => {
    const total = monthlyRecurring(state, ctx, list);
    return { key, label: labelFn(key), subs: list, ...total };
  });
  const grand = rows.reduce((t, r) => t + r.minor, 0);
  return rows.map((r) => ({ ...r, share: grand ? r.minor / grand : 0 })).sort((a, b) => b.minor - a.minor);
}

export const byCategory = (state, ctx, subs) => groupMonthly(state, ctx, (s) => s.category || 'uncategorised', (k) => categoryLabel(k, state.customCategories), subs);
export const byProvider = (state, ctx, subs) => groupMonthly(state, ctx, (s) => s.name, (k) => k, subs);
export const byPaymentMethod = (state, ctx, subs) => groupMonthly(state, ctx, (s) => s.paymentMethod || 'Not specified', (k) => k, subs);
export const byFrequency = (state, ctx, subs) => groupMonthly(state, ctx, (s) => s.frequency, (k) => k[0].toUpperCase() + k.slice(1), subs);
export const byMember = (state, ctx, subs) => groupMonthly(state, ctx, (s) => s.ownerId || 'me', (k) => state.household.members.find((m) => m.id === k)?.name || 'You', subs);

/**
 * Month-by-month spend between two month keys ("YYYY-MM"). Months before today
 * are reconstructed from billing schedules and price history (recorded payment
 * amounts override); `confirmed` counts charges backed by a payment record.
 */
export function monthlySeries(state, ctx, fromKey, toKey, subs = state.subscriptions) {
  const months = monthsBetween(fromKey, toKey);
  return months.map((key) => {
    const from = key + '-01';
    const to = endOfMonth(from);
    const charges = chargesInRange(state, from, to, subs).filter((c) => c.record?.status !== 'failed');
    const total = sumIn(charges, ctx.currency, ctx.fx);
    return { key, from, to, charges, ...total, confirmed: charges.filter((c) => c.record?.status === 'paid').length, future: from > ctx.today };
  });
}

export function lastNMonths(ctx, n) {
  const end = monthKey(ctx.today);
  const start = monthKey(addMonths(startOfMonth(ctx.today), -(n - 1)));
  return [start, end];
}

export function sumSeries(series) {
  return series.reduce((acc, m) => merge(acc, m), ZERO);
}

/** Compare two inclusive date ranges. */
export function comparePeriods(state, ctx, a, b) {
  const ca = chargesInRange(state, a.from, a.to).filter((c) => c.record?.status !== 'failed');
  const cb = chargesInRange(state, b.from, b.to).filter((c) => c.record?.status !== 'failed');
  const ta = sumIn(ca, ctx.currency, ctx.fx);
  const tb = sumIn(cb, ctx.currency, ctx.fx);
  return { a: { ...a, charges: ca, ...ta }, b: { ...b, charges: cb, ...tb }, delta: tb.minor - ta.minor, pct: pctChange(ta.minor, tb.minor) };
}

/** Flattened price-change history across all subscriptions. */
export function priceChanges(state, ctx) {
  const out = [];
  for (const s of state.subscriptions) {
    for (const h of s.priceHistory || []) {
      const diff = h.newMinor - h.oldMinor;
      const perYear = periodsPerYear(s);
      out.push({
        sub: s, ...h, currency: s.currency, diffMinor: diff, pct: pctChange(h.oldMinor, h.newMinor),
        monthlyDiffMinor: scale(diff, perYear / 12), annualDiffMinor: scale(diff, perYear),
        upcoming: h.effectiveDate > ctx.today,
      });
    }
  }
  return out.sort((a, b) => (a.effectiveDate < b.effectiveDate ? 1 : -1));
}

/** Annual vs monthly billing comparison where the user recorded an alternative plan price. */
export function billingAlternatives(state, ctx) {
  const out = [];
  for (const s of billableSubs(state)) {
    const alt = s.altPlan;
    if (!alt || !alt.amountMinor || !alt.frequency) continue;
    const curAnnual = annualEquivalent(s, priceAt(s, ctx.today)); // list prices on both sides
    const altAnnual = annualEquivalent({ ...s, frequency: alt.frequency, intervalCount: alt.intervalCount, intervalUnit: alt.intervalUnit }, alt.amountMinor);
    out.push({ sub: s, currency: s.currency, curAnnual, altAnnual, savingMinor: curAnnual - altAnnual, altFrequency: alt.frequency });
  }
  return out.sort((a, b) => b.savingMinor - a.savingMinor);
}

/** Months with highest spend in a series. */
export function topMonths(series, n = 3) {
  return [...series].filter((m) => !m.future).sort((a, b) => b.minor - a.minor).slice(0, n);
}

export function upcomingRenewals(state, ctx, days = 60) {
  const to = addDays(ctx.today, days);
  return billableSubs(state)
    .filter((s) => s.frequency === 'yearly' || (s.frequency === 'custom' && s.intervalUnit === 'year'))
    .map((s) => ({ sub: s, date: nextPaymentDate(s, ctx.today) }))
    .filter((r) => r.date && r.date <= to)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export function trialsEnding(state, ctx, days = 30) {
  const to = addDays(ctx.today, days);
  return state.subscriptions.filter((s) => s.status === 'trial' && s.trialEndDate && s.trialEndDate >= ctx.today && s.trialEndDate <= to)
    .sort((a, b) => (a.trialEndDate < b.trialEndDate ? -1 : 1));
}

export function convertOne(minor, from, ctx) {
  return convertMinor(minor, from, ctx.currency, ctx.fx);
}

export function daysSince(ctx, date) { return date ? diffDays(date, ctx.today) : null; }
