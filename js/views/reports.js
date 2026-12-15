import { getState } from '../store.js';
import * as A from '../core/analysis.js';
import { achievedSavings } from '../core/intelligence.js';
import { can } from '../core/entitlements.js';
import { addMonths, addDays, startOfMonth, monthKey, formatMonth, isValidISO, endOfMonth } from '../core/dates.js';
import { minorToInput, formatPct } from '../core/money.js';
import { sumIn, convertMinor, FX_SOURCE } from '../core/fx.js';
import { allCategories } from '../core/catalog.js';
import { esc, ctx, money, total, toast, downloadFile, toCSV, catLabel, barChart, onChart } from '../ui.js';
import { inspectCharges } from './overview.js';
import { buildReportPDF } from '../core/pdf.js';

const plain = (h) => { const d = document.createElement('div'); d.innerHTML = String(h ?? ''); return d.textContent.replace(/\s+/g, ' ').trim(); };

const TYPES = {
  monthly: { label: 'Monthly subscription expenditure', basic: true },
  annual: { label: 'Annual subscription expenditure', basic: true },
  upcoming: { label: 'Upcoming payment commitments', basic: true },
  category: { label: 'Category-based spending' },
  provider: { label: 'Provider-based spending' },
  price: { label: 'Price change history' },
  cancellations: { label: 'Subscription cancellations' },
  savings: { label: 'Savings achieved' },
  household: { label: 'Household expenditure' },
};

const ui = { type: 'monthly', from: null, to: null, category: '', compare: false };

function defaults(c) {
  if (ui.type === 'upcoming') return { from: c.today, to: addDays(c.today, 89) };
  return { from: monthKey(addMonths(startOfMonth(c.today), -11)) + '-01', to: endOfMonth(c.today) };
}

