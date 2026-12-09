import { getState, loadSampleData } from '../store.js';
import * as A from '../core/analysis.js';
import { insights, savingsOpportunities } from '../core/intelligence.js';
import { nextPaymentDate, priceAt, describeInterval } from '../core/billing.js';
import { formatMonth, diffDays, startOfMonth, endOfMonth } from '../core/dates.js';
import { sumIn } from '../core/fx.js';
import { formatPct } from '../core/money.js';
import { esc, ctx, money, total, date, logo, pill, kpi, empty, barChart, donut, legend, onChart, catLabel, modal, PALETTE } from '../ui.js';

export function subCard(s, c) {
  const next = nextPaymentDate(s, c.today);
  return `<div class="sub-card">
    <div class="top">${logo(s)}<div style="min-width:0;flex:1"><div class="spread"><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)}</b>${pill(s.status)}</div><div class="small muted">${esc(catLabel(s.category))}</div></div></div>
    <div class="spread"><div class="price">${money(priceAt(s, c.today), s.currency)}</div><span class="muted small">${esc(describeInterval(s))}</span></div>
    <div class="meta"><div>Next payment<b>${next ? date(next) : '—'}</b></div><div>Payment method<b>${esc(s.paymentMethod || '—')}</b></div></div>
    <div class="actions"><a class="btn sm" href="#/subscriptions?id=${s.id}">Details</a><button class="btn sm ghost" data-edit="${s.id}">Edit</button></div>
  </div>`;
}

