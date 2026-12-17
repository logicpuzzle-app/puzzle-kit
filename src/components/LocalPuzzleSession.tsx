import { useTranslation } from 'react-i18next';
import { useStandalonePuzzle } from '../hooks/useStandalonePuzzle';
import { useStoragePersistence } from '../hooks/useStoragePersistence';
import { usePuzzleStoreApi } from '../store/puzzleStoreContext';
import { captureConstraintSettings } from '../utils/constraintPersistence';
import { downloadAsJson } from '../utils/serialization';
import { captureTopologySettings } from '../utils/topologyPersistence';

/** Mounted only for standalone editors and players. A host-provided board
 * must not restore an unrelated URL/autosave or write global preferences. */
export function LocalPuzzleSession({ player = false }: { player?: boolean }) {
  const store = usePuzzleStoreApi();
  const { t } = useTranslation();
  useStoragePersistence({ layerVisibility: !player });
  const { failure, retry } = useStandalonePuzzle(store, !player);
  if (!failure) return null;

  function download() {
    const state = store.getState();
    downloadAsJson(state.grid, state.puzzle, undefined, captureTopologySettings(state),
      'puzzle.json', captureConstraintSettings(state));
  }

  const button = 'rounded border border-amber-500 px-2 py-1 font-medium';
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 border-b border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 shrink-0">
      <span>{t(failure === 'load' ? 'file.tabLoadFailed' : 'file.tabSaveFailed')}</span>
      {failure === 'save' && <button className={button} onClick={retry}>{t('file.retryAutoSave')}</button>}
      <button className={button} onClick={download}>{t('file.downloadCurrent')}</button>
    </div>
  );
}
