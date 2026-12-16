/** Editor exports use "state" and the editor JSON codec. The slot API uses
 * "puzzle", and historically shared the editor key (plain JSON, json: or
 * gzip:). Keep the editor key stable for existing installations. */
export const EDITOR_AUTO_SAVE = 'puzzlekit_autosave';
export const STORE_AUTO_SAVE = 'puzzlekit_store_autosave';

/** Only the slot API used a gzip marker. For JSON check the document kind
 * before treating the old key as a slot. Never claim an unknown document. */
export function legacyStoreAutoSave(): string | null {
  const raw = localStorage.getItem(EDITOR_AUTO_SAVE);
  if (!raw) return null;
  if (raw.startsWith('gzip:')) return raw;
  // Skip parsing the usual (potentially large) editor payload on every edit.
  if (!raw.includes('"puzzle"')) return null;
  try {
    const doc = JSON.parse(raw.startsWith('json:') ? raw.slice(5) : raw);
    return doc?.grid && doc.puzzle && !('state' in doc) ? raw : null;
  } catch {
    return null;
  }
}

export function writeEditorAutoSave(bytes: string): void {
  const legacy = legacyStoreAutoSave();
  if (legacy !== null && localStorage.getItem(STORE_AUTO_SAVE) === null) {
    // Copy first. Either write can fail at quota, so never remove the original
    // before the replacement succeeds. A newer store save takes priority.
    localStorage.setItem(STORE_AUTO_SAVE, legacy);
  }
  localStorage.setItem(EDITOR_AUTO_SAVE, bytes);
}

export function clearStoreAutoSave(): void {
  // Clearing just the new key would make a previous save reappear.
  if (legacyStoreAutoSave() !== null) localStorage.removeItem(EDITOR_AUTO_SAVE);
  localStorage.removeItem(STORE_AUTO_SAVE);
}