export function inspectCharges(title, charges) {
  modal({
    title, size: 'wide',
    body: charges.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Subscription</th><th>Category</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>
      ${charges.map((c) => `<tr><td>${date(c.date)}</td><td>${esc(c.sub.name)}</td><td>${esc(catLabel(c.sub.category))}</td><td class="r">${money(c.amountMinor, c.currency)}</td><td>${pill(A.paymentStatus(c, ctx().today))}</td></tr>`).join('')}
      </tbody></table></div><p class="faint small mt">Past charges are reconstructed from billing schedules and price history unless a payment was recorded.</p>` : '<p class="muted">No charges.</p>',
  });
}

export function render(root, { openSubscriptionForm }) {
  const s = getState();
  const c = ctx();
  const live = A.liveSubs(s);
  const billable = A.billableSubs(s);
  const name = (s.profile?.name || '').split(' ')[0];

  if (!live.length) {
    root.innerHTML = `<div class="page-head"><div><h1>Welcome${name ? ', ' + esc(name) : ''}</h1><p>Your Command Centre fills in as soon as you add subscriptions.</p></div></div>
      <div class="card">${empty({ icon: '◎', title: 'No subscriptions yet', text: 'Add your first subscription, import a bank statement CSV, or explore the provider directory. Every figure here is calculated from what you add.',
        actions: `<button class="btn primary" data-add>Add subscription</button><a class="btn" href="#/import">Import CSV</a><a class="btn" href="#/providers">Browse providers</a><button class="btn ghost" data-sample>Load labelled sample data</button>` })}</div>`;
    root.querySelector('[data-add]').onclick = () => openSubscriptionForm();
    root.querySelector('[data-sample]').onclick = () => loadSampleData();
    return;
  }

  const monthly = A.monthlyRecurring(s, c);
  const annual = A.annualProjected(s, c);
  const week = A.forecast(s, c, 7);
  const thisMonth = A.chargesInRange(s, startOfMonth(c.today), c.today, s.subscriptions).filter((x) => x.record?.status !== 'failed');
  const paidThisMonth = sumIn(thisMonth, c.currency, c.fx);
  const [from, to] = A.lastNMonths(c, 12);
  const series = A.monthlySeries(s, c, from, to);
  const cats = A.byCategory(s, c);
  const upcoming = A.forecast(s, c, 30).charges.slice(0, 7);
  const top = [...billable].map((x) => { const t = A.monthlyRecurring(s, c, [x]); return { s: x, m: t.missing.length ? null : t.minor }; }).sort((a, b) => (b.m ?? -1) - (a.m ?? -1)).slice(0, 5);
  const changes = A.priceChanges(s, c).slice(0, 4);
  const sav = savingsOpportunities(s, c);
  const recent = [...live].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 4);
  const ins = insights(s, c);
  const runRate = A.annualRunRate(s, c);

  root.innerHTML = `
  <div class="page-head"><div><h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}${name ? ', ' + esc(name) : ''}</h1><p>Your recurring commitments as of ${date(c.today, { weekday: 'long', day: 'numeric', month: 'long' })}.</p></div>
    <div class="row"><a class="btn" href="#/import">Import</a><button class="btn primary" data-add>+ Add subscription</button></div></div>
  <div class="grid g4">
    ${kpi('Monthly recurring', total(monthly), 'Monthly equivalent of all active plans')}
    ${kpi('Next 12 months', total(annual), `Scheduled charges · run-rate ${total(runRate)}/yr`)}
    ${kpi('Active subscriptions', `${billable.length}`, `${live.length - billable.length} paused or cancelled`)}
    ${kpi('Next 7 days', total(week.total), `${week.charges.length} payment${week.charges.length === 1 ? '' : 's'} scheduled`)}
  </div>
  <div class="grid g4 mt">
    ${kpi('Charged this month so far', total(paidThisMonth), `${thisMonth.length} charge${thisMonth.length === 1 ? '' : 's'} since ${date(startOfMonth(c.today), { day: 'numeric', month: 'short' })}`)}
    ${kpi('Potential savings', sav.totalMonthly ? money(sav.totalMonthly) + '<span class="small muted">/mo</span>' : money(0), `${sav.ops.length} suggestion${sav.ops.length === 1 ? '' : 's'} · estimate, not guaranteed`)}
    ${kpi('Largest category', cats[0] ? esc(cats[0].label) : '—', cats[0] ? `${Math.round(cats[0].share * 100)}% of monthly spend` : '')}
    ${kpi('Price changes recorded', `${A.priceChanges(s, c).length}`, 'See Price Intelligence')}
  </div>
  ${monthly.missing.length ? `<div class="note mt">⚠ Amounts in ${monthly.missing.join(', ')} are excluded from totals — no exchange rate is loaded. <a href="#/settings">Refresh rates</a>.</div>` : ''}

  <div class="grid g3 mt">
    <div class="card span2"><div class="card-head"><h2>Monthly spending trend</h2><span class="faint small">Last 12 months · click a bar to inspect</span></div>
      ${barChart('trend', series.map((m) => ({ key: m.key, label: formatMonth(m.key, c.locale), value: m.minor, tip: `${formatMonth(m.key, c.locale, true)}: ${money(m.minor)} · ${m.charges.length} charges${m.confirmed ? `, ${m.confirmed} confirmed` : ''}` })))}</div>
    <div class="card"><div class="card-head"><h2>Upcoming payments</h2><a class="small" href="#/calendar">Calendar →</a></div>
      ${upcoming.length ? `<div class="timeline">${upcoming.map((u) => `<div class="tl-item"><div class="tl-date"><b>${date(u.date, { day: 'numeric' })}</b><span>${date(u.date, { month: 'short' })}</span></div><div><b>${esc(u.sub.name)}</b><div class="small faint">${diffDays(c.today, u.date) === 0 ? 'Today' : `in ${diffDays(c.today, u.date)} days`}</div></div><div class="num">${money(u.amountMinor, u.currency)}</div></div>`).join('')}</div>` : '<p class="muted">No payments in the next 30 days.</p>'}</div>
  </div>

  <div class="grid g3 mt">
    <div class="card"><div class="card-head"><h2>Spending by category</h2></div>
      ${donut('cat', cats.map((x, i) => ({ key: x.key, label: x.label, value: x.minor, color: PALETTE[i % 8] })), { center: `Monthly|${money(monthly.minor, null, { compact: true })}` })}
      <div class="mt">${legend(cats.slice(0, 8).map((x, i) => ({ label: `${x.label} ${Math.round(x.share * 100)}%`, color: PALETTE[i % 8] })))}</div></div>
    <div class="card"><div class="card-head"><h2>Most expensive</h2><span class="faint small">Monthly equivalent</span></div>
      <div class="stack">${top.map((t) => `<div class="spread"><span class="row" style="gap:10px">${logo(t.s, true)}${esc(t.s.name)}</span><span class="num">${t.m == null ? '<span class="faint">no rate</span>' : money(t.m)}</span></div>`).join('')}</div></div>
    <div class="card"><div class="card-head"><h2>Monthly vs annual billing</h2></div>
      ${(() => { const f = A.byFrequency(s, c); return f.length ? `<div class="stack">${f.map((x) => `<div class="spread"><span>${esc(x.label)} <span class="faint small">(${x.subs.length})</span></span><span class="num">${total(x)}/mo</span></div>`).join('')}</div><p class="faint small mt">Annual and quarterly plans are spread into monthly equivalents.</p>` : ''; })()}</div>
  </div>

  <div class="grid g2 mt">
    <div class="card"><div class="card-head"><h2>AI insights</h2><a class="small" href="#/advisor">Ask the advisor →</a></div>
      <div class="stack">${ins.map((i) => `<div class="insight ${i.kind === 'good' ? '' : i.kind}"><span class="dot"></span><span>${esc(i.text)}</span></div>`).join('')}</div></div>
    <div class="stack">
      <div class="card"><div class="card-head"><h2>Savings opportunities</h2><a class="small" href="#/savings">Savings Centre →</a></div>
        ${sav.ops.length ? `<div class="stack">${sav.ops.slice(0, 4).map((o) => `<div class="spread"><span>${esc(o.title)}<div class="small faint">${esc(o.basis)}</div></span><span class="num good">${o.monthly != null ? money(o.monthly) + '/mo' : '—'}</span></div>`).join('')}</div>` : '<p class="muted">No opportunities detected from your current data.</p>'}</div>
      <div class="card"><div class="card-head"><h2>Recent price changes</h2><a class="small" href="#/prices">Details →</a></div>
        ${changes.length ? `<div class="stack">${changes.map((p) => `<div class="spread"><span>${esc(p.sub.name)} <span class="faint small">${date(p.effectiveDate)}</span></span><span class="num ${p.diffMinor > 0 ? 'bad' : 'good'}">${money(p.oldMinor, p.currency)} → ${money(p.newMinor, p.currency)} (${formatPct(p.pct)})</span></div>`).join('')}</div>` : '<p class="muted">No price changes recorded. Editing a price records a change automatically.</p>'}</div>
    </div>
  </div>

  <div class="card mt"><div class="card-head"><h2>Recently added</h2><a class="small" href="#/subscriptions">All subscriptions →</a></div>
    <div class="sub-grid">${recent.map((x) => subCard(x, c)).join('')}</div></div>`;

  root.querySelector('[data-add]').onclick = () => openSubscriptionForm();
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-edit]'); if (b) openSubscriptionForm(s.subscriptions.find((x) => x.id === b.dataset.edit)); });
  onChart(root, 'trend', (key) => { const m = series.find((x) => x.key === key); inspectCharges(`Charges in ${formatMonth(key, c.locale, true)}`, m.charges); });
  onChart(root, 'cat', (key) => {
    const g = cats.find((x) => x.key === key);
    modal({ title: `${g.label} — ${money(g.minor)}/mo`, body: `<table><tbody>${g.subs.map((x) => `<tr><td>${esc(x.name)}</td><td class="r">${money(priceAt(x, c.today), x.currency)} ${esc(describeInterval(x).toLowerCase())}</td></tr>`).join('')}</tbody></table>` });
  });
  void endOfMonth;
}
