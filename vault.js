// Encryption at rest using the browser's built-in Web Crypto API (free, no
// libraries). A passcode is stretched with PBKDF2-SHA-256 into an AES-256-GCM
// key; each save uses a fresh random IV. The passcode and key are never stored —
// only the salt, iteration count, IV and ciphertext. A wrong passcode fails the
// GCM authentication check, so tampering is also detected.

export const PBKDF2_ITERATIONS = 310000;
export const MIN_PASSCODE = 6;

const enc = new TextEncoder();
const dec = new TextDecoder();
const toB64 = (buf) => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function randomBytes(n) { return crypto.getRandomValues(new Uint8Array(n)); }

export async function deriveKey(passcode, salt, iterations = PBKDF2_ITERATIONS) {
  const base = await crypto.subtle.importKey('raw', enc.encode(passcode.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Create a new vault key with a fresh salt. */
export async function createVault(passcode, iterations = PBKDF2_ITERATIONS) {
  const salt = randomBytes(16);
  return { key: await deriveKey(passcode, salt, iterations), salt: toB64(salt), iterations };
}

export async function seal(vault, obj, extra = {}) {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, enc.encode(JSON.stringify(obj)));
  return JSON.stringify({ v: 1, alg: 'PBKDF2-SHA256/AES-256-GCM', salt: vault.salt, iterations: vault.iterations, iv: toB64(iv), ct: toB64(ct), ...extra });
}

/** Open a sealed blob with a passcode. Throws "Incorrect passcode." on failure. */
export async function open(blobJSON, passcode) {
  const blob = JSON.parse(blobJSON);
  if (blob.v !== 1) throw new Error('Unsupported encrypted data format.');
  const key = await deriveKey(passcode, fromB64(blob.salt), blob.iterations);
  let pt;
  try { pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(blob.iv) }, key, fromB64(blob.ct)); }
  catch { throw new Error('Incorrect passcode.'); }
  return { data: JSON.parse(dec.decode(pt)), vault: { key, salt: blob.salt, iterations: blob.iterations }, meta: blob };
}

export function passcodeProblem(p) {
  if (!p || p.length < MIN_PASSCODE) return `Use at least ${MIN_PASSCODE} characters.`;
  if (/^(\d)\1+$/.test(p) || ['123456', '1234567', '12345678', 'password', 'qwerty', '000000', '654321'].includes(p.toLowerCase())) return 'That passcode is too easy to guess.';
  return null;
}
