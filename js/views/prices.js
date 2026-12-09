import { getState, updateSubscription, today } from '../store.js';
import * as A from '../core/analysis.js';
import { priceAt, annualEquivalent, monthlyEquivalent, FREQUENCIES } from '../core/billing.js';
import { addMonths, startOfMonth, monthsBetween, monthKey, formatMonth, isValidISO } from '../core/dates.js';
import { formatPct, toMinor, COMMON_CURRENCIES } from '../core/money.js';
import { sumIn } from '../core/fx.js';
import { esc, ctx, money, total, kpi, empty, lineChart, date, pill, toast, logo } from '../ui.js';

const ui = { subId: null, plans: [newPlan(), newPlan()], planCurrency: null };
function newPlan() { return { name: '', price: '', frequency: 'monthly', features: '', limits: '' }; }

const SOURCE = { user: 'User-reported', announced: 'Officially announced', public: 'Observed public pricing' };

export function render(root) {
  const s = getState();
  const c = ctx();
  ui.planCurrency = ui.planCurrency || c.currency;
  const subs = s.subscriptions.filter((x) => x.status !== 'archived');
  const changes = A.priceChanges(s, c);
  const increases = changes.filter((p) => p.diffMinor > 0);
  const addedMonthly = sumIn(increases.filter((p) => !p.upcoming).map((p) => ({ amountMinor: p.monthlyDiffMinor, currency: p.currency })), c.currency, c.fx);
  const upcoming = changes.filter((p) => p.upcoming);
  const avgPct = increases.length ? increases.reduce((t, p) => t + p.pct, 0) / increases.length : null;
  if (!ui.subId || !subs.some((x) => x.id === ui.subId)) ui.subId = (changes[0]?.sub.id) || subs[0]?.id || null;
  const sel = subs.find((x) => x.id === ui.subId);
  let chart = '';
  if (sel) {
    const from = sel.startDate > monthKey(addMonths(startOfMonth(c.today), -23)) ? sel.startDate.slice(0, 7) : monthKey(addMonths(startOfMonth(c.today), -23));
    const months = monthsBetween(from, monthKey(addMonths(startOfMonth(c.today), 3)));
    chart = lineChart('price', [{ name: sel.name, color: 'var(--c2)', points: months.map((k) => ({ key: k, label: formatMonth(k, c.locale), value: priceAt(sel, k + '-15'), tip: `${formatMonth(k, c.locale, true)}: ${money(priceAt(sel, k + '-15'), sel.currency)}` })) }], { fmt: (v) => money(v, sel.currency, { compact: true }) });
  }

  // Plan comparison
  const planRows = ui.plans.map((p) => {
    const minor = toMinor(p.price, ui.planCurrency);
    const yearly = minor == null ? null : annualEquivalent({ frequency: p.frequency }, minor);
    return { ...p, minor, yearly, monthly: minor == null ? null : monthlyEquivalent({ frequency: p.frequency }, minor), feats: new Set(p.features.split('\n').map((x) => x.trim()).filter(Boolean)) };
  });
  const validPlans = planRows.filter((p) => p.yearly != null && p.name.trim());
  const cheapest = validPlans.length ? Math.min(...validPlans.map((p) => p.yearly)) : null;
  const allFeats = [...new Set(planRows.flatMap((p) => [...p.feats]))];

  root.innerHTML = `
  <div class="page-head"><div><h1>Price Intelligence</h1><p>Every price change you record is kept with its date, source and effect on your spending.</p></div>
    <button class="btn primary" data-record ${subs.length ? '' : 'disabled'}>Record a price change</button></div>
  <div class="note mb">Automatic provider price monitoring: <b>not connected</b>. SUBSCOPE does not scrape or watch provider websites. Changes come from you and are labelled by source: <i>user-reported</i>, <i>officially announced</i> or <i>observed public pricing</i>.</div>
  <div class="grid g4">
    ${kpi('Price changes recorded', `${changes.length}`, `${increases.length} increases · ${changes.length - increases.length} decreases`)}
    ${kpi('Added by increases', total(addedMonthly) + '<span class="small muted">/mo</span>', `${money(addedMonthly.minor * 12)} per year`)}
    ${kpi('Average increase', avgPct == null ? '—' : formatPct(avgPct), 'Across recorded increases')}
    ${kpi('Upcoming changes', `${upcoming.length}`, upcoming.length ? upcoming.map((u) => esc(u.sub.name)).join(', ') : 'None announced')}
  </div>
  ${!subs.length ? `<div class="card mt">${empty({ title: 'No subscriptions', text: 'Add subscriptions first, then record price changes when they happen.' })}</div>` : `
  <div class="grid g3 mt">
    <div class="card span2"><div class="card-head"><h2>Price history</h2><select class="input" style="width:auto" data-sel>${subs.map((x) => `<option value="${x.id}" ${x.id === ui.subId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>${chart}</div>
    <div class="card"><div class="card-head"><h2>${sel ? esc(sel.name) : ''}</h2></div>
      ${sel && (sel.priceHistory || []).length ? (() => { const h = [...sel.priceHistory].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : 1)); const first = h[0].oldMinor; const now = priceAt(sel, c.today); const p = ((now - first) / first) * 100; return `<div class="kpi"><div class="label">Since first recorded price</div><div class="value ${p > 0 ? 'bad' : 'good'}">${formatPct(p)}</div><div class="sub">${money(first, sel.currency)} → ${money(now, sel.currency)}</div></div>`; })() : '<p class="muted">No changes recorded for this subscription.</p>'}
    </div>
  </div>
  <div class="card mt"><div class="card-head"><h2>All price changes</h2></div>
    ${changes.length ? `<div class="table-wrap"><table><thead><tr><th>Subscription</th><th>Effective</th><th class="r">Previous</th><th class="r">New</th><th class="r">Change</th><th class="r">%</th><th class="r">Monthly impact</th><th class="r">Annual impact</th><th>Billing</th><th>Source</th></tr></thead><tbody>
    ${changes.map((p) => `<tr><td><span class="row" style="gap:8px;flex-wrap:nowrap">${logo(p.sub, true)}${esc(p.sub.name)}</span></td><td>${date(p.effectiveDate)} ${p.upcoming ? pill('info', 'Upcoming') : ''}</td><td class="r">${money(p.oldMinor, p.currency)}</td><td class="r">${money(p.newMinor, p.currency)}</td>
      <td class="r ${p.diffMinor > 0 ? 'bad' : 'good'}">${money(p.diffMinor, p.currency, { sign: true })}</td><td class="r ${p.diffMinor > 0 ? 'bad' : 'good'}">${formatPct(p.pct)}</td><td class="r">${money(p.monthlyDiffMinor, p.currency, { sign: true })}</td><td class="r">${money(p.annualDiffMinor, p.currency, { sign: true })}</td><td>${esc(FREQUENCIES[p.frequency]?.label || p.frequency)}</td><td>${pill(p.source === 'user' ? 'archived' : 'info', SOURCE[p.source] || p.source)}${p.note ? `<div class="small faint">${esc(p.note)}</div>` : ''}</td></tr>`).join('')}
    </tbody></table></div><p class="faint small mt-s">Percentage change = (new − previous) ÷ previous × 100. Monthly/annual impact use the billing frequency.</p>` : '<p class="muted">No price changes yet. When you edit a subscription’s price, SUBSCOPE records the change here automatically.</p>'}</div>`}

  <div class="card mt"><div class="card-head"><h2>Plan comparison</h2><div class="row"><select class="input" style="width:auto" data-pcur aria-label="Currency">${[...new Set([c.currency, ...COMMON_CURRENCIES])].map((x) => `<option ${x === ui.planCurrency ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="btn sm" data-addplan ${ui.plans.length >= 4 ? 'disabled' : ''}>+ Add plan</button></div></div>
    <p class="muted small mb">Enter the plans a provider offers you (from its official pricing page). SUBSCOPE does not supply plan prices, so comparisons are always based on figures you can verify.</p>
    <div class="grid g${Math.min(4, ui.plans.length)}" data-plans>${ui.plans.map((p, i) => `<div class="card" style="background:var(--bg-2)" data-plan="${i}">
      <div class="stack"><input class="input" data-f="name" placeholder="Plan name" value="${esc(p.name)}" maxlength="40"/>
      <div class="row" style="flex-wrap:nowrap"><input class="input num" data-f="price" placeholder="Price" inputmode="decimal" value="${esc(p.price)}"/><select class="input" data-f="frequency">${['weekly', 'monthly', 'quarterly', 'yearly'].map((f) => `<option value="${f}" ${p.frequency === f ? 'selected' : ''}>${FREQUENCIES[f].label}</option>`).join('')}</select></div>
      <textarea class="input" rows="4" data-f="features" placeholder="Features, one per line">${esc(p.features)}</textarea>
      <input class="input" data-f="limits" placeholder="Usage limits (e.g. 2 screens, 2 TB)" value="${esc(p.limits)}" maxlength="120"/>
      ${ui.plans.length > 2 ? `<button class="btn sm ghost" data-rmplan="${i}">Remove</button>` : ''}</div></div>`).join('')}</div>
    <div class="row mt"><button class="btn primary sm" data-compare>Compare plans</button></div>
    ${validPlans.length >= 2 ? `<div class="table-wrap mt"><table><thead><tr><th></th>${validPlans.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr></thead><tbody>
      <tr><td class="muted">Price</td>${validPlans.map((p) => `<td>${money(p.minor, ui.planCurrency)} ${esc(FREQUENCIES[p.frequency].label.toLowerCase())}</td>`).join('')}</tr>
      <tr><td class="muted">Per month</td>${validPlans.map((p) => `<td>${money(p.monthly, ui.planCurrency)}</td>`).join('')}</tr>
      <tr><td class="muted">Per year</td>${validPlans.map((p) => `<td><b>${money(p.yearly, ui.planCurrency)}</b> ${p.yearly === cheapest ? pill('good', 'Cheapest') : `<span class="small bad">+${money(p.yearly - cheapest, ui.planCurrency)}</span>`}</td>`).join('')}</tr>
      <tr><td class="muted">Usage limits</td>${validPlans.map((p) => `<td>${esc(p.limits || '—')}</td>`).join('')}</tr>
      ${allFeats.map((f) => `<tr><td>${esc(f)}</td>${validPlans.map((p) => `<td>${p.feats.has(f) ? '<span class="good">✓ Included</span>' : '<span class="faint">✗ Not included</span>'}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="stack mt">${validPlans.filter((p) => p.yearly !== cheapest).map((p) => { const base = validPlans.find((x) => x.yearly === cheapest); const gain = [...p.feats].filter((f) => !base.feats.has(f)); const lose = [...base.feats].filter((f) => !p.feats.has(f)); return `<div class="insight info"><span class="dot"></span><span>Choosing <b>${esc(p.name)}</b> over <b>${esc(base.name)}</b> costs ${money(p.yearly - base.yearly, ui.planCurrency)} more per year${gain.length ? `; you gain: ${gain.map(esc).join(', ')}` : '; you gain no listed features'}${lose.length ? `; you lose: ${lose.map(esc).join(', ')}` : ''}.</span></div>`; }).join('')}</div>` : '<p class="faint small mt">Fill in at least two plans with a name and price to see the comparison.</p>'}
  </div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n); };
  root.querySelector('[data-sel]')?.addEventListener('change', (e) => { ui.subId = e.target.value; fresh(); });
  root.querySelector('[data-record]')?.addEventListener('click', () => recordChange(subs, c));
  root.querySelector('[data-pcur]').onchange = (e) => { ui.planCurrency = e.target.value; fresh(); };
  const sync = () => root.querySelectorAll('[data-plan]').forEach((el) => { const i = +el.dataset.plan; el.querySelectorAll('[data-f]').forEach((f) => (ui.plans[i][f.dataset.f] = f.value)); });
  root.querySelector('[data-compare]').onclick = () => { sync(); if (ui.plans.some((p) => p.price && toMinor(p.price, ui.planCurrency) == null)) toast('One of the prices is not a valid number.', 'error'); fresh(); };
  root.querySelector('[data-addplan]').onclick = () => { sync(); ui.plans.push(newPlan()); fresh(); };
  root.querySelectorAll('[data-rmplan]').forEach((b) => (b.onclick = () => { sync(); ui.plans.splice(+b.dataset.rmplan, 1); fresh(); }));
}

function recordChange(subs, c) {
  import('../ui.js').then(({ modal }) => modal({
    title: 'Record a price change', size: 'narrow',
    body: `<form class="stack" id="pcf">
      <label class="field">Subscription<select class="input" name="sub">${subs.map((x) => `<option value="${x.id}" ${x.id === ui.subId ? 'selected' : ''}>${esc(x.name)} — ${money(priceAt(x, c.today), x.currency)}</option>`).join('')}</select></label>
      <label class="field">New price<input class="input num" name="price" inputmode="decimal" placeholder="0.00"/></label>
      <label class="field">Effective from<input class="input" type="date" name="date" value="${today()}"/><span class="faint small">Future dates are treated as announced, upcoming changes.</span></label>
      <label class="field">Source<select class="input" name="source"><option value="user">Observed on my bill (user-reported)</option><option value="announced">Officially announced by the provider</option><option value="public">Observed on the provider's public pricing page</option></select></label>
      <label class="field">Note<input class="input" name="note" maxlength="120" placeholder="Optional"/></label></form>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Save</button>',
    onMount: (m, close) => m.querySelector('[data-ok]').addEventListener('click', () => {
      const f = m.querySelector('#pcf');
      const sub = subs.find((x) => x.id === f.sub.value);
      const minor = toMinor(f.price.value, sub.currency);
      if (minor == null || minor < 0) { toast('Enter a valid price.', 'error'); return; }
      if (!isValidISO(f.date.value)) { toast('Enter a valid date.', 'error'); return; }
      if (minor === sub.amountMinor) { toast('That is already the current price.', 'error'); return; }
      try { updateSubscription(sub.id, { amountMinor: minor }, { effectiveDate: f.date.value, source: f.source.value, note: f.note.value.trim() }); ui.subId = sub.id; close(); toast('Price change recorded'); }
      catch (e) { toast(e.message, 'error'); }
    }),
  }));
}
