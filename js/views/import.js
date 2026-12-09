import { getState, saveImport, updateImport, removeImport, updateSubscription } from '../store.js';
import { parseCSV, guessMapping, validateRows, detectRecurring, matchDetections, unexpectedCharges, MAX_CSV_BYTES } from '../core/imports.js';
import { can } from '../core/entitlements.js';
import { COMMON_CURRENCIES } from '../core/money.js';
import { PROVIDERS } from '../core/catalog.js';
import { esc, ctx, money, toast, pill, confirmDialog, date } from '../ui.js';
import { normalizeName } from '../core/intelligence.js';

export const autoRefresh = false;
let pending = null; // { fileName, rows, mapping, header }

export function render(root, { openSubscriptionForm }) {
  const s = getState();
  const c = ctx();
  const detect = can(s.plan, 'recurringDetection');
  const latest = s.imports[0];

  root.innerHTML = `
  <div class="page-head"><div><h1>Import transactions</h1><p>Upload a CSV statement from your bank or card. SUBSCOPE finds repeating charges and suggests subscriptions for you to confirm.</p></div><a class="btn" href="#/subscriptions">← Subscriptions</a></div>
  <div class="note mb">Files are read <b>only in your browser</b> and never uploaded. Only the parsed transactions needed for detection are kept on this device. Never upload files containing full card numbers or passwords. Bank connections are not available — see Settings → Integrations.</div>
  <div class="grid g3">
    <div class="card span2">
      <div class="card-head"><h2>1. Choose a CSV file</h2></div>
      <input type="file" accept=".csv,text/csv" class="input" data-file aria-label="CSV file"/>
      <p class="faint small mt-s">Max ${MAX_CSV_BYTES / 1024 / 1024} MB. Needs a date, description and amount (or debit/credit) column.</p>
      <div data-mapping class="mt"></div>
    </div>
    <div class="card"><div class="card-head"><h2>Recent imports</h2></div>
      ${s.imports.length ? `<div class="stack">${s.imports.map((i) => `<div class="spread"><span>${esc(i.fileName)}<div class="small faint">${new Date(i.at).toLocaleString(c.locale)} · ${i.count} rows · ${i.errors?.length || 0} rejected</div></span><button class="btn sm ghost" data-rmimp="${i.id}">Remove</button></div>`).join('')}</div>` : '<p class="muted">No imports yet.</p>'}</div>
  </div>
  <div data-results class="mt">${latest ? results(latest, s, c, detect) : ''}</div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n, { openSubscriptionForm }); };
  root.querySelector('[data-file]').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== 'text/csv') { toast('Please choose a .csv file.', 'error'); return; }
    if (file.size > MAX_CSV_BYTES) { toast('File is larger than 5 MB.', 'error'); return; }
    const text = await file.text();
    if (/\u0000/.test(text.slice(0, 1000))) { toast('That file does not look like a text CSV.', 'error'); return; }
    const { rows } = parseCSV(text);
    if (rows.length < 2) { toast('The file has no data rows.', 'error'); return; }
    pending = { fileName: file.name.slice(0, 120), rows, header: rows[0], mapping: guessMapping(rows[0]) };
    showMapping(root, s, c, detect, fresh);
  };
  root.querySelectorAll('[data-rmimp]').forEach((b) => (b.onclick = async () => { if (await confirmDialog({ title: 'Remove this import?', text: 'Removes the imported transactions and detections. Subscriptions you created are kept.', confirm: 'Remove' })) { removeImport(b.dataset.rmimp); fresh(); } }));
  bindResults(root, openSubscriptionForm, fresh);
  if (pending) showMapping(root, s, c, detect, fresh);
}

function showMapping(root, s, c, detect, fresh) {
  const box = root.querySelector('[data-mapping]');
  const h = pending.header;
  const sel = (key, label, optional) => `<label class="field">${label}<select class="input" data-map="${key}"><option value="">${optional ? '— none —' : 'Choose column…'}</option>${h.map((col, i) => `<option value="${i}" ${pending.mapping[key] === i ? 'selected' : ''}>${esc(col || `Column ${i + 1}`)}</option>`).join('')}</select></label>`;
  box.innerHTML = `<h2 class="mb">2. Match columns — ${esc(pending.fileName)}</h2>
    <div class="form-grid">${sel('date', 'Date *')}${sel('description', 'Description *')}${sel('amount', 'Amount (signed)', true)}${sel('debit', 'Debit / money out', true)}${sel('credit', 'Credit / money in', true)}${sel('currency', 'Currency column', true)}
      <label class="field">Default currency<select class="input" data-opt="currency">${[...new Set([c.currency, ...COMMON_CURRENCIES])].map((x) => `<option>${x}</option>`).join('')}</select></label>
      <label class="field">Date format<select class="input" data-opt="dayFirst"><option value="1">Day first (31/01/2025)</option><option value="0">Month first (01/31/2025)</option></select></label>
      <label class="check full"><input type="checkbox" data-opt="neg" checked/> In the Amount column, payments out are negative numbers</label></div>
    <div class="table-wrap mt"><table><thead><tr>${h.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${pending.rows.slice(1, 6).map((r) => `<tr>${r.map((v) => `<td class="small">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="row mt"><button class="btn primary" data-run>Validate & ${detect ? 'detect recurring payments' : 'import'}</button><button class="btn ghost" data-cancel>Cancel</button></div>
    ${!detect ? '<p class="small faint mt-s">Recurring-payment detection is part of Premium (free to switch in Settings). On your plan, transactions are validated and stored only.</p>' : ''}`;
  box.querySelectorAll('[data-map]').forEach((x) => (x.onchange = () => { pending.mapping[x.dataset.map] = x.value === '' ? undefined : Number(x.value); }));
  box.querySelector('[data-cancel]').onclick = () => { pending = null; fresh(); };
  box.querySelector('[data-run]').onclick = () => {
    const opt = (k) => box.querySelector(`[data-opt="${k}"]`);
    const { transactions, errors } = validateRows(pending.rows, pending.mapping, { defaultCurrency: opt('currency').value, dayFirst: opt('dayFirst').value === '1', negativeIsDebit: opt('neg').checked });
    if (!transactions.length) { toast(errors[0]?.reason || 'No valid rows found.', 'error'); return; }
    const detections = detect ? matchDetections(detectRecurring(transactions), s.subscriptions) : [];
    const unusual = detect ? unexpectedCharges(detections).map((u) => ({ date: u.tx.date, description: u.tx.description, reason: u.reason })) : [];
    // Keep only transactions that belong to a detection (minimise stored financial data).
    const slim = detections.map((d) => ({ ...d, match: d.match ? { id: d.match.id, name: d.match.name } : null, transactions: d.transactions.map((t) => ({ date: t.date, amountMinor: t.amountMinor, currency: t.currency, description: t.description })) }));
    saveImport({ fileName: pending.fileName, count: pending.rows.length - 1, valid: transactions.length, errors: errors.slice(0, 200), detections: slim, unusual, resolved: {} });
    pending = null;
    toast(`${transactions.length} transactions validated${errors.length ? `, ${errors.length} rejected` : ''}`);
    fresh();
  };
}

function results(imp, s, c, detect) {
  const det = imp.detections || [];
  const kindPill = { new: pill('info', 'New recurring payment'), existing: pill('good', 'Matches existing'), 'amount-changed': pill('warn', 'Amount changed') };
  return `<div class="card"><div class="card-head"><h2>3. Review — ${esc(imp.fileName)}</h2><span class="muted small">${imp.valid} valid · ${imp.errors.length} rejected</span></div>
    ${imp.errors.length ? `<details class="mb"><summary class="small bad" style="cursor:pointer">${imp.errors.length} row${imp.errors.length === 1 ? '' : 's'} rejected — view reasons</summary><div class="table-wrap mt-s" style="max-height:200px;overflow:auto"><table><tbody>${imp.errors.map((e) => `<tr><td class="small">Row ${e.row}</td><td class="small muted">${esc(e.reason)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    ${!detect ? '<p class="muted">Transactions validated. Switch to Premium to detect recurring payments.</p>' : det.length ? `<p class="muted small mb">These charges repeat at regular intervals. A repeated charge isn’t necessarily a subscription — confirm each one.</p>
    <div class="stack">${det.map((d, i) => { const st = imp.resolved?.[d.key]; return `<div class="card" style="background:var(--bg-2);${st ? 'opacity:.6' : ''}">
      <div class="spread"><div><b>${esc(d.label)}</b> ${kindPill[d.kind]} <span class="pill">${Math.round(d.confidence * 100)}% confidence</span>${d.variable ? ' ' + pill('warn', 'Variable amount') : ''}</div>${st ? pill('archived', st) : ''}</div>
      <div class="small muted mt-s">${esc(d.frequency)} · ${d.count} charges from ${date(d.firstDate)} to ${date(d.lastDate)} · latest ${money(d.latestAmountMinor, d.currency)}${d.amountChanged ? ` (was ${money(d.previousAmountMinor, d.currency)})` : ''}${d.match ? ` · matches <b>${esc(d.match.name)}</b>` : ''}</div>
      ${!st ? `<div class="row mt-s">
        ${d.kind === 'new' ? `<button class="btn sm primary" data-create="${i}">Create subscription</button>` : ''}
        ${d.kind === 'amount-changed' ? `<button class="btn sm primary" data-updateprice="${i}">Update ${esc(d.match.name)} to ${money(d.latestAmountMinor, d.currency)}</button>` : ''}
        ${d.kind !== 'new' ? `<button class="btn sm" data-confirm="${i}">Confirm match</button>` : ''}
        <button class="btn sm ghost" data-ignore="${i}">Not a subscription</button></div>` : ''}</div>`; }).join('')}</div>` : '<p class="muted">No recurring patterns found. Statements covering at least 2–3 months work best.</p>'}
    ${imp.unusual?.length ? `<h3 class="mt mb">Unusual charges</h3><div class="stack">${imp.unusual.map((u) => `<div class="insight warn"><span class="dot"></span><span>${esc(u.date)} · ${esc(u.description)} — ${esc(u.reason)}</span></div>`).join('')}</div>` : ''}</div>`;
}

function bindResults(root, openSubscriptionForm, fresh) {
  root.querySelector('[data-results]').addEventListener('click', (e) => {
    const imp = getState().imports[0];
    if (!imp) return;
    const get = (attr) => { const el = e.target.closest(`[${attr}]`); return el ? imp.detections[+el.getAttribute(attr)] : null; };
    const resolve = (d, label) => { updateImport(imp.id, { resolved: { ...imp.resolved, [d.key]: label } }); fresh(); };
    let d;
    if ((d = get('data-create'))) {
      const hay = ` ${normalizeName(d.label)} ${d.merchant} `;
      const prov = PROVIDERS.find((p) => { const n = normalizeName(p.name); return n.length >= 3 && hay.includes(` ${n} `); });
      const nm = prov?.name || d.label.replace(/\s+/g, ' ').trim().slice(0, 60);
      openSubscriptionForm(null, { name: nm, providerId: prov?.id || null, category: prov?.category || '', amountMinor: d.latestAmountMinor, currency: d.currency, frequency: d.frequency, startDate: d.firstDate, notes: `Detected from statement import (${d.count} charges).` });
      resolve(d, 'Sent to form');
    } else if ((d = get('data-updateprice'))) {
      const sub = getState().subscriptions.find((x) => x.id === d.match.id);
      if (!sub) { toast('Matched subscription no longer exists.', 'error'); return; }
      try { updateSubscription(sub.id, { amountMinor: d.latestAmountMinor }, { effectiveDate: d.lastDate, source: 'user', note: 'Detected from imported statement' }); toast('Price updated and recorded in price history'); resolve(d, 'Price updated'); }
      catch (err) { toast(err.message, 'error'); }
    } else if ((d = get('data-confirm'))) resolve(d, 'Confirmed');
    else if ((d = get('data-ignore'))) resolve(d, 'Ignored');
  });
}
