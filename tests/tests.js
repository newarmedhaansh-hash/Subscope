// Engine test suite. Open tests/index.html (served over http) to run.
import * as D from '../js/core/dates.js';
import * as M from '../js/core/money.js';
import * as B from '../js/core/billing.js';
import * as FX from '../js/core/fx.js';
import * as A from '../js/core/analysis.js';
import * as I from '../js/core/intelligence.js';
import * as IM from '../js/core/imports.js';
import * as E from '../js/core/entitlements.js';
import { ask } from '../js/core/advisor.js';
import * as AU from '../js/auth.js';
import * as V from '../js/core/vault.js';
import * as FXM from '../js/core/fx.js';
import * as ICS from '../js/core/ics.js';
import * as PDF from '../js/core/pdf.js';
import * as RC from '../js/core/receipts.js';
import * as L from '../js/i18n.js';
import * as TH from '../js/theme.js';
import { GO } from '../js/shortcuts.js';
import { PROVIDERS, allCategories } from '../js/core/catalog.js';

const results = [];
const pending = [];
function test(name, fn) {
  const rec = { name, ok: true };
  results.push(rec);
  pending.push(Promise.resolve().then(fn).catch((e) => { rec.ok = false; rec.err = e.message; }));
}
function eq(a, b, msg = '') {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error(`${msg} expected ${sb}, got ${sa}`);
}
function ok(v, msg = 'expected truthy') { if (!v) throw new Error(msg); }

const sub = (o) => ({ id: o.id || Math.random().toString(36).slice(2), name: 'X', category: 'software', currency: 'USD', amountMinor: 1000, frequency: 'monthly', startDate: '2025-01-01', status: 'active', pauses: [], priceHistory: [], usage: {}, ...o });
const state = (subs, extra = {}) => ({ subscriptions: subs, payments: [], cancellations: [], customCategories: [], dismissedFindings: [], household: { members: [{ id: 'me', name: 'You', role: 'owner' }] }, imports: [], ...extra });
const FXR = { base: 'EUR', rates: { EUR: 1, USD: 1.1, GBP: 0.85, JPY: 160 }, rateDate: '2026-12-08' };
const ctx = { today: '2026-12-09', currency: 'USD', fx: FXR, locale: 'en-US' };

/* Dates */
test('leap years', () => { eq(D.daysInMonth(2024, 2), 29); eq(D.daysInMonth(2025, 2), 28); eq(D.daysInMonth(2000, 2), 29); eq(D.daysInMonth(2100, 2), 28); });
test('addMonths clamps to month end', () => { eq(D.addMonths('2025-01-31', 1), '2025-02-28'); eq(D.addMonths('2024-01-31', 1), '2024-02-29'); eq(D.addMonths('2025-01-31', 2), '2025-03-31'); eq(D.addMonths('2025-03-31', -1), '2025-02-28'); eq(D.addMonths('2025-12-15', 1), '2026-01-15'); });
test('isValidISO', () => { ok(D.isValidISO('2024-02-29')); ok(!D.isValidISO('2025-02-29')); ok(!D.isValidISO('2025-13-01')); ok(!D.isValidISO('nope')); });
test('diffDays across DST and leap day', () => { eq(D.diffDays('2024-02-28', '2024-03-01'), 2); eq(D.diffDays('2025-03-29', '2025-03-31'), 2); });
test('parseLooseDate formats', () => { eq(D.parseLooseDate('2025-03-04'), '2025-03-04'); eq(D.parseLooseDate('04/03/2025', true), '2025-03-04'); eq(D.parseLooseDate('03/04/2025', false), '2025-03-04'); eq(D.parseLooseDate('31/12/25'), '2025-12-31'); eq(D.parseLooseDate('garbage'), null); });

/* Money */
test('toMinor exact decimal parsing', () => { eq(M.toMinor('12.99', 'USD'), 1299); eq(M.toMinor('1,299.50', 'USD'), 129950); eq(M.toMinor('0.1', 'USD'), 10); eq(M.toMinor('100', 'JPY'), 100); eq(M.toMinor('abc', 'USD'), null); eq(M.toMinor('12.345', 'USD'), 1235); eq(M.toMinor('-5.00', 'USD'), -500); eq(M.toMinor('1.005', 'USD'), 101); });
test('currency decimals', () => { eq(M.currencyDecimals('USD'), 2); eq(M.currencyDecimals('JPY'), 0); });
test('percentage change formula', () => { eq(Number(M.pctChange(999, 1299).toFixed(2)), 30.03); eq(M.pctChange(0, 100), null); });

