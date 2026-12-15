// Receipt files (photos and PDFs) kept on this device in IndexedDB — browser
// storage that can hold far more than localStorage. Nothing is uploaded.
// When the passcode lock is on, each file is encrypted with the same in-memory
// AES-256-GCM key as the rest of the data, so receipts are unreadable at rest.

const DB_NAME = 'subscope-files';
const STORE = 'receipts';
export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const ACCEPT = 'image/*,application/pdf';

let dbPromise = null;
function db() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in globalThis)) { reject(new Error('This browser cannot store files.')); return; }
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('Could not open file storage.'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

async function run(mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error || new Error('File storage error.'));
    t.onabort = () => reject(t.error || new Error('File storage was full or blocked.'));
  });
}

const fileKey = (dataKey, id) => `${dataKey}::${id}`;

async function encrypt(vault, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault.key, bytes);
  return { iv, data };
}

async function decrypt(vault, rec) {
  try { return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, vault.key, rec.data); }
  catch { throw new Error('This receipt could not be decrypted.'); }
}

/** Save raw bytes for receipt `id`. `vault` may be null (no passcode lock). */
export async function saveFile(dataKey, vault, id, type, bytes) {
  const rec = vault ? { enc: true, type, ...(await encrypt(vault, bytes)) } : { enc: false, type, data: bytes };
  await run('readwrite', (s) => s.put(rec, fileKey(dataKey, id)));
}

/** Load receipt `id` as a Blob, or null if the file is not on this device. */
export async function loadFile(dataKey, vault, id) {
  const rec = await run('readonly', (s) => s.get(fileKey(dataKey, id)));
  if (!rec) return null;
  if (rec.enc && !vault) throw new Error('Unlock SUBSCOPE to view this receipt.');
  const bytes = rec.enc ? await decrypt(vault, rec) : rec.data;
  return new Blob([bytes], { type: rec.type });
}

export async function deleteFile(dataKey, id) {
  await run('readwrite', (s) => s.delete(fileKey(dataKey, id)));
}

async function keysFor(dataKey) {
  const all = await run('readonly', (s) => s.getAllKeys());
  return (all || []).filter((k) => typeof k === 'string' && k.startsWith(dataKey + '::'));
}

/** Delete every receipt file belonging to one account. */
export async function deleteAllFor(dataKey) {
  try { for (const k of await keysFor(dataKey)) await run('readwrite', (s) => s.delete(k)); }
  catch (e) { console.warn('Receipt cleanup failed', e); }
}

/** Re-encrypt every receipt of an account when the passcode is turned on, changed or off. */
export async function rekeyAll(dataKey, fromVault, toVault) {
  let keys;
  try { keys = await keysFor(dataKey); } catch { return { done: 0, failed: 0 }; }
  let done = 0, failed = 0;
  for (const k of keys) {
    try {
      const rec = await run('readonly', (s) => s.get(k));
      if (!rec) continue;
      const bytes = rec.enc ? await decrypt(fromVault, rec) : rec.data;
      const next = toVault ? { enc: true, type: rec.type, ...(await encrypt(toVault, bytes)) } : { enc: false, type: rec.type, data: bytes };
      await run('readwrite', (s) => s.put(next, k));
      done++;
    } catch (e) { failed++; console.warn('Could not re-key receipt', k, e); }
  }
  return { done, failed };
}

/**
 * Shrink a photo before saving (longest side 1600px, JPEG) so storage lasts.
 * PDFs and images the browser cannot decode (e.g. HEIC on some browsers) are kept as-is.
 */
export async function prepareFile(file) {
  if (file.size > MAX_FILE_BYTES) throw new Error('That file is larger than 15 MB.');
  const isImage = file.type.startsWith('image/');
  if (!isImage && file.type !== 'application/pdf') throw new Error('Choose a photo or a PDF.');
  if (isImage && file.type !== 'image/gif' && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
      if (blob && blob.size < file.size) return { type: 'image/jpeg', bytes: await blob.arrayBuffer() };
    } catch { /* fall through and keep the original */ }
  }
  return { type: file.type, bytes: await file.arrayBuffer() };
}

export function formatSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
