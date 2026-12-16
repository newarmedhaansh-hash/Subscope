// Local-first data store. All records live in this browser's localStorage under
// one versioned key; nothing is sent to any server. The shape mirrors the
// relational schema in supabase/schema.sql so a cloud sync adapter can be added.

import { isValidISO, todayISO, addMonths, addDays } from './core/dates.js';
import { isValidCurrency, toMinor } from './core/money.js';
import { FREQUENCIES, UNITS } from './core/billing.js';
import { limit } from './core/entitlements.js';
import { getSession, dataKeyFor, renameProfile } from './auth.js';
import * as Vault from './core/vault.js';
import * as Receipts from './core/receipts.js';

let KEY = dataKeyFor(getSession());
const listeners = new Set();
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function emptyState() {
  return {
    version: 1,
    profile: null,
    plan: 'premium',
    subscriptions: [],
    payments: [],
    cancellations: [],
    customCategories: [],
    customProviders: [],
    dismissedFindings: [],
    household: { name: '', members: [] },
    notifications: { read: [], dismissed: [] },
    imports: [],
    conversations: [],
    savedSimulations: [],
    goals: [],
    receipts: [],
    fx: null,
    audit: [],
    sampleData: false,
  };
}

// Encryption state: when an encrypted blob exists the store starts locked and
// holds no data until unlock() succeeds; the derived key lives only in memory.
let vault = null;
let locked = false;
let writeChain = Promise.resolve();
let pendingWrites = 0;
// Bumped whenever the key really changes (passcode on/off/changed, account switch),
// but NOT on lock — so a save queued just before locking still completes.
let vaultGen = 0;
const encKey = () => KEY + ':enc';

let state = load();

/** Point the store at the signed-in account's data (call after sign-in/out). */
export function switchAccount() {
  KEY = dataKeyFor(getSession());
  vault = null; vaultGen++;
  state = load();
  listeners.forEach((fn) => fn(state));
}

function load() {
  locked = !!localStorage.getItem(encKey());
  if (locked) return emptyState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyState();
    return { ...emptyState(), ...JSON.parse(raw) };
  } catch {
    return emptyState();
  }
}

function encMeta() { try { return JSON.parse(localStorage.getItem(encKey()) || 'null'); } catch { return null; } }

function persist() {
  if (locked) throw new Error('SUBSCOPE is locked. Unlock it to make changes.');
  if (vault) {
    const snapshot = state, v = vault, gen = vaultGen, key = encKey(), autoLockMin = encMeta()?.autoLockMin ?? 15;
    pendingWrites++;
    writeChain = writeChain.then(async () => {
      const blob = await Vault.seal(v, snapshot, { autoLockMin });
      if (gen === vaultGen) localStorage.setItem(key, blob);
    }).catch((e) => console.error('Encrypted save failed', e)).finally(() => { pendingWrites--; });
    return;
  }
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { console.error(e); throw new Error('Could not save — browser storage may be full or disabled.'); }
}

/* ------------ Encryption / passcode lock ------------ */

export const isEncrypted = () => !!localStorage.getItem(encKey());
export const isLocked = () => locked;
export const autoLockMinutes = () => encMeta()?.autoLockMin ?? 15;
export const flushWrites = () => writeChain;
export const hasPendingWrites = () => pendingWrites > 0;

export async function unlock(passcode) {
  const { data, vault: v } = await Vault.open(localStorage.getItem(encKey()), passcode);
  vault = v; locked = false;
  state = { ...emptyState(), ...data };
  listeners.forEach((fn) => fn(state));
}

export function lock() {
  if (!isEncrypted()) return;
  vault = null; locked = true; state = emptyState();
  listeners.forEach((fn) => fn(state));
}

export async function enableEncryption(passcode, autoLockMin = 15) {
  const problem = Vault.passcodeProblem(passcode);
  if (problem) throw new Error(problem);
  const v = await Vault.createVault(passcode);
  const blob = await Vault.seal(v, state, { autoLockMin });
  await Receipts.rekeyAll(KEY, null, v);
  localStorage.setItem(encKey(), blob);
  localStorage.removeItem(KEY); // remove the readable copy
  vault = v; vaultGen++;
  commit(() => {}, 'security.encryption_enabled');
}