/* Billing */
test('monthly schedule from Jan 31 respects month lengths', () => { eq(B.occurrencesBetween(sub({ startDate: '2025-01-31' }), '2025-01-01', '2025-05-31'), ['2025-01-31', '2025-02-28', '2025-03-31', '2025-04-30', '2025-05-31']); });
test('monthly schedule in leap year', () => { eq(B.occurrencesBetween(sub({ startDate: '2024-01-30' }), '2024-02-01', '2024-03-31'), ['2024-02-29', '2024-03-30']); });
test('yearly from Feb 29', () => { eq(B.occurrencesBetween(sub({ startDate: '2024-02-29', frequency: 'yearly' }), '2024-01-01', '2028-12-31'), ['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29']); });
test('weekly and quarterly', () => { eq(B.occurrencesBetween(sub({ startDate: '2025-01-06', frequency: 'weekly' }), '2025-01-01', '2025-01-31').length, 4); eq(B.occurrencesBetween(sub({ startDate: '2025-01-15', frequency: 'quarterly' }), '2025-01-01', '2025-12-31'), ['2025-01-15', '2025-04-15', '2025-07-15', '2025-10-15']); });
test('custom interval (every 2 weeks)', () => { eq(B.occurrencesBetween(sub({ startDate: '2025-01-01', frequency: 'custom', intervalUnit: 'week', intervalCount: 2 }), '2025-01-01', '2025-02-01'), ['2025-01-01', '2025-01-15', '2025-01-29']); });
test('far-future window jumps correctly', () => { eq(B.occurrencesBetween(sub({ startDate: '2000-01-31' }), '2030-02-01', '2030-03-31'), ['2030-02-28', '2030-03-31']); });
test('end date is exclusive, pauses excluded', () => {
  eq(B.occurrencesBetween(sub({ startDate: '2025-01-10', endDate: '2025-03-10' }), '2025-01-01', '2025-12-31'), ['2025-01-10', '2025-02-10']);
  eq(B.occurrencesBetween(sub({ startDate: '2025-01-10', pauses: [{ from: '2025-02-01', to: '2025-04-01' }] }), '2025-01-01', '2025-05-31'), ['2025-01-10', '2025-04-10', '2025-05-10']);
});
test('nextPaymentDate', () => { eq(B.nextPaymentDate(sub({ startDate: '2025-01-15' }), '2026-12-09'), '2026-12-15'); eq(B.nextPaymentDate(sub({ status: 'paused' }), '2026-12-09'), null); eq(B.nextPaymentDate(sub({ startDate: '2026-12-09' }), '2026-12-09'), '2026-12-09'); });
test('monthly / annual equivalents', () => {
  eq(B.monthlyEquivalent(sub({ frequency: 'yearly', amountMinor: 12000 })), 1000);
  eq(B.monthlyEquivalent(sub({ frequency: 'quarterly', amountMinor: 3000 })), 1000);
  eq(B.monthlyEquivalent(sub({ frequency: 'weekly', amountMinor: 1000 })), 4348);
  eq(B.annualEquivalent(sub({ amountMinor: 999 })), 11988);
});
test('priceAt uses price history', () => {
  const s = sub({ amountMinor: 1299, priceHistory: [{ effectiveDate: '2025-06-01', oldMinor: 999, newMinor: 1299 }] });
  eq(B.priceAt(s, '2025-05-31'), 999); eq(B.priceAt(s, '2025-06-01'), 1299); eq(B.priceAt(s, '2026-01-01'), 1299);
  const charges = B.chargesBetween({ ...s, startDate: '2025-04-01' }, '2025-04-01', '2025-07-31').map((c) => c.amountMinor);
  eq(charges, [999, 999, 1299, 1299]);
});

/* FX */
test('conversion and cross rates', () => { eq(FX.convertMinor(1000, 'EUR', 'USD', FXR), 1100); eq(FX.convertMinor(1100, 'USD', 'EUR', FXR), 1000); eq(FX.convertMinor(1000, 'USD', 'JPY', FXR), 1455); eq(FX.convertMinor(100, 'USD', 'XXX', FXR), null); });
test('never sums currencies without a rate', () => { const t = FX.sumIn([{ amountMinor: 1000, currency: 'USD' }, { amountMinor: 1000, currency: 'EUR' }, { amountMinor: 5, currency: 'ABC' }], 'USD', FXR); eq(t, { minor: 2100, converted: true, missing: ['ABC'] }); });

