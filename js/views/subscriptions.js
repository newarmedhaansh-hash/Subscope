import { getState, setStatus, deleteSubscription, UNDO_MS, addCancellation, today, addReceipt, loadReceipt, removeReceipt } from '../store.js';
import { ACCEPT, formatSize } from '../core/receipts.js';
import * as A from '../core/analysis.js';
import { nextPaymentDate, priceAt, describeInterval, monthlyEquivalent, annualEquivalent, effectivePrice, hasAdjustments } from '../core/billing.js';
import { allCategories, findProvider } from '../core/catalog.js';
import { formatPct } from '../core/money.js';
import { addMonths, diffDays } from '../core/dates.js';
import { esc, ctx, money, date, logo, pill, empty, catLabel, modal, confirmDialog, toast, $, adjustmentLabel } from '../ui.js';
import { subCard } from './overview.js';

const ui = { q: '', status: 'current', category: '', sort: 'next', mode: 'cards', page: 1, selected: new Set() };
const PER_PAGE = 24;

function filtered(s, c) {
  const q = ui.q.toLowerCase();
  let list = s.subscriptions.filter((x) => {
    if (ui.status === 'current' && !['active', 'trial'].includes(x.status)) return false;
    if (ui.status !== 'current' && ui.status !== 'all' && x.status !== ui.status) return false;
    if (ui.status === 'all' && x.status === 'archived') return false;
    if (ui.category && x.category !== ui.category) return false;
    if (q && ![x.name, x.description, x.notes, catLabel(x.category), x.paymentMethod].join(' ').toLowerCase().includes(q)) return false;
    return true;
  });
  const monthly = (x) => A.monthlyRecurring(s, c, [x]).minor;
  const next = (x) => nextPaymentDate(x, c.today) || '9999';
  const sorters = {
    next: (a, b) => (next(a) < next(b) ? -1 : next(a) > next(b) ? 1 : 0),
    'cost-desc': (a, b) => monthly(b) - monthly(a),
    'cost-asc': (a, b) => monthly(a) - monthly(b),
    name: (a, b) => a.name.localeCompare(b.name),
    added: (a, b) => (a.createdAt < b.createdAt ? 1 : -1),
  };
  return list.sort(sorters[ui.sort]);
}

