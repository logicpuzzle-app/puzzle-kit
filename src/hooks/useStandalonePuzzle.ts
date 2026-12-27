import { useMemo, useSyncExternalStore } from 'react';
import { loadPuzzleData, readPuzzleById } from '../components/toolbar/menu/importHandlers';
import type { usePuzzleStoreApi } from '../store/puzzleStoreContext';
import type { PuzzleStore } from '../store/slices/types';
import { puzzleTab } from '../utils/puzzleTab';
import { draftFields } from '../store/puzzleSession';
import { currentDraftKey } from '../utils/autoSaveStorage';
import { loadAutoSave, loadLargeAutoSave, parseShareUrl } from '../utils/serialization';

type Store = ReturnType<typeof usePuzzleStoreApi>;
type Failure = 'load' | 'save' | null;
const documentFields = [...draftFields, 'showProblemLayer', 'showAnswerLayer'] as const satisfies readonly (keyof PuzzleStore)[];

function createSession(store: Store, editor: boolean) {
  let tab: ReturnType<typeof puzzleTab>;
  let notify: (() => void) | undefined;
  let failure: Failure = null;
  let started = false;
  let ready = false;
  let dirty = false;
  let timer: ReturnType<typeof setTimeout>;

  function report(next: Failure) {
    if (failure === next) return;
    failure = next;
    notify?.();
  }

  function save() {
    clearTimeout(timer);
    if (!ready || !dirty) return;
    try {
      tab.write(store.getState());
      dirty = false;
      report(null);
    } catch {
      report('save');
    }
  }

  async function start() {
    try {
      tab = puzzleTab(editor);
      if (tab.link) {
        const previous = store.getState();
        const data = tab.params.has('p') ? parseShareUrl(location.href) : await readPuzzleById(tab.params.get('id'));
        if (!notify || !tab.current()) return;
        const current = store.getState();
        if (!data || previous.documentToken !== current.documentToken ||
            previous.grid !== current.grid || previous.topology !== current.topology || previous.puzzle !== current.puzzle) {
          // A late response must not overwrite an edit made during the download.
          report('load');
          return;
        }
        loadPuzzleData(store, data, { showProblemLayer: true, showAnswerLayer: true });
        ready = dirty = true;
        save();
        return;
      }

      const draft = tab.read();
      if (draft) {
        const { file, showProblemLayer, showAnswerLayer } = draft;
        loadPuzzleData(store, file, editor ? { showProblemLayer, showAnswerLayer } : {});
      } else {
        // Keep the existing initial board on a fresh visit. Never write back
        // to its autosave or fall back to it after a failed link/draft read.
        const key = currentDraftKey();
        const previous = store.getState();
        const saved = key ? await loadLargeAutoSave(key) : loadAutoSave();
        if (key) {
          if (!notify || !tab.current()) return;
          const current = store.getState();
          if (documentFields.some(field => previous[field] !== current[field])) {
            report('load');
            return;
          }
        }
        if (saved) loadPuzzleData(store, saved);
      }
      ready = true;
    } catch {
      report('load');
    }
  }

  function onVisibility() {
    if (document.visibilityState === 'hidden') save();
  }

  function subscribe(listener: () => void) {
    notify = listener;
    // React can replay subscriptions, including while an ID is still loading.
    if (!started) {
      started = true;
      void start();
    }
    const unsubscribe = store.subscribe((state, previous) => {
      if (!ready || !documentFields.some(key => state[key] !== previous[key])) return;
      dirty = true;
      clearTimeout(timer);
      timer = setTimeout(save, 500);
    });
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      notify = undefined;
      unsubscribe();
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', onVisibility);
      save();
    };
  }

  return { subscribe, getSnapshot: () => failure, save };
}

export function useStandalonePuzzle(store: Store, editor: boolean) {
  const session = useMemo(() => createSession(store, editor), [store, editor]);
  const failure = useSyncExternalStore(session.subscribe, session.getSnapshot, () => null);
  return { failure, retry: session.save };
}
