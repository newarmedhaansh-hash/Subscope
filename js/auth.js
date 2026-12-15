// Sign-in. The default is device profiles: each person on this device creates a
// named profile (no setup, no internet) and can protect it with a passcode, which
// encrypts that profile's data. Optionally, Google sign-in uses Google Identity Services (free): the user signs in
// in Google's own popup and Google returns a signed ID token. SUBSCOPE checks the
// token's claims, keeps only the account id, name, email and picture, and uses
// the account id to keep each person's data separate on this device. The raw
// token is never stored.
//
// Without a backend there is no server-side token verification and data is not
// encrypted, so this identifies whose data to show on a shared device — it is not
// protection against someone with access to the browser's storage.

const CONFIG_KEY = 'subscope.config';
const SESSION_KEY = 'subscope.session';
const SESSION_DAYS = 30;
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

export const CLIENT_ID_PATTERN = /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/;

/* ---------------- Config ---------------- */

export function getConfig() {
  try { return JSON.parse(localStorage.getItem(CONFIG_KEY)) || {}; } catch { return {}; }
}
export function setGoogleClientId(id) {
  const v = (id || '').trim();
  if (v && !CLIENT_ID_PATTERN.test(v)) throw new Error('That doesn’t look like a Google OAuth client ID (it ends in .apps.googleusercontent.com).');
  localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...getConfig(), googleClientId: v || null }));
}
export const googleConfigured = () => !!getConfig().googleClientId;

/* ---------------- Session ---------------- */

export function getSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (!s || !s.provider) return null;
    if (s.expiresAt && Date.parse(s.expiresAt) < Date.now()) { localStorage.removeItem(SESSION_KEY); return null; }
    return s;
  } catch { return null; }
}

function setSession(s) {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ ...s, signedInAt: new Date().toISOString(), expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5).toISOString() }));
}

/* ---------------- Device profiles ---------------- */

const PROFILES_KEY = 'subscope.profiles';
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const saveProfiles = (list) => localStorage.setItem(PROFILES_KEY, JSON.stringify(list));

function legacyName() {
  try { return JSON.parse(localStorage.getItem('subscope.v1'))?.profile?.name || ''; } catch { return ''; }
}

/** Profiles on this device. Data saved before profiles existed appears as "default". */
export function listProfiles() {
  let list;
  try { list = JSON.parse(localStorage.getItem(PROFILES_KEY)) || []; } catch { list = []; }
  const legacy = localStorage.getItem('subscope.v1') || localStorage.getItem('subscope.v1:enc');
  if (legacy && !list.some((p) => p.id === 'default')) {
    list.push({ id: 'default', name: legacyName() || 'My profile', createdAt: new Date().toISOString() });
    saveProfiles(list);
  }
  return list.sort((a, b) => (b.lastUsed || '').localeCompare(a.lastUsed || ''));
}