export async function changePasscode(oldPass, newPass) {
  const problem = Vault.passcodeProblem(newPass);
  if (problem) throw new Error(problem);
  await Vault.open(localStorage.getItem(encKey()), oldPass); // verifies the old passcode
  await writeChain;
  const v = await Vault.createVault(newPass);
  await Receipts.rekeyAll(KEY, vault, v);
  localStorage.setItem(encKey(), await Vault.seal(v, state, { autoLockMin: autoLockMinutes() }));
  vault = v; vaultGen++;
  commit(() => {}, 'security.passcode_changed');
}

export async function disableEncryption(passcode) {
  await Vault.open(localStorage.getItem(encKey()), passcode);
  await writeChain;
  await Receipts.rekeyAll(KEY, vault, null);
  vault = null; vaultGen++;
  localStorage.setItem(KEY, JSON.stringify(state));
  localStorage.removeItem(encKey());
  commit(() => {}, 'security.encryption_disabled');
}

export async function setAutoLock(min) {
  await writeChain;
  const v = vault;
  if (!v) return;
  localStorage.setItem(encKey(), await Vault.seal(v, state, { autoLockMin: min }));
}

/** Erase an encrypted account whose passcode was forgotten. */
export function eraseLockedData() {
  Receipts.deleteAllFor(KEY);
  localStorage.removeItem(encKey());
  localStorage.removeItem(KEY);
  vault = null; vaultGen++; locked = false; state = emptyState();
  listeners.forEach((fn) => fn(state));
}

export const getState = () => state;
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function commit(mutator, auditAction, detail) {
  const next = structuredClone(state);
  mutator(next);
  if (auditAction) {
    next.audit.unshift({ id: uid(), at: new Date().toISOString(), action: auditAction, detail: detail || '' });
    next.audit = next.audit.slice(0, 500);
  }
  state = next;
  persist();
  listeners.forEach((fn) => fn(state));
}

export const today = () => todayISO(state.profile?.timeZone);

/* ------------ Profile ------------ */

export function saveProfile(profile) {
  commit((s) => {
    s.profile = { notifications: defaultNotificationPrefs(), goals: [], ...s.profile, ...profile, updatedAt: new Date().toISOString() };
    if (!s.profile.createdAt) s.profile.createdAt = new Date().toISOString();
    if (!s.household.members.length) s.household.members = [{ id: 'me', name: s.profile.name || 'You', role: 'owner', email: '', status: 'active' }];
    else s.household.members = s.household.members.map((m) => (m.id === 'me' ? { ...m, name: s.profile.name || m.name } : m));
  }, 'profile.updated');
  const ses = getSession();
  if (ses?.provider === 'local' && profile.name) renameProfile(ses.pid || 'default', profile.name);
}

export function defaultNotificationPrefs() {
  return { upcoming: true, trial: true, renewal: true, priceIncrease: true, failed: true, unusual: true, leadDays: [3, 1], inApp: true, email: false };
}

export function setPlan(plan) { commit((s) => { s.plan = plan; }, 'plan.changed', plan); }

/* ------------ Validation ------------ */

export function validateSubscription(d) {
  const e = {};
  if (!d.name || !d.name.trim()) e.name = 'Name is required.';
  else if (d.name.length > 80) e.name = 'Keep the name under 80 characters.';
  if (!isValidCurrency(d.currency)) e.currency = 'Choose a valid currency.';
  if (d.amountMinor === null || d.amountMinor === undefined || !Number.isFinite(d.amountMinor)) e.amount = 'Enter a valid price.';
  else if (d.amountMinor < 0) e.amount = 'Price cannot be negative.';
  else if (d.amountMinor > 1e11) e.amount = 'That price looks too large.';
  if (!FREQUENCIES[d.frequency]) e.frequency = 'Choose a billing frequency.';
  if (d.frequency === 'custom') {
    if (!UNITS[d.intervalUnit]) e.interval = 'Choose an interval unit.';
    if (!Number.isInteger(d.intervalCount) || d.intervalCount < 1 || d.intervalCount > 120) e.interval = 'Interval must be a whole number between 1 and 120.';
  }
  if (!isValidISO(d.startDate)) e.startDate = 'Enter a valid first billing date.';
  if (d.trialEndDate && !isValidISO(d.trialEndDate)) e.trialEndDate = 'Invalid date.';
  if (d.status === 'trial' && !d.trialEndDate) e.trialEndDate = 'Trials need an end date.';
  if (d.cancelDeadline && !isValidISO(d.cancelDeadline)) e.cancelDeadline = 'Invalid date.';
  if (!d.category) e.category = 'Choose a category.';
  if ((d.notes || '').length > 2000) e.notes = 'Notes are limited to 2000 characters.';
  return e;
}

