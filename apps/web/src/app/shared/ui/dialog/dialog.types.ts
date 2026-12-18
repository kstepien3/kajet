import type { Injector } from '@angular/core';

export type ZenDialogSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

export interface ZenDialogOptions {
  readonly header?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly size?: ZenDialogSize;
  readonly closable?: boolean;
  readonly closeLabel?: string;
  readonly backdrop?: boolean;
  readonly closeOnEscape?: boolean;
  /** Values bound to the content component's declared inputs (`input()` / `@Input()`). */
  readonly inputs?: Record<string, unknown>;
  readonly injector?: Injector;
}
