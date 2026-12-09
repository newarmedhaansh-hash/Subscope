// CSV statement import, validation and recurring-payment detection.
// Detections are suggestions only; the user confirms every match.

import { parseLooseDate, diffDays, addDays } from './dates.js';
import { toMinor, isValidCurrency } from './money.js';
import { normalizeName } from './intelligence.js';

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 20000;

/** RFC 4180-style CSV parser (quotes, escaped quotes, CRLF, ; or , or tab). */
export function parseCSV(text) {
  const sample = text.slice(0, 2000);
  const delim = [',', ';', '\t'].map((d) => [d, (sample.match(new RegExp(d === '\t' ? '\t' : d, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return { rows, delimiter: delim };
}

const GUESS = {
  date: /^(date|transaction date|posted|posting date|booking date|value date|txn date)$/i,
  description: /^(description|details|merchant|payee|narrative|name|memo|transaction|reference)$/i,
  amount: /^(amount|value|amount \(.*\)|transaction amount)$/i,
  debit: /^(debit|withdrawal|paid out|money out|out)$/i,
  credit: /^(credit|deposit|paid in|money in|in)$/i,
  currency: /^(currency|ccy|curr)$/i,
};

export function guessMapping(header) {
  const map = {};
  header.forEach((h, i) => {
    const s = h.trim();
    for (const [k, re] of Object.entries(GUESS)) if (map[k] === undefined && re.test(s)) map[k] = i;
  });
  return map;
}

/**
 * Validate rows against a column mapping. Outgoing payments are positive.
 * Returns { transactions, errors } — every rejected row is reported with a reason.
 */
export function validateRows(rows, mapping, { defaultCurrency, dayFirst = true, hasHeader = true, negativeIsDebit = true } = {}) {
  const transactions = [], errors = [];
  const start = hasHeader ? 1 : 0;
  if (mapping.date === undefined) return { transactions, errors: [{ row: 0, reason: 'Choose the date column.' }] };
  if (mapping.description === undefined) return { transactions, errors: [{ row: 0, reason: 'Choose the description column.' }] };
  if (mapping.amount === undefined && mapping.debit === undefined) return { transactions, errors: [{ row: 0, reason: 'Choose an amount or debit column.' }] };
  for (let i = start; i < Math.min(rows.length, MAX_ROWS + start); i++) {
    const r = rows[i];
    const line = i + 1;
    const date = parseLooseDate(r[mapping.date], dayFirst);
    if (!date) { errors.push({ row: line, reason: `Unreadable date "${(r[mapping.date] || '').slice(0, 30)}"` }); continue; }
    const description = String(r[mapping.description] || '').trim().slice(0, 200);
    if (!description) { errors.push({ row: line, reason: 'Missing description' }); continue; }
    let currency = mapping.currency !== undefined ? String(r[mapping.currency] || '').trim().toUpperCase() : defaultCurrency;
    if (!isValidCurrency(currency)) { errors.push({ row: line, reason: `Unknown currency "${currency}"` }); continue; }
    let minor = null;
    if (mapping.amount !== undefined && String(r[mapping.amount] || '').trim() !== '') {
      const raw = String(r[mapping.amount]).replace(/\((.*)\)/, '-$1');
      minor = toMinor(raw, currency);
      if (minor !== null && negativeIsDebit) minor = -minor; // debits are negative in most bank exports
    } else if (mapping.debit !== undefined && String(r[mapping.debit] || '').trim() !== '') {
      minor = toMinor(String(r[mapping.debit]).replace('-', ''), currency);
    } else if (mapping.credit !== undefined && String(r[mapping.credit] || '').trim() !== '') {
      const c = toMinor(r[mapping.credit], currency);
      minor = c === null ? null : -Math.abs(c);
    }
    if (minor === null) { errors.push({ row: line, reason: 'Unreadable amount' }); continue; }
    transactions.push({ id: `tx${i}`, date, description, amountMinor: minor, currency });
  }
  if (rows.length - start > MAX_ROWS) errors.push({ row: MAX_ROWS + start + 1, reason: `Only the first ${MAX_ROWS} rows were read.` });
  return { transactions, errors };
}

export function merchantKey(desc) {
  return normalizeName(
    desc.toLowerCase()
      .replace(/\b(pos|card|purchase|payment|debit|direct debit|dd|recurring|visa|mastercard|ref|txn|trx|online|www|com|inc|ltd|llc|gmbh)\b/g, ' ')
      .replace(/[*#]/g, ' ')
      .replace(/\b[a-z]*\d[a-z\d]*\b/g, ' ')
  ).split(' ').slice(0, 3).join(' ');
}

const PATTERNS = [
  { frequency: 'weekly', min: 6, max: 8, minCount: 3 },
  { frequency: 'monthly', min: 26, max: 35, minCount: 2 },
  { frequency: 'quarterly', min: 84, max: 98, minCount: 2 },
  { frequency: 'yearly', min: 350, max: 380, minCount: 2 },
];

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** Find outgoing transactions that repeat at a regular interval. */
export function detectRecurring(transactions) {
  const groups = new Map();
  for (const t of transactions) {
    if (t.amountMinor <= 0) continue;
    const k = merchantKey(t.description) + '|' + t.currency;
    if (!k.split('|')[0]) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    list.sort((a, b) => (a.date < b.date ? -1 : 1));
    const gaps = list.slice(1).map((t, i) => diffDays(list[i].date, t.date)).filter((g) => g > 0);
    if (!gaps.length) continue;
    const med = median(gaps);
    const pat = PATTERNS.find((p) => med >= p.min && med <= p.max);
    if (!pat || list.length < pat.minCount) continue;
    const regular = gaps.filter((g) => g >= pat.min && g <= pat.max).length / gaps.length;
    const amounts = list.map((t) => t.amountMinor);
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const sd = Math.sqrt(amounts.reduce((a, b) => a + (b - mean) ** 2, 0) / amounts.length);
    const cv = mean ? sd / mean : 1;
    const last = list[list.length - 1];
    const amountChanged = amounts.length >= 2 && amounts[amounts.length - 1] !== amounts[amounts.length - 2];
    let confidence = 0.35 + 0.35 * regular + (cv < 0.02 ? 0.2 : cv < 0.15 ? 0.1 : 0) + Math.min(0.1, (list.length - 2) * 0.03);
    confidence = Math.min(0.97, confidence);
    out.push({
      key, merchant: key.split('|')[0], label: last.description, currency: last.currency, frequency: pat.frequency,
      count: list.length, firstDate: list[0].date, lastDate: last.date, latestAmountMinor: last.amountMinor,
      previousAmountMinor: amounts.length >= 2 ? amounts[amounts.length - 2] : null, amountChanged, variable: cv >= 0.15,
      medianGapDays: med, regularity: regular, confidence, transactions: list,
    });
  }
  return out.sort((a, b) => b.confidence - a.confidence);
}

/** Compare detections to existing subscriptions. */
export function matchDetections(detections, subscriptions) {
  return detections.map((d) => {
    let best = null, bestScore = 0;
    for (const s of subscriptions) {
      const sk = merchantKey(s.name);
      const toks = new Set(d.merchant.split(' '));
      const st = sk.split(' ').filter(Boolean);
      const overlap = st.filter((t) => toks.has(t)).length / Math.max(1, Math.max(st.length, toks.size));
      let score = overlap;
      if (s.currency === d.currency && s.amountMinor === d.latestAmountMinor) score += 0.3;
      if (s.frequency === d.frequency) score += 0.1;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    let kind = 'new';
    if (best && bestScore >= 0.6) kind = best.currency === d.currency && best.amountMinor !== d.latestAmountMinor ? 'amount-changed' : 'existing';
    return { ...d, match: bestScore >= 0.6 ? best : null, matchScore: bestScore, kind };
  });
}

/** Charges that look unusual: a known merchant billed a different amount, or an unexpected second charge in one cycle. */
export function unexpectedCharges(detections) {
  const out = [];
  for (const d of detections) {
    const tx = d.transactions;
    for (let i = 1; i < tx.length; i++) {
      const gap = diffDays(tx[i - 1].date, tx[i].date);
      if (d.frequency === 'monthly' && gap < 15) out.push({ detection: d, tx: tx[i], reason: `Charged twice within ${gap} days` });
    }
  }
  return out;
}

export function estimateNextDate(d) {
  const days = { weekly: 7, monthly: 30, quarterly: 91, yearly: 365 }[d.frequency];
  return addDays(d.lastDate, days);
}
