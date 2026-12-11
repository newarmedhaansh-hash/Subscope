// Billing schedule engine. Every occurrence is derived from the subscription's
// first billing date (the anchor) so month-end and leap-day anchors never drift:
// Jan 31 → Feb 28 (29 in leap years) → Mar 31 → Apr 30 …

import { addDays, addMonths, diffDays } from './dates.js';
import { scale } from './money.js';

export const FREQUENCIES = {
  weekly: { label: 'Weekly', unit: 'week', count: 1 },
  monthly: { label: 'Monthly', unit: 'month', count: 1 },
  quarterly: { label: 'Quarterly', unit: 'month', count: 3 },
  yearly: { label: 'Yearly', unit: 'year', count: 1 },
  custom: { label: 'Custom', unit: null, count: null },
};

export const UNITS = { day: 'day', week: 'week', month: 'month', year: 'year' };
const DAYS_PER_YEAR = 365.2425; // Gregorian mean year

export function intervalOf(sub) {
  if (sub.frequency === 'custom') {
    return { unit: UNITS[sub.intervalUnit] ? sub.intervalUnit : 'month', count: Math.max(1, Math.floor(sub.intervalCount || 1)) };
  }
  const f = FREQUENCIES[sub.frequency] || FREQUENCIES.monthly;
  return { unit: f.unit, count: f.count };
}

export function describeInterval(sub) {
  if (sub.frequency !== 'custom') return FREQUENCIES[sub.frequency]?.label || 'Monthly';
  const { unit, count } = intervalOf(sub);
  return count === 1 ? `Every ${unit}` : `Every ${count} ${unit}s`;
}

/** Billing periods per year, as an exact-ish rational factor. */
export function periodsPerYear(sub) {
  const { unit, count } = intervalOf(sub);
  switch (unit) {
    case 'day': return DAYS_PER_YEAR / count;
    case 'week': return DAYS_PER_YEAR / 7 / count;
    case 'month': return 12 / count;
    case 'year': return 1 / count;
    default: return 12;
  }
}

export function nthOccurrence(anchor, iv, n) {
  switch (iv.unit) {
    case 'day': return addDays(anchor, n * iv.count);
    case 'week': return addDays(anchor, 7 * n * iv.count);
    case 'month': return addMonths(anchor, n * iv.count);
    case 'year': return addMonths(anchor, 12 * n * iv.count);
    default: return addMonths(anchor, n);
  }
}

const MAX_PERIOD_DAYS = { day: 1, week: 7, month: 31, year: 366 };

function inPause(sub, date) {
  return (sub.pauses || []).some((p) => date >= p.from && (!p.to || date < p.to));
}

/** Last date (exclusive) on which the subscription can bill, or null. */
export function billingEnd(sub) {
  if (sub.endDate) return sub.endDate;
  return null;
}

/** All scheduled billing dates in [from, to] (inclusive), respecting start,
 *  cancellation (endDate, exclusive) and pause windows. */
export function occurrencesBetween(sub, from, to) {
  if (!sub.startDate || from > to) return [];
  const iv = intervalOf(sub);
  const end = billingEnd(sub);
  let n = 0;
  if (from > sub.startDate) {
    const span = MAX_PERIOD_DAYS[iv.unit] * iv.count;
    n = Math.max(0, Math.floor(diffDays(sub.startDate, from) / span) - 1);
  }
  const out = [];
  for (let guard = 0; guard < 20000; guard++, n++) {
    const d = nthOccurrence(sub.startDate, iv, n);
    if (d > to) break;
    if (end && d >= end) break;
    if (d >= from && !inPause(sub, d)) out.push(d);
  }
  return out;
}

export function isBillable(sub) {
  return sub.status === 'active' || sub.status === 'trial';
}

/** Next billing date on/after `today`, or null if the subscription won't bill. */
export function nextPaymentDate(sub, today) {
  if (!isBillable(sub)) return null;
  const horizon = addDays(today, 366 * 5 + 1);
  return occurrencesBetween(sub, today, horizon)[0] || null;
}

/** Price in force on a given date, using the price-change history. */
export function priceAt(sub, date) {
  const hist = [...(sub.priceHistory || [])].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1));
  if (!hist.length) return sub.amountMinor;
  let price = hist[0].oldMinor;
  for (const h of hist) if (h.effectiveDate <= date) price = h.newMinor;
  // If the latest change is in the past, the current amount is authoritative.
  return date >= hist[hist.length - 1].effectiveDate ? sub.amountMinor : price;
}

/**
 * Amount actually charged on a date: list price (from price history), minus any
 * active discount, plus tax added on top. All rounding is to whole minor units.
 */
export function effectivePrice(sub, date) {
  let p = priceAt(sub, date);
  const d = sub.discount;
  if (d && (!d.until || date <= d.until) && (!d.from || date >= d.from)) {
    if (d.type === 'percent' && d.value > 0) p = scale(p, 1 - Math.min(100, d.value) / 100);
    if (d.type === 'amount' && d.amountMinor > 0) p = Math.max(0, p - d.amountMinor);
  }
  const tax = taxAt(sub, date);
  if (tax > 0) p = scale(p, 1 + tax / 100);
  return p;
}

/**
 * Tax rate in force on a date. Earlier rates live in taxHistory as
 * [{percent, until}] (until is exclusive), so a change never rewrites the past.
 */
export function taxAt(sub, date) {
  const hist = [...(sub.taxHistory || [])].sort((a, b) => (a.until < b.until ? -1 : 1));
  for (const h of hist) if (date < h.until) return h.percent || 0;
  return sub.taxPercent || 0;
}

/** Return the taxHistory to save when the tax rate changes on `today`. */
export function nextTaxHistory(sub, newPercent, today) {
  const old = sub.taxPercent || 0;
  const hist = sub.taxHistory || [];
  if (old === (newPercent || 0)) return hist;
  if (hist.some((h) => h.until === today)) return hist; // already changed today: keep the pre-today rate
  return [...hist, { percent: old, until: today }];
}

export const hasAdjustments = (sub) => !!((sub.discount && (sub.discount.value > 0 || sub.discount.amountMinor > 0)) || sub.taxPercent > 0);

/** Monthly-equivalent cost in the subscription's own currency (minor units). */
export function monthlyEquivalent(sub, amountMinor = sub.amountMinor) {
  return scale(amountMinor, periodsPerYear(sub) / 12);
}

/** Annualised cost from the billing interval (not from the calendar). */
export function annualEquivalent(sub, amountMinor = sub.amountMinor) {
  return scale(amountMinor, periodsPerYear(sub));
}

/** Concrete charges between two dates, priced at the price in force each day. */
export function chargesBetween(sub, from, to) {
  return occurrencesBetween(sub, from, to).map((date) => ({ subId: sub.id, date, amountMinor: effectivePrice(sub, date), currency: sub.currency }));
}

export function daysUntil(today, date) { return date ? diffDays(today, date) : null; }
