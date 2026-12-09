// Currency conversion using European Central Bank reference rates served by the
// free, key-less Frankfurter API (https://frankfurter.dev). Rates are cached with
// their publication date and fetch timestamp so every converted figure can be
// traced. Amounts in different currencies are never summed without a rate.

import { currencyDecimals } from './money.js';

const ENDPOINTS = [
  'https://api.frankfurter.dev/v1/latest?base=EUR',
  'https://api.frankfurter.app/latest?from=EUR',
];

export const FX_SOURCE = 'European Central Bank reference rates via Frankfurter';

export async function fetchRates(fetchImpl = fetch) {
  let lastErr;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (!json || typeof json.rates !== 'object') throw new Error('Malformed response');
      return { base: 'EUR', rates: { ...json.rates, EUR: 1 }, rateDate: json.date, fetchedAt: new Date().toISOString(), source: FX_SOURCE };
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Exchange-rate service unavailable');
}

export function hasRate(fx, code) {
  return !!(fx && fx.rates && fx.rates[code]);
}

export function rate(fx, from, to) {
  if (from === to) return 1;
  if (!hasRate(fx, from) || !hasRate(fx, to)) return null;
  return fx.rates[to] / fx.rates[from];
}

/** Convert minor units between currencies. Returns null if no rate is known. */
export function convertMinor(minor, from, to, fx) {
  if (from === to) return minor;
  const r = rate(fx, from, to);
  if (r === null) return null;
  const major = minor / 10 ** currencyDecimals(from);
  const out = major * r * 10 ** currencyDecimals(to);
  return out < 0 ? -Math.round(-out) : Math.round(out);
}

/**
 * Sum a list of {amountMinor, currency} into `target`.
 * Returns { minor, converted, missing } — `converted` is true if any amount was
 * converted (so the total is an estimate), and `missing` lists currencies that
 * could not be converted and were therefore excluded.
 */
export function sumIn(items, target, fx) {
  let minor = 0, converted = false;
  const missing = new Set();
  for (const it of items) {
    if (it.currency === target) { minor += it.amountMinor; continue; }
    const c = convertMinor(it.amountMinor, it.currency, target, fx);
    if (c === null) missing.add(it.currency); else { minor += c; converted = true; }
  }
  return { minor, converted, missing: [...missing] };
}
