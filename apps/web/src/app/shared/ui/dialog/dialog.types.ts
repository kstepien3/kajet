import type { Injector } from '@angular/core';

export type ZenDialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

export interface ZenDialogOptions<TData = unknown> {
  readonly header?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly size?: ZenDialogSize;
  readonly closable?: boolean;
  readonly closeLabel?: string;
  readonly backdrop?: boolean;
  readonly closeOnEscape?: boolean;
  readonly data?: TData;
  readonly inputs?: Record<string, unknown>;
  readonly injector?: Injector;
}