/* Analysis */
test('monthly recurring & forecast', () => {
  const st = state([sub({ amountMinor: 1000, startDate: '2026-01-10' }), sub({ amountMinor: 12000, frequency: 'yearly', startDate: '2026-01-05' }), sub({ amountMinor: 500, status: 'cancelled', endDate: '2026-06-01' })]);
  eq(A.monthlyRecurring(st, ctx).minor, 2000);
  const f = A.forecast(st, ctx, 30);
  eq(f.charges.map((c) => c.date), ['2026-12-10', '2027-01-05']);
  eq(f.total.minor, 1000 + 12000);
});
test('monthly series uses history and records', () => {
  const s1 = sub({ id: 'a', amountMinor: 1000, startDate: '2026-10-01' });
  const st = state([s1], { payments: [{ subId: 'a', date: '2026-11-01', status: 'paid', amountMinor: 1050 }, { subId: 'a', date: '2026-12-01', status: 'failed' }] });
  const ser = A.monthlySeries(st, ctx, '2026-10', '2026-12');
  eq(ser.map((m) => m.minor), [1000, 1050, 0]);
  eq(ser[1].confirmed, 1);
});
test('category grouping shares sum to 1', () => {
  const st = state([sub({ category: 'video-streaming', amountMinor: 3000 }), sub({ category: 'music-streaming', amountMinor: 1000 })]);
  const g = A.byCategory(st, ctx);
  eq(g[0].key, 'video-streaming'); eq(Math.round(g[0].share * 100), 75);
});
test('compare periods', () => {
  const st = state([sub({ amountMinor: 1000, startDate: '2026-01-01' })]);
  const r = A.comparePeriods(st, ctx, { from: '2026-01-01', to: '2026-03-31' }, { from: '2026-04-01', to: '2026-06-30' });
  eq([r.a.minor, r.b.minor, r.delta], [3000, 3000, 0]);
});

/* Intelligence */
test('cost per use', () => { const r = I.usageAssessment(sub({ amountMinor: 2000, usage: { usesPerMonth: 4 } }), ctx); eq(r.costPerUse, 500); });
test('never flags unused without usage data', () => { eq(I.usageAssessment(sub({}), ctx).status, 'unknown'); });
test('not-used flag after 45 days', () => { const r = I.usageAssessment(sub({ usage: { lastUsed: '2026-10-25' } }), ctx); ok(r.flags.some((f) => f.id === 'not-used')); });
test('duplicate detection with confidence', () => {
  const st = state([sub({ id: 'a', name: 'Netflix', providerId: 'netflix', category: 'video-streaming', amountMinor: 1549 }), sub({ id: 'b', name: 'Netflix Premium', providerId: 'netflix', category: 'video-streaming', amountMinor: 1549 }), sub({ id: 'c', name: 'Dropbox', category: 'cloud-storage' }), sub({ id: 'd', name: 'Google One', category: 'cloud-storage' })]);
  const d = I.detectDuplicates(st, ctx);
  const dup = d.find((x) => x.type === 'duplicate');
  ok(dup && dup.confidence >= 0.85, 'same-provider identical charge should be high confidence');
  ok(d.some((x) => x.type === 'overlap' && x.group === 'cloud storage'));
});
test('savings simulation math', () => {
  const st = state([sub({ id: 'a', amountMinor: 1000 }), sub({ id: 'b', amountMinor: 2000 })]);
  const r = I.simulate(st, ctx, { a: { type: 'cancel' }, b: { type: 'downgrade', amount: 1500 } });
  eq([r.currentMonthly, r.newMonthly, r.monthlySaving, r.annualSaving], [3000, 1500, 1500, 18000]);
  eq(Number(r.pct.toFixed(1)), 50);
});
test('savings total never double-counts a subscription', () => {
  const st = state([sub({ id: 'a', name: 'Dropbox', category: 'cloud-storage', amountMinor: 1000, usage: { lastUsed: '2026-09-01' } }), sub({ id: 'b', name: 'Google One', category: 'cloud-storage', amountMinor: 1000, usage: { rating: 5 } })]);
  const r = I.savingsOpportunities(st, ctx);
  ok(r.totalMonthly <= 1000, `total ${r.totalMonthly} should be ≤ 1000`);
});
test('achieved savings net of replacement', () => {
  const st = state([], { cancellations: [{ subName: 'X', date: '2026-11-09', monthlySavedMinor: 1000, replacementMonthlyMinor: 400, currency: 'USD' }] });
  const r = I.achievedSavings(st, ctx);
  eq(r.monthly.minor, 600); ok(r.accrued.minor > 550 && r.accrued.minor < 650);
});