/* ------------ Subscriptions ------------ */

export function addSubscription(data) {
  const active = state.subscriptions.filter((s) => s.status !== 'archived').length;
  const max = limit(state.plan, 'subscriptions');
  if (active >= max) throw new Error(`SUBSCOPE can track up to ${max} active subscriptions.`);
  const errors = validateSubscription(data);
  if (Object.keys(errors).length) throw Object.assign(new Error('Please fix the highlighted fields.'), { fields: errors });
  const sub = { id: uid(), status: 'active', pauses: [], priceHistory: [], usage: {}, ownerId: 'me', shared: false, private: false, ...data, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  commit((s) => { s.subscriptions.push(sub); }, 'subscription.created', sub.name);
  return sub;
}

/** Update fields. If the price changes, a price-history entry is recorded. */
export function updateSubscription(id, patch, priceMeta) {
  const cur = state.subscriptions.find((s) => s.id === id);
  if (!cur) throw new Error('Subscription not found.');
  const merged = { ...cur, ...patch };
  const errors = validateSubscription(merged);
  if (Object.keys(errors).length) throw Object.assign(new Error('Please fix the highlighted fields.'), { fields: errors });
  commit((s) => {
    const sub = s.subscriptions.find((x) => x.id === id);
    if (patch.amountMinor !== undefined && patch.amountMinor !== cur.amountMinor && (patch.currency || cur.currency) === cur.currency) {
      sub.priceHistory = [...(sub.priceHistory || []), {
        id: uid(), effectiveDate: priceMeta?.effectiveDate || today(), oldMinor: cur.amountMinor, newMinor: patch.amountMinor,
        frequency: merged.frequency, source: priceMeta?.source || 'user', note: priceMeta?.note || '', recordedAt: new Date().toISOString(),
      }];
    }
    Object.assign(sub, patch, { updatedAt: new Date().toISOString() });
  }, 'subscription.updated', cur.name);
}

/** Status transitions keep history: billing stops at the effective date but past records remain. */
export function setStatus(id, status, date = today()) {
  const cur = state.subscriptions.find((s) => s.id === id);
  if (!cur) return;
  commit((s) => {
    const sub = s.subscriptions.find((x) => x.id === id);
    const prev = sub.status;
    sub.pauses = sub.pauses || [];
    if (status === 'paused') sub.pauses.push({ from: date, to: null });
    if (prev === 'paused' && status !== 'paused') { const open = sub.pauses.find((p) => !p.to); if (open) open.to = date; }
    if (status === 'cancelled' || status === 'archived') { if (!sub.endDate) sub.endDate = date; }
    if ((status === 'active' || status === 'trial') && sub.endDate) {
      // Reactivation: treat the gap as a pause so no phantom charges appear.
      sub.pauses.push({ from: sub.endDate, to: date });
      sub.endDate = null;
    }
    sub.status = status;
    sub.statusChangedAt = date;
    sub.updatedAt = new Date().toISOString();
  }, `subscription.${status}`, cur.name);
}

// Deletes a subscription and returns an undo function. Receipt files are only
// removed once the undo window has passed (or the page is closed).
export const UNDO_MS = 10000;
export function deleteSubscription(id) {
  const cur = state.subscriptions.find((s) => s.id === id);
  if (!cur) return () => false;
  const saved = {
    sub: structuredClone(cur),
    payments: structuredClone(state.payments.filter((p) => p.subId === id)),
    receipts: structuredClone((state.receipts || []).filter((x) => x.subId === id)),
  };
  const key = KEY;
  commit((s) => {
    s.subscriptions = s.subscriptions.filter((x) => x.id !== id);
    s.payments = s.payments.filter((p) => p.subId !== id);
    s.receipts = (s.receipts || []).filter((x) => x.subId !== id);
  }, 'subscription.deleted', cur.name);
  let settled = false;
  const purge = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    window.removeEventListener('pagehide', purge);
    for (const f of saved.receipts) Receipts.deleteFile(key, f.id).catch(() => {});
  };
  const timer = setTimeout(purge, UNDO_MS + 2000);
  window.addEventListener('pagehide', purge);
  return function undo() {
    if (settled || locked || KEY !== key) return false;
    settled = true;
    clearTimeout(timer);
    window.removeEventListener('pagehide', purge);
    commit((s) => {
      if (!s.subscriptions.some((x) => x.id === id)) s.subscriptions.push(saved.sub);
      s.payments.push(...saved.payments.filter((p) => !s.payments.some((q) => q.id === p.id)));
      s.receipts = [...(s.receipts || []), ...saved.receipts.filter((r) => !(s.receipts || []).some((q) => q.id === r.id))];
    }, 'subscription.restored', cur.name);
    return true;
  };
}

