// Pure calendar-date helpers. Dates are ISO strings "YYYY-MM-DD" with no time
// component, so billing maths is never affected by time zones or DST.

export const pad = (n) => String(n).padStart(2, '0');

export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}

export function toISO(y, m, d) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function isLeapYear(y) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y, m) {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function isValidISO(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const { y, m, d } = parseISO(s);
  return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

const utc = (s) => { const { y, m, d } = parseISO(s); return Date.UTC(y, m - 1, d); };
const fromUTC = (t) => { const x = new Date(t); return toISO(x.getUTCFullYear(), x.getUTCMonth() + 1, x.getUTCDate()); };

export function addDays(s, n) {
  return fromUTC(utc(s) + n * 86400000);
}

/** Add months keeping the anchor's day-of-month, clamped to the month's length
 *  (Jan 31 + 1 month = Feb 28/29; + 2 months = Mar 31). */
export function addMonths(anchor, n) {
  const { y, m, d } = parseISO(anchor);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12 + 12) % 12 + 1;
  return toISO(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

export function diffDays(a, b) {
  return Math.round((utc(b) - utc(a)) / 86400000);
}

export function startOfMonth(s) { const { y, m } = parseISO(s); return toISO(y, m, 1); }
export function endOfMonth(s) { const { y, m } = parseISO(s); return toISO(y, m, daysInMonth(y, m)); }
export function monthKey(s) { return s.slice(0, 7); }
export function dayOfWeek(s) { return new Date(utc(s)).getUTCDay(); } // 0 = Sunday

export function startOfWeek(s, weekStartsOn = 1) {
  const dow = dayOfWeek(s);
  return addDays(s, -((dow - weekStartsOn + 7) % 7));
}

/** Today's date in the given IANA time zone. */
export function todayISO(timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timeZone || undefined, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const get = (t) => parts.find((p) => p.type === t).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch {
    const d = new Date();
    return toISO(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
}

export function monthsBetween(fromMonthKey, toMonthKey) {
  const out = [];
  let cur = fromMonthKey + '-01';
  while (monthKey(cur) <= toMonthKey) { out.push(monthKey(cur)); cur = addMonths(cur, 1); }
  return out;
}

export function formatDate(s, locale, opts = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!s) return '—';
  const { y, m, d } = parseISO(s);
  return new Intl.DateTimeFormat(locale, { ...opts, timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatMonth(key, locale, long = false) {
  const [y, m] = key.split('-').map(Number);
  return new Intl.DateTimeFormat(locale, { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
}

/** Parse loosely formatted dates from CSV exports. Returns ISO or null. */
export function parseLooseDate(raw, preferDayFirst = true) {
  if (!raw) return null;
  const s = String(raw).trim();
  let m;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) {
    const iso = toISO(+m[1], +m[2], +m[3]);
    return isValidISO(iso) ? iso : null;
  }
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) {
    let a = +m[1], b = +m[2], y = +m[3];
    if (y < 100) y += 2000;
    let day = preferDayFirst ? a : b, mon = preferDayFirst ? b : a;
    if (mon > 12 && day <= 12) [day, mon] = [mon, day];
    const iso = toISO(y, mon, day);
    return isValidISO(iso) ? iso : null;
  }
  const t = Date.parse(s);
  if (!Number.isNaN(t)) { const d = new Date(t); const iso = toISO(d.getFullYear(), d.getMonth() + 1, d.getDate()); return isValidISO(iso) ? iso : null; }
  return null;
}