/* Imports */
test('CSV parsing with quotes and semicolons', () => {
  eq(IM.parseCSV('a,b\n"x, y","he said ""hi"""\r\n').rows, [['a', 'b'], ['x, y', 'he said "hi"']]);
  eq(IM.parseCSV('d;e\n1;2\n').rows[1], ['1', '2']);
});
test('row validation reports errors', () => {
  const rows = [['Date', 'Description', 'Amount'], ['2026-01-05', 'NETFLIX.COM', '-15.49'], ['bad', 'X', '1'], ['2026-01-06', '', '-1'], ['2026-01-07', 'Y', 'abc']];
  const r = IM.validateRows(rows, IM.guessMapping(rows[0]), { defaultCurrency: 'USD' });
  eq(r.transactions.length, 1); eq(r.transactions[0].amountMinor, 1549); eq(r.errors.length, 3);
});
test('recurring detection finds monthly charge and amount change', () => {
  const tx = ['2026-01-05', '2026-02-05', '2026-03-05', '2026-04-04'].map((d, i) => ({ date: d, description: `NETFLIX.COM ${1000 + i}`, amountMinor: i < 3 ? 1549 : 1799, currency: 'USD' }))
    .concat([{ date: '2026-01-09', description: 'Coffee shop', amountMinor: 450, currency: 'USD' }, { date: '2026-03-20', description: 'Coffee shop', amountMinor: 380, currency: 'USD' }]);
  const det = IM.detectRecurring(tx);
  eq(det.length, 1); eq(det[0].frequency, 'monthly'); ok(det[0].amountChanged);
  const m = IM.matchDetections(det, [sub({ name: 'Netflix', amountMinor: 1549 })]);
  eq(m[0].kind, 'amount-changed');
});

/* Entitlements */
test('every feature is free', () => { ok(E.can('free', 'advisor')); ok(E.can('free', 'advancedReports')); eq(E.limit('free', 'subscriptions'), Infinity); });
test('device profiles keep data separate', () => {
  eq(AU.dataKeyFor({ provider: 'local' }), 'subscope.v1');
  eq(AU.dataKeyFor({ provider: 'local', pid: 'default' }), 'subscope.v1');
  eq(AU.dataKeyFor({ provider: 'local', pid: 'abc' }), 'subscope.v1:local:abc');
  eq(AU.dataKeyFor({ provider: 'google', sub: '42' }), 'subscope.v1:google:42');
  eq(AU.dataKeyFor(null), 'subscope.v1');
});

/* Advisor */
test('advisor answers from records with working', () => {
  const st = state([sub({ name: 'Netflix', amountMinor: 1500 }), sub({ name: 'Spotify', amountMinor: 1000 })]);
  const r = ask('How much am I spending on subscriptions annually?', st, ctx);
  ok(r.paragraphs[0].includes('$300.00'), r.paragraphs[0]); ok(r.calc.length > 0);
  const s2 = ask('How much would I save if I cancelled Spotify?', st, ctx);
  ok(s2.paragraphs[0].includes('$10.00'), s2.paragraphs[0]); eq(s2.refs.map((x) => x.name), ['Spotify']);
  const e = ask('anything', state([]), ctx);
  ok(e.paragraphs[0].includes('haven’t added'));
});

