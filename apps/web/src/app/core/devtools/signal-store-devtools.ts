import { type StateSource, watchState } from '@ngrx/signals';

import type { ReduxDevtoolsExtension } from './signal-store-devtools.types';

function isReduxDevtoolsExtension(value: unknown): value is ReduxDevtoolsExtension {
  return typeof value === 'object' && value !== null && 'connect' in value && typeof value.connect === 'function';
}

export function signalStoreDevtools<State extends object>(name: string, store: StateSource<State>): void {
  if (typeof window === 'undefined' || !('__REDUX_DEVTOOLS_EXTENSION__' in window)) return;

  const extension = Reflect.get(window, '__REDUX_DEVTOOLS_EXTENSION__');
  if (!isReduxDevtoolsExtension(extension)) return;

  const devTools = extension.connect({ name });
  if (!devTools) return;

  let isFirst = true;
  watchState(store, state => {
    if (isFirst) {
      isFirst = false;
      devTools.init(state);
    } else {
      devTools.send(`${name} updated`, state);
    }
  });
}