export function render(root, { openSubscriptionForm, navigate }) {
  const s = getState();
  const c = ctx();
  const counts = { current: 0, paused: 0, cancelled: 0, archived: 0, all: 0 };
  s.subscriptions.forEach((x) => { if (['active', 'trial'].includes(x.status)) counts.current++; if (counts[x.status] !== undefined) counts[x.status]++; if (x.status !== 'archived') counts.all++; });
  // Drop selections that no longer exist (deleted elsewhere).
  for (const id of ui.selected) if (!s.subscriptions.some((x) => x.id === id)) ui.selected.delete(id);
  const list = filtered(s, c);
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  ui.page = Math.min(ui.page, pages);
  const pageItems = list.slice((ui.page - 1) * PER_PAGE, ui.page * PER_PAGE);
  const cats = allCategories(s.customCategories).filter((k) => s.subscriptions.some((x) => x.category === k.id));

  root.innerHTML = `
  <div class="page-head"><div><h1>My Subscriptions</h1><p>Your complete record of recurring commitments. Cancelled and archived subscriptions keep their history.</p></div>
    <div class="row"><a class="btn" href="#/providers">Provider directory</a><a class="btn" href="#/import">Import CSV</a><button class="btn primary" data-add>+ Add subscription</button></div></div>
  <div class="card mb"><div class="row" style="justify-content:space-between">
    <div class="seg" role="tablist">${[['current', 'Active & trial'], ['paused', 'Paused'], ['cancelled', 'Cancelled'], ['archived', 'Archived'], ['all', 'All']].map(([k, l]) => `<button class="${ui.status === k ? 'on' : ''}" data-status="${k}">${l} <span class="faint">${counts[k]}</span></button>`).join('')}</div>
    <div class="row">
      <input class="input" style="width:220px" type="search" placeholder="Search…" value="${esc(ui.q)}" data-q aria-label="Search subscriptions" />
      <select class="input" style="width:auto" data-cat aria-label="Filter by category"><option value="">All categories</option>${cats.map((k) => `<option value="${k.id}" ${ui.category === k.id ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select>
      <select class="input" style="width:auto" data-sort aria-label="Sort">${[['next', 'Next payment'], ['cost-desc', 'Cost: high → low'], ['cost-asc', 'Cost: low → high'], ['name', 'Name'], ['added', 'Recently added']].map(([k, l]) => `<option value="${k}" ${ui.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <div class="seg"><button class="${ui.mode === 'cards' ? 'on' : ''}" data-mode="cards">Cards</button><button class="${ui.mode === 'table' ? 'on' : ''}" data-mode="table">Table</button></div>
    </div></div></div>
  ${!s.subscriptions.length ? `<div class="card">${empty({ title: 'No subscriptions yet', text: 'Add subscriptions manually, pick from the provider directory, or import a bank statement.', actions: '<button class="btn primary" data-add>Add subscription</button><a class="btn" href="#/import">Import CSV</a>' })}</div>`
    : !list.length ? `<div class="card">${empty({ icon: '🔍', title: 'No matches', text: 'Try a different search, status or category.' })}</div>`
    : ui.mode === 'cards' ? `<div class="sub-grid">${pageItems.map((x) => subCard(x, c)).join('')}</div>`
    : `${bulkBar(s)}<div class="card table-wrap"><table><thead><tr><th class="sel-col"><input type="checkbox" data-selall aria-label="Select all on this page" ${pageItems.length && pageItems.every((x) => ui.selected.has(x.id)) ? 'checked' : ''}/></th><th>Subscription</th><th>Category</th><th class="r">Price</th><th>Billing</th><th class="r">Monthly equiv.</th><th>Next payment</th><th>Payment method</th><th>Status</th></tr></thead><tbody>
      ${pageItems.map((x) => { const n = nextPaymentDate(x, c.today); return `<tr class="clickable ${ui.selected.has(x.id) ? 'selected' : ''}" data-open="${x.id}"><td class="sel-col"><input type="checkbox" data-sel="${x.id}" aria-label="Select ${esc(x.name)}" ${ui.selected.has(x.id) ? 'checked' : ''}/></td><td><span class="row" style="gap:10px;flex-wrap:nowrap">${logo(x, true)}${esc(x.name)}</span></td><td>${esc(catLabel(x.category))}</td><td class="r">${money(priceAt(x, c.today), x.currency)}</td><td>${esc(describeInterval(x))}</td><td class="r">${money(monthlyEquivalent(x, effectivePrice(x, c.today)), x.currency)}</td><td>${n ? date(n) : '—'}</td><td>${esc(x.paymentMethod || '—')}</td><td>${pill(x.status)}</td></tr>`; }).join('')}
      </tbody></table></div>`}
  ${pages > 1 ? `<div class="row mt" style="justify-content:center"><button class="btn sm" data-page="${ui.page - 1}" ${ui.page === 1 ? 'disabled' : ''}>← Prev</button><span class="muted">Page ${ui.page} of ${pages}</span><button class="btn sm" data-page="${ui.page + 1}" ${ui.page === pages ? 'disabled' : ''}>Next →</button></div>` : ''}`;

  root.querySelectorAll('[data-add]').forEach((b) => (b.onclick = () => openSubscriptionForm()));
  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n, { openSubscriptionForm, navigate }); };
  root.querySelectorAll('[data-status]').forEach((b) => (b.onclick = () => { ui.status = b.dataset.status; ui.page = 1; fresh(); }));
  root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { ui.mode = b.dataset.mode; fresh(); }));
  root.querySelectorAll('[data-page]').forEach((b) => (b.onclick = () => { ui.page = +b.dataset.page; fresh(); }));
  $('[data-cat]', root).onchange = (e) => { ui.category = e.target.value; ui.page = 1; fresh(); };
  $('[data-sort]', root).onchange = (e) => { ui.sort = e.target.value; fresh(); };
  let t;
  $('[data-q]', root).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { ui.q = e.target.value; ui.page = 1; fresh(); const i = $('[data-q]'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 200); };
  root.querySelector('[data-selall]')?.addEventListener('change', (e) => { pageItems.forEach((x) => (e.target.checked ? ui.selected.add(x.id) : ui.selected.delete(x.id))); fresh(); });
  root.querySelector('[data-bulk]')?.addEventListener('click', (e) => { const act = e.target.closest('[data-bulkact]')?.dataset.bulkact; if (act) bulkAction(act, fresh); });
  root.addEventListener('click', (e) => {
    const sel = e.target.closest('[data-sel]');
    if (sel) { sel.checked ? ui.selected.add(sel.dataset.sel) : ui.selected.delete(sel.dataset.sel); fresh(); return; }
    if (e.target.closest('.sel-col, [data-bulk]')) return;
    const ed = e.target.closest('[data-edit]');
    if (ed) { openSubscriptionForm(s.subscriptions.find((x) => x.id === ed.dataset.edit)); return; }
    const op = e.target.closest('[data-open]');
    if (op) openDetail(op.dataset.open, openSubscriptionForm);
    const a = e.target.closest('a[href^="#/subscriptions?id="]');
    if (a) { e.preventDefault(); openDetail(a.getAttribute('href').split('id=')[1], openSubscriptionForm); }
  });

  const id = new URLSearchParams(location.hash.split('?')[1] || '').get('id');
  if (id && !document.querySelector('.modal')) { history.replaceState(null, '', '#/subscriptions'); openDetail(id, openSubscriptionForm); }
}

