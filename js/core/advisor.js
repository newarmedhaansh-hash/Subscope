// SUBSCOPE Advisor — an on-device subscription analyst. It runs entirely in the
// browser with no paid AI service: questions are matched to analysis tools that
// compute answers from the user's own records, then explained with the working
// shown, the subscriptions referenced and any missing information called out.
// It never invents records and never claims to change or cancel anything.

import * as A from './analysis.js';
import { usageReport, detectDuplicates, savingsOpportunities, hasUsage } from './intelligence.js';
import { monthlyEquivalent, priceAt, describeInterval, nextPaymentDate, periodsPerYear, effectivePrice } from './billing.js';
import { formatMoney, formatPct } from './money.js';
import { convertMinor } from './fx.js';
import { addMonths, startOfMonth, monthKey, formatMonth, endOfMonth, addDays } from './dates.js';
import { normalizeName } from './intelligence.js';

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

function n(q) {
  const m = q.match(/\b(\d{1,2})\b/) || q.match(new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b`));
  if (!m) return null;
  return /\d/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1]];
}

function mentioned(q, subs) {
  const ql = ' ' + q.toLowerCase().replace(/[^a-z0-9+ ]/g, ' ') + ' ';
  return subs.filter((s) => {
    const full = s.name.toLowerCase().replace(/[^a-z0-9+ ]/g, ' ').trim();
    const core = normalizeName(s.name);
    return (full && ql.includes(' ' + full + ' ')) || (core.length >= 3 && ql.includes(' ' + core + ' '));
  });
}

export const SUGGESTIONS = [
  'How much am I spending on subscriptions annually?',
  'Which subscriptions are costing me the most?',
  'Find subscriptions I might be able to cancel.',
  'How much would I save if I cancelled three services?',
  'Which category consumes the largest proportion of my recurring expenses?',
  'Compare my subscription spending over the past six months.',
  'Am I paying for multiple services that perform similar functions?',
  'How much will my recurring expenses cost next month?',
  'Explain my price increases.',
  'Are there any unusual spending patterns?',
  'Analyse my household subscription spending.',
];

export function ask(question, state, ctx) {
  const q = question.toLowerCase();
  const f = (m, cur = ctx.currency) => formatMoney(m, cur, ctx.locale);
  const subs = A.billableSubs(state);
  const R = { paragraphs: [], bullets: [], calc: [], refs: [], missing: [], estimate: false, links: [] };
  const monthlyOf = (s) => convertMinor(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx.currency, ctx.fx);
  const noteFx = (t) => { if (t.converted) { R.estimate = true; R.missing.push(`Some amounts were converted to ${ctx.currency} using ECB reference rates (${ctx.fx?.rateDate || 'date unknown'})${ctx.fx?.extraCodes?.length ? ', plus currency-api rates for currencies the ECB doesn’t publish' : ''}; converted figures are estimates.`); } if (t.missing?.length) R.missing.push(`Amounts in ${t.missing.join(', ')} are excluded — no exchange rate loaded.`); };

  if (!state.subscriptions.length) {
    R.paragraphs.push('You haven’t added any subscriptions yet, so I have nothing to analyse. Add subscriptions manually, import a CSV statement, or load the labelled sample data to try me out.');
    R.links.push(['#/subscriptions', 'Add subscriptions']);
    return R;
  }

  const has = (...words) => words.some((w) => q.includes(w));

  // --- Savings if cancelling N / named services
  if (has('save', 'saving') && has('cancel', 'drop', 'remove', 'stop')) {
    let targets = mentioned(question, subs);
    let basis = 'the subscriptions you named';
    if (!targets.length) {
      const count = n(q) || 3;
      const review = usageReport(state, ctx).rows.filter((r) => r.status === 'review').map((r) => r.sub);
      const pool = review.length >= count ? review : [...review, ...[...subs].filter((s) => !review.includes(s)).sort((a, b) => (monthlyOf(a) ?? 0) - (monthlyOf(b) ?? 0))];
      targets = pool.slice(0, count);
      basis = review.length ? `${Math.min(review.length, count)} flagged by your recorded usage${review.length < count ? ', then the cheapest remaining (no other signal available)' : ''}` : `the ${count} lowest-cost subscriptions (no usage data recorded to rank by value)`;
      if (!review.length) R.missing.push('No usage information is recorded, so I can’t tell which services you value least. Add usage in Usage Intelligence for better picks.');
    }
    const lines = targets.map((s) => ({ s, m: monthlyOf(s) }));
    const valid = lines.filter((l) => l.m != null);
    const sum = valid.reduce((t, l) => t + l.m, 0);
    const cur = A.monthlyRecurring(state, ctx);
    R.paragraphs.push(`If you cancelled ${targets.map((t) => t.name).join(', ')} (${basis}), your recurring spend would fall by about <b>${f(sum)}/month</b>, or <b>${f(sum * 12)}/year</b>.`);
    R.calc.push(...valid.map((l) => `${l.s.name}: ${f(l.m)}/mo`), `Total saving = ${valid.map((l) => f(l.m)).join(' + ')} = ${f(sum)}/mo`, `Annual = ${f(sum)} × 12 = ${f(sum * 12)}`, `New monthly spend = ${f(cur.minor)} − ${f(sum)} = ${f(cur.minor - sum)} (${cur.minor ? ((sum / cur.minor) * 100).toFixed(1) : 0}% reduction)`);
    R.refs = targets;
    R.paragraphs.push('This is hypothetical: it is only a real saving if you cancel with the providers and don’t replace them. I can’t cancel anything for you.');
    R.links.push(['#/savings', 'Open the savings simulator']);
    noteFx(cur);
    return R;
  }

  // --- Annual
  if (has('annual', 'yearly', 'per year', 'a year', 'each year', 'annually', '12 months')) {
    const runRate = A.annualRunRate(state, ctx);
    const proj = A.annualProjected(state, ctx);
    R.paragraphs.push(`You are spending approximately <b>${f(runRate.minor)} per year</b> on ${subs.length} active subscriptions.`);
    R.paragraphs.push(`Based on the actual billing calendar, payments scheduled from ${ctx.today} over the next 12 months total <b>${f(proj.minor)}</b>${proj.minor !== runRate.minor ? ' (the difference comes from billing dates, trials, pauses or scheduled price changes falling in or out of the window)' : ''}.`);
    R.calc.push(...subs.map((s) => `${s.name}: ${formatMoney(priceAt(s, ctx.today), s.currency, ctx.locale)} × ${periodsPerYear(s).toFixed(2)} periods/yr`), `Run-rate total = ${f(runRate.minor)}`);
    R.refs = subs;
    noteFx(runRate);
    return R;
  }

  // --- Most expensive
  if (has('most expensive', 'costing me the most', 'cost the most', 'biggest', 'highest', 'top')) {
    const ranked = subs.map((s) => ({ s, m: monthlyOf(s) })).filter((x) => x.m != null).sort((a, b) => b.m - a.m).slice(0, n(q) || 5);
    const total = A.monthlyRecurring(state, ctx).minor;
    R.paragraphs.push(`Your most expensive subscriptions by monthly-equivalent cost:`);
    R.bullets = ranked.map((r, i) => `${i + 1}. <b>${r.s.name}</b> — ${f(r.m)}/month (${formatMoney(priceAt(r.s, ctx.today), r.s.currency, ctx.locale)} ${describeInterval(r.s).toLowerCase()}), ${total ? ((r.m / total) * 100).toFixed(1) : 0}% of your recurring spend`);
    R.calc.push('Monthly equivalent = price × billing periods per year ÷ 12');
    R.refs = ranked.map((r) => r.s);
    return R;
  }

  // --- Cancel candidates
  if (has('cancel', 'unused', 'not using', 'don\'t use', 'dont use', 'get rid', 'cut')) {
    const rep = usageReport(state, ctx);
    const review = rep.rows.filter((r) => r.status === 'review');
    const dups = detectDuplicates(state, ctx).filter((d) => !d.dismissed && d.confidence >= 0.5);
    if (review.length) {
      R.paragraphs.push('Based on the usage you’ve recorded, these may be worth reviewing:');
      R.bullets.push(...review.map((r) => `<b>${r.sub.name}</b> (${formatMoney(r.monthly, r.sub.currency, ctx.locale)}/mo) — ${r.flags.map((x) => x.label).join('; ')}${r.costPerUse != null ? `; cost per use ${formatMoney(r.costPerUse, r.sub.currency, ctx.locale)}` : ''}`));
      R.refs.push(...review.map((r) => r.sub));
    }
    if (dups.length) {
      R.paragraphs.push('You may also have overlapping services:');
      R.bullets.push(...dups.map((d) => `${d.title} (${Math.round(d.confidence * 100)}% confidence)${d.potentialMonthly != null ? ` — up to ${f(d.potentialMonthly)}/mo` : ''}`));
      R.refs.push(...dups.flatMap((d) => d.subs));
    }
    if (!review.length && !dups.length) R.paragraphs.push('Nothing in your records clearly suggests a subscription to cancel.');
    const unknown = rep.rows.filter((r) => r.status === 'unknown');
    if (unknown.length) R.missing.push(`No usage information for ${unknown.map((r) => r.sub.name).join(', ')} — I won’t assume these are unused.`);
    R.links.push(['#/usage', 'Record usage'], ['#/savings', 'Savings Centre']);
    R.refs = [...new Set(R.refs)];
    return R;
  }

  // --- Category share
  if (has('category', 'categories', 'proportion', 'breakdown')) {
    const cats = A.byCategory(state, ctx);
    const total = A.monthlyRecurring(state, ctx);
    R.paragraphs.push(`<b>${cats[0].label}</b> consumes the largest share: ${f(cats[0].minor)}/month, or <b>${(cats[0].share * 100).toFixed(1)}%</b> of your ${f(total.minor)} monthly recurring spend.`);
    R.bullets = cats.map((cg) => `${cg.label}: ${f(cg.minor)}/mo (${(cg.share * 100).toFixed(1)}%) — ${cg.subs.map((s) => s.name).join(', ')}`);
    R.calc.push(`Share = category monthly ÷ total monthly, e.g. ${f(cats[0].minor)} ÷ ${f(total.minor)} = ${(cats[0].share * 100).toFixed(1)}%`);
    R.refs = cats[0].subs;
    noteFx(total);
    return R;
  }

  // --- Compare over months
  if (has('compare', 'past', 'last', 'trend', 'over the') && has('month')) {
    const months = Math.min(24, n(q) || 6);
    const end = monthKey(ctx.today);
    const start = monthKey(addMonths(startOfMonth(ctx.today), -(months - 1)));
    const series = A.monthlySeries(state, ctx, start, end);
    const first = series[0], last = series[series.length - 1];
    const avg = series.reduce((t, m) => t + m.minor, 0) / series.length;
    const hi = [...series].sort((a, b) => b.minor - a.minor)[0];
    R.paragraphs.push(`Over the past ${months} months (${formatMonth(start, ctx.locale, true)} – ${formatMonth(end, ctx.locale, true)}), your subscription charges averaged <b>${f(Math.round(avg))}/month</b>. The highest month was ${formatMonth(hi.key, ctx.locale, true)} at ${f(hi.minor)}.`);
    R.bullets = series.map((m) => `${formatMonth(m.key, ctx.locale, true)}: ${f(m.minor)} (${m.charges.length} charges${m.key === end ? ', month in progress incl. scheduled' : ''})`);
    if (first.minor) R.calc.push(`Change first → last month = (${f(last.minor)} − ${f(first.minor)}) ÷ ${f(first.minor)} = ${formatPct(((last.minor - first.minor) / first.minor) * 100)}`);
    R.missing.push(`${series.reduce((t, m) => t + m.confirmed, 0)} of ${series.reduce((t, m) => t + m.charges.length, 0)} charges are confirmed by recorded payments; the rest are reconstructed from billing schedules and price history.`);
    R.links.push(['#/analytics', 'Open analytics']);
    return R;
  }

  // --- Overlaps
  if (has('similar', 'overlap', 'duplicate', 'multiple services', 'same function', 'redundant')) {
    const d = detectDuplicates(state, ctx).filter((x) => !x.dismissed);
    if (!d.length) R.paragraphs.push('I didn’t find duplicate or overlapping subscriptions in your records.');
    else {
      R.paragraphs.push(`Yes — I found ${d.length} possible case${d.length === 1 ? '' : 's'}:`);
      R.bullets = d.map((x) => `<b>${x.title}</b> (${Math.round(x.confidence * 100)}% confidence): ${x.subs.map((s) => `${s.name} ${formatMoney(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx.locale)}/mo`).join(', ')}. ${x.reasons.join('; ')}.${x.potentialMonthly != null ? ` Potential saving up to ${f(x.potentialMonthly)}/mo.` : ''}`);
      R.refs = [...new Set(d.flatMap((x) => x.subs))];
      R.paragraphs.push('These are suggestions for you to review — overlapping categories don’t always mean the services are redundant.');
    }
    R.links.push(['#/savings', 'Review in Savings Centre']);
    return R;
  }

  // --- Next month / forecast
  if (has('next month', 'next 30', 'forecast', 'upcoming', 'coming up', 'next week', 'will')) {
    const isWeek = has('week', '7 days');
    let from, to, label;
    if (isWeek) { from = ctx.today; to = addDays(ctx.today, 6); label = 'the next 7 days'; }
    else if (has('next month')) { from = monthKey(addMonths(startOfMonth(ctx.today), 1)) + '-01'; to = endOfMonth(from); label = formatMonth(from.slice(0, 7), ctx.locale, true); }
    else { from = ctx.today; to = addDays(ctx.today, 29); label = 'the next 30 days'; }
    const charges = A.chargesInRange(state, from, to, subs);
    const t = (() => { let m = 0; const miss = new Set(); let conv = false; for (const c of charges) { const v = convertMinor(c.amountMinor, c.currency, ctx.currency, ctx.fx); if (v == null) miss.add(c.currency); else { m += v; if (c.currency !== ctx.currency) conv = true; } } return { minor: m, converted: conv, missing: [...miss] }; })();
    R.paragraphs.push(`Your recurring expenses for ${label} are forecast at <b>${f(t.minor)}</b> across ${charges.length} payment${charges.length === 1 ? '' : 's'}.`);
    R.bullets = charges.map((c) => `${c.date} — ${c.sub.name}: ${formatMoney(c.amountMinor, c.currency, ctx.locale)}`);
    R.calc.push(`Sum of scheduled charges from ${from} to ${to} = ${f(t.minor)}`);
    R.refs = [...new Set(charges.map((c) => c.sub))];
    R.missing.push('Forecasts assume current prices and schedules continue and that you don’t cancel or pause anything.');
    noteFx(t);
    return R;
  }

  // --- Price increases
  if (has('price', 'increase', 'went up', 'more expensive')) {
    const ch = A.priceChanges(state, ctx);
    if (!ch.length) { R.paragraphs.push('No price changes are recorded. When a price changes, edit the subscription (or use Price Intelligence) and I’ll track it.'); R.links.push(['#/prices', 'Price Intelligence']); return R; }
    R.paragraphs.push(`You have ${ch.length} recorded price change${ch.length === 1 ? '' : 's'}:`);
    R.bullets = ch.map((p) => `<b>${p.sub.name}</b>: ${formatMoney(p.oldMinor, p.currency, ctx.locale)} → ${formatMoney(p.newMinor, p.currency, ctx.locale)} on ${p.effectiveDate}${p.upcoming ? ' (upcoming)' : ''} — ${formatPct(p.pct)}, ${formatMoney(p.monthlyDiffMinor, p.currency, ctx.locale)}/mo, ${formatMoney(p.annualDiffMinor, p.currency, ctx.locale)}/yr. Source: ${p.source === 'user' ? 'reported by you' : p.source === 'announced' ? 'officially announced' : 'public pricing'}.`);
    const ex = ch[0];
    R.calc.push(`Percentage change = (new − previous) ÷ previous × 100`, `e.g. ${ex.sub.name}: (${formatMoney(ex.newMinor, ex.currency, ctx.locale)} − ${formatMoney(ex.oldMinor, ex.currency, ctx.locale)}) ÷ ${formatMoney(ex.oldMinor, ex.currency, ctx.locale)} × 100 = ${formatPct(ex.pct)}`);
    R.missing.push('I can’t see why a provider raised prices — only the changes you’ve recorded.');
    R.refs = [...new Set(ch.map((p) => p.sub))];
    return R;
  }

  // --- Unusual patterns
  if (has('unusual', 'anomal', 'strange', 'odd', 'spike', 'pattern')) {
    const series = A.monthlySeries(state, ctx, monthKey(addMonths(startOfMonth(ctx.today), -11)), monthKey(ctx.today)).filter((m) => m.minor > 0);
    const mean = series.reduce((t, m) => t + m.minor, 0) / Math.max(1, series.length);
    const sd = Math.sqrt(series.reduce((t, m) => t + (m.minor - mean) ** 2, 0) / Math.max(1, series.length));
    const spikes = series.filter((m) => m.minor > mean + 1.5 * sd && sd > 0);
    const bigInc = A.priceChanges(state, ctx).filter((p) => p.pct >= 10);
    const failed = state.payments.filter((p) => p.status === 'failed' || p.status === 'overdue');
    const unusual = state.imports.flatMap((i) => i.unusual || []);
    if (spikes.length) R.bullets.push(...spikes.map((m) => `${formatMonth(m.key, ctx.locale, true)} was unusually high at ${f(m.minor)} vs a ${f(Math.round(mean))} average — ${m.charges.filter((c) => c.sub.frequency !== 'monthly' && c.sub.frequency !== 'weekly').map((c) => c.sub.name).join(', ') || 'several charges'} fell that month.`));
    if (bigInc.length) R.bullets.push(...bigInc.map((p) => `${p.sub.name} rose ${formatPct(p.pct)} on ${p.effectiveDate}.`));
    if (failed.length) R.bullets.push(`${failed.length} payment${failed.length === 1 ? ' is' : 's are'} recorded as failed or overdue.`);
    if (unusual.length) R.bullets.push(...unusual.map((u) => `Imported statement: ${u.description} on ${u.date} — ${u.reason}.`));
    R.paragraphs.push(R.bullets.length ? 'Here’s what stands out:' : 'I don’t see anything unusual in your records over the last 12 months.');
    R.calc.push(`Monthly mean ${f(Math.round(mean))}, standard deviation ${f(Math.round(sd))}; flagged months exceed mean + 1.5 × SD.`);
    return R;
  }

  // --- Household
  if (has('household', 'family', 'member', 'shared')) {
    const by = A.byMember(state, ctx);
    const shared = subs.filter((s) => s.shared);
    const tot = A.monthlyRecurring(state, ctx);
    R.paragraphs.push(`Your household spends <b>${f(tot.minor)}/month</b> across ${state.household.members.length} member${state.household.members.length === 1 ? '' : 's'}. ${shared.length} subscription${shared.length === 1 ? ' is' : 's are'} shared.`);
    R.bullets = by.map((m) => `${m.label}: ${f(m.minor)}/mo (${(m.share * 100).toFixed(1)}%)`);
    R.missing.push('Analysis covers subscriptions stored in SUBSCOPE on this device, including private ones you own.');
    R.links.push(['#/household', 'Household Manager']);
    return R;
  }

  // --- Monthly (generic spending)
  if (has('spend', 'spending', 'cost', 'total', 'how much', 'monthly', 'per month')) {
    const m = A.monthlyRecurring(state, ctx);
    R.paragraphs.push(`You are spending approximately <b>${f(m.minor)} per month</b> on ${subs.length} active subscription${subs.length === 1 ? '' : 's'} (${f(m.minor * 12)} per year at this rate).`);
    R.calc.push(...subs.map((s) => `${s.name}: ${formatMoney(monthlyEquivalent(s, effectivePrice(s, ctx.today)), s.currency, ctx.locale)}/mo`), `Total = ${f(m.minor)}`);
    R.refs = subs;
    noteFx(m);
    return R;
  }

  // --- Report / renewals
  if (has('report')) { R.paragraphs.push('You can generate monthly, annual, category, provider, price-change, cancellation, savings, upcoming-payment and household reports — with CSV export and print/PDF — in Reports.'); R.links.push(['#/reports', 'Open Reports']); return R; }
  if (has('renew', 'trial')) {
    const ren = A.upcomingRenewals(state, ctx, 90);
    const tr = A.trialsEnding(state, ctx, 60);
    R.paragraphs.push(ren.length || tr.length ? 'Coming up:' : 'No annual renewals in the next 90 days and no trials ending in the next 60.');
    R.bullets = [...ren.map((r) => `Annual renewal: ${r.sub.name} on ${r.date} — ${formatMoney(priceAt(r.sub, r.date), r.sub.currency, ctx.locale)}`), ...tr.map((t) => `Trial ends: ${t.name} on ${t.trialEndDate}, then ${formatMoney(t.amountMinor, t.currency, ctx.locale)} ${describeInterval(t).toLowerCase()}`)];
    return R;
  }
  if (has('plan', 'compare plans', 'tier')) { R.paragraphs.push('To compare plans, enter the options from the provider’s official pricing page in Price Intelligence → Plan comparison. I’ll show yearly cost differences and what you gain or lose — I don’t guess plan prices.'); R.links.push(['#/prices', 'Plan comparison']); return R; }

  R.paragraphs.push('I can answer questions about your recurring spending using your own records. Try one of these:');
  R.bullets = SUGGESTIONS.slice(0, 8);
  void hasUsage; void nextPaymentDate; void savingsOpportunities;
  return R;
}
