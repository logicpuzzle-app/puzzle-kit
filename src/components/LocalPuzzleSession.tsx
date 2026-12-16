import { useInitialPuzzleLoad } from '../hooks/useInitialPuzzleLoad';
import { useStoragePersistence } from '../hooks/useStoragePersistence';
import { usePuzzleStoreApi } from '../store/puzzleStoreContext';

/** Mounted only for standalone editors and players. A host-provided board
 * must not restore an unrelated URL/autosave or write global preferences. */
export function LocalPuzzleSession({ layerVisibility = true }: { layerVisibility?: boolean }) {
  const store = usePuzzleStoreApi();
  useStoragePersistence({ layerVisibility });
  useInitialPuzzleLoad(store, layerVisibility);
  return null;
}