/* Auth */
const b64u = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const CID = '123456789-abcdef.apps.googleusercontent.com';
const now = 1_800_000_000;
const claims = { iss: 'https://accounts.google.com', aud: CID, sub: '1098765', email: 'pat@example.com', email_verified: true, name: 'Pät Ünïcode', exp: now + 3600, iat: now };
test('decodes Google ID token payload (base64url, unicode)', () => { eq(AU.decodeJwtPayload(`${b64u({ alg: 'RS256' })}.${b64u(claims)}.sig`).name, 'Pät Ünïcode'); });
test('accepts valid Google claims', () => { eq(AU.verifyGoogleClaims(claims, CID, now), { sub: '1098765', email: 'pat@example.com', name: 'Pät Ünïcode', picture: '' }); });
test('rejects wrong issuer, audience, expiry, unverified email', () => {
  const bad = (o) => { try { AU.verifyGoogleClaims({ ...claims, ...o }, CID, now); return false; } catch { return true; } };
  ok(bad({ iss: 'https://evil.example' }), 'issuer'); ok(bad({ aud: 'other.apps.googleusercontent.com' }), 'audience');
  ok(bad({ exp: now - 3600 }), 'expiry'); ok(bad({ email_verified: false }), 'email'); ok(bad({ sub: '' }), 'sub');
});
test('per-account data keys', () => { eq(AU.dataKeyFor(null), 'subscope.v1'); eq(AU.dataKeyFor({ provider: 'local' }), 'subscope.v1'); eq(AU.dataKeyFor({ provider: 'google', sub: '42' }), 'subscope.v1:google:42'); });
test('client id format check', () => { ok(AU.CLIENT_ID_PATTERN.test(CID)); ok(!AU.CLIENT_ID_PATTERN.test('GOCSPX-secret')); });

/* Tax, discount, refunds */
test('effective price: discount then tax, with expiry', () => {
  const s = sub({ amountMinor: 1000, discount: { type: 'percent', value: 20, until: '2026-12-31' }, taxPercent: 20 });
  eq(B.effectivePrice(s, '2026-12-15'), 960); // (10.00 − 20%) × 1.20
  eq(B.effectivePrice(s, '2027-01-15'), 1200); // discount ended
  eq(B.effectivePrice(sub({ amountMinor: 500, discount: { type: 'amount', amountMinor: 800 } }), '2026-01-01'), 0); // never negative
});
test('charges and totals use the effective price', () => {
  const s = sub({ amountMinor: 1000, taxPercent: 10, startDate: '2026-12-01' });
  eq(A.monthlyRecurring(state([s]), ctx).minor, 1100);
  eq(B.chargesBetween(s, '2026-12-01', '2026-12-31')[0].amountMinor, 1100);
});
test('refunds net off charges (partial and full)', () => {
  const s1 = sub({ id: 'r', amountMinor: 1000, startDate: '2026-10-01' });
  const st = state([s1], { payments: [{ subId: 'r', date: '2026-10-01', status: 'refunded', refundMinor: 400 }, { subId: 'r', date: '2026-11-01', status: 'refunded' }] });
  eq(A.monthlySeries(st, ctx, '2026-10', '2026-11').map((m) => m.minor), [600, 0]);
});

test('tax changes only apply from the change date', () => {
  const s0 = sub({ amountMinor: 1000, taxPercent: 10 });
  const s1 = { ...s0, taxHistory: B.nextTaxHistory(s0, 20, '2026-12-01'), taxPercent: 20 };
  eq([B.effectivePrice(s1, '2026-11-15'), B.effectivePrice(s1, '2026-12-01')], [1100, 1200]);
  const s2 = { ...s1, taxHistory: B.nextTaxHistory(s1, 5, '2026-12-01'), taxPercent: 5 }; // second change same day
  eq([B.effectivePrice(s2, '2026-11-15'), B.effectivePrice(s2, '2026-12-02')], [1100, 1050]);
  eq(B.nextTaxHistory(s0, 10, '2026-12-01'), []); // unchanged → no history
});
test('extra FX source fills gaps only; ECB wins', () => {
  const fx = FXM.mergeRates({ rates: { USD: 1.1, GBP: 0.85 }, date: '2026-12-10' }, { rates: { USD: 1.2, AED: 4, NGN: 1700 }, date: '2026-12-10' });
  eq([fx.rates.USD, fx.rates.AED, fx.rates.EUR], [1.1, 4, 1]);
  eq(fx.extraCodes, ['AED', 'NGN']);
  eq(FXM.convertMinor(400, 'AED', 'USD', fx), 110); // AED 4.00 → €1 → $1.10
  eq(FXM.mergeRates(null, { rates: { AED: 4 }, date: 'd' }).source, FXM.FX_EXTRA_SOURCE);
});

