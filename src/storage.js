const DB_NAME = 'speedy-lantern';
const STORE = 'progress';
const FALLBACK_KEY = 'speedy-lantern-progress-v1';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) return reject(new Error('IndexedDB unavailable'));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database is blocked'));
  });
}

async function transact(mode, operation) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = operation(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error || request.error); };
  });
}

export async function loadProgress() {
  // A fallback write can be newer than an existing IndexedDB record.
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* IndexedDB may still be available. */ }
  try {
    const data = await transact('readonly', store => store.get('current'));
    if (data) return data;
  } catch { /* Try the browser's fallback storage. */ }
  return null;
}

export async function saveProgress(data) {
  try {
    await transact('readwrite', store => store.put(data, 'current'));
  } catch {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(data));
    return;
  }
  try { localStorage.removeItem(FALLBACK_KEY); } catch { /* Storage may be disabled. */ }
}

export async function clearProgress() {
  let cleared = false;
  try {
    await transact('readwrite', store => store.delete('current'));
    cleared = true;
  } catch { /* Try the fallback store below. */ }
  try {
    localStorage.removeItem(FALLBACK_KEY);
    cleared = localStorage.getItem(FALLBACK_KEY) === null || cleared;
  } catch { /* IndexedDB may still have been cleared. */ }
  if (!cleared) throw new Error('This browser could not remove its local save.');
}