// Same provider, or same name, among subscriptions you still pay for.
export function findDuplicates(data, ignoreId = null) {
  const name = (data.name || '').trim().toLowerCase();
  return state.subscriptions.filter((x) => x.id !== ignoreId && ['active', 'trial', 'paused'].includes(x.status)
    && ((data.providerId && x.providerId === data.providerId) || (name && x.name.trim().toLowerCase() === name)));
}

export function recordPayment(subId, date, status, amountMinor) {
  commit((s) => {
    s.payments = s.payments.filter((p) => !(p.subId === subId && p.date === date));
    if (status === 'refunded') s.payments.push({ id: uid(), subId, date, status, refundMinor: amountMinor ?? undefined, recordedAt: new Date().toISOString() });
    else if (status) s.payments.push({ id: uid(), subId, date, status, amountMinor: amountMinor ?? undefined, recordedAt: new Date().toISOString() });
  }, 'payment.recorded', `${subId} ${date} ${status || 'cleared'}`);
}

export function updateUsage(subId, usage) {
  commit((s) => {
    const sub = s.subscriptions.find((x) => x.id === subId);
    sub.usage = { ...sub.usage, ...usage, updatedAt: new Date().toISOString() };
  }, 'usage.updated', subId);
}

export function addCancellation(rec) {
  commit((s) => { s.cancellations.push({ id: uid(), recordedAt: new Date().toISOString(), ...rec }); }, 'savings.recorded', rec.subName);
}
export function removeCancellation(id) { commit((s) => { s.cancellations = s.cancellations.filter((c) => c.id !== id); }, 'savings.removed'); }

export function dismissFinding(id, undo = false) {
  commit((s) => {
    s.dismissedFindings = undo ? s.dismissedFindings.filter((x) => x !== id) : [...new Set([...s.dismissedFindings, id])];
  }, undo ? 'finding.restored' : 'finding.dismissed', id);
}

/* ------------ Savings goals ------------ */

/* ------------ Receipts (files live in IndexedDB; only metadata is in state) ------------ */

export async function addReceipt(subId, file, date, note = '') {
  if (locked) throw new Error('SUBSCOPE is locked.');
  if (!isValidISO(date)) throw new Error('Choose a valid receipt date.');
  const { type, bytes } = await Receipts.prepareFile(file);
  const id = uid();
  await Receipts.saveFile(KEY, vault, id, type, bytes);
  let name = (file.name || 'receipt').slice(0, 120);
  if (type === 'image/jpeg' && !/\.jpe?g$/i.test(name)) name = name.replace(/\.[a-z0-9]{1,5}$/i, '') + '.jpg';
  commit((s) => { s.receipts = [...(s.receipts || []), { id, subId, date, name, note: String(note).slice(0, 200), type, size: bytes.byteLength, addedAt: new Date().toISOString() }]; }, 'receipt.added', name);
  return id;
}

export const loadReceipt = (id) => Receipts.loadFile(KEY, vault, id);

export async function removeReceipt(id) {
  await Receipts.deleteFile(KEY, id);
  commit((s) => { s.receipts = (s.receipts || []).filter((x) => x.id !== id); }, 'receipt.removed', id);
}

export function addGoal(g) {
  if (!g.name || !g.name.trim()) throw new Error('Give the goal a name.');
  if (!['reduce', 'cap'].includes(g.type)) throw new Error('Choose a goal type.');
  if (!Number.isFinite(g.targetMinor) || g.targetMinor <= 0) throw new Error('Enter a target amount above zero.');
  if (g.deadline && !isValidISO(g.deadline)) throw new Error('Enter a valid target date.');
  commit((s) => { s.goals = [...(s.goals || []), { id: uid(), createdAt: new Date().toISOString(), createdOn: today(), ...g, name: g.name.trim().slice(0, 60) }]; }, 'goal.created', g.name);
}
export function removeGoal(id) { commit((s) => { s.goals = (s.goals || []).filter((x) => x.id !== id); }, 'goal.removed', id); }