test('calendar export: events, reminders, escaping, folding', () => {
  const st = state([sub({ id: 'n', name: 'Netflix, Inc; HD', amountMinor: 1549, startDate: '2026-11-15' })]);
  const { text, count } = ICS.buildICS(st, ctx, { months: 3, remindDays: [0, 1, 7], stamp: '2026-12-10T08:00:00.000Z' });
  eq(count, 3); // Dec 15, Jan 15, Feb 15 within 3 months of 2026-12-10
  ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.endsWith('END:VCALENDAR\r\n'), 'envelope');
  ok(text.includes('DTSTART;VALUE=DATE:20261215') && text.includes('DTEND;VALUE=DATE:20261216'), 'all-day dates');
  ok(text.includes('UID:pay-n-2026-12-15@subscope'), 'stable UID');
  ok(text.includes('Netflix\\, Inc\\; HD'), 'escaped text');
  ok(text.includes('TRIGGER:PT9H') && text.includes('TRIGGER:-P0DT15H') && text.includes('TRIGGER:-P6DT15H'), 'alarm offsets');
  ok(text.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75), 'lines folded to 75 octets');
});

/* Goals */
test('reduce and cap goals', () => {
  const st = state([sub({ amountMinor: 8000 })], { goals: [
    { id: 'g1', name: 'Cut', type: 'reduce', targetMinor: 2000, currency: 'USD', baselineMinor: 9000 },
    { id: 'g2', name: 'Cap', type: 'cap', targetMinor: 10000, currency: 'USD' },
    { id: 'g3', name: 'Past', type: 'cap', targetMinor: 5000, currency: 'USD', deadline: '2026-01-01' } ] });
  const [r1, r2, r3] = I.goalProgress(st, ctx);
  eq([r1.achieved, Math.round(r1.pct), r1.met, r1.remaining], [1000, 50, false, 1000]);
  eq([r2.met, r2.remaining], [true, 0]);
  eq([r3.met, r3.overdue, r3.remaining], [false, true, 3000]);
});