function build(s, c) {
  const range = { from: ui.from, to: ui.to };
  const subsF = (list) => (ui.category ? list.filter((x) => x.category === ui.category) : list);
  const charges = A.chargesInRange(s, range.from, range.to, subsF(s.subscriptions)).filter((x) => x.record?.status !== 'failed');
  const conv = (m, cur) => convertMinor(m, cur, c.currency, c.fx);
  const groupCharges = (keyFn, labelFn) => {
    const g = new Map();
    for (const ch of charges) { const k = keyFn(ch); if (!g.has(k)) g.set(k, []); g.get(k).push(ch); }
    return [...g.entries()].map(([k, list]) => ({ key: k, label: labelFn(k, list), charges: list, ...sumIn(list, c.currency, c.fx) }));
  };
  const totalAll = sumIn(charges, c.currency, c.fx);
  switch (ui.type) {
    case 'monthly': {
      const rows = A.monthlySeries(s, c, range.from.slice(0, 7), range.to.slice(0, 7), subsF(s.subscriptions)).map((m) => ({ ...m, charges: m.charges.filter((x) => x.date >= range.from && x.date <= range.to) })).map((m) => ({ ...m, ...sumIn(m.charges, c.currency, c.fx) }));
      return { header: ['Month', 'Charges', 'Confirmed', `Total (${c.currency})`], rows: rows.map((m) => [formatMonth(m.key, c.locale, true), m.charges.length, m.confirmed, money(m.minor)]), csv: rows.map((m) => [m.key, m.charges.length, m.confirmed, minorToInput(m.minor, c.currency)]), total: sumIn(rows.flatMap((m) => m.charges), c.currency, c.fx), chart: rows.map((m) => ({ key: m.key, label: formatMonth(m.key, c.locale), value: m.minor })), drill: (k) => rows.find((m) => m.key === k)?.charges };
    }
    case 'annual': {
      const rows = groupCharges((ch) => ch.date.slice(0, 4), (k) => k).sort((a, b) => (a.key < b.key ? -1 : 1));
      return { header: ['Year', 'Charges', `Total (${c.currency})`], rows: rows.map((r) => [r.label, r.charges.length, money(r.minor)]), csv: rows.map((r) => [r.key, r.charges.length, minorToInput(r.minor, c.currency)]), total: totalAll, chart: rows.map((r) => ({ key: r.key, label: r.key, value: r.minor })), drill: (k) => rows.find((r) => r.key === k)?.charges };
    }
    case 'upcoming': {
      return { header: ['Date', 'Subscription', 'Category', 'Payment method', 'Amount', `In ${c.currency}`], rows: charges.map((ch) => [ch.date, esc(ch.sub.name), esc(catLabel(ch.sub.category)), esc(ch.sub.paymentMethod || ''), money(ch.amountMinor, ch.currency), conv(ch.amountMinor, ch.currency) == null ? '—' : money(conv(ch.amountMinor, ch.currency))]), csv: charges.map((ch) => [ch.date, ch.sub.name, catLabel(ch.sub.category), ch.sub.paymentMethod || '', minorToInput(ch.amountMinor, ch.currency), ch.currency]), total: totalAll };
    }
    case 'category': {
      const rows = groupCharges((ch) => ch.sub.category, (k) => catLabel(k)).sort((a, b) => b.minor - a.minor);
      return { header: ['Category', 'Charges', 'Share', `Total (${c.currency})`], rows: rows.map((r) => [esc(r.label), r.charges.length, totalAll.minor ? ((r.minor / totalAll.minor) * 100).toFixed(1) + '%' : '—', money(r.minor)]), csv: rows.map((r) => [r.label, r.charges.length, totalAll.minor ? (r.minor / totalAll.minor * 100).toFixed(2) : '', minorToInput(r.minor, c.currency)]), total: totalAll, chart: rows.map((r) => ({ key: r.key, label: r.label.slice(0, 10), value: r.minor, tip: `${r.label}: ${money(r.minor)}` })), drill: (k) => rows.find((r) => r.key === k)?.charges };
    }
    case 'provider': {
      const rows = groupCharges((ch) => ch.sub.id, (k, list) => list[0].sub.name).sort((a, b) => b.minor - a.minor);
      return { header: ['Subscription', 'Category', 'Charges', `Total (${c.currency})`], rows: rows.map((r) => [esc(r.label), esc(catLabel(r.charges[0].sub.category)), r.charges.length, money(r.minor)]), csv: rows.map((r) => [r.label, catLabel(r.charges[0].sub.category), r.charges.length, minorToInput(r.minor, c.currency)]), total: totalAll };
    }
    case 'price': {
      const rows = A.priceChanges(s, c).filter((p) => p.effectiveDate >= range.from && p.effectiveDate <= range.to && (!ui.category || p.sub.category === ui.category));
      return { header: ['Date', 'Subscription', 'Previous', 'New', 'Change %', 'Annual impact', 'Source'], rows: rows.map((p) => [p.effectiveDate, esc(p.sub.name), money(p.oldMinor, p.currency), money(p.newMinor, p.currency), formatPct(p.pct), money(p.annualDiffMinor, p.currency, { sign: true }), esc(p.source)]), csv: rows.map((p) => [p.effectiveDate, p.sub.name, minorToInput(p.oldMinor, p.currency), minorToInput(p.newMinor, p.currency), p.pct.toFixed(2), minorToInput(p.annualDiffMinor, p.currency), p.currency, p.source]), total: sumIn(rows.map((p) => ({ amountMinor: p.annualDiffMinor, currency: p.currency })), c.currency, c.fx), totalLabel: 'Net annual impact' };
    }
    case 'cancellations': {
      const rows = subsF(s.subscriptions).filter((x) => x.endDate && x.endDate >= range.from && x.endDate <= range.to);
      const recs = new Map(s.cancellations.map((r) => [r.subId, r]));
      return { header: ['Cancelled', 'Subscription', 'Category', 'Status', 'Reason', 'Monthly cost at cancellation'], rows: rows.map((x) => [x.endDate, esc(x.name), esc(catLabel(x.category)), esc(x.status), esc(recs.get(x.id)?.reason || '—'), money(A.monthlyRecurring(s, c, [{ ...x, status: 'active', endDate: null }]).minor)]), csv: rows.map((x) => [x.endDate, x.name, catLabel(x.category), x.status, recs.get(x.id)?.reason || '', minorToInput(A.monthlyRecurring(s, c, [{ ...x, status: 'active', endDate: null }]).minor, c.currency)]), total: null };
    }
    case 'savings': {
      const a = achievedSavings(s, c);
      const rows = a.rows.filter((r) => r.date >= range.from && r.date <= range.to);
      return { header: ['Date', 'Subscription', 'Change', 'Reason', 'Net saved / mo', 'Accrued to date'], rows: rows.map((r) => [r.date, esc(r.subName), r.type, esc(r.reason || ''), money(r.monthlyNet, r.currency), money(r.accrued, r.currency)]), csv: rows.map((r) => [r.date, r.subName, r.type, r.reason || '', minorToInput(r.monthlyNet, r.currency), minorToInput(r.accrued, r.currency), r.currency]), total: sumIn(rows.map((r) => ({ amountMinor: r.accrued, currency: r.currency })), c.currency, c.fx), totalLabel: 'Total accrued savings' };
    }
    case 'household': {
      const rows = groupCharges((ch) => ch.sub.ownerId || 'me', (k) => s.household.members.find((m) => m.id === k)?.name || 'You').sort((a, b) => b.minor - a.minor);
      return { header: ['Member', 'Charges', 'Shared charges', `Total (${c.currency})`], rows: rows.map((r) => [esc(r.label), r.charges.length, r.charges.filter((x) => x.sub.shared).length, money(r.minor)]), csv: rows.map((r) => [r.label, r.charges.length, r.charges.filter((x) => x.sub.shared).length, minorToInput(r.minor, c.currency)]), total: totalAll };
    }
  }
}

