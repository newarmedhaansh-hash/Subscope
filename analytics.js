import { getState } from '../store.js';
import * as A from '../core/analysis.js';
import { usageReport } from '../core/intelligence.js';
import { can } from '../core/entitlements.js';
import { addMonths, startOfMonth, monthKey, formatMonth, endOfMonth, isValidISO } from '../core/dates.js';
import { formatPct } from '../core/money.js';
import { sumIn, convertMinor } from '../core/fx.js';
import { esc, ctx, money, total, kpi, empty, barChart, lineChart, donut, legend, hbars, onChart, modal, PALETTE, date } from '../ui.js';
import { inspectCharges } from './overview.js';
import { priceAt, describeInterval } from '../core/billing.js';

const ui = { months: 12, a: null, b: null };

function defaultPeriods(c) {
  const qStart = (m) => { const mm = Number(m.slice(5, 7)); const q = Math.floor((mm - 1) / 3) * 3 + 1; return `${m.slice(0, 4)}-${String(q).padStart(2, '0')}-01`; };
  const curQ = qStart(c.today);
  const prevQ = addMonths(curQ, -3);
  return { a: { from: prevQ, to: endOfMonth(addMonths(prevQ, 2)) }, b: { from: curQ, to: endOfMonth(addMonths(curQ, 2)) } };
}

function subList(title, group, c) {
  modal({ title, body: `<table><thead><tr><th>Subscription</th><th>Price</th><th class="r">Monthly equiv.</th></tr></thead><tbody>${group.subs.map((x) => `<tr><td>${esc(x.name)}</td><td>${money(priceAt(x, c.today), x.currency)} ${esc(describeInterval(x).toLowerCase())}</td><td class="r">${total(A.monthlyRecurring(getState(), c, [x]))}</td></tr>`).join('')}</tbody></table>` });
}