/* Encryption */
test('vault round-trip, wrong passcode rejected, ciphertext hides data', async () => {
  const v = await V.createVault('correct horse', 1000);
  const blob = await V.seal(v, { secret: 'Netflix 15.49' });
  ok(!blob.includes('Netflix'), 'plaintext leaked');
  eq((await V.open(blob, 'correct horse')).data, { secret: 'Netflix 15.49' });
  let rejected = false; try { await V.open(blob, 'wrong pass'); } catch (e) { rejected = e.message === 'Incorrect passcode.'; }
  ok(rejected, 'wrong passcode accepted');
  const b2 = JSON.parse(blob); b2.ct = b2.ct.slice(0, -4) + (b2.ct.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  let tamper = false; try { await V.open(JSON.stringify(b2), 'correct horse'); } catch { tamper = true; }
  ok(tamper, 'tampering not detected');
});
test('fresh IV per save', async () => { const v = await V.createVault('abcdef12', 1000); ok(JSON.parse(await V.seal(v, {})).iv !== JSON.parse(await V.seal(v, {})).iv); });
test('weak passcodes rejected', () => { ok(V.passcodeProblem('123')); ok(V.passcodeProblem('123456')); ok(V.passcodeProblem('111111')); eq(V.passcodeProblem('tr0ub4dor'), null); });

/* PDF reports */
test('PDF has valid header, xref offsets and page count', () => {
  const rows = Array.from({ length: 120 }, (_, i) => [`2026-01-${String((i % 28) + 1).padStart(2, '0')}`, `Service ${i}`, '€12.99']);
  const bytes = PDF.buildReportPDF({ title: 'Test (report)', meta: ['Period: x'], header: ['Date', 'Subscription', 'Amount'], rows, total: { label: 'Total', value: '≈ ₹1,234.00' }, chart: [{ label: 'Jan', value: 5 }, { label: 'Feb', value: 9 }], notes: ['Note'] });
  const txt = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  ok(txt.startsWith('%PDF-1.4') && txt.trimEnd().endsWith('%%EOF'));
  const xref = Number(/startxref\n(\d+)/.exec(txt)[1]);
  ok(txt.slice(xref, xref + 4) === 'xref', 'startxref wrong');
  const offs = [...txt.slice(xref).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
  offs.forEach((o, i) => ok(txt.slice(o).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset wrong`));
  const pages = Number(/\/Count (\d+)/.exec(txt)[1]);
  ok(pages >= 2, 'long table should paginate');
  ok(txt.includes('(Test \\(report\\)) Tj'), 'parens escaped');
  ok(txt.includes('~ Rs 1,234.00'), 'symbols mapped');
});
test('WinAnsi mapping keeps Latin text and swaps unsupported symbols', () => {
  eq(PDF.toWinAnsi('Café €5 — ₩900 → ok'), 'Café \x805 \x97 KRW 900 -> ok');
  eq(PDF.toWinAnsi('日本'), '??');
});

/* Receipts, languages, providers */
test('receipt size formatting', () => { eq([RC.formatSize(500), RC.formatSize(2048), RC.formatSize(3 * 1024 * 1024)], ['500 B', '2 KB', '3.0 MB']); });
test('receipt files are encrypted at rest and survive passcode change', async () => {
  const k = 'subscope.test.' + Math.random().toString(36).slice(2);
  const v1 = await V.createVault('first-pass-1', 1000), v2 = await V.createVault('second-pass-2', 1000);
  const data = new TextEncoder().encode('RECEIPT-SECRET').buffer;
  await RC.saveFile(k, v1, 'r1', 'image/jpeg', data);
  let blocked = false; try { await RC.loadFile(k, null, 'r1'); } catch { blocked = true; }
  ok(blocked, 'encrypted receipt readable without key');
  eq(await (await RC.loadFile(k, v1, 'r1')).text(), 'RECEIPT-SECRET');
  eq(await RC.rekeyAll(k, v1, v2), { done: 1, failed: 0 });
  eq(await (await RC.loadFile(k, v2, 'r1')).text(), 'RECEIPT-SECRET');
  await RC.rekeyAll(k, v2, null);
  eq(await (await RC.loadFile(k, null, 'r1')).text(), 'RECEIPT-SECRET');
  await RC.deleteAllFor(k);
  eq(await RC.loadFile(k, null, 'r1'), null);
});
test('interface translations: every row complete, unknown text unchanged', () => {
  eq(L.t('Overview', 'es'), 'Resumen'); eq(L.t('Settings', 'hi'), 'सेटिंग्स'); eq(L.t('Netflix', 'de'), 'Netflix'); eq(L.t('Overview', 'en'), 'Overview');
  for (const lang of ['es', 'fr', 'de', 'pt', 'hi']) for (const k of ['Subscriptions', 'Download PDF', 'Receipts', 'Language']) ok(L.t(k, lang) && L.t(k, lang) !== 'undefined', `${lang}:${k}`);
});
test('provider directory: unique ids, https sites, known categories', () => {
  const cats = new Set(allCategories().map((c) => c.id));
  eq(new Set(PROVIDERS.map((p) => p.id)).size, PROVIDERS.length);
  ok(PROVIDERS.length >= 250);
  PROVIDERS.forEach((p) => { ok(p.website.startsWith('https://'), p.id); ok(cats.has(p.category), p.id + ' category'); });
});

test('appearance: explicit choices win, system follows the device', () => {
  eq(TH.resolvedTheme('dark'), 'dark'); eq(TH.resolvedTheme('light'), 'light');
  ok(['dark', 'light'].includes(TH.resolvedTheme('system')));
  for (const lang of ['es', 'fr', 'de', 'pt', 'hi']) for (const k of ['Appearance', 'Keyboard shortcuts', 'Undo']) ok(L.t(k, lang) !== k, `${lang}:${k}`);
});
test('keyboard shortcuts point at real pages', () => {
  const ids = ['overview', 'subscriptions', 'calendar', 'analytics', 'savings', 'reports', 'settings'];
  Object.values(GO).forEach(([id]) => ok(ids.includes(id), id));
  eq(new Set(Object.values(GO).map(([id]) => id)).size, Object.keys(GO).length);
});

/* Render */
await Promise.all(pending);
const pass = results.filter((r) => r.ok).length;
document.getElementById('summary').innerHTML = `<b class="${pass === results.length ? 'good' : 'bad'}">${pass} / ${results.length} passed</b>`;
document.getElementById('list').innerHTML = results.map((r) => `<li class="${r.ok ? 'good' : 'bad'}">${r.ok ? '✓' : '✗'} ${r.name}${r.ok ? '' : ` — <code>${r.err.replace(/</g, '&lt;')}</code>`}</li>`).join('');
window.__TEST_RESULTS__ = { pass, total: results.length, failures: results.filter((r) => !r.ok) };
