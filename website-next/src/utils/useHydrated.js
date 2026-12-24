import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/** False while the page comes from the server, true once it runs in the visitor's browser. */
export const useHydrated = () => useSyncExternalStore(subscribe, () => true, () => false);
