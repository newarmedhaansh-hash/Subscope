import { getState, recordPayment } from '../store.js';
import * as A from '../core/analysis.js';
import { can } from '../core/entitlements.js';
import { addDays, addMonths, startOfMonth, endOfMonth, startOfWeek, formatMonth, parseISO } from '../core/dates.js';
import { toMinor, minorToInput } from '../core/money.js';
import { sumIn } from '../core/fx.js';
import { hasAdjustments } from '../core/billing.js';
import { adjustmentLabel, downloadFile } from '../ui.js';
import { buildICS } from '../core/ics.js';
import { esc, ctx, money, total, date, logo, pill, modal, toast, catLabel } from '../ui.js';

const ui = { view: 'month', cursor: null, horizon: 30 };

function eventsBetween(s, c, from, to) {
  const charges = A.chargesInRange(s, from, to, s.subscriptions.filter((x) => x.status !== 'archived'));
  const ev = charges.map((ch) => ({ date: ch.date, type: 'charge', status: A.paymentStatus(ch, c.today), charge: ch, sub: ch.sub, renewal: ch.sub.frequency === 'yearly' || (ch.sub.frequency === 'custom' && ch.sub.intervalUnit === 'year') }));
  for (const sub of s.subscriptions) {
    if (sub.status === 'archived') continue;
    if (sub.trialEndDate && sub.trialEndDate >= from && sub.trialEndDate <= to) ev.push({ date: sub.trialEndDate, type: 'trial', sub });
    if (sub.cancelDeadline && sub.cancelDeadline >= from && sub.cancelDeadline <= to) ev.push({ date: sub.cancelDeadline, type: 'deadline', sub });
  }
  return ev.sort((a, b) => (a.date < b.date ? -1 : 1));
}

function evChip(e) {
  if (e.type === 'trial') return `<div class="ev trial" data-tip="${esc(e.sub.name)}: free trial ends">⏳ ${esc(e.sub.name)} trial ends</div>`;
  if (e.type === 'deadline') return `<div class="ev deadline" data-tip="${esc(e.sub.name)}: cancellation deadline">✂ ${esc(e.sub.name)} deadline</div>`;
  const cls = e.status === 'upcoming' || e.status === 'due' ? '' : e.status;
  return `<div class="ev ${cls}" data-tip="${esc(`${e.sub.name} · ${money(e.charge.amountMinor, e.charge.currency)} · ${e.status}${e.renewal ? ' · annual renewal' : ''}`)}">${e.renewal ? '🔁 ' : ''}${esc(e.sub.name)} ${money(e.charge.amountMinor, e.charge.currency)}</div>`;
}

