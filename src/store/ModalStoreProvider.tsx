import type { ReactNode } from 'react';
import { ModalStoreContext } from './modalStoreScope';
import { useModalStore as defaultStore } from './modalStore';

type Props = {
  store?: typeof defaultStore;
  children: ReactNode;
};

export function ModalStoreProvider({ store = defaultStore, children }: Props) {
  return <ModalStoreContext.Provider value={store}>{children}</ModalStoreContext.Provider>;
}
