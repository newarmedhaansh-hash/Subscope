import { getState, dismissFinding, addCancellation, removeCancellation, updateSubscription, today } from '../store.js';
import { savingsOpportunities, detectDuplicates, simulate, achievedSavings, goalProgress } from '../core/intelligence.js';
import { addGoal, removeGoal } from '../store.js';
import * as A from '../core/analysis.js';
import { priceAt, describeInterval, monthlyEquivalent, FREQUENCIES, effectivePrice } from '../core/billing.js';
import { toMinor, minorToInput } from '../core/money.js';
import { isValidISO } from '../core/dates.js';
import { esc, ctx, money, total, kpi, empty, logo, pill, toast, modal, confirmDialog, catLabel, date } from '../ui.js';
import { cancelFlow } from './subscriptions.js';

const ui = { actions: {}, showDismissed: false };

const conf = (x) => `<span class="pill ${x >= 0.75 ? 'bad' : x >= 0.55 ? 'warn' : 'info'}" title="Detection confidence">${Math.round(x * 100)}% confidence</span>`;

export function render(root) {
  const s = getState();
  const c = ctx();
  const billable = s.subscriptions.filter((x) => x.status === 'active' || x.status === 'trial');
  const ops = savingsOpportunities(s, c);
  const dups = detectDuplicates(s, c).filter((d) => ui.showDismissed || !d.dismissed);
  const sim = simulate(s, c, ui.actions);
  const ach = achievedSavings(s, c);
  const changed = Object.values(ui.actions).filter((a) => a.type !== 'keep').length;

  root.innerHTML = `
  <div class="page-head"><div><h1>Savings Centre</h1><p>Find, simulate and track reductions in your recurring spending.</p></div></div>
  <div class="grid g4">
    ${kpi('Potential (estimated)', money(ops.totalMonthly) + '<span class="small muted">/mo</span>', `${money(ops.totalMonthly * 12)}/yr if every suggestion is acted on · not guaranteed`)}
    ${kpi('Suggestions', `${ops.ops.length}`, 'Each requires your review')}
    ${kpi('Achieved (recorded)', total(ach.monthly) + '<span class="small muted">/mo</span>', `${ach.rows.length} recorded change${ach.rows.length === 1 ? '' : 's'}`)}
    ${kpi('Saved to date', total(ach.accrued), 'Accrued since each recorded cancellation, net of replacements')}
  </div>

  ${goalsCard(s, c)}

  <div class="card mt"><div class="card-head"><h2>Opportunities</h2><span class="faint small">Hypothetical — nothing is changed until you act</span></div>
    ${ops.ops.length ? `<div class="stack">${ops.ops.map((o) => `<div class="insight ${o.type === 'usage' || o.type === 'trial' ? 'warn' : 'info'}"><span class="dot"></span>
      <div style="flex:1"><div class="spread"><b>${esc(o.title)}</b><span class="num good">${o.monthly != null ? 'up to ' + money(o.monthly) + '/mo' : '<span class="faint">no exchange rate</span>'}</span></div>
      <div class="small muted">${esc(o.reason)}</div><div class="small faint">${esc(o.basis)}</div>
      <div class="row mt-s">${o.subs.map((x) => `<button class="btn sm" data-sim="${x.id}">Simulate cancelling ${esc(x.name)}</button>`).join('')}<button class="btn sm ghost" data-dismiss="${esc(o.id)}">Dismiss</button></div></div></div>`).join('')}</div>`
      : `<p class="muted">${billable.length ? 'No opportunities found from your current data. Recording usage and alternative plan prices helps SUBSCOPE find more.' : 'Add subscriptions to find savings.'}</p>`}
  </div>

  <div class="card mt"><div class="card-head"><h2>Duplicate & overlapping subscriptions</h2><label class="check small"><input type="checkbox" data-showdis ${ui.showDismissed ? 'checked' : ''}/> Show dismissed</label></div>
    ${dups.length ? `<div class="stack">${dups.map((d) => `<div class="card" style="background:var(--bg-2)">
      <div class="spread"><div><b>${esc(d.title)}</b> ${pill(d.type === 'duplicate' ? 'bad' : 'warn', d.type === 'duplicate' ? 'Possible duplicate' : 'Overlapping functionality')} ${conf(d.confidence)}</div>
        <button class="btn sm ghost" data-dismiss="${esc(d.id)}" data-undo="${d.dismissed ? 1 : ''}">${d.dismissed ? 'Restore' : 'Not a duplicate — dismiss'}</button></div>
      <div class="small muted mt-s">${d.reasons.map(esc).join(' · ')}</div>
      <div class="table-wrap mt-s"><table><thead><tr><th>Subscription</th><th>Category</th><th>Price</th><th class="r">Monthly</th><th>Usefulness</th><th>Payment method</th><th></th></tr></thead><tbody>
        ${d.subs.map((x) => `<tr><td><span class="row" style="gap:8px;flex-wrap:nowrap">${logo(x, true)}${esc(x.name)}</span></td><td>${esc(catLabel(x.category))}</td><td>${money(priceAt(x, c.today), x.currency)} ${esc(describeInterval(x).toLowerCase())}</td><td class="r">${money(monthlyEquivalent(x, effectivePrice(x, c.today)), x.currency)}</td><td>${x.usage?.rating ? x.usage.rating + '/5' : '<span class="faint">—</span>'}</td><td>${esc(x.paymentMethod || '—')}</td><td><button class="btn sm" data-sim="${x.id}">Simulate cancel</button></td></tr>`).join('')}
      </tbody></table></div>
      ${d.potentialMonthly != null ? `<p class="small mt-s">Potential saving: <b class="good">${money(d.potentialMonthly)}/mo</b> (${money(d.potentialMonthly * 12)}/yr) ${d.type === 'overlap' ? `if you kept only ${esc(d.keep.name)}` : 'if you kept only one'} — estimate.</p>` : ''}
    </div>`).join('')}</div>` : '<p class="muted">No duplicates or overlapping services detected.</p>'}
    <p class="faint small mt">Detection uses provider matching, subscription names, categories, amounts, billing frequency and payment method. SUBSCOPE never cancels, modifies or deletes subscriptions automatically.</p>
  </div>

  <div class="card mt"><div class="card-head"><h2>Savings simulator</h2>${changed ? '<button class="btn sm ghost" data-reset>Reset</button>' : ''}</div>
    ${billable.length ? `<div class="grid g4 mb">
      ${kpi('Current monthly', money(sim.currentMonthly))}
      ${kpi('Simulated monthly', money(sim.newMonthly))}
      ${kpi('Monthly saving', `<span class="${sim.monthlySaving >= 0 ? 'good' : 'bad'}">${money(sim.monthlySaving, null, { sign: true })}</span>`, `${sim.pct.toFixed(1)}% reduction`)}
      ${kpi('Annual saving', `<span class="${sim.annualSaving >= 0 ? 'good' : 'bad'}">${money(sim.annualSaving, null, { sign: true })}</span>`, `Updated annual spend: ${money(sim.newMonthly * 12)}`)}
    </div>
    <div class="table-wrap"><table><thead><tr><th>Subscription</th><th class="r">Current / mo</th><th>Scenario</th><th>New price</th><th>New frequency</th><th class="r">New / mo</th><th class="r">Saving / mo</th></tr></thead><tbody>
    ${sim.lines.map((l) => { const a = ui.actions[l.sub.id] || { type: 'keep' }; const needsAmt = ['downgrade', 'switch', 'frequency'].includes(a.type); return `<tr data-line="${l.sub.id}">
      <td><span class="row" style="gap:8px;flex-wrap:nowrap">${logo(l.sub, true)}${esc(l.sub.name)}</span></td><td class="r">${l.currentMonthly == null ? '—' : money(l.currentMonthly)}</td>
      <td><select class="input" data-a="type" style="width:auto">${[['keep', 'Keep'], ['cancel', 'Cancel'], ['downgrade', 'Downgrade plan'], ['switch', 'Switch provider'], ['frequency', 'Change billing frequency']].map(([k, lab]) => `<option value="${k}" ${a.type === k ? 'selected' : ''}>${lab}</option>`).join('')}</select></td>
      <td>${needsAmt ? `<input class="input num" data-a="amount" style="width:100px" placeholder="${esc(l.sub.currency)}" value="${Number.isFinite(a.amount) ? minorToInput(a.amount, l.sub.currency) : ''}"/>` : '<span class="faint">—</span>'}</td>
      <td>${a.type === 'switch' || a.type === 'frequency' ? `<select class="input" data-a="frequency" style="width:auto">${['weekly', 'monthly', 'quarterly', 'yearly'].map((f) => `<option value="${f}" ${(a.frequency || l.sub.frequency) === f ? 'selected' : ''}>${FREQUENCIES[f].label}</option>`).join('')}</select>` : '<span class="faint">—</span>'}</td>
      <td class="r">${l.newMonthly == null ? '—' : money(l.newMonthly)}</td><td class="r ${l.saving > 0 ? 'good' : l.saving < 0 ? 'bad' : ''}">${l.saving == null ? '—' : money(l.saving, null, { sign: true })}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="faint small mt">Simulations are hypothetical. Savings only become real if you make the change with the provider and don’t incur replacement costs. Potential savings = current recurring expenditure − simulated recurring expenditure.${sim.excluded ? ` ${sim.excluded} subscription(s) excluded for lack of an exchange rate.` : ''}</p>` : '<p class="muted">Add active subscriptions to run simulations.</p>'}
  </div>

  <div class="card mt"><div class="card-head"><h2>Savings tracker</h2><button class="btn sm" data-addrec ${s.subscriptions.length ? '' : 'disabled'}>Record a downgrade or cancellation</button></div>
    ${ach.rows.length ? `<div class="table-wrap"><table><thead><tr><th>Date</th><th>Subscription</th><th>Change</th><th>Reason</th><th class="r">Saved / mo</th><th class="r">Replacement / mo</th><th class="r">Net / mo</th><th class="r">Accrued</th><th></th></tr></thead><tbody>
      ${ach.rows.map((r) => `<tr><td>${esc(r.date)}</td><td>${esc(r.subName)}</td><td>${r.type === 'downgrade' ? 'Downgraded' : 'Cancelled'}</td><td>${esc(r.reason || '—')}</td><td class="r">${money(r.monthlySavedMinor, r.currency)}</td><td class="r">${money(r.replacementMonthlyMinor || 0, r.currency)}</td><td class="r good">${money(r.monthlyNet, r.currency)}</td><td class="r">${money(r.accrued, r.currency)}</td><td><button class="btn sm ghost" data-rmrec="${r.id}" aria-label="Remove record">✕</button></td></tr>`).join('')}
    </tbody></table></div>` : empty({ icon: '🌱', title: 'No savings recorded yet', text: 'When you cancel or downgrade a subscription, record it here to build your personal savings history.' })}
  </div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n); };
  root.addEventListener('click', async (e) => {
    const t = e.target;
    const dis = t.closest('[data-dismiss]');
    if (dis) { dismissFinding(dis.dataset.dismiss, !!dis.dataset.undo); toast(dis.dataset.undo ? 'Restored' : 'Dismissed — it won’t be suggested again'); return; }
    const sm = t.closest('[data-sim]');
    if (sm) { ui.actions[sm.dataset.sim] = { type: 'cancel' }; fresh(); document.querySelector(`[data-line="${sm.dataset.sim}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (t.closest('[data-reset]')) { ui.actions = {}; fresh(); return; }
    if (t.closest('[data-addrec]')) { recordDialog(s, c); return; }
    if (t.closest('[data-addgoal]')) { goalDialog(c); return; }
    const rg = t.closest('[data-rmgoal]');
    if (rg && await confirmDialog({ title: 'Delete this goal?', text: 'Your subscriptions are not affected.', confirm: 'Delete', danger: true })) { removeGoal(rg.dataset.rmgoal); toast('Goal deleted'); return; }
    const rm = t.closest('[data-rmrec]');
    if (rm && await confirmDialog({ title: 'Remove this savings record?', text: 'The subscription itself is not affected.', confirm: 'Remove', danger: true })) { removeCancellation(rm.dataset.rmrec); toast('Record removed'); }
  });
  root.querySelector('[data-showdis]').onchange = (e) => { ui.showDismissed = e.target.checked; fresh(); };
  root.addEventListener('change', (e) => {
    const tr = e.target.closest('[data-line]');
    if (!tr) return;
    const id = tr.dataset.line;
    const sub = billable.find((x) => x.id === id);
    const a = { ...(ui.actions[id] || { type: 'keep' }) };
    const k = e.target.dataset.a;
    if (k === 'type') { a.type = e.target.value; if (a.type === 'keep' || a.type === 'cancel') { delete a.amount; delete a.frequency; } }
    if (k === 'amount') { const v = toMinor(e.target.value, sub.currency); if (v == null || v < 0) { toast('Enter a valid price.', 'error'); return; } a.amount = v; }
    if (k === 'frequency') a.frequency = e.target.value;
    ui.actions[id] = a;
    fresh();
  });
}

function recordDialog(s, c) {
  const subs = s.subscriptions.filter((x) => x.status !== 'archived');
  modal({
    title: 'Record a saving', size: 'narrow',
    body: `<form class="stack" id="rf">
      <label class="field">Subscription<select class="input" name="sub">${subs.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field">What happened<select class="input" name="type"><option value="downgrade">Downgraded to a cheaper plan</option><option value="cancel">Cancelled</option></select></label>
      <label class="field" data-newprice>New price (same billing frequency)<input class="input num" name="price" inputmode="decimal"/></label>
      <label class="field">Date<input class="input" type="date" name="date" value="${today()}"/></label>
      <label class="field">Reason<input class="input" name="reason" maxlength="120"/></label></form>
      <p class="faint small mt">Downgrades update the subscription’s price (recorded in price history). Cancellations use the guided cancellation flow.</p>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Save</button>',
    onMount: (m, close) => {
      const f = m.querySelector('#rf');
      f.type.onchange = () => { m.querySelector('[data-newprice]').style.display = f.type.value === 'downgrade' ? '' : 'none'; };
      m.querySelector('[data-ok]').onclick = () => {
        const sub = subs.find((x) => x.id === f.sub.value);
        if (f.type.value === 'cancel') { close(); cancelFlow(sub); return; }
        const np = toMinor(f.price.value, sub.currency);
        const cur = priceAt(sub, c.today);
        if (np == null || np < 0 || np >= cur) { toast(`Enter a new price lower than the current ${money(cur, sub.currency)}.`, 'error'); return; }
        if (!isValidISO(f.date.value)) { toast('Enter a valid date.', 'error'); return; }
        const saved = monthlyEquivalent(sub, cur) - monthlyEquivalent(sub, np);
        updateSubscription(sub.id, { amountMinor: np }, { effectiveDate: f.date.value, source: 'user', note: 'Downgrade' });
        addCancellation({ subId: sub.id, subName: sub.name, type: 'downgrade', date: f.date.value, reason: f.reason.value.trim(), monthlySavedMinor: saved, replacementMonthlyMinor: 0, currency: sub.currency });
        close(); toast('Downgrade recorded');
      };
    },
  });
}

export function goalsCard(s, c, { sharedOnly = false } = {}) {
  const rows = goalProgress(s, c).filter((r) => !sharedOnly || r.goal.shared);
  return `<div class="card mt"><div class="card-head"><h2>${sharedOnly ? 'Shared savings goals' : 'Savings goals'}</h2><button class="btn sm" data-addgoal>+ New goal</button></div>
    ${rows.length ? `<div class="grid g2">${rows.map((r) => {
      const g = r.goal;
      if (r.unavailable) return `<div class="card" style="background:var(--bg-2)"><b>${esc(g.name)}</b><p class="small bad mt-s">Can’t compare: no exchange rate for ${esc(g.currency)}.</p></div>`;
      const status = r.met ? pill('good', 'On track ✓') : r.overdue ? pill('bad', 'Past target date') : pill('info', 'In progress');
      const line = g.type === 'reduce'
        ? `Cut ${money(r.target)}/mo from ${money(r.baseline)}/mo · saved ${money(r.achieved)}/mo so far${r.remaining ? ` · ${money(r.remaining)}/mo to go` : ''}`
        : `Keep spending at or under ${money(r.target)}/mo · now ${money(r.current)}/mo${r.remaining ? ` · ${money(r.remaining)}/mo over` : ''}`;
      return `<div class="card" style="background:var(--bg-2)"><div class="spread"><b>${esc(g.name)}</b><span class="row">${g.shared ? pill('info', 'Shared') : ''}${status}</span></div>
        <div class="progress mt-s" role="progressbar" aria-valuenow="${Math.round(r.pct)}" aria-valuemin="0" aria-valuemax="100"><div style="width:${r.pct.toFixed(1)}%"></div></div>
        <p class="small muted mt-s">${line}</p>
        <div class="spread small faint mt-s"><span>${g.deadline ? `Target date ${date(g.deadline)}` : 'No target date'}${r.estimate ? ' · includes converted amounts' : ''}</span><button class="btn sm ghost" data-rmgoal="${g.id}">Delete</button></div></div>`;
    }).join('')}</div>` : `<p class="muted">Set a goal like “cut $20 a month” or “keep subscriptions under $100 a month” and track progress from your real records.</p>`}</div>`;
}

export function goalDialog(c, { shared = false } = {}) {
  const s = getState();
  const now = A.monthlyRecurring(s, c);
  modal({
    title: 'New savings goal', size: 'narrow',
    body: `<form class="stack" id="gf">
      <label class="field">Goal name<input class="input" name="gname" maxlength="60" placeholder="e.g. Trim streaming"/></label>
      <label class="field">Type<select class="input" name="type"><option value="reduce">Reduce monthly spending by…</option><option value="cap">Keep monthly spending under…</option></select></label>
      <label class="field">Amount per month (${esc(c.currency)})<input class="input num" name="amount" inputmode="decimal" placeholder="0.00"/></label>
      <label class="field">Target date (optional)<input class="input" type="date" name="deadline" min="${c.today}"/></label>
      <label class="check"><input type="checkbox" name="shared" ${shared ? 'checked' : ''}/> Shared household goal</label>
      <p class="small faint">Your current monthly recurring spend is ${money(now.minor)}. “Reduce” goals measure progress from this starting point.</p></form>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Create goal</button>',
    onMount: (m, close) => m.querySelector('[data-ok]').addEventListener('click', () => {
      const f = m.querySelector('#gf');
      const amt = toMinor(f.amount.value, c.currency);
      try {
        addGoal({ name: f.gname.value, type: f.type.value, targetMinor: amt ?? NaN, currency: c.currency, deadline: f.deadline.value || null, shared: f.shared.checked, baselineMinor: now.minor });
        close(); toast('Goal created');
      } catch (e) { toast(e.message, 'error'); }
    }),
  });
}