export function render(root) {
  const s = getState();
  const c = ctx();
  ui.cursor = ui.cursor || c.today;
  const extended = can(s.plan, 'extendedForecast');
  if (!extended && ui.horizon > 90) ui.horizon = 30;

  let from, to, title, body;
  if (ui.view === 'month') {
    from = startOfWeek(startOfMonth(ui.cursor));
    to = addDays(startOfWeek(endOfMonth(ui.cursor)), 6);
    title = formatMonth(ui.cursor.slice(0, 7), c.locale, true);
  } else if (ui.view === 'week') {
    from = startOfWeek(ui.cursor); to = addDays(from, 6);
    title = `${date(from, { day: 'numeric', month: 'short' })} – ${date(to)}`;
  } else { from = to = ui.cursor; title = date(ui.cursor, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  const events = eventsBetween(s, c, from, to);
  const byDay = new Map();
  events.forEach((e) => { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); });
  const curMonth = ui.cursor.slice(0, 7);

  if (ui.view === 'month' || ui.view === 'week') {
    const days = [];
    for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
    body = `<div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => `<div class="dow">${d}</div>`).join('')}
      ${days.map((d) => { const evs = byDay.get(d) || []; const max = ui.view === 'week' ? 20 : 3; return `<div class="day ${ui.view === 'month' && d.slice(0, 7) !== curMonth ? 'out' : ''} ${d === c.today ? 'today' : ''}" data-day="${d}" style="${ui.view === 'week' ? 'min-height:260px' : ''}" role="button" tabindex="0" aria-label="${date(d)}: ${evs.length} events">
        <span class="dnum">${parseISO(d).d}</span>${evs.slice(0, max).map(evChip).join('')}${evs.length > max ? `<div class="small faint">+${evs.length - max} more</div>` : ''}</div>`; }).join('')}</div>`;
  } else {
    const evs = byDay.get(ui.cursor) || [];
    body = evs.length ? dayList(evs, c) : '<div class="note">Nothing scheduled on this day.</div>';
  }

  const monthCharges = events.filter((e) => e.type === 'charge' && e.date.slice(0, 7) === curMonth && e.status !== 'failed');
  const fc = A.forecast(s, c, ui.horizon);
  const fcByMonth = new Map();
  fc.charges.forEach((ch) => { const k = ch.date.slice(0, 7); fcByMonth.set(k, [...(fcByMonth.get(k) || []), ch]); });

  root.innerHTML = `
  <div class="page-head"><div><h1>Payments Calendar</h1><p>Every scheduled charge, trial end and cancellation deadline from your subscriptions.</p></div>
    <div class="row"><button class="btn" data-ics title="Download a calendar file with reminders">📅 Add to my calendar</button><div class="seg">${['day', 'week', 'month'].map((v) => `<button class="${ui.view === v ? 'on' : ''}" data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div></div>
  <div class="grid g3">
    <div class="card span2">
      <div class="card-head"><div class="row"><button class="btn sm" data-nav="-1" aria-label="Previous">←</button><button class="btn sm" data-nav="0">Today</button><button class="btn sm" data-nav="1" aria-label="Next">→</button><h2 style="margin-left:8px">${esc(title)}</h2></div>
        ${ui.view === 'month' ? `<span class="muted small">This month: ${total(sumTotal(monthCharges, c))}</span>` : ''}</div>
      ${body}
      <div class="legend mt"><span style="--c:var(--accent)">Upcoming</span><span style="--c:var(--good)">Paid</span><span style="--c:var(--warn)">Unconfirmed</span><span style="--c:var(--bad)">Failed / overdue</span><span style="--c:var(--info)">Trial ends</span><span style="--c:var(--accent-2)">Cancellation deadline</span><span style="--c:transparent">🔁 Annual renewal</span></div>
    </div>
    <div class="card"><div class="card-head"><h2>Payment forecast</h2></div>
      <div class="seg mb" style="flex-wrap:wrap">${[[7, '7d'], [30, '30d'], [90, '90d'], [182, '6m'], [365, '12m']].map(([d, l]) => `<button class="${ui.horizon === d ? 'on' : ''}" data-h="${d}" ${!extended && d > 90 ? 'disabled title="Extended forecasting is part of Premium"' : ''}>${l}</button>`).join('')}</div>
      <div class="kpi"><div class="label">Next ${ui.horizon} days</div><div class="value">${total(fc.total)}</div><div class="sub">${fc.charges.length} payments · ${date(fc.from)} – ${date(fc.to)}</div></div>
      ${!extended ? '<p class="faint small mt-s">6- and 12-month forecasts are part of Premium (change plan in Settings — free).</p>' : ''}
      <div class="stack mt">${[...fcByMonth.entries()].map(([k, list]) => `<div class="spread"><span>${formatMonth(k, c.locale, true)} <span class="faint small">${list.length}</span></span><span class="num">${total(sumTotal(list, c))}</span></div>`).join('') || '<p class="muted">No payments in this window.</p>'}</div>
      ${fc.total.missing.length ? `<p class="small bad mt">Excludes ${fc.total.missing.join(', ')} (no exchange rate).</p>` : ''}
    </div>
  </div>`;

  root.querySelector('[data-ics]').onclick = () => icsDialog();
  root.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => { ui.view = b.dataset.view; rerender(root); }));
  root.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => { ui.horizon = +b.dataset.h; rerender(root); }));
  root.querySelectorAll('[data-nav]').forEach((b) => (b.onclick = () => {
    const n = +b.dataset.nav;
    if (n === 0) ui.cursor = c.today;
    else ui.cursor = ui.view === 'month' ? addMonths(startOfMonth(ui.cursor), n) : addDays(ui.cursor, n * (ui.view === 'week' ? 7 : 1));
    rerender(root);
  }));
  const openDay = (d) => openDayModal(d);
  root.querySelectorAll('[data-day]').forEach((el) => { el.onclick = () => openDay(el.dataset.day); el.onkeydown = (e) => { if (e.key === 'Enter') openDay(el.dataset.day); }; });
  bindDayList(root);
}

function sumTotal(charges, c) {
  return sumIn(charges.map((x) => x.charge || x), c.currency, c.fx);
}

function rerender(root) { const n = root.cloneNode(false); root.replaceWith(n); render(n); }

function dayList(evs, c) {
  return `<div class="stack">${evs.map((e) => {
    if (e.type !== 'charge') return `<div class="insight ${e.type === 'trial' ? 'info' : 'warn'}"><span class="dot"></span><span><b>${esc(e.sub.name)}</b> — ${e.type === 'trial' ? 'free trial ends' : 'cancellation deadline'}</span></div>`;
    const ch = e.charge;
    return `<div class="card" style="padding:12px"><div class="spread"><span class="row" style="gap:10px">${logo(e.sub, true)}<span><b>${esc(e.sub.name)}</b><div class="small faint">${esc(catLabel(e.sub.category))}${e.renewal ? ' · annual renewal' : ''}${e.sub.paymentMethod ? ' · ' + esc(e.sub.paymentMethod) : ''}</div></span></span>
      <span class="row"><b class="num">${money(ch.amountMinor, ch.currency)}</b>${ch.refundMinor ? `<span class="small faint">(${money(ch.grossMinor, ch.currency)} − ${money(ch.refundMinor, ch.currency)} refund)</span>` : ''}${pill(e.status)}</span></div>
      ${hasAdjustments(e.sub) ? `<div class="small faint">${esc(adjustmentLabel(e.sub, ch.currency))}</div>` : ''}
      <div class="row mt-s" data-pay="${e.sub.id}|${ch.date}|${ch.currency}">
        <button class="btn sm" data-ps="paid">Mark paid</button><button class="btn sm" data-ps="failed">Failed</button><button class="btn sm" data-ps="overdue">Overdue</button><button class="btn sm" data-ps="refunded" title="Uses the amount box as the refund amount; blank = full refund">Refunded</button>
        <input class="input num" style="width:110px" data-amt placeholder="Actual amount" value="${ch.record?.amountMinor != null ? minorToInput(ch.record.amountMinor, ch.currency) : ch.record?.refundMinor != null ? minorToInput(ch.record.refundMinor, ch.currency) : ''}" aria-label="Actual amount charged, or refund amount" />
        ${ch.record ? '<button class="btn sm ghost" data-ps="">Clear</button>' : ''}</div></div>`;
  }).join('')}</div>`;
}

function bindDayList(root) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ps]');
    if (!b) return;
    const wrap = b.closest('[data-pay]');
    const [subId, d, cur] = wrap.dataset.pay.split('|');
    const raw = wrap.querySelector('[data-amt]').value.trim();
    const amt = raw ? toMinor(raw, cur) : undefined;
    if (raw && (amt === null || amt < 0)) { toast('Enter a valid amount or leave it blank.', 'error'); return; }
    recordPayment(subId, d, b.dataset.ps || null, amt);
    toast(b.dataset.ps ? `Recorded as ${b.dataset.ps}` : 'Record cleared');
    document.querySelector('.modal-back')?.remove();
  });
}

function openDayModal(d) {
  const s = getState();
  const c = ctx();
  const evs = eventsBetween(s, c, d, d);
  const { el } = modal({ title: date(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), body: evs.length ? dayList(evs, c) + '<p class="faint small mt">Recording a payment here only updates SUBSCOPE.</p>' : '<p class="muted">Nothing scheduled.</p>' });
  bindDayList(el);
}

function icsDialog() {
  const c = ctx();
  modal({
    title: 'Add payments to your calendar', size: 'narrow',
    body: `<form class="stack" id="icsf">
      <p class="muted small">Downloads a calendar file (.ics) with every upcoming payment, trial end and cancellation deadline. Open it with Apple Calendar, Google Calendar or Outlook to get reminders on your phone and computer — free, no account needed.</p>
      <label class="field">How far ahead<select class="input" name="months"><option value="3">3 months</option><option value="6">6 months</option><option value="12" selected>12 months</option></select></label>
      <fieldset><legend>Remind me (at 9:00)</legend><div class="row">${[[0, 'On the day'], [1, '1 day before'], [3, '3 days before'], [7, '1 week before']].map(([d, l]) => `<label class="check"><input type="checkbox" name="r" value="${d}" ${d === 1 ? 'checked' : ''}/> ${l}</label>`).join('')}</div></fieldset>
      <p class="small faint">iPhone: open the downloaded file and tap “Add All”. Google Calendar: Settings → Import & export → Import. The file is a snapshot — download a new one after you change subscriptions (re-importing updates the same events instead of duplicating them in most calendar apps).</p></form>`,
    foot: '<button class="btn ghost" data-close>Cancel</button><button class="btn primary" data-ok>Download .ics</button>',
    onMount: (m, close) => m.querySelector('[data-ok]').addEventListener('click', () => {
      const f = m.querySelector('#icsf');
      const remindDays = [...f.querySelectorAll('[name="r"]:checked')].map((x) => Number(x.value));
      const { text, count } = buildICS(getState(), c, { months: Number(f.months.value), remindDays });
      if (!count) { toast('No upcoming payments in that period.', 'error'); return; }
      downloadFile(`subscope-payments-${c.today}.ics`, text, 'text/calendar');
      close(); toast(`Calendar file with ${count} event${count === 1 ? '' : 's'} downloaded`);
    }),
  });
}
