import { getState, updateUsage, today } from '../store.js';
import { usageReport } from '../core/intelligence.js';
import { convertMinor } from '../core/fx.js';
import { isValidISO } from '../core/dates.js';
import { esc, ctx, money, kpi, empty, hbars, logo, pill, toast, modal } from '../ui.js';

export function render(root) {
  const s = getState();
  const c = ctx();
  const rep = usageReport(s, c);
  if (!rep.rows.length) {
    root.innerHTML = `<div class="page-head"><div><h1>Usage Intelligence</h1></div></div><div class="card">${empty({ title: 'No active subscriptions', text: 'Usage tracking applies to active subscriptions. Add one to begin.', actions: '<a class="btn primary" href="#/subscriptions">Subscriptions</a>' })}</div>`;
    return;
  }
  const review = rep.rows.filter((r) => r.status === 'review');
  const unknown = rep.rows.filter((r) => r.status === 'unknown');
  const cpu = rep.rows.filter((r) => r.costPerUse != null).map((r) => ({ r, v: convertMinor(r.costPerUse, r.sub.currency, c.currency, c.fx) })).filter((x) => x.v != null).sort((a, b) => b.v - a.v);

  root.innerHTML = `
  <div class="page-head"><div><h1>Usage Intelligence</h1><p>Understand whether you actually use what you pay for.</p></div></div>
  <div class="note mb">Usage assessments are based on <b>information you enter</b>, not provider activity. SUBSCOPE has no access to provider usage data, and subscriptions without usage information are never labelled unused.</div>
  <div class="grid g4">
    ${kpi('Tracked', `${rep.withData} / ${rep.rows.length}`, 'Subscriptions with usage recorded')}
    ${kpi('Worth reviewing', `${review.length}`, 'Based on your recorded usage')}
    ${kpi('Median cost per use', rep.medianCostPerUse != null ? money(rep.medianCostPerUse) : '—', 'Across subscriptions with use counts')}
    ${kpi('No usage data', `${unknown.length}`, unknown.length ? 'Add usage to assess these' : 'All assessed')}
  </div>
  <div class="grid g3 mt">
    <div class="card span2"><div class="card-head"><h2>Record usage</h2><span class="faint small">Changes save when you click Save on a row</span></div>
      <div class="table-wrap"><table><thead><tr><th>Subscription</th><th>Last used</th><th>Uses / month</th><th>Hours / month</th><th>Usefulness</th><th>Importance</th><th></th></tr></thead><tbody>
      ${rep.rows.map((r) => { const u = r.sub.usage || {}; return `<tr data-row="${r.sub.id}">
        <td><span class="row" style="gap:8px;flex-wrap:nowrap">${logo(r.sub, true)}<span>${esc(r.sub.name)}<div class="small faint">${money(r.monthly, r.sub.currency)}/mo</div></span></span></td>
        <td><input class="input" type="date" data-k="lastUsed" value="${esc(u.lastUsed || '')}" max="${c.today}" style="width:140px"/></td>
        <td><input class="input num" type="number" min="0" max="1000" data-k="usesPerMonth" value="${u.usesPerMonth ?? ''}" style="width:80px"/></td>
        <td><input class="input num" type="number" min="0" max="744" step="0.5" data-k="hoursPerMonth" value="${u.hoursPerMonth ?? ''}" style="width:80px"/></td>
        <td><select class="input" data-k="rating" style="width:auto"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option ${String(u.rating) === String(n) ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        <td><select class="input" data-k="importance" style="width:auto"><option value="">—</option>${[1, 2, 3, 4, 5].map((n) => `<option ${String(u.importance) === String(n) ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
        <td class="r" style="white-space:nowrap"><button class="btn sm" data-today>Used today</button> <button class="btn sm primary" data-save>Save</button></td></tr>`; }).join('')}
      </tbody></table></div></div>
    <div class="card"><div class="card-head"><h2>Cost per use</h2><span class="faint small">Monthly cost ÷ uses</span></div>
      ${cpu.length ? hbars('cpu', cpu.map((x) => ({ key: x.r.sub.id, label: x.r.sub.name, value: x.v, right: `${money(x.v)} <span class="faint small">(${x.r.uses}×)</span>` }))) : '<p class="muted">Record “uses per month” to calculate cost per use. Example: a service costing 20 per month used 4 times costs 5 per use.</p>'}</div>
  </div>
  <div class="card mt"><div class="card-head"><h2>Recommendations</h2></div>
    ${review.length ? `<div class="stack">${review.map((r) => `<div class="insight ${r.flags.some((f) => f.severity === 'bad') ? 'bad' : 'warn'}"><span class="dot"></span><div style="flex:1"><b>${esc(r.sub.name)}</b> — ${r.flags.map((f) => esc(f.label)).join(' · ')}.
      <div class="small muted mt-s">${r.days != null && r.days >= 30 ? `You have not recorded using this service in ${r.days} days. Consider reviewing whether you still need it.` : 'Consider whether a cheaper plan or cancelling would suit you better.'}
      ${r.costPerUse != null ? ` Cost per use: ${money(r.costPerUse, r.sub.currency)}.` : ''} Monthly cost: ${money(r.monthly, r.sub.currency)}.</div></div><a class="btn sm" href="#/savings">Simulate saving</a></div>`).join('')}</div>`
      : `<p class="muted">${rep.withData ? 'Nothing stands out from the usage you have recorded.' : 'Record usage above to get recommendations.'}</p>`}
    ${unknown.length ? `<p class="faint small mt">Not assessed (no usage data): ${unknown.map((r) => esc(r.sub.name)).join(', ')}.</p>` : ''}</div>`;

  root.addEventListener('click', (e) => {
    const tr = e.target.closest('[data-row]');
    if (!tr) return;
    if (e.target.closest('[data-today]')) { tr.querySelector('[data-k="lastUsed"]').value = today(); }
    if (e.target.closest('[data-save]') || e.target.closest('[data-today]')) {
      const get = (k) => tr.querySelector(`[data-k="${k}"]`).value.trim();
      const lastUsed = get('lastUsed');
      if (lastUsed && (!isValidISO(lastUsed) || lastUsed > today())) { toast('Last-used date must be a valid date, not in the future.', 'error'); return; }
      const num = (k, max) => { const v = get(k); if (v === '') return null; const n = Number(v); return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN; };
      const uses = num('usesPerMonth', 1000), hours = num('hoursPerMonth', 744);
      if (Number.isNaN(uses) || Number.isNaN(hours)) { toast('Uses must be 0–1000 and hours 0–744.', 'error'); return; }
      updateUsage(tr.dataset.row, { lastUsed: lastUsed || null, usesPerMonth: uses, hoursPerMonth: hours, rating: get('rating') || null, importance: get('importance') || null });
      toast('Usage saved');
    }
  });
  void modal; void pill;
}