/* ---------------- Bulk actions (table view) ---------------- */
const BULK = {
  paused: { label: 'Pause', ok: (x) => ['active', 'trial'].includes(x.status) },
  active: { label: 'Reactivate', ok: (x) => ['paused', 'cancelled', 'archived'].includes(x.status) },
  archived: { label: 'Archive', ok: (x) => x.status !== 'archived' },
};

function bulkBar(s) {
  const n = ui.selected.size;
  if (!n) return '<p class="faint small mb">Tick the boxes to pause, archive, reactivate or delete several subscriptions at once.</p>';
  const picked = s.subscriptions.filter((x) => ui.selected.has(x.id));
  return `<div class="card mb bulk-bar" data-bulk><b>${n} selected</b>
    ${Object.entries(BULK).map(([k, b]) => { const c = picked.filter(b.ok).length; return `<button class="btn sm" data-bulkact="${k}" ${c ? '' : 'disabled'}>${b.label}${c && c < n ? ` (${c})` : ''}</button>`; }).join('')}
    <button class="btn sm danger" data-bulkact="delete">Delete</button>
    <button class="btn sm ghost" data-bulkact="clear" style="margin-left:auto">Clear selection</button></div>`;
}

async function bulkAction(act, refresh) {  // the app re-renders on every change
  const s = getState();
  if (act === 'clear') { ui.selected.clear(); refresh(); return; }
  const picked = s.subscriptions.filter((x) => ui.selected.has(x.id));
  if (act === 'delete') {
    if (!(await confirmDialog({ title: `Delete ${picked.length} subscription${picked.length === 1 ? '' : 's'}?`, text: `${picked.map((x) => `<b>${esc(x.name)}</b>`).join(', ')} will be removed with their payment records and receipts. You can undo for a few seconds afterwards. (This does not cancel anything with the providers.)`, confirm: 'Delete', danger: true }))) return;
    ui.selected.clear();
    const undos = picked.map((x) => deleteSubscription(x.id));
    toast(`${picked.length} deleted`, 'ok', { label: 'Undo', ms: UNDO_MS, onClick: () => { const n = undos.map((u) => u()).filter(Boolean).length; toast(n ? `${n} restored` : 'Too late to undo.', n ? 'ok' : 'error'); } });
    return;
  }
  const b = BULK[act];
  const todo = picked.filter(b.ok);
  if (!todo.length) return;
  const note = act === 'paused' ? 'No payments are scheduled while paused.' : act === 'archived' ? 'History is kept for reports.' : 'Billing resumes from today on each original schedule.';
  if (!(await confirmDialog({ title: `${b.label} ${todo.length} subscription${todo.length === 1 ? '' : 's'}?`, text: `${note} This only updates SUBSCOPE — nothing is changed with the providers.${todo.length < picked.length ? ` ${picked.length - todo.length} selected item${picked.length - todo.length === 1 ? ' is' : 's are'} already in that state and will be skipped.` : ''}`, confirm: b.label }))) return;
  ui.selected.clear();
  todo.forEach((x) => setStatus(x.id, act));
  toast(`${todo.length} updated`);
}

