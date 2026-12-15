import type { ReactNode } from 'react';
import { PuzzleStoreContext } from './puzzleStoreScope';
import { usePuzzleStore as defaultStore } from './puzzleStore';

type Props = {
  store?: typeof defaultStore;
  children: ReactNode;
};

export function PuzzleStoreProvider({ store = defaultStore, children }: Props) {
  return <PuzzleStoreContext.Provider value={store}>{children}</PuzzleStoreContext.Provider>;
}
