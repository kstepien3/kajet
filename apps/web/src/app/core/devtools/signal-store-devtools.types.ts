export interface ReduxDevtoolsInstance {
  init: (state: unknown) => void;
  send: (action: string, state: unknown) => void;
}

export interface ReduxDevtoolsExtension {
  connect: (options: { name: string }) => ReduxDevtoolsInstance | undefined;
}