export function addCustomCategory(label) {
  const id = 'custom-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  if (state.customCategories.some((c) => c.id === id)) return id;
  commit((s) => { s.customCategories.push({ id, label: label.trim().slice(0, 40) }); }, 'category.created', label);
  return id;
}
export function removeCustomCategory(id) {
  commit((s) => { s.customCategories = s.customCategories.filter((c) => c.id !== id); s.subscriptions.forEach((x) => { if (x.category === id) x.category = 'software'; }); }, 'category.removed', id);
}

/* ------------ Household ------------ */

export function addMember(m) {
  const max = limit(state.plan, 'householdMembers');
  if (state.household.members.length >= max) throw new Error(`A household can have up to ${max} members.`);
  commit((s) => { s.household.members.push({ id: uid(), status: 'local', ...m }); }, 'household.member_added', m.name);
}
export function updateMember(id, patch) { commit((s) => { Object.assign(s.household.members.find((m) => m.id === id), patch); }, 'household.member_updated', id); }
export function removeMember(id) {
  commit((s) => {
    s.household.members = s.household.members.filter((m) => m.id !== id);
    s.subscriptions.forEach((x) => { if (x.ownerId === id) x.ownerId = 'me'; });
  }, 'household.member_removed', id);
}
export function setHouseholdName(name) { commit((s) => { s.household.name = name; }, 'household.renamed', name); }

/* ------------ Notifications / imports / advisor / fx ------------ */

export function markNotifications(keys, field = 'read') {
  commit((s) => { s.notifications[field] = [...new Set([...s.notifications[field], ...keys])].slice(-2000); });
}
export function saveImport(rec) { commit((s) => { s.imports.unshift({ id: uid(), at: new Date().toISOString(), ...rec }); s.imports = s.imports.slice(0, 20); }, 'import.saved', rec.fileName); }
export function updateImport(id, patch) { commit((s) => { Object.assign(s.imports.find((i) => i.id === id), patch); }); }
export function removeImport(id) { commit((s) => { s.imports = s.imports.filter((i) => i.id !== id); }, 'import.removed'); }
export function saveConversation(messages) { commit((s) => { s.conversations = [{ id: 'main', updatedAt: new Date().toISOString(), messages: messages.slice(-100) }]; }); }
export function setFx(fx) { commit((s) => { s.fx = fx; }, 'fx.refreshed', `${fx.rateDate}`); }

/* ------------ Data management ------------ */

// Remembered per profile so SUBSCOPE can remind you when a backup is overdue.
export function markBackedUp() { commit((s) => { s.lastBackupAt = new Date().toISOString(); }, 'data.backed_up'); }

export function exportData() {
  return JSON.stringify({ exportedAt: new Date().toISOString(), app: 'SUBSCOPE', ...state }, null, 2);
}

/** Passcode-protected backup for moving data to another device. */
export async function exportEncrypted(passcode) {
  const problem = Vault.passcodeProblem(passcode);
  if (problem) throw new Error(problem);
  const v = await Vault.createVault(passcode);
  const blob = JSON.parse(await Vault.seal(v, JSON.parse(exportData())));
  return JSON.stringify({ app: 'SUBSCOPE', encryptedBackup: true, exportedAt: new Date().toISOString(), ...blob });
}

export const isEncryptedBackup = (json) => { try { return JSON.parse(json).encryptedBackup === true; } catch { return false; } };

export async function importEncrypted(json, passcode) {
  const { data } = await Vault.open(json, passcode);
  importData(JSON.stringify(data));
}

export function importData(json) {
  const parsed = JSON.parse(json);
  if (parsed.app !== 'SUBSCOPE' || !Array.isArray(parsed.subscriptions)) throw new Error('This file is not a SUBSCOPE export.');
  const { exportedAt, app, ...rest } = parsed;
  for (const s of rest.subscriptions) {
    const e = validateSubscription(s);
    if (Object.keys(e).length) throw new Error(`Subscription "${s.name || '?'}" is invalid: ${Object.values(e)[0]}`);
  }
  commit((s) => { Object.assign(s, emptyState(), rest); }, 'data.imported');
}

export function deleteAllData() {
  Receipts.deleteAllFor(KEY);
  localStorage.removeItem(KEY);
  localStorage.removeItem(encKey());
  vault = null; vaultGen++; locked = false;
  state = emptyState();
  listeners.forEach((fn) => fn(state));
}

/* ------------ Sample data (clearly labelled) ------------ */

