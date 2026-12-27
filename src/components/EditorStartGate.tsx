import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { draftFields } from '../store/puzzleSession';
import { usePuzzleStoreApi } from '../store/puzzleStoreContext';
import { loadPuzzleData } from './toolbar/menu/importHandlers';
import { currentDraftKey } from '../utils/autoSaveStorage';
import { loadLargeAutoSave } from '../utils/serialization';
import { loadLayerVisibility } from '../utils/storage';

export type EditorStart = 'normal' | 'link' | 'restored' | 'manual';

function initialMode(key: string | undefined) {
  if (!key) return 'normal';
  // A link takes priority. Don't overwrite an existing draft with the empty
  // editor if a malformed share URL or a missing external ID fails to load.
  const query = new URLSearchParams(location.search);
  return query.has('p') || query.get('id') ? 'link' : 'pending';
}

// Do not mount the editor, start its timers, or hydrate an independent graph
// while loading a large draft. A missing draft must not be replaced by a blank.
export function EditorStartGate({ editor: Editor }: { editor: React.ComponentType<{ start: EditorStart }> }) {
  const { t } = useTranslation();
  const store = usePuzzleStoreApi();
  const [key, setKey] = useState(currentDraftKey);
  const [mode, setMode] = useState<EditorStart | 'pending' | 'failed'>(() => initialMode(key));
  useEffect(() => {
    if (!key || mode !== 'pending') return;
    let active = true;
    const original = store.getState();
    void loadLargeAutoSave(key).then(file => {
      if (!active) return;
      const state = store.getState();
      if (draftFields.some(field => state[field] !== original[field])) throw new Error('Board changed');
      loadPuzzleData(store, file, loadLayerVisibility());
      setMode('restored');
    }).catch(() => { if (active) setMode('failed'); });
    return () => { active = false; };
  }, [store, key, mode]);

  function retry() {
    const latest = currentDraftKey();
    setKey(latest);
    setMode(initialMode(latest));
  }
  if (mode !== 'pending' && mode !== 'failed') return <Editor start={mode} />;
  const failed = mode === 'failed';
  return <main className="mx-auto max-w-lg px-4 py-10 text-sm">
    <div role={failed ? 'alert' : 'status'} className="rounded border border-office-border bg-white p-5 shadow-sm">
      <strong className="block text-base">Puzzle Kit</strong>
      <p className="my-4">{t(failed ? 'file.loadDraftFailed' : 'file.loadingDraft')}</p>
      <div className="flex flex-wrap gap-2">
        {failed && <button type="button" className="rounded bg-blue-700 px-4 py-2 text-white" onClick={retry}>
          {t('file.retryAutoSave')}
        </button>}
        <button type="button" className="rounded border border-office-border px-3 py-2" onClick={() => setMode('manual')}>
          {t('file.withoutDraft')}
        </button>
      </div>
    </div>
  </main>;
}
