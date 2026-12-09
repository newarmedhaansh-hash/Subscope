import { getState, addMember, updateMember, removeMember, setHouseholdName } from '../store.js';
import * as A from '../core/analysis.js';
import { savingsOpportunities } from '../core/intelligence.js';
import { limit, PLANS } from '../core/entitlements.js';
import { goalsCard, goalDialog } from './savings.js';
import { removeGoal } from '../store.js';
import { esc, ctx, money, total, kpi, hbars, logo, pill, toast, modal, confirmDialog, catLabel, date, donut, legend, PALETTE } from '../ui.js';

export const ROLES = {
  owner: { label: 'Household owner', desc: 'Full control, manages members and permissions' },
  admin: { label: 'Administrator', desc: 'Sees all non-private subscriptions, can edit shared ones' },
  member: { label: 'Standard member', desc: 'Sees shared subscriptions and their own' },
  readonly: { label: 'Read-only member', desc: 'Sees shared subscriptions only, cannot edit' },
};

/** What a member may see, per role and each subscription's visibility settings. */
export function visibleTo(member, subs) {
  return subs.filter((x) => {
    const own = (x.ownerId || 'me') === member.id;
    if (own) return true;
    if (x.private) return false;
    if (member.role === 'owner' || member.role === 'admin') return true;
    return !!x.shared;
  });
}

const ui = { viewAs: 'me' };