export function render(root) {
  const s = getState();
  const c = ctx();
  const billable = A.billableSubs(s);
  if (!s.subscriptions.length) {
    root.innerHTML = `<div class="page-head"><div><h1>Expense Analytics</h1></div></div><div class="card">${empty({ title: 'Nothing to analyse yet', text: 'Analytics are calculated from your subscriptions and payment records. Add a subscription to get started.', actions: '<a class="btn primary" href="#/subscriptions">Go to subscriptions</a>' })}</div>`;
    return;
  }
  const advanced = can(s.plan, 'advancedAnalytics');
  if (!ui.a) Object.assign(ui, defaultPeriods(c));
  const monthly = A.monthlyRecurring(s, c);
  const runRate = A.annualRunRate(s, c);
  const projected = A.annualProjected(s, c);
  const avg = billable.length ? Math.round(monthly.minor / billable.length) : 0;
  const end = monthKey(addMonths(startOfMonth(c.today), 3));
  const start = monthKey(addMonths(startOfMonth(c.today), -(ui.months - 1)));
  const series = A.monthlySeries(s, c, start, end);
  const past = series.filter((m) => !m.future);
  const histTotal = A.sumSeries(past);
  const cats = A.byCategory(s, c);
  const provs = A.byProvider(s, c);
  const methods = A.byPaymentMethod(s, c);
  const freqs = A.byFrequency(s, c);
  const alts = A.billingAlternatives(s, c);
  const changes = A.priceChanges(s, c).filter((p) => !p.upcoming);
  const incAnnual = sumIn(changes.map((p) => ({ amountMinor: p.annualDiffMinor, currency: p.currency })), c.currency, c.fx);
  const top = A.topMonths(series, 3);
  const usage = usageReport(s, c);
  const unused = usage.rows.filter((r) => r.flags.some((f) => ['not-used', 'zero-use', 'rare'].includes(f.id)));
  const unusedTotal = sumIn(unused.map((r) => ({ amountMinor: r.monthly, currency: r.sub.currency })), c.currency, c.fx);
  const growth = past.length >= 2 && past[0].minor ? ((past[past.length - 1].minor - past[0].minor) / past[0].minor) * 100 : null;
  const cmp = advanced ? A.comparePeriods(s, c, ui.a, ui.b) : null;

  // Annual comparison by calendar year (from schedules)
  const thisYear = Number(c.today.slice(0, 4));
  const years = [thisYear - 2, thisYear - 1, thisYear].map((y) => { const ms = A.monthlySeries(s, c, `${y}-01`, `${y}-12`); return { y, ...A.sumSeries(ms), charges: ms.flatMap((m) => m.charges) }; });

  root.innerHTML = `
  <div class="page-head"><div><h1>Expense Analytics</h1><p>Calculated from your billing schedules, price history and recorded payments, in ${esc(c.currency)}.</p></div>
    <div class="seg">${[6, 12, 24].map((n) => `<button class="${ui.months === n ? 'on' : ''}" data-m="${n}">${n} months</button>`).join('')}</div></div>
  <div class="grid g4">
    ${kpi('Monthly expenditure', total(monthly), `${billable.length} active subscriptions`)}
    ${kpi('Annual expenditure', total(runRate), `Calendar next 12 months: ${total(projected)}`)}
    ${kpi('Average subscription', money(avg), 'Monthly equivalent per subscription')}
    ${kpi(`Spent, last ${ui.months} months`, total(histTotal), growth === null ? '' : `Growth over period: <span class="${growth > 0 ? 'bad' : 'good'}">${formatPct(growth)}</span>`)}
  </div>
  <div class="card mt"><div class="card-head"><h2>Monthly expenditure trend</h2><span class="faint small">Includes 3 forecast months (faded) · click to inspect</span></div>
    ${barChart('trend', series.map((m) => ({ key: m.key, label: formatMonth(m.key, c.locale), value: m.minor, faded: m.future, color: m.future ? 'var(--c2)' : 'var(--c1)', tip: `${formatMonth(m.key, c.locale, true)}${m.future ? ' (forecast)' : ''}: ${money(m.minor)} · ${m.charges.length} charges` })), { height: 240 })}
    <p class="faint small mt-s">Past months are reconstructed from schedules and price history; ${past.reduce((t, m) => t + m.confirmed, 0)} charges are confirmed by recorded payments.</p></div>
  <div class="grid g3 mt">
    <div class="card"><div class="card-head"><h2>Category distribution</h2></div>
      ${donut('cat', cats.map((x, i) => ({ key: x.key, label: x.label, value: x.minor, color: PALETTE[i % 8] })), { center: 'Per month|' + money(monthly.minor, null, { compact: true }) })}
      <div class="mt">${legend(cats.map((x, i) => ({ label: `${x.label} ${Math.round(x.share * 100)}%`, color: PALETTE[i % 8] })))}</div></div>
    <div class="card"><div class="card-head"><h2>Provider ranking</h2><span class="faint small">Monthly equivalent</span></div>${hbars('prov', provs.slice(0, 10).map((p) => ({ key: p.key, label: p.label, value: p.minor })))}</div>
    <div class="card"><div class="card-head"><h2>By payment method</h2></div>${hbars('pm', methods.map((p) => ({ key: p.key, label: p.label, value: p.minor })))}
      <h2 class="mt mb">By billing frequency</h2>${hbars('fq', freqs.map((p) => ({ key: p.key, label: `${p.label} (${p.subs.length})`, value: p.minor })))}</div>
  </div>
  <div class="grid g3 mt">
    <div class="card"><div class="card-head"><h2>Annual comparison</h2><span class="faint small">Calendar years</span></div>
      ${barChart('years', years.map((y) => ({ key: String(y.y), label: String(y.y) + (y.y === thisYear ? ' (incl. scheduled)' : ''), value: y.minor })), { height: 180 })}</div>
    <div class="card"><div class="card-head"><h2>Highest-spend months</h2></div>
      ${top.length ? `<div class="stack">${top.map((m, i) => `<div class="spread"><span>${i + 1}. ${formatMonth(m.key, c.locale, true)}</span><span class="num">${money(m.minor)}</span></div>`).join('')}</div>` : '<p class="muted">Not enough history.</p>'}
      <h2 class="mt mb">Price increases</h2><p>${changes.filter((p) => p.diffMinor > 0).length} increases recorded add <b class="bad">${total(incAnnual)}</b> per year versus original prices.</p>
      <h2 class="mt mb">Low-usage spend</h2><p>${unused.length ? `<b class="warn">${total(unusedTotal)}</b>/month goes to ${unused.length} subscription${unused.length === 1 ? '' : 's'} you recorded as rarely or not recently used.` : usage.withData ? 'None of your subscriptions are flagged as rarely used.' : 'No usage recorded yet — add it in Usage Intelligence.'}</p></div>
    <div class="card"><div class="card-head"><h2>Annual vs monthly billing</h2></div>
      ${alts.length ? `<table><tbody>${alts.map((a) => `<tr><td>${esc(a.sub.name)}<div class="small faint">${esc(a.sub.frequency)} → ${esc(a.altFrequency)}</div></td><td class="r num ${a.savingMinor > 0 ? 'good' : 'bad'}">${a.savingMinor > 0 ? 'saves ' : 'costs '}${money(Math.abs(a.savingMinor), a.currency)}/yr</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Record an alternative plan price on a subscription (Edit → Alternative plan) to compare monthly and annual billing. SUBSCOPE never guesses plan prices.</p>'}</div>
  </div>
  <div class="card mt ${advanced ? '' : 'unavailable'}"><div class="card-head"><h2>Compare periods</h2>${advanced ? '' : '<a class="pill accent" href="#/settings">Pro feature — change plan</a>'}</div>
    ${advanced ? `<form class="row" data-cmp>
      <span class="muted">Period A</span><input class="input" style="width:auto" type="date" name="af" value="${ui.a.from}"/><input class="input" style="width:auto" type="date" name="at" value="${ui.a.to}"/>
      <span class="muted">vs Period B</span><input class="input" style="width:auto" type="date" name="bf" value="${ui.b.from}"/><input class="input" style="width:auto" type="date" name="bt" value="${ui.b.to}"/>
      <button class="btn sm primary">Compare</button></form>
      <div class="grid g3 mt">
        <div class="card kpi" style="cursor:pointer" data-inspect="a"><div class="label">A · ${date(cmp.a.from)} – ${date(cmp.a.to)}</div><div class="value">${total(cmp.a)}</div><div class="sub">${cmp.a.charges.length} charges</div></div>
        <div class="card kpi" style="cursor:pointer" data-inspect="b"><div class="label">B · ${date(cmp.b.from)} – ${date(cmp.b.to)}</div><div class="value">${total(cmp.b)}</div><div class="sub">${cmp.b.charges.length} charges</div></div>
        <div class="card kpi"><div class="label">Change</div><div class="value ${cmp.delta > 0 ? 'bad' : 'good'}">${money(cmp.delta, null, { sign: true })}</div><div class="sub">${formatPct(cmp.pct)}</div></div>
      </div>` : '<p class="muted">Compare any two date ranges, e.g. January–March versus April–June.</p>'}
  </div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n); };
  root.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { ui.months = +b.dataset.m; fresh(); }));
  onChart(root, 'trend', (k) => inspectCharges(`Charges in ${formatMonth(k, c.locale, true)}`, series.find((m) => m.key === k).charges));
  onChart(root, 'years', (k) => inspectCharges(`Charges in ${k}`, years.find((y) => String(y.y) === k).charges));
  onChart(root, 'cat', (k) => { const g = cats.find((x) => x.key === k); subList(`${g.label}`, g, c); });
  onChart(root, 'prov', (k) => { const g = provs.find((x) => x.key === k); subList(g.label, g, c); });
  onChart(root, 'pm', (k) => { const g = methods.find((x) => x.key === k); subList(g.label, g, c); });
  onChart(root, 'fq', (k) => { const g = freqs.find((x) => x.key === k); subList(g.label, g, c); });
  const form = root.querySelector('[data-cmp]');
  if (form) form.onsubmit = (e) => {
    e.preventDefault();
    const v = (n) => form[n].value;
    if (![v('af'), v('at'), v('bf'), v('bt')].every(isValidISO) || v('af') > v('at') || v('bf') > v('bt')) { import('../ui.js').then((u) => u.toast('Enter valid date ranges (start before end).', 'error')); return; }
    ui.a = { from: v('af'), to: v('at') }; ui.b = { from: v('bf'), to: v('bt') }; fresh();
  };
  root.querySelectorAll('[data-inspect]').forEach((el) => (el.onclick = () => { const p = cmp[el.dataset.inspect]; inspectCharges(`Charges ${date(p.from)} – ${date(p.to)}`, p.charges); }));
  void lineChart; void convertMinor;
}
