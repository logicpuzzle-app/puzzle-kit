// The editor keeps the same lossless document codec in both stores. IndexedDB
// owns only overflow snapshots. A committed local pointer selects the document.
const database = 'puzzle-kit-editor-drafts';
const documents = 'documents';
const format = 'puzzle-kit-editor-draft-v1';

export function draftKey(raw: string | null): string | undefined {
  if (!raw || raw.length > 128 || !raw.startsWith('{"format":')) return;
  try {
    const marker = JSON.parse(raw);
    if (marker.format === format && typeof marker.key === 'string' && /^[a-f0-9]{32}$/.test(marker.key)) {
      return marker.key;
    }
  } catch { /* not an overflow pointer */ }
}

function access<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    let blocked = false;
    open.onblocked = () => {
      blocked = true;
      reject(new Error('Draft database is blocked'));
    };
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore(documents);
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (blocked) return;
        const transaction = db.transaction(documents, mode);
        const operation = request(transaction.objectStore(documents));
        // A successful request alone does not imply a committed transaction.
        transaction.oncomplete = () => resolve(operation.result);
        transaction.onabort = () => reject(transaction.error ?? new Error('Draft transaction aborted'));
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function storeDraft(bytes: string) {
  const random = crypto.getRandomValues(new Uint8Array(16));
  const key = Array.from(random, n => n.toString(16).padStart(2, '0')).join('');
  await access('readwrite', store => store.add(bytes, key));
  return JSON.stringify({ format, key });
}

export async function readDraft(key: string): Promise<string> {
  const bytes: unknown = await access('readonly', store => store.get(key));
  if (typeof bytes !== 'string') throw new Error('Missing draft');
  return bytes;
}

export function releaseDraft(raw: string | null) {
  const key = draftKey(raw);
  // Cleanup cannot roll back a committed replacement. Never delete other keys.
  if (key) void access('readwrite', store => store.delete(key)).catch(() => {});
}
