import { createContext, useContext } from 'react';
import type { ModalStore } from './modalStore';
import { useModalStore as defaultStore } from './modalStore';

export const ModalStoreContext = createContext(defaultStore);

export function useModalStoreApi() {
  return useContext(ModalStoreContext);
}

export function useModalStore<T>(selector: (state: ModalStore) => T): T;
export function useModalStore(selector?: undefined): ModalStore;
export function useModalStore<T>(selector?: (state: ModalStore) => T): T | ModalStore {
  const useBoundStore = useModalStoreApi();
  return useBoundStore<T | ModalStore>(selector ?? (state => state));
}
