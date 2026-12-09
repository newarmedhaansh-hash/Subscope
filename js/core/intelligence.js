// Usage intelligence, duplicate/overlap detection, savings opportunities,
// savings simulation and proactive insights. All of it is advisory: nothing here
// changes, cancels or deletes a subscription.

import { monthlyEquivalent, priceAt, isBillable, annualEquivalent, nextPaymentDate, effectivePrice } from './billing.js';
import { diffDays, addDays, monthKey, addMonths, startOfMonth } from './dates.js';
import { convertMinor, sumIn } from './fx.js';
import { OVERLAP_GROUPS, categoryLabel } from './catalog.js';
import { formatMoney, pctChange } from './money.js';
import * as A from './analysis.js';

const conv = (minor, cur, ctx) => convertMinor(minor, cur, ctx.currency, ctx.fx);

/* ---------------- Usage ---------------- */

export function hasUsage(sub) {
  const u = sub.usage || {};
  return !!(u.lastUsed || u.usesPerMonth != null || u.hoursPerMonth != null || u.rating);
}

export function usageAssessment(sub, ctx) {
  const u = sub.usage || {};
  const monthly = monthlyEquivalent(sub, effectivePrice(sub, ctx.today));
  if (!hasUsage(sub)) return { sub, status: 'unknown', monthly, flags: [] };
  const days = u.lastUsed ? diffDays(u.lastUsed, ctx.today) : null;
  const uses = u.usesPerMonth != null && u.usesPerMonth !== '' ? Number(u.usesPerMonth) : null;
  const hours = u.hoursPerMonth != null && u.hoursPerMonth !== '' ? Number(u.hoursPerMonth) : null;
  const costPerUse = uses && uses > 0 ? Math.round(monthly / uses) : null;
  const costPerHour = hours && hours > 0 ? Math.round(monthly / hours) : null;
  const flags = [];
  if (days !== null && days >= 30) flags.push({ id: 'not-used', label: `No recorded use in ${days} days`, severity: days >= 60 ? 'bad' : 'warn' });
  if (uses !== null && uses === 0) flags.push({ id: 'zero-use', label: 'Recorded as unused this month', severity: 'bad' });
  else if (uses !== null && uses <= 2) flags.push({ id: 'rare', label: `Rarely used (${uses}× per month)`, severity: 'warn' });
  if (u.rating && Number(u.rating) <= 2) flags.push({ id: 'low-value', label: `Low usefulness rating (${u.rating}/5)`, severity: 'warn' });
  return { sub, status: flags.length ? 'review' : 'ok', monthly, days, uses, hours, costPerUse, costPerHour, rating: u.rating ? Number(u.rating) : null, importance: u.importance ? Number(u.importance) : null, flags };
}

/** Flags subscriptions whose cost per use is well above the user's own median. */
export function usageReport(state, ctx) {
  const rows = state.subscriptions.filter(isBillable).map((s) => usageAssessment(s, ctx));
  const cpus = rows.filter((r) => r.costPerUse != null).map((r) => conv(r.costPerUse, r.sub.currency, ctx)).filter((v) => v != null).sort((a, b) => a - b);
  const median = cpus.length ? cpus[Math.floor(cpus.length / 2)] : null;
  if (median && cpus.length >= 3) {
    for (const r of rows) {
      if (r.costPerUse == null) continue;
      const c = conv(r.costPerUse, r.sub.currency, ctx);
      if (c != null && c > median * 2) r.flags.push({ id: 'expensive-per-use', label: `Cost per use is ${(c / median).toFixed(1)}× your median`, severity: 'warn' });
      if (r.flags.length && r.status === 'ok') r.status = 'review';
    }
  }
  return { rows, medianCostPerUse: median, withData: rows.filter((r) => r.status !== 'unknown').length };
}

/* ---------------- Duplicate & overlap detection ---------------- */