export function loadSampleData() {
  const t = today();
  const back = (m, d = 0) => addDays(addMonths(t, -m), d);
  const cur = state.profile?.currency || 'USD';
  const p = (v) => toMinor(v, cur);
  const mk = (o) => ({ id: uid(), status: 'active', pauses: [], priceHistory: [], usage: {}, ownerId: 'me', shared: false, private: false, currency: cur, sample: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...o });
  const subs = [
    mk({ name: 'Netflix', providerId: 'netflix', category: 'video-streaming', amountMinor: p('15.49'), frequency: 'monthly', startDate: back(14, 3), paymentMethod: 'Credit card', usage: { lastUsed: addDays(t, -2), usesPerMonth: 14, hoursPerMonth: 22, rating: 4, importance: 3 }, priceHistory: [{ id: uid(), effectiveDate: back(5, 3), oldMinor: p('13.49'), newMinor: p('15.49'), frequency: 'monthly', source: 'user', note: 'Sample price change' }] }),
    mk({ name: 'Disney+', providerId: 'disney-plus', category: 'video-streaming', amountMinor: p('9.99'), frequency: 'monthly', startDate: back(8, 11), paymentMethod: 'Credit card', usage: { lastUsed: addDays(t, -52), usesPerMonth: 1, rating: 2, importance: 1 } }),
    mk({ name: 'Spotify', providerId: 'spotify', category: 'music-streaming', amountMinor: p('11.99'), frequency: 'monthly', startDate: back(30, 18), paymentMethod: 'PayPal', usage: { lastUsed: t, usesPerMonth: 30, hoursPerMonth: 40, rating: 5, importance: 5 }, priceHistory: [{ id: uid(), effectiveDate: back(3, 18), oldMinor: p('10.99'), newMinor: p('11.99'), frequency: 'monthly', source: 'user', note: 'Sample price change' }] }),
    mk({ name: 'Google One', providerId: 'google-one', category: 'cloud-storage', amountMinor: p('29.99'), frequency: 'yearly', startDate: back(23, 26), paymentMethod: 'Debit card', altPlan: null, usage: { usesPerMonth: 8, rating: 3 } }),
    mk({ name: 'Dropbox', providerId: 'dropbox', category: 'cloud-storage', amountMinor: p('11.99'), frequency: 'monthly', startDate: back(19, 6), paymentMethod: 'Credit card', altPlan: { frequency: 'yearly', amountMinor: p('119.88') }, usage: { lastUsed: addDays(t, -40), usesPerMonth: 2, rating: 2 } }),
    mk({ name: 'ChatGPT Plus', providerId: 'chatgpt', category: 'ai-services', amountMinor: p('20.00'), frequency: 'monthly', startDate: back(9, 9), paymentMethod: 'Credit card', usage: { lastUsed: addDays(t, -1), usesPerMonth: 40, rating: 5, importance: 4 } }),
    mk({ name: 'Gym membership', category: 'gym', amountMinor: p('45.00'), frequency: 'monthly', startDate: back(11, 1), paymentMethod: 'Bank transfer / direct debit', usage: { lastUsed: addDays(t, -4), usesPerMonth: 9, rating: 4 } }),
    mk({ name: 'Notion', providerId: 'notion', category: 'productivity', amountMinor: p('96.00'), frequency: 'yearly', startDate: addDays(back(12), 20), paymentMethod: 'Credit card' }),
    mk({ name: 'Duolingo', providerId: 'duolingo', category: 'online-learning', amountMinor: p('12.99'), frequency: 'monthly', status: 'trial', startDate: addDays(t, 6), trialEndDate: addDays(t, 6), paymentMethod: 'App store billing' }),
    mk({ name: 'Mobile plan', category: 'mobile', amountMinor: p('30.00'), frequency: 'monthly', startDate: back(26, 24), paymentMethod: 'Bank transfer / direct debit' }),
    mk({ name: 'Weekly meal kit', category: 'food-delivery', amountMinor: p('8.50'), frequency: 'weekly', startDate: back(2, 2), paymentMethod: 'Credit card', status: 'paused', pauses: [{ from: addDays(t, -10), to: null }] }),
  ];
  commit((s) => {
    s.subscriptions = s.subscriptions.filter((x) => !x.sample).concat(subs);
    s.sampleData = true;
  }, 'sample.loaded');
}

export function clearSampleData() {
  commit((s) => {
    const ids = new Set(s.subscriptions.filter((x) => x.sample).map((x) => x.id));
    s.subscriptions = s.subscriptions.filter((x) => !x.sample);
    s.payments = s.payments.filter((p) => !ids.has(p.subId));
    s.cancellations = s.cancellations.filter((c) => !ids.has(c.subId));
    s.sampleData = false;
  }, 'sample.cleared');
}