export function render(root) {
  const s = getState();
  const c = ctx();
  const adv = can(s.plan, 'advancedReports');
  if (!TYPES[ui.type].basic && !adv) ui.type = 'monthly';
  if (!ui.from) Object.assign(ui, defaults(c));
  const rep = build(s, c);
  const missing = rep.total?.missing || [];

  root.innerHTML = `
  <div class="page-head no-print"><div><h1>Reports</h1><p>Generated from your stored records for the period and currency shown.</p></div>
    <div class="row"><button class="btn" data-csv>Export CSV</button><button class="btn" data-print>Print</button><button class="btn primary" data-pdf>Download PDF</button></div></div>
  <div class="card mb no-print"><form class="row" data-form>
    <select class="input" style="width:auto" name="type" aria-label="Report type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${ui.type === k ? 'selected' : ''} ${!t.basic && !adv ? 'disabled' : ''}>${t.label}${!t.basic && !adv ? ' (Pro)' : ''}</option>`).join('')}</select>
    <label class="row small muted">From <input class="input" style="width:auto" type="date" name="from" value="${ui.from}"/></label>
    <label class="row small muted">To <input class="input" style="width:auto" type="date" name="to" value="${ui.to}"/></label>
    <select class="input" style="width:auto" name="category" aria-label="Category filter"><option value="">All categories</option>${allCategories(s.customCategories).map((k) => `<option value="${k.id}" ${ui.category === k.id ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select>
    <button class="btn sm primary">Generate</button><button class="btn sm ghost" type="button" data-reset>Reset period</button></form>
    ${!adv ? '<p class="faint small mt-s">Category, provider, price, cancellation, savings and household reports are part of Pro — change plan in Settings (free).</p>' : ''}</div>
  <div class="card" id="report">
    <div class="spread mb"><div><h2>SUBSCOPE · ${esc(TYPES[ui.type].label)}</h2>
      <div class="muted small">Period: ${esc(ui.from)} to ${esc(ui.to)} · Reporting currency: ${esc(c.currency)}${ui.category ? ` · Category: ${esc(catLabel(ui.category))}` : ''} · Generated ${new Date().toLocaleString(c.locale)}</div></div>
      ${rep.total ? `<div class="kpi" style="text-align:right"><div class="label">${esc(rep.totalLabel || 'Total')}</div><div class="value">${total(rep.total)}</div></div>` : ''}</div>
    ${rep.chart?.length ? `<div class="mb">${barChart('rep', rep.chart, { height: 200 })}</div>` : ''}
    ${rep.rows.length ? `<div class="table-wrap"><table><thead><tr>${rep.header.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rep.rows.map((r) => `<tr>${r.map((v) => `<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<div class="note">No records in this period.</div>'}
    <p class="faint small mt">Past charges are reconstructed from billing schedules and recorded price history; recorded payment amounts take precedence and failed payments are excluded. ${rep.total?.converted ? `Some amounts were converted to ${esc(c.currency)} using ${FX_SOURCE} (${esc(c.fx?.rateDate || '')}) — converted totals are estimates. ` : ''}${missing.length ? `Excluded (no exchange rate): ${missing.join(', ')}.` : ''}${s.sampleData ? ' Contains labelled sample data.' : ''}</p>
  </div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n); };
  const form = root.querySelector('[data-form]');
  form.type.onchange = () => { ui.type = form.type.value; Object.assign(ui, defaults(c)); fresh(); };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!isValidISO(form.from.value) || !isValidISO(form.to.value) || form.from.value > form.to.value) { toast('Choose a valid date range.', 'error'); return; }
    Object.assign(ui, { type: form.type.value, from: form.from.value, to: form.to.value, category: form.category.value });
    fresh();
  };
  root.querySelector('[data-reset]').onclick = () => { Object.assign(ui, defaults(c)); fresh(); };
  root.querySelector('[data-print]').onclick = () => window.print();
  root.querySelector('[data-pdf]').onclick = () => {
    try {
      const notes = ['Past charges are reconstructed from billing schedules and recorded price history; recorded payment amounts take precedence and failed payments are excluded.'];
      if (rep.total?.converted) notes.push(`Some amounts were converted to ${c.currency} using ${FX_SOURCE} (${c.fx?.rateDate || ''}); converted totals are estimates.`);
      if (missing.length) notes.push(`Excluded (no exchange rate): ${missing.join(', ')}.`);
      if (s.sampleData) notes.push('Contains labelled sample data.');
      const bytes = buildReportPDF({
        title: `SUBSCOPE - ${TYPES[ui.type].label}`,
        meta: [`Period: ${ui.from} to ${ui.to}`, `Reporting currency: ${c.currency}${ui.category ? ` - Category: ${catLabel(ui.category)}` : ''}`, `Generated ${new Date().toLocaleString('en-GB')}`],
        total: rep.total ? { label: rep.totalLabel || 'Total', value: plain(total(rep.total)) } : null,
        chart: (rep.chart || []).map((d) => ({ label: d.label, value: d.value })),
        header: rep.header,
        rows: rep.rows.map((row) => row.map(plain)),
        notes,
      });
      downloadFile(`subscope-${ui.type}-${ui.from}-to-${ui.to}.pdf`, bytes, 'application/pdf');
      toast('PDF downloaded');
    } catch (e) { console.error(e); toast('Could not create the PDF.', 'error'); }
  };
  root.querySelector('[data-csv]').onclick = () => {
    const meta = [[`SUBSCOPE — ${TYPES[ui.type].label}`], [`Period: ${ui.from} to ${ui.to}`], [`Reporting currency: ${c.currency}`], []];
    const head = rep.header.map((h) => h.replace(/ \(.*\)$/, '')).concat(ui.type === 'upcoming' || ui.type === 'price' || ui.type === 'savings' ? ['Currency'] : []);
    downloadFile(`subscope-${ui.type}-${ui.from}-to-${ui.to}.csv`, toCSV([...meta, ui.type === 'upcoming' ? ['Date', 'Subscription', 'Category', 'Payment method', 'Amount', 'Currency'] : ui.type === 'price' ? ['Date', 'Subscription', 'Previous', 'New', 'Change %', 'Annual impact', 'Currency', 'Source'] : head, ...rep.csv]), 'text/csv');
    toast('CSV exported');
  };
  if (rep.drill) onChart(root, 'rep', (k) => inspectCharges('Charges', rep.drill(k) || []));
}