export function createProfile(name) {
  const n = String(name || '').trim().slice(0, 40);
  if (!n) throw new Error('Enter a name for the profile.');
  const list = listProfiles();
  if (list.length >= 20) throw new Error('This device already has 20 profiles.');
  if (list.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new Error('A profile with that name already exists.');
  // The first profile on a fresh device uses the original storage key.
  const p = { id: list.length || localStorage.getItem('subscope.v1') ? newId() : 'default', name: n, createdAt: new Date().toISOString() };
  saveProfiles([...list, p]);
  return p;
}

export function openProfile(id) {
  const list = listProfiles();
  const p = list.find((x) => x.id === id);
  if (!p) throw new Error('That profile no longer exists.');
  p.lastUsed = new Date().toISOString();
  saveProfiles(list);
  setSession({ provider: 'local', pid: p.id, name: p.name });
}

export function renameProfile(id, name) {
  const n = String(name || '').trim().slice(0, 40);
  if (!n) return;
  const list = listProfiles();
  const p = list.find((x) => x.id === id);
  if (!p || p.name === n) return;
  p.name = n; saveProfiles(list);
  const ses = getSession();
  if (ses?.provider === 'local' && (ses.pid || 'default') === id) localStorage.setItem(SESSION_KEY, JSON.stringify({ ...ses, name: n }));
}

export function removeProfile(id) { saveProfiles(listProfiles().filter((p) => p.id !== id)); }

export const isProfileLocked = (id) => !!localStorage.getItem(dataKeyFor({ provider: 'local', pid: id }) + ':enc');

/** Kept for older callers: opens (or creates) the default profile. */
export function startLocalSession() {
  if (!listProfiles().some((p) => p.id === 'default')) saveProfiles([...listProfiles(), { id: 'default', name: 'My profile', createdAt: new Date().toISOString() }]);
  openProfile('default');
}

export function signOut() {
  const s = getSession();
  localStorage.removeItem(SESSION_KEY);
  try { if (s?.provider === 'google' && window.google?.accounts?.id) window.google.accounts.id.disableAutoSelect(); } catch { /* ignore */ }
}

/** Storage key for the signed-in account's data. Local profile keeps the original key. */
export function dataKeyFor(session) {
  if (session?.provider === 'google' && session.sub) return `subscope.v1:google:${session.sub}`;
  if (session?.provider === 'local' && session.pid && session.pid !== 'default') return `subscope.v1:local:${session.pid}`;
  return 'subscope.v1';
}

/** Accounts that have data on this device (for the sign-in screen). */
export function knownAccounts() {
  try { return JSON.parse(localStorage.getItem('subscope.accounts')) || []; } catch { return []; }
}
function rememberAccount(a) {
  const list = knownAccounts().filter((x) => !(x.provider === a.provider && x.sub === a.sub));
  list.unshift({ provider: a.provider, sub: a.sub, name: a.name, email: a.email, picture: a.picture, lastUsed: new Date().toISOString() });
  localStorage.setItem('subscope.accounts', JSON.stringify(list.slice(0, 10)));
}
export function forgetAccount(provider, sub) {
  localStorage.setItem('subscope.accounts', JSON.stringify(knownAccounts().filter((x) => !(x.provider === provider && x.sub === sub))));
}

/* ---------------- Google ID token ---------------- */

export function decodeJwtPayload(jwt) {
  const parts = String(jwt).split('.');
  if (parts.length !== 3) throw new Error('Malformed sign-in token.');
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(parts[1].length / 4) * 4, '=');
  const json = decodeURIComponent(atob(b64).split('').map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
  return JSON.parse(json);
}

/** Check the claims Google documents for ID tokens. Returns the profile or throws. */
export function verifyGoogleClaims(claims, clientId, nowSec = Math.floor(Date.now() / 1000)) {
  if (!GOOGLE_ISSUERS.includes(claims.iss)) throw new Error('Token was not issued by Google.');
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new Error('Token was issued for a different app.');
  if (!claims.exp || claims.exp < nowSec - 60) throw new Error('Sign-in token has expired. Please try again.');
  if (claims.iat && claims.iat > nowSec + 300) throw new Error('Sign-in token is not yet valid.');
  if (!claims.sub) throw new Error('Token has no account id.');
  if (claims.email && claims.email_verified === false) throw new Error('Your Google email address is not verified.');
  return { sub: String(claims.sub), email: claims.email || '', name: claims.name || claims.given_name || '', picture: claims.picture || '' };
}

export function completeGoogleSignIn(credential) {
  const clientId = getConfig().googleClientId;
  const profile = verifyGoogleClaims(decodeJwtPayload(credential), clientId);
  const session = { provider: 'google', ...profile };
  setSession(session);
  rememberAccount(session);
  return session;
}

let gisLoading = null;
export function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error('Google sign-in failed to initialise.')));
    s.onerror = () => { gisLoading = null; reject(new Error('Couldn’t reach Google. Check your internet connection.')); };
    document.head.appendChild(s);
  });
  return gisLoading;
}

/** Render Google's official button into `el`. onSuccess(session) / onError(message). */
export async function renderGoogleButton(el, { onSuccess, onError, width = 300 }) {
  const clientId = getConfig().googleClientId;
  if (!clientId) throw new Error('Google sign-in is not set up.');
  const google = await loadGoogle();
  google.accounts.id.initialize({
    client_id: clientId,
    callback: (resp) => {
      try { onSuccess(completeGoogleSignIn(resp.credential)); }
      catch (e) { onError(e.message); }
    },
    ux_mode: 'popup',
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width });
}