const PLAN_WORDS = /\b(premium|plus|family|basic|standard|pro|personal|individual|student|duo|monthly|annual|yearly|subscription|membership|plan|tier|the)\b/g;
export function normalizeName(n = '') {
  return n.toLowerCase().replace(/[+]/g, ' plus ').replace(PLAN_WORDS, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}
function tokens(n) { return new Set(normalizeName(n).split(' ').filter((t) => t.length > 1)); }
function jaccard(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let i = 0; for (const t of A) if (B.has(t)) i++;
  return i / (A.size + B.size - i);
}

export function detectDuplicates(state, ctx) {
  const subs = state.subscriptions.filter(isBillable);
  const dismissed = new Set(state.dismissedFindings || []);
  const out = [];
  // Pairwise duplicates
  for (let i = 0; i < subs.length; i++) {
    for (let j = i + 1; j < subs.length; j++) {
      const a = subs[i], b = subs[j];
      const reasons = [];
      let score = 0;
      if (a.providerId && a.providerId === b.providerId) { score = 0.7; reasons.push('Same provider'); }
      else {
        const na = normalizeName(a.name), nb = normalizeName(b.name);
        if (na && na === nb) { score = 0.75; reasons.push('Matching subscription names'); }
        else { const jac = jaccard(a.name, b.name); if (jac >= 0.5) { score = 0.4 + 0.3 * jac; reasons.push(`Similar names (${Math.round(jac * 100)}% token overlap)`); } }
      }
      if (!score) continue;
      if (a.currency === b.currency && a.amountMinor === b.amountMinor && a.frequency === b.frequency) { score += 0.2; reasons.push('Identical amount and billing frequency'); }
      if (a.paymentMethod && a.paymentMethod === b.paymentMethod) { score += 0.05; reasons.push('Same payment method'); }
      if ((a.ownerId || 'me') !== (b.ownerId || 'me')) { score -= 0.2; reasons.push('Owned by different household members'); }
      score = Math.max(0, Math.min(0.98, score));
      const id = 'dup:' + [a.id, b.id].sort().join(':');
      const ma = conv(monthlyEquivalent(a, effectivePrice(a, ctx.today)), a.currency, ctx);
      const mb = conv(monthlyEquivalent(b, effectivePrice(b, ctx.today)), b.currency, ctx);
      out.push({ id, type: 'duplicate', subs: [a, b], confidence: score, reasons, title: `Possible duplicate: ${a.name} and ${b.name}`, potentialMonthly: ma == null || mb == null ? null : Math.min(ma, mb), dismissed: dismissed.has(id) });
    }
  }
  // Functional overlap clusters
  const groups = new Map();
  for (const s of subs) {
    const g = OVERLAP_GROUPS[s.category];
    if (!g) continue;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(s);
  }
  for (const [g, list] of groups) {
    if (list.length < 2) continue;
    const id = 'ovl:' + g + ':' + list.map((s) => s.id).sort().join(':');
    const priced = list.map((s) => ({ s, m: conv(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx), r: Number(s.usage?.rating || 0) }));
    const keep = [...priced].sort((x, y) => y.r - x.r || (x.m ?? 0) - (y.m ?? 0))[0];
    const potential = priced.some((p) => p.m == null) ? null : priced.reduce((t, p) => t + (p === keep ? 0 : p.m), 0);
    out.push({
      id, type: 'overlap', subs: list, confidence: Math.min(0.9, 0.45 + 0.1 * list.length), group: g,
      reasons: [`${list.length} services in the ${g} category`, keep.r ? `Highest-rated: ${keep.s.name}` : 'No usefulness ratings recorded — add them to improve this suggestion'],
      title: `${list.length} overlapping ${g} subscriptions`, keep: keep.s, potentialMonthly: potential, dismissed: dismissed.has(id),
    });
  }
  return out.sort((a, b) => b.confidence - a.confidence);
}

/* ---------------- Savings ---------------- */

export function savingsOpportunities(state, ctx) {
  const ops = [];
  const dismissed = new Set(state.dismissedFindings || []);
  for (const r of usageReport(state, ctx).rows) {
    if (r.status !== 'review') continue;
    const m = conv(r.monthly, r.sub.currency, ctx);
    ops.push({ id: 'use:' + r.sub.id, type: 'usage', subs: [r.sub], title: `Review ${r.sub.name}`, reason: r.flags.map((f) => f.label).join(' · '), monthly: m, basis: 'Based on usage you recorded', confidence: 0.6 });
  }
  for (const d of detectDuplicates(state, ctx)) {
    if (d.dismissed || d.confidence < 0.5) continue;
    ops.push({ id: d.id, type: d.type, subs: d.subs, title: d.title, reason: d.reasons.join(' · '), monthly: d.potentialMonthly, basis: d.type === 'overlap' ? `If you kept only ${d.keep.name}` : 'If you kept only the more expensive of the two', confidence: d.confidence });
  }
  for (const alt of A.billingAlternatives(state, ctx)) {
    if (alt.savingMinor <= 0) continue;
    const m = conv(Math.round(alt.savingMinor / 12), alt.currency, ctx);
    ops.push({ id: 'alt:' + alt.sub.id, type: 'billing', subs: [alt.sub], title: `Switch ${alt.sub.name} to ${alt.altFrequency} billing`, reason: `Alternative plan price you recorded saves ${formatMoney(alt.savingMinor, alt.currency, ctx.locale)} per year`, monthly: m, basis: 'Based on the alternative price you entered', confidence: 0.9 });
  }
  for (const s of A.trialsEnding(state, ctx, 14)) {
    const m = conv(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx);
    ops.push({ id: 'trial:' + s.id, type: 'trial', subs: [s], title: `${s.name} trial ends ${s.trialEndDate}`, reason: 'Decide before the trial converts into a paid subscription', monthly: m, basis: 'Avoided only if you cancel before the trial ends', confidence: 0.5 });
  }
  const visible = ops.filter((o) => !dismissed.has(o.id));
  // Non-overlapping total: each subscription's saving is counted at most once.
  const counted = new Set();
  let total = 0;
  for (const o of [...visible].sort((a, b) => (b.monthly || 0) - (a.monthly || 0))) {
    if (o.monthly == null || o.subs.some((s) => counted.has(s.id))) continue;
    o.subs.forEach((s) => counted.add(s.id));
    total += o.monthly;
  }
  return { ops: visible, totalMonthly: total };
}

/**
 * Simulate changes. actions: { [subId]: { type: 'keep'|'cancel'|'downgrade'|'switch'|'frequency', amount, frequency } }
 * where `amount` is minor units in the subscription's currency.
 */
export function simulate(state, ctx, actions) {
  const subs = state.subscriptions.filter(isBillable);
  const lines = subs.map((s) => {
    const cur = conv(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx);
    const a = actions[s.id] || { type: 'keep' };
    let next = cur;
    if (a.type === 'cancel') next = 0;
    else if (a.type === 'downgrade' || a.type === 'switch' || a.type === 'frequency') {
      const freq = a.type === 'downgrade' ? s.frequency : a.frequency || s.frequency;
      const amt = Number.isFinite(a.amount) ? a.amount : s.amountMinor;
      next = conv(monthlyEquivalent({ ...s, frequency: freq }, amt), s.currency, ctx);
    }
    return { sub: s, action: a, currentMonthly: cur, newMonthly: next, saving: cur == null || next == null ? null : cur - next };
  });
  const valid = lines.filter((l) => l.currentMonthly != null && l.newMonthly != null);
  const current = valid.reduce((t, l) => t + l.currentMonthly, 0);
  const next = valid.reduce((t, l) => t + l.newMonthly, 0);
  return { lines, currentMonthly: current, newMonthly: next, monthlySaving: current - next, annualSaving: (current - next) * 12, pct: current ? ((current - next) / current) * 100 : 0, excluded: lines.length - valid.length };
}

/** Savings actually achieved from recorded cancellations/downgrades. */
export function achievedSavings(state, ctx) {
  const rows = (state.cancellations || []).map((c) => {
    const monthlyNet = c.monthlySavedMinor - (c.replacementMonthlyMinor || 0);
    const months = Math.max(0, diffDays(c.date, ctx.today)) / 30.436875;
    const accrued = Math.round(monthlyNet * months);
    return { ...c, monthlyNet, accrued, monthlyNetDisplay: conv(monthlyNet, c.currency, ctx), accruedDisplay: conv(accrued, c.currency, ctx) };
  });
  const monthly = sumIn(rows.map((r) => ({ amountMinor: r.monthlyNet, currency: r.currency })), ctx.currency, ctx.fx);
  const accrued = sumIn(rows.map((r) => ({ amountMinor: r.accrued, currency: r.currency })), ctx.currency, ctx.fx);
  return { rows: rows.sort((a, b) => (a.date < b.date ? 1 : -1)), monthly, accrued };
}

/* ---------------- Proactive insights ---------------- */

export function insights(state, ctx) {
  const out = [];
  const subs = state.subscriptions.filter(isBillable);
  if (!subs.length) return out;
  const f = (m) => formatMoney(m, ctx.currency, ctx.locale);
  const approx = (t) => (t.converted ? '≈ ' : '');
  const monthly = A.monthlyRecurring(state, ctx);
  out.push({ kind: 'info', text: `You are spending ${approx(monthly)}${f(monthly.minor)} per month on ${subs.length} active subscription${subs.length === 1 ? '' : 's'}.` });
  const annual = A.annualProjected(state, ctx);
  out.push({ kind: 'info', text: `Your scheduled payments over the next 12 months total ${approx(annual)}${f(annual.minor)}.` });
  const week = A.forecast(state, ctx, 7);
  if (week.charges.length) out.push({ kind: 'warn', text: `You have ${week.charges.length} payment${week.charges.length === 1 ? '' : 's'} scheduled over the next 7 days, totalling ${approx(week.total)}${f(week.total.minor)}.` });
  const cats = A.byCategory(state, ctx);
  if (cats.length > 1) out.push({ kind: 'info', text: `${cats[0].label} accounts for ${Math.round(cats[0].share * 100)}% of your recurring expenditure.` });
  const [s, e] = [monthKey(addMonths(startOfMonth(ctx.today), -1)), monthKey(ctx.today)];
  const series = A.monthlySeries(state, ctx, s, e);
  if (series.length === 2 && series[0].minor > 0) {
    const p = pctChange(series[0].minor, series[1].minor);
    if (Math.abs(p) >= 5) out.push({ kind: p > 0 ? 'warn' : 'info', text: `Scheduled charges this month are ${Math.abs(p).toFixed(0)}% ${p > 0 ? 'higher' : 'lower'} than last month.` });
  }
  const ren = A.upcomingRenewals(state, ctx, 45);
  if (ren.length) out.push({ kind: 'warn', text: `${ren.length} annual renewal${ren.length === 1 ? ' is' : 's are'} approaching: ${ren.map((r) => `${r.sub.name} (${r.date})`).join(', ')}.` });
  const trials = A.trialsEnding(state, ctx, 14);
  if (trials.length) out.push({ kind: 'bad', text: `Free trial ending soon: ${trials.map((t) => `${t.name} on ${t.trialEndDate}`).join(', ')}.` });
  const recent = A.priceChanges(state, ctx).filter((p) => p.diffMinor > 0 && diffDays(p.effectiveDate, ctx.today) <= 90 && p.effectiveDate <= addDays(ctx.today, 60));
  if (recent.length) out.push({ kind: 'warn', text: `${recent.length} price increase${recent.length === 1 ? '' : 's'} recorded in the last 90 days or announced: ${recent.map((r) => `${r.sub.name} ${r.pct.toFixed(1)}%`).join(', ')}.` });
  const sav = savingsOpportunities(state, ctx);
  if (sav.totalMonthly > 0) out.push({ kind: 'good', text: `You may be able to reduce your monthly expenditure by up to ${f(sav.totalMonthly)} by reviewing ${sav.ops.length} suggestion${sav.ops.length === 1 ? '' : 's'} in the Savings Centre (estimate, not guaranteed).` });
  const noUsage = subs.filter((x) => !hasUsage(x)).length;
  if (noUsage) out.push({ kind: 'info', text: `${noUsage} subscription${noUsage === 1 ? ' has' : 's have'} no usage information, so usage-based advice can't assess ${noUsage === 1 ? 'it' : 'them'}.` });
  if (monthly.missing.length) out.push({ kind: 'bad', text: `Totals exclude amounts in ${monthly.missing.join(', ')} because no exchange rate is available. Refresh rates in Settings.` });
  return out;
}

export { categoryLabel, annualEquivalent, nextPaymentDate };

/* ---------------- Savings goals ---------------- */

/**
 * Progress for each goal.
 * - reduce: lower monthly recurring spend by `targetMinor` from the baseline captured when the goal was set.
 * - cap: keep monthly recurring spend at or below `targetMinor`.
 * Amounts are stored in the goal's currency and converted for comparison.
 */
export function goalProgress(state, ctx) {
  const current = A.monthlyRecurring(state, ctx);
  return (state.goals || []).map((g) => {
    const target = convertMinor(g.targetMinor, g.currency, ctx.currency, ctx.fx);
    const baseline = g.baselineMinor == null ? null : convertMinor(g.baselineMinor, g.currency, ctx.currency, ctx.fx);
    if (target == null || (g.type === 'reduce' && baseline == null)) return { goal: g, unavailable: true };
    let achieved, pct, met, remaining;
    if (g.type === 'reduce') {
      achieved = Math.max(0, baseline - current.minor);
      pct = Math.min(100, (achieved / target) * 100);
      met = achieved >= target;
      remaining = Math.max(0, target - achieved);
    } else {
      achieved = current.minor;
      met = current.minor <= target;
      pct = current.minor ? Math.min(100, (target / current.minor) * 100) : 100;
      remaining = Math.max(0, current.minor - target);
    }
    const overdue = !met && g.deadline && g.deadline < ctx.today;
    return { goal: g, target, baseline, current: current.minor, achieved, pct, met, remaining, overdue, estimate: current.converted || g.currency !== ctx.currency };
  });
}
