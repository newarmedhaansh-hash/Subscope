// Money is always stored as an integer count of the currency's minor unit
// (cents, pence, yen…) together with its ISO 4217 code. Floats are only used
// transiently for conversion and are rounded back to integers immediately.

const decimalsCache = new Map();

export function currencyDecimals(code) {
  if (decimalsCache.has(code)) return decimalsCache.get(code);
  let d = 2;
  try { d = new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits; } catch { d = 2; }
  decimalsCache.set(code, d);
  return d;
}

export function isValidCurrency(code) {
  if (!/^[A-Z]{3}$/.test(code || '')) return false;
  try { new Intl.NumberFormat('en', { style: 'currency', currency: code }); return true; } catch { return false; }
}

/** "12.99" → 1299 (for USD). Returns null for invalid input. */
export function toMinor(input, code) {
  if (input === null || input === undefined) return null;
  const s = String(input).trim().replace(/[\s,](?=\d{3}\b)/g, '').replace(/[^\d.\-]/g, '');
  if (!/^-?\d*(\.\d*)?$/.test(s) || s === '' || s === '-' || s === '.') return null;
  const d = currencyDecimals(code);
  const neg = s.startsWith('-');
  const [ip, fp = ''] = s.replace('-', '').split('.');
  // Exact decimal handling from the string (no float multiplication); extra
  // precision is rounded half away from zero.
  let n = Number(ip || '0') * 10 ** d + Number((fp + '0'.repeat(d)).slice(0, d) || '0');
  if (fp.length > d && fp[d] >= '5') n += 1;
  return neg ? -n : n;
}

export function toMajor(minor, code) {
  return minor / 10 ** currencyDecimals(code);
}

export function minorToInput(minor, code) {
  const d = currencyDecimals(code);
  return (minor / 10 ** d).toFixed(d);
}

export function formatMoney(minor, code, locale, { compact = false, sign = false } = {}) {
  if (minor === null || minor === undefined || Number.isNaN(minor)) return '—';
  const opts = { style: 'currency', currency: code };
  if (compact && Math.abs(toMajor(minor, code)) >= 10000) { opts.notation = 'compact'; opts.maximumFractionDigits = 1; }
  if (sign) opts.signDisplay = 'exceptZero';
  try { return new Intl.NumberFormat(locale, opts).format(toMajor(minor, code)); }
  catch { return `${code} ${toMajor(minor, code).toFixed(currencyDecimals(code))}`; }
}

/** Multiply a minor amount by a rational factor and round half-away-from-zero. */
export function scale(minor, factor) {
  const v = minor * factor;
  return v < 0 ? -Math.round(-v) : Math.round(v);
}

export function pctChange(oldMinor, newMinor) {
  if (!oldMinor) return null;
  return ((newMinor - oldMinor) / oldMinor) * 100;
}

export function formatPct(p, digits = 1) {
  if (p === null || p === undefined || !Number.isFinite(p)) return '—';
  return `${p > 0 ? '+' : ''}${p.toFixed(digits)}%`;
}

export const COMMON_CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'BGN', 'TRY', 'ISK', 'SGD', 'HKD', 'CNY', 'KRW', 'MYR', 'THB', 'IDR', 'PHP', 'ILS', 'MXN', 'BRL', 'ZAR'];
