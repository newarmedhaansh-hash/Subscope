// iCalendar (.ics, RFC 5545) export of upcoming payments and trial ends.
// Importing the file into Apple Calendar, Google Calendar or Outlook gives
// real phone/desktop reminders for free — no server or push service needed.
// Each charge is its own all-day event (not an RRULE) so month-end clamping,
// pauses, price changes, discounts and tax match SUBSCOPE exactly.

import { addDays } from './dates.js';
import { formatMoney } from './money.js';
import * as A from './analysis.js';

const esc = (t) => String(t).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = (iso) => iso.replace(/-/g, '');

/** Fold lines longer than 75 octets (RFC 5545 §3.1). */
export function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let cur = '', len = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (len + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; len = 0; }
    cur += ch; len += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/**
 * @param state  SUBSCOPE state
 * @param ctx    {today, locale, currency, fx}
 * @param opts   {months = 12, remindDays = [1], stamp = ISO timestamp}
 */
export function buildICS(state, ctx, { months = 12, remindDays = [1], stamp = new Date().toISOString() } = {}) {
  const to = addDays(ctx.today, Math.round(months * 30.44));
  const dtstamp = stamp.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const alarms = (label) => remindDays.map((d) => [
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(label)}`,
    // All-day events start at 00:00; remind at 09:00 local time `d` days before.
    `TRIGGER:${d === 0 ? 'PT9H' : `-P${d - 1}DT15H`}`, 'END:VALARM',
  ]).flat();
  const ev = (uid, date, summary, desc) => [
    'BEGIN:VEVENT', `UID:${uid}@subscope`, `DTSTAMP:${dtstamp}`,
    `DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${ymd(addDays(date, 1))}`,
    `SUMMARY:${esc(summary)}`, `DESCRIPTION:${esc(desc)}`, 'TRANSP:TRANSPARENT',
    ...alarms(summary), 'END:VEVENT',
  ];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SUBSCOPE//Subscription payments//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:SUBSCOPE payments'];
  let count = 0;
  for (const c of A.chargesInRange(state, ctx.today, to, A.billableSubs(state))) {
    const amt = formatMoney(c.amountMinor, c.currency, ctx.locale);
    const trialEnd = c.sub.status === 'trial' && c.sub.trialEndDate === c.date;
    lines.push(...ev(`pay-${c.subId}-${c.date}`, c.date, `${trialEnd ? 'Trial ends: ' : ''}${c.sub.name} — ${amt}`,
      `${trialEnd ? 'Free trial converts to a paid plan today unless cancelled. ' : ''}Scheduled payment from SUBSCOPE.${c.sub.website ? ` Manage: ${c.sub.website}` : ''}`));
    count++;
  }
  for (const s of state.subscriptions.filter((x) => x.cancelDeadline && x.cancelDeadline >= ctx.today && x.cancelDeadline <= to && ['active', 'trial'].includes(x.status))) {
    lines.push(...ev(`deadline-${s.id}-${s.cancelDeadline}`, s.cancelDeadline, `Cancellation deadline: ${s.name}`, 'Last day to cancel before the next charge.'));
    count++;
  }
  lines.push('END:VCALENDAR');
  return { text: lines.map(fold).join('\r\n') + '\r\n', count };
}