export function render(root) {
  const s = getState();
  const c = ctx();
  const members = s.household.members;
  const viewer = members.find((m) => m.id === ui.viewAs) || members[0];
  const all = s.subscriptions.filter((x) => x.status === 'active' || x.status === 'trial');
  const visible = visibleTo(viewer, all);
  const hidden = all.length - visible.length;
  const totalM = A.monthlyRecurring(s, c, visible);
  const byMember = A.byMember(s, c, visible);
  const shared = visible.filter((x) => x.shared);
  const individual = visible.filter((x) => !x.shared);
  const sharedT = A.monthlyRecurring(s, c, shared);
  const indT = A.monthlyRecurring(s, c, individual);
  const fc = A.forecast({ ...s, subscriptions: visible }, c, 30);
  const sav = savingsOpportunities({ ...s, subscriptions: visible }, c);
  const max = limit(s.plan, 'householdMembers');

  root.innerHTML = `
  <div class="page-head"><div><h1>Household Manager</h1><p>Share the picture of recurring costs across your household — with privacy controls.</p></div>
    <div class="row"><button class="btn" data-rename>Rename household</button><button class="btn primary" data-add ${members.length >= max ? 'disabled' : ''}>+ Add member</button></div></div>
  <div class="note mb">Local edition: members are profiles on this device so you can assign ownership and model permissions. <b>Email invitations and multi-device sync are not available</b> — they need a cloud backend (schema included in <span class="mono">supabase/schema.sql</span>). Your plan (${esc(PLANS[s.plan].label)}) allows ${max} member${max === 1 ? '' : 's'}.</div>
  <div class="card mb"><div class="row"><b>${esc(s.household.name || 'My household')}</b><span class="muted">· Viewing as</span>
    <select class="input" style="width:auto" data-viewas>${members.map((m) => `<option value="${m.id}" ${m.id === viewer.id ? 'selected' : ''}>${esc(m.name)} (${esc(ROLES[m.role]?.label || m.role)})</option>`).join('')}</select>
    ${hidden ? `<span class="pill">${hidden} subscription${hidden === 1 ? '' : 's'} hidden by privacy settings</span>` : ''}</div></div>
  <div class="grid g4">
    ${kpi('Household monthly', total(totalM), `${visible.length} visible subscriptions`)}
    ${kpi('Shared', total(sharedT), `${shared.length} shared subscriptions`)}
    ${kpi('Individual', total(indT), `${individual.length} individual subscriptions`)}
    ${kpi('Next 30 days', total(fc.total), `${fc.charges.length} payments · potential savings ${money(sav.totalMonthly)}/mo`)}
  </div>
  ${goalsCard(s, c, { sharedOnly: true })}
  <div class="grid g3 mt">
    <div class="card"><div class="card-head"><h2>Spending by member</h2></div>${hbars('mem', byMember.map((m) => ({ key: m.key, label: m.label, value: m.minor })))}</div>
    <div class="card"><div class="card-head"><h2>Shared vs individual</h2></div>
      ${donut('si', [{ key: 's', label: 'Shared', value: sharedT.minor, color: PALETTE[1] }, { key: 'i', label: 'Individual', value: indT.minor, color: PALETTE[0] }], { center: 'Monthly|' + money(totalM.minor, null, { compact: true }) })}
      <div class="mt">${legend([{ label: 'Shared', color: PALETTE[1] }, { label: 'Individual', color: PALETTE[0] }])}</div></div>
    <div class="card"><div class="card-head"><h2>Shared payment calendar</h2><span class="faint small">Next 30 days</span></div>
      ${fc.charges.length ? `<div class="stack">${fc.charges.slice(0, 8).map((ch) => `<div class="spread"><span>${date(ch.date, { day: 'numeric', month: 'short' })} · ${esc(ch.sub.name)} <span class="faint small">${esc(members.find((m) => m.id === (ch.sub.ownerId || 'me'))?.name || '')}</span></span><span class="num">${money(ch.amountMinor, ch.currency)}</span></div>`).join('')}</div>` : '<p class="muted">No payments due.</p>'}</div>
  </div>
  <div class="grid g2 mt">
    <div class="card"><div class="card-head"><h2>Members & permissions</h2></div>
      <div class="table-wrap"><table><thead><tr><th>Member</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
      ${members.map((m) => `<tr><td><b>${esc(m.name)}</b>${m.email ? `<div class="small faint">${esc(m.email)}</div>` : ''}</td>
        <td>${m.role === 'owner' ? esc(ROLES.owner.label) : `<select class="input" style="width:auto" data-role="${m.id}">${Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, r]) => `<option value="${k}" ${m.role === k ? 'selected' : ''}>${r.label}</option>`).join('')}</select>`}</td>
        <td>${m.id === 'me' ? pill('active', 'You') : pill('archived', 'Local profile')}</td>
        <td>${m.role !== 'owner' ? `<button class="btn sm ghost" data-rm="${m.id}">Remove</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="stack mt small">${Object.values(ROLES).map((r) => `<div><b>${r.label}:</b> <span class="muted">${r.desc}</span></div>`).join('')}</div>
      <div class="row mt"><button class="btn sm" disabled title="Requires a cloud backend">Send email invite</button><span class="tag-soon">Coming soon</span></div></div>
    <div class="card"><div class="card-head"><h2>Subscriptions visible to ${esc(viewer.name)}</h2></div>
      ${visible.length ? `<div class="table-wrap"><table><tbody>${visible.map((x) => `<tr><td><span class="row" style="gap:8px;flex-wrap:nowrap">${logo(x, true)}${esc(x.name)}</span></td><td class="small muted">${esc(catLabel(x.category))}</td><td>${esc(members.find((m) => m.id === (x.ownerId || 'me'))?.name || 'You')}</td><td>${x.shared ? pill('info', 'Shared') : pill('archived', 'Individual')}${x.private ? ' ' + pill('warn', 'Private') : ''}</td><td class="r">${total(A.monthlyRecurring(s, c, [x]))}/mo</td></tr>`).join('')}</tbody></table></div>
      <p class="faint small mt">Set ownership, sharing and privacy when adding or editing a subscription.</p>` : '<p class="muted">Nothing visible to this member.</p>'}</div>
  </div>`;

  const fresh = () => { const n = root.cloneNode(false); root.replaceWith(n); render(n); };
  root.querySelector('[data-addgoal]').onclick = () => goalDialog(c, { shared: true });
  root.querySelectorAll('[data-rmgoal]').forEach((b) => (b.onclick = async () => { if (await confirmDialog({ title: 'Delete this goal?', text: 'Your subscriptions are not affected.', confirm: 'Delete', danger: true })) { removeGoal(b.dataset.rmgoal); toast('Goal deleted'); } }));
  root.querySelector('[data-viewas]').onchange = (e) => { ui.viewAs = e.target.value; fresh(); };
  root.querySelector('[data-add]').onclick = () => memberDialog();
  root.querySelector('[data-rename]').onclick = () => {
    const n = prompt('Household name:', s.household.name || 'My household');
    if (n && n.trim()) setHouseholdName(n.trim().slice(0, 60));
  };
  root.querySelectorAll('[data-role]').forEach((sel) => (sel.onchange = () => { updateMember(sel.dataset.role, { role: sel.value }); toast('Role updated'); }));
  root.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = async () => {
    const m = members.find((x) => x.id === b.dataset.rm);
    if (await confirmDialog({ title: `Remove ${m.name}?`, text: 'Their subscriptions are reassigned to you. No subscriptions are deleted.', confirm: 'Remove member', danger: true })) { removeMember(m.id); if (ui.viewAs === m.id) ui.viewAs = 'me'; toast('Member removed'); }
  }));
}

function memberDialog() {
  modal({
    title: 'Add household member', size: 'narrow',
    body: `<form class="stack" id="mf"><label class="field">Name *<input class="input" name="name" maxlength="40" required/></label>
      <label class="field">Email (stored locally, not contacted)<input class="input" name="email" type="email" maxlength="120"/></label>
      <label class="field">Role<select class="input" name="role">${Object.entries(ROLES).filter(([k]) => k !== 'owner').map(([k, r]) => `<option value="${k}" ${k === 'member' ? 'selected' : ''}>${r.label}</option>`).join('')}</select></label></form>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Add member</button>',
    onMount: (m, close) => m.querySelector('[data-ok]').addEventListener('click', () => {
      const f = m.querySelector('#mf');
      if (!f.elements.name.value.trim()) { toast('Name is required.', 'error'); return; }
      if (f.email.value && !f.email.checkValidity()) { toast('Enter a valid email or leave it blank.', 'error'); return; }
      try { addMember({ name: f.elements.name.value.trim(), email: f.email.value.trim(), role: f.role.value }); close(); toast('Member added'); }
      catch (e) { toast(e.message, 'error'); }
    }),
  });
}
