// Add / edit subscription form (shared by several modules).

import { getState, addSubscription, updateSubscription, addCustomCategory, today, findDuplicates } from '../store.js';
import { CATEGORY_GROUPS, PROVIDERS, PAYMENT_METHOD_TYPES, findProvider } from '../core/catalog.js';
import { COMMON_CURRENCIES, toMinor, minorToInput } from '../core/money.js';
import { FREQUENCIES, nextTaxHistory } from '../core/billing.js';
import { modal, esc, toast, $, confirmDialog, money } from '../ui.js';

function categoryOptions(selected) {
  const s = getState();
  let html = CATEGORY_GROUPS.map((g) => `<optgroup label="${esc(g.label)}">${g.items.map(([id, l]) => `<option value="${id}" ${id === selected ? 'selected' : ''}>${esc(l)}</option>`).join('')}</optgroup>`).join('');
  if (s.customCategories.length) html += `<optgroup label="Custom">${s.customCategories.map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.label)}</option>`).join('')}</optgroup>`;
  return html + '<option value="__new">+ Create custom category…</option>';
}

const opt = (v, sel, label = v) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(label)}</option>`;

export function openSubscriptionForm(existing = null, prefill = {}) {
  const s = getState();
  const cur = s.profile?.currency || 'USD';
  const d = { currency: cur, frequency: 'monthly', status: 'active', startDate: today(), category: '', ownerId: 'me', ...prefill, ...(existing || {}) };
  const currencies = [...new Set([d.currency, cur, ...COMMON_CURRENCIES])];
  const members = s.household.members.length ? s.household.members : [{ id: 'me', name: 'You' }];
  const body = `
  <form id="subform" class="form-grid" novalidate>
    <label class="field full">Provider (optional — search the directory)
      <input class="input" name="provider" list="provider-list" placeholder="e.g. Netflix" value="${esc(d.providerId ? findProvider(d.providerId)?.name || '' : '')}" autocomplete="off" />
      <datalist id="provider-list">${PROVIDERS.map((p) => `<option value="${esc(p.name)}"></option>`).join('')}</datalist>
    </label>
    <label class="field">Subscription name *<input class="input" name="name" maxlength="80" value="${esc(d.name || '')}" required /><span class="err" data-err="name"></span></label>
    <label class="field">Category *<select class="input" name="category"><option value="">Choose…</option>${categoryOptions(d.category)}</select><span class="err" data-err="category"></span></label>
    <label class="field">Price *<input class="input num" name="amount" inputmode="decimal" placeholder="0.00" value="${d.amountMinor != null ? minorToInput(d.amountMinor, d.currency) : ''}" /><span class="err" data-err="amount"></span></label>
    <label class="field">Currency<select class="input" name="currency">${currencies.map((c) => opt(c, d.currency)).join('')}</select><span class="err" data-err="currency"></span></label>
    <label class="field">Billing frequency<select class="input" name="frequency">${Object.entries(FREQUENCIES).map(([k, v]) => opt(k, d.frequency, v.label)).join('')}</select></label>
    <label class="field" data-custom>Custom interval
      <div class="row" style="flex-wrap:nowrap"><input class="input num" name="intervalCount" type="number" min="1" max="120" value="${d.intervalCount || 1}" style="width:90px" />
      <select class="input" name="intervalUnit">${['day', 'week', 'month', 'year'].map((u) => opt(u, d.intervalUnit || 'month', u + '(s)')).join('')}</select></div>
      <span class="err" data-err="interval"></span></label>
    <label class="field">First billing date *<input class="input" type="date" name="startDate" value="${esc(d.startDate)}" /><span class="err" data-err="startDate"></span><span class="faint small">All future dates follow from this one.</span></label>
    <label class="field">Status<select class="input" name="status" ${existing ? 'disabled title="Use the status actions on the subscription to change status"' : ''}>${['active', 'trial'].concat(existing ? [d.status] : []).filter((v, i, a) => a.indexOf(v) === i).map((v) => opt(v, d.status, v[0].toUpperCase() + v.slice(1))).join('')}</select></label>
    <label class="field">Trial end date<input class="input" type="date" name="trialEndDate" value="${esc(d.trialEndDate || '')}" /><span class="err" data-err="trialEndDate"></span></label>
    <label class="field">Payment method<input class="input" name="paymentMethod" list="pm-list" placeholder="e.g. Credit card ••4242" maxlength="60" value="${esc(d.paymentMethod || '')}" />
      <datalist id="pm-list">${PAYMENT_METHOD_TYPES.map((p) => `<option value="${esc(p)}"></option>`).join('')}</datalist><span class="faint small">Never enter full card numbers or security codes.</span></label>
    <label class="field">Cancellation deadline<input class="input" type="date" name="cancelDeadline" value="${esc(d.cancelDeadline || '')}" /><span class="err" data-err="cancelDeadline"></span></label>
    <label class="field">Owner<select class="input" name="ownerId">${members.map((m) => opt(m.id, d.ownerId, m.name)).join('')}</select></label>
    <div class="field"><span>Household visibility</span>
      <label class="check"><input type="checkbox" name="shared" ${d.shared ? 'checked' : ''}/> Shared with household</label>
      <label class="check"><input type="checkbox" name="private" ${d.private ? 'checked' : ''}/> Private (hidden from other members)</label></div>
    <label class="field full">Description<input class="input" name="description" maxlength="200" value="${esc(d.description || '')}" /></label>
    <fieldset class="full"><legend>Alternative plan (optional — for billing comparisons)</legend>
      <div class="form-grid">
        <label class="field">Alternative frequency<select class="input" name="altFrequency"><option value="">None</option>${['monthly', 'quarterly', 'yearly'].map((k) => opt(k, d.altPlan?.frequency, FREQUENCIES[k].label)).join('')}</select></label>
        <label class="field">Alternative price (${esc(d.currency)})<input class="input num" name="altAmount" inputmode="decimal" value="${d.altPlan?.amountMinor != null ? minorToInput(d.altPlan.amountMinor, d.currency) : ''}" /></label>
      </div><p class="faint small mt-s">Enter the price the provider quotes you for the alternative — SUBSCOPE does not guess plan prices.</p></fieldset>
    <fieldset class="full"><legend>Discount & tax (optional)</legend>
      <div class="form-grid">
        <label class="field">Discount<select class="input" name="discountType"><option value="">None</option><option value="percent" ${d.discount?.type === 'percent' ? 'selected' : ''}>Percentage off</option><option value="amount" ${d.discount?.type === 'amount' ? 'selected' : ''}>Fixed amount off</option></select></label>
        <label class="field">Discount value<input class="input num" name="discountValue" inputmode="decimal" placeholder="e.g. 20 or 2.50" value="${d.discount?.type === 'percent' ? esc(d.discount.value) : d.discount?.type === 'amount' ? minorToInput(d.discount.amountMinor, d.currency) : ''}"/><span class="err" data-err="discount"></span></label>
        <label class="field">Discount ends (leave blank if ongoing)<input class="input" type="date" name="discountUntil" value="${esc(d.discount?.until || '')}"/></label>
        <label class="field">Tax added on top of price (%)<input class="input num" name="taxPercent" inputmode="decimal" placeholder="0" value="${d.taxPercent ? esc(d.taxPercent) : ''}"/><span class="err" data-err="tax"></span><span class="faint small">Leave at 0 if the price already includes tax.</span></label>
      </div></fieldset>
    ${existing ? `<fieldset class="full" data-pricechange hidden><legend>Price change</legend><div class="form-grid">
      <label class="field">Effective from<input class="input" type="date" name="priceEffective" value="${today()}" /></label>
      <label class="field">Source<select class="input" name="priceSource"><option value="user">Observed on my bill</option><option value="announced">Announced by provider</option><option value="public">Published public pricing</option></select></label>
      <label class="field full">Note<input class="input" name="priceNote" maxlength="120" placeholder="e.g. email from provider on 3 Nov" /></label></div></fieldset>` : ''}
    <label class="field full">Cancellation instructions<textarea class="input" name="cancellationNotes" rows="2" maxlength="1000">${esc(d.cancellationNotes || '')}</textarea></label>
    <label class="field full">Notes<textarea class="input" name="notes" rows="2" maxlength="2000">${esc(d.notes || '')}</textarea><span class="err" data-err="notes"></span></label>
  </form>`;

  modal({
    title: existing ? `Edit ${existing.name}` : 'Add subscription', size: 'wide', body,
    foot: `<span class="faint small" style="margin-right:auto">* required</span><button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-save>${existing ? 'Save changes' : 'Add subscription'}</button>`,
    onMount: (m, close) => {
      const f = $('#subform', m);
      const syncCustom = () => { $('[data-custom]', m).style.display = f.frequency.value === 'custom' ? '' : 'none'; };
      syncCustom();
      f.frequency.addEventListener('change', syncCustom);
      f.provider.addEventListener('change', () => {
        const p = PROVIDERS.find((x) => x.name.toLowerCase() === f.provider.value.trim().toLowerCase());
        if (p) { if (!f.name.value) f.name.value = p.name; if (!f.category.value) f.category.value = p.category; }
      });
      f.category.addEventListener('change', () => {
        if (f.category.value !== '__new') return;
        const label = prompt('Name of the new category:');
        if (label && label.trim()) {
          const id = addCustomCategory(label.trim());
          f.category.innerHTML = '<option value="">Choose…</option>' + categoryOptions(id);
        } else f.category.value = '';
      });
      const pc = $('[data-pricechange]', m);
      if (pc) f.amount.addEventListener('input', () => { const v = toMinor(f.amount.value, f.currency.value); pc.hidden = v === null || v === existing.amountMinor; });

      $('[data-save]', m).addEventListener('click', async () => {
        m.querySelectorAll('[data-err]').forEach((e) => (e.textContent = ''));
        m.querySelectorAll('.invalid').forEach((e) => e.classList.remove('invalid'));
        const provider = PROVIDERS.find((x) => x.name.toLowerCase() === f.provider.value.trim().toLowerCase());
        const currency = f.currency.value;
        const altAmt = f.altAmount.value.trim() ? toMinor(f.altAmount.value, currency) : null;
        const data = {
          name: f.name.value.trim(), providerId: provider?.id || null, category: f.category.value === '__new' ? '' : f.category.value,
          description: f.description.value.trim(), amountMinor: toMinor(f.amount.value, currency), currency, frequency: f.frequency.value,
          intervalCount: f.frequency.value === 'custom' ? Number(f.intervalCount.value) : undefined,
          intervalUnit: f.frequency.value === 'custom' ? f.intervalUnit.value : undefined,
          startDate: f.startDate.value, trialEndDate: f.trialEndDate.value || null, paymentMethod: f.paymentMethod.value.trim(),
          cancelDeadline: f.cancelDeadline.value || null, ownerId: f.ownerId.value, shared: f.shared.checked, private: f.private.checked,
          altPlan: f.altFrequency.value && altAmt ? { frequency: f.altFrequency.value, amountMinor: altAmt } : null,
          cancellationNotes: f.cancellationNotes.value.trim(), notes: f.notes.value.trim(),
        };
        if (!existing) data.status = f.status.value;
        const dType = f.discountType.value, dRaw = f.discountValue.value.trim();
        // A discount applies from the day it is added, so past charges are not rewritten.
        const keepFrom = (type, v) => { const old = existing?.discount; return old && old.type === type && (old.value === v || old.amountMinor === v) ? old.from || null : today(); };
        if (dType && dRaw) {
          if (dType === 'percent') {
            const v = Number(dRaw);
            if (!Number.isFinite(v) || v <= 0 || v > 100) { m.querySelector('[data-err="discount"]').textContent = 'Enter a percentage between 0 and 100.'; return; }
            data.discount = { type: 'percent', value: v, until: f.discountUntil.value || null, from: keepFrom('percent', v) };
          } else {
            const v = toMinor(dRaw, currency);
            if (v == null || v <= 0) { m.querySelector('[data-err="discount"]').textContent = 'Enter a valid amount.'; return; }
            data.discount = { type: 'amount', amountMinor: v, until: f.discountUntil.value || null, from: keepFrom('amount', v) };
          }
        } else data.discount = null;
        const tRaw = f.taxPercent.value.trim();
        const tax = tRaw ? Number(tRaw) : 0;
        if (!Number.isFinite(tax) || tax < 0 || tax > 100) { m.querySelector('[data-err="tax"]').textContent = 'Tax must be between 0 and 100%.'; return; }
        if (existing) data.taxHistory = nextTaxHistory(existing, tax, today());
        data.taxPercent = tax;
        if (/\b\d{13,19}\b/.test(data.paymentMethod.replace(/[\s-]/g, ''))) {
          const el = f.paymentMethod; el.classList.add('invalid');
          toast('Please don’t store full card numbers — use a label like “Visa ••4242”.', 'error');
          return;
        }
        if (!existing && data.name) {
          const dups = findDuplicates(data);
          if (dups.length) {
            const list = dups.map((x) => `<b>${esc(x.name)}</b> (${money(x.amountMinor, x.currency)}, ${esc(x.status)})`).join(', ');
            const ok = await confirmDialog({ title: 'You may already track this', text: `You already have ${list}. Paying twice for the same service is a common leak. Add another one anyway?`, confirm: 'Add anyway' });
            if (!ok || !m.isConnected) return;
          }
        }
        try {
          if (existing) {
            updateSubscription(existing.id, data, pc && !pc.hidden ? { effectiveDate: f.priceEffective.value || today(), source: f.priceSource.value, note: f.priceNote.value.trim() } : null);
            toast(`${data.name} updated`);
          } else {
            addSubscription(data);
            toast(`${data.name} added`);
          }
          close();
        } catch (e) {
          if (e.fields) {
            for (const [k, msg] of Object.entries(e.fields)) {
              const slot = m.querySelector(`[data-err="${k}"]`);
              if (slot) slot.textContent = msg;
              const input = f[k === 'amount' ? 'amount' : k === 'interval' ? 'intervalCount' : k];
              input?.classList?.add('invalid');
            }
          }
          toast(e.message, 'error');
        }
      });
    },
  });
}
