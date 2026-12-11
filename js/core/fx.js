// Currency conversion. Primary: European Central Bank reference rates via the
// free, key-less Frankfurter API (~30 major currencies). Currencies the ECB does
// not publish (e.g. AED, NGN, KES, PKR) are filled from the free, key-less
// open-source currency-api (fawazahmed0), and each rate records which source it
// came from. Amounts in different currencies are never summed without a rate.

import { currencyDecimals, isValidCurrency } from './money.js';

const ENDPOINTS = [
  'https://api.frankfurter.dev/v1/latest?base=EUR',
  'https://api.frankfurter.app/latest?from=EUR',
];

const EXTRA_ENDPOINTS = [
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json',
  'https://latest.currency-api.pages.dev/v1/currencies/eur.json',
];

export const FX_SOURCE = 'European Central Bank reference rates via Frankfurter';
export const FX_EXTRA_SOURCE = 'open-source currency-api (fawazahmed0)';

async function firstOk(urls, fetchImpl, parse) {
  let lastErr;
  for (const url of urls) {
    try {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return parse(await res.json());
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Exchange-rate service unavailable');
}

const parseEcb = (json) => {
  if (!json || typeof json.rates !== 'object') throw new Error('Malformed response');
  return { rates: { ...json.rates, EUR: 1 }, date: json.date };
};

/** Fiat ISO-4217 codes only (the extra source also lists crypto tokens). */
const ISO = (() => { try { return new Set(Intl.supportedValuesOf('currency')); } catch { return null; } })();
const NOT_FIAT = new Set(['XAU', 'XAG', 'XPT', 'XPD', 'XDR', 'XBT', 'BTC', 'ETH', 'LTC', 'XRP', 'BCH', 'BNB', 'SOL', 'ADA', 'DOT', 'DOGE']);
const isFiat = (code) => !NOT_FIAT.has(code) && (ISO ? ISO.has(code) : isValidCurrency(code));

const parseExtra = (json) => {
  if (!json || typeof json.eur !== 'object') throw new Error('Malformed response');
  const rates = {};
  for (const [k, v] of Object.entries(json.eur)) {
    const code = k.toUpperCase();
    if (/^[A-Z]{3}$/.test(code) && Number.isFinite(v) && v > 0 && isFiat(code)) rates[code] = v;
  }
  return { rates, date: json.date };
};

/** Merge: ECB wins wherever it has a rate; the extra source only fills gaps. */
export function mergeRates(ecb, extra) {
  const rates = { ...(ecb?.rates || {}) };
  const extraCodes = [];
  if (extra) for (const [code, v] of Object.entries(extra.rates)) if (!rates[code]) { rates[code] = v; extraCodes.push(code); }
  if (!Object.keys(rates).length) throw new Error('Exchange-rate service unavailable');
  rates.EUR = 1;
  return {
    base: 'EUR', rates, rateDate: ecb?.date || extra?.date, extraDate: extra?.date || null, extraCodes: extraCodes.sort(),
    fetchedAt: new Date().toISOString(), source: ecb ? FX_SOURCE : FX_EXTRA_SOURCE,
  };
}

export async function fetchRates(fetchImpl = fetch) {
  const [ecb, extra] = await Promise.allSettled([firstOk(ENDPOINTS, fetchImpl, parseEcb), firstOk(EXTRA_ENDPOINTS, fetchImpl, parseExtra)]);
  if (ecb.status === 'rejected' && extra.status === 'rejected') throw ecb.reason;
  return mergeRates(ecb.value, extra.value);
}

/** Which source a currency's rate came from (for labelling). */
export const rateSource = (fx, code) => (fx?.extraCodes?.includes(code) ? FX_EXTRA_SOURCE : FX_SOURCE);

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