export function openDetail(id, openSubscriptionForm) {
  const s = getState();
  const sub = s.subscriptions.find((x) => x.id === id);
  if (!sub) { toast('That subscription no longer exists.', 'error'); return; }
  const c = ctx();
  const prov = sub.providerId ? findProvider(sub.providerId) : null;
  const next = nextPaymentDate(sub, c.today);
  const past = A.chargesInRange(s, addMonths(c.today, -12), c.today, [sub]).reverse();
  const history = s.audit.filter((a) => a.detail === sub.name && a.action.startsWith('subscription.')).slice(0, 12);
  const price = priceAt(sub, c.today);
  const row = (k, v) => `<div><div class="faint small">${k}</div><div>${v}</div></div>`;

  const { close } = modal({
    title: sub.name, size: 'wide',
    body: `<div class="row" style="gap:14px;margin-bottom:16px">${logo(sub)}<div><div class="row">${pill(sub.status)}<span class="muted">${esc(catLabel(sub.category))}</span>${sub.shared ? pill('info', 'Shared') : ''}${sub.private ? pill('archived', 'Private') : ''}${sub.sample ? pill('warn', 'Sample data') : ''}</div>
        ${prov ? `<div class="small mt-s"><a href="${esc(prov.website)}" target="_blank" rel="noopener noreferrer">${esc(prov.website.replace(/^https?:\/\//, ''))} ↗</a> <span class="faint">· provider directory entry (name & website only)</span></div>` : ''}</div></div>
      <div class="grid g4">
        ${row('Current price', `<b class="num">${money(price, sub.currency)}</b> ${esc(describeInterval(sub).toLowerCase())}`)}
        ${hasAdjustments(sub) ? row('You pay per charge', `<b class="num">${money(effectivePrice(sub, c.today), sub.currency)}</b><div class="faint small">${esc(adjustmentLabel(sub))}</div>`) : ''}
        ${row('Monthly equivalent', money(monthlyEquivalent(sub, effectivePrice(sub, c.today)), sub.currency))}
        ${row('Annual equivalent', money(annualEquivalent(sub, effectivePrice(sub, c.today)), sub.currency))}
        ${row('Next payment', next ? `${date(next)} <span class="faint small">(${diffDays(c.today, next)}d)</span>` : '—')}
        ${row('First billed', date(sub.startDate))}
        ${row('Payment method', esc(sub.paymentMethod || '—'))}
        ${row('Trial ends', sub.trialEndDate ? date(sub.trialEndDate) : '—')}
        ${row('Cancellation deadline', sub.cancelDeadline ? date(sub.cancelDeadline) : '—')}
        ${sub.endDate ? row('Billing ended', date(sub.endDate)) : ''}
        ${row('Owner', esc(s.household.members.find((m) => m.id === (sub.ownerId || 'me'))?.name || 'You'))}
      </div>
      ${sub.description ? `<p class="mt">${esc(sub.description)}</p>` : ''}
      ${sub.cancellationNotes ? `<div class="note mt"><b>Cancellation instructions:</b> ${esc(sub.cancellationNotes)}</div>` : prov ? `<div class="note mt">No cancellation instructions saved. Check the provider’s official site: <a href="${esc(prov.website)}" target="_blank" rel="noopener noreferrer">${esc(prov.name)}</a>.</div>` : ''}
      ${sub.notes ? `<div class="note mt"><b>Notes:</b> ${esc(sub.notes)}</div>` : ''}
      <div class="grid g2 mt">
        <div><h3 class="mb">Price history</h3>${(sub.priceHistory || []).length ? `<table><tbody>${[...sub.priceHistory].reverse().map((h) => `<tr><td>${date(h.effectiveDate)}</td><td class="r">${money(h.oldMinor, sub.currency)} → ${money(h.newMinor, sub.currency)}</td><td class="r ${h.newMinor > h.oldMinor ? 'bad' : 'good'}">${formatPct(((h.newMinor - h.oldMinor) / h.oldMinor) * 100)}</td><td>${pill('archived', h.source === 'announced' ? 'Announced' : h.source === 'public' ? 'Public pricing' : 'User-reported')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">No price changes recorded.</p>'}
          <h3 class="mb mt">Activity</h3>${history.length ? `<div class="stack small">${history.map((h) => `<div class="spread"><span>${esc(h.action.replace('subscription.', ''))}</span><span class="faint">${new Date(h.at).toLocaleString(c.locale)}</span></div>`).join('')}</div>` : '<p class="muted small">No activity yet.</p>'}</div>
        <div><h3 class="mb">Payments (last 12 months)</h3>${past.length ? `<div class="table-wrap" style="max-height:260px;overflow:auto"><table><tbody>${past.map((p) => `<tr><td>${date(p.date)}</td><td class="r">${money(p.amountMinor, p.currency)}</td><td>${pill(A.paymentStatus(p, c.today))}</td></tr>`).join('')}</tbody></table></div><p class="faint small mt-s">Mark payments as paid/failed from the Calendar.</p>` : '<p class="muted small">No charges in the last 12 months.</p>'}</div>
      </div>
      ${receiptsSection(s, sub, c)}`,
    foot: `<button class="btn danger" data-act="delete" style="margin-right:auto">Delete</button>
      ${sub.status === 'active' || sub.status === 'trial' ? '<button class="btn" data-act="paused">Pause</button><button class="btn" data-act="cancelled">Mark cancelled</button>' : ''}
      ${sub.status === 'paused' || sub.status === 'cancelled' || sub.status === 'archived' ? '<button class="btn" data-act="active">Reactivate</button>' : ''}
      ${sub.status !== 'archived' ? '<button class="btn" data-act="archived">Archive</button>' : ''}
      <button class="btn primary" data-act="edit">Edit</button>`,
    onMount: (m, close) => {
      wireReceipts(m, sub, () => { close(); openDetail(id, openSubscriptionForm); });
      m.querySelector('.modal-foot').addEventListener('click', async (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act) return;
        if (act === 'edit') { close(); openSubscriptionForm(sub); return; }
        if (act === 'delete') {
          if (await confirmDialog({ title: `Permanently delete ${sub.name}?`, text: 'This removes the subscription, its price history, payment records and receipts from SUBSCOPE. You can undo for a few seconds afterwards. To keep history, use Archive or Mark cancelled instead. (This does not cancel anything with the provider.)', confirm: 'Delete permanently', danger: true })) {
            const undo = deleteSubscription(sub.id); close();
            toast(`${sub.name} deleted`, 'ok', { label: 'Undo', ms: UNDO_MS, onClick: () => { const ok = undo(); toast(ok ? `${sub.name} restored` : 'Too late to undo.', ok ? 'ok' : 'error'); } });
          }
          return;
        }
        if (act === 'cancelled') { close(); cancelFlow(sub); return; }
        const verbs = { paused: 'Pause', active: 'Reactivate', archived: 'Archive' };
        if (await confirmDialog({ title: `${verbs[act]} ${sub.name}?`, text: act === 'paused' ? 'No payments will be scheduled while paused. This only updates SUBSCOPE — pause the service with the provider yourself.' : act === 'archived' ? 'Archived subscriptions are hidden from lists and stop billing in forecasts, but their history is kept for reports.' : 'Billing resumes from today on its original schedule.', confirm: verbs[act] })) {
          setStatus(sub.id, act); close(); toast(`${sub.name}: ${act}`);
        }
      });
    },
  });
  void close;
}

/** Record a cancellation, optionally logging the saving. Never contacts the provider. */
function receiptsSection(s, sub, c) {
  const list = (s.receipts || []).filter((x) => x.subId === sub.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  return `<div class="mt" data-receipts>
    <div class="spread mb"><h3>Receipts</h3>
      <label class="btn sm">📎 Add receipt photo or PDF<input type="file" accept="${ACCEPT}" data-receipt-file hidden /></label></div>
    <div class="row small mb" data-receipt-opts><label class="row muted">Receipt date <input class="input" style="width:auto" type="date" name="rdate" value="${c.today}" max="${c.today}"/></label>
      <input class="input" style="width:auto;flex:1;min-width:160px" name="rnote" maxlength="200" placeholder="Note (optional), e.g. invoice number"/></div>
    ${list.length ? `<div class="table-wrap"><table><tbody>${list.map((r) => `<tr><td>${date(r.date)}</td><td>${r.type === 'application/pdf' ? '📄' : '🖼️'} ${esc(r.name)}${r.note ? `<div class="faint small">${esc(r.note)}</div>` : ''}</td><td class="r faint small">${formatSize(r.size)}</td>
      <td class="r"><button class="btn sm" data-rview="${r.id}">View</button> <button class="btn sm ghost" data-rdel="${r.id}" aria-label="Delete receipt ${esc(r.name)}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">No receipts saved for this subscription.</p>'}
    <p class="faint small mt-s">Receipts are stored only on this device and are encrypted when the passcode lock is on. Backup files don't include receipt files, so keep the originals if you move devices.</p>
  </div>`;
}

function wireReceipts(m, sub, reopen) {
  const box = m.querySelector('[data-receipts]');
  if (!box) return;
  box.querySelector('[data-receipt-file]').onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dateVal = box.querySelector('[name=rdate]').value;
    const note = box.querySelector('[name=rnote]').value.trim();
    try { await addReceipt(sub.id, file, dateVal, note); toast('Receipt saved'); reopen(); }
    catch (err) { toast(err.message || 'Could not save the receipt.', 'error'); }
    e.target.value = '';
  };
  box.addEventListener('click', async (e) => {
    const v = e.target.closest('[data-rview]')?.dataset.rview;
    const d = e.target.closest('[data-rdel]')?.dataset.rdel;
    if (v) {
      const meta = (getState().receipts || []).find((x) => x.id === v);
      try {
        const blob = await loadReceipt(v);
        if (!blob) { toast('This receipt file is not on this device (it may have come from a backup).', 'error'); return; }
        const url = URL.createObjectURL(blob);
        if (blob.type === 'application/pdf') { window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); return; }
        const { el } = modal({ title: meta?.name || 'Receipt', size: 'wide', body: `<img src="${url}" alt="Receipt for ${esc(sub.name)}" style="max-width:100%;border-radius:8px;display:block;margin:0 auto"/>`,
          foot: `<a class="btn" href="${url}" download="${esc(meta?.name || 'receipt.jpg')}">Download</a><button class="btn primary" data-close>Close</button>` });
        new MutationObserver((_, obs) => { if (!el.isConnected) { URL.revokeObjectURL(url); obs.disconnect(); } }).observe(document.getElementById('modal-root'), { childList: true });
      } catch (err) { toast(err.message || 'Could not open the receipt.', 'error'); }
    }
    if (d) {
      if (!(await confirmDialog({ title: 'Delete this receipt?', text: 'The file is removed from this device. This cannot be undone.', confirm: 'Delete', danger: true }))) return;
      try { await removeReceipt(d); toast('Receipt deleted'); reopen(); } catch (err) { toast(err.message, 'error'); }
    }
  });
}

export function cancelFlow(sub) {
  const c = ctx();
  const monthly = monthlyEquivalent(sub, effectivePrice(sub, c.today));
  modal({
    title: `Mark ${sub.name} as cancelled`, size: 'narrow',
    body: `<p class="muted mb">This records the cancellation in SUBSCOPE only. You must cancel with the provider yourself — SUBSCOPE never cancels services for you.</p>
      <form class="stack" id="cf">
        <label class="field">Cancellation effective date<input class="input" type="date" name="date" value="${today()}" /></label>
        <label class="field">Reason<select class="input" name="reason"><option>Not using it enough</option><option>Too expensive</option><option>Price increase</option><option>Duplicate / overlapping service</option><option>Switched provider</option><option>Trial ended</option><option>Other</option></select></label>
        <label class="field">Replacement cost per month (${esc(sub.currency)}, if you switched)<input class="input num" name="replacement" inputmode="decimal" placeholder="0.00" /></label>
        <label class="check"><input type="checkbox" name="track" checked /> Add to my savings tracker (${money(monthly, sub.currency)}/month)</label>
      </form>`,
    foot: '<button class="btn ghost" data-close>Back</button><button class="btn primary" data-ok>Record cancellation</button>',
    onMount: (m, close) => {
      m.querySelector('[data-ok]').onclick = async () => {
        const f = m.querySelector('#cf');
        const { toMinor } = await import('../core/money.js');
        const rep = f.replacement.value.trim() ? toMinor(f.replacement.value, sub.currency) : 0;
        if (rep === null || rep < 0) { toast('Enter a valid replacement cost or leave it blank.', 'error'); return; }
        if (!f.date.value) { toast('Choose a date.', 'error'); return; }
        setStatus(sub.id, 'cancelled', f.date.value);
        if (f.track.checked) addCancellation({ subId: sub.id, subName: sub.name, type: 'cancel', date: f.date.value, reason: f.reason.value, monthlySavedMinor: monthly, replacementMonthlyMinor: rep, currency: sub.currency });
        close(); toast(`${sub.name} marked as cancelled`);
      };
    },
  });
}
