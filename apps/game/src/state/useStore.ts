import { useSyncExternalStore } from 'react';
import { store, type AppState } from './store';

export function useStore(): AppState {
  return useSyncExternalStore(store.subscribe, store.get);
}
