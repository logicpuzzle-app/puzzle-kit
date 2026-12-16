import { createContext, useContext } from 'react';
import type { PuzzleStore } from './slices/types';
import { usePuzzleStore as defaultStore } from './puzzleStore';

export const PuzzleStoreContext = createContext(defaultStore);

export function usePuzzleStoreApi() {
  return useContext(PuzzleStoreContext);
}

export function usePuzzleStore<T>(selector: (state: PuzzleStore) => T): T;
export function usePuzzleStore(selector?: undefined): PuzzleStore;
export function usePuzzleStore<T>(selector?: (state: PuzzleStore) => T): T | PuzzleStore {
  const useBoundStore = usePuzzleStoreApi();
  return useBoundStore<T | PuzzleStore>(selector ?? (state => state));
}
