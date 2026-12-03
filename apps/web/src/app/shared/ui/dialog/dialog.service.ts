import {
  ApplicationRef,
  type ComponentRef,
  createComponent,
  DestroyRef,
  DOCUMENT,
  EnvironmentInjector,
  inject,
  Injectable,
  InjectionToken,
  Injector,
  type Type,
} from '@angular/core';

import type { ZenDialogOptions } from './dialog.types';
import { ZenDialogHost } from './dialog-host';

export type { ZenDialogOptions, ZenDialogSize } from './dialog.types';

export const ZEN_DIALOG_DATA = new InjectionToken<unknown>('ZEN_DIALOG_DATA');
export const ZEN_DIALOG_REF = new InjectionToken<ZenDialogRef<unknown>>('ZEN_DIALOG_REF');

export class ZenDialogRef<TResult = unknown> {
  readonly #closeCallback: (result?: TResult) => void;
  readonly closed: Promise<TResult | undefined>;

  constructor(closed: Promise<TResult | undefined>, closeCallback: (result?: TResult) => void) {
    this.closed = closed;
    this.#closeCallback = closeCallback;
  }

  close(result?: TResult): void {
    this.#closeCallback(result);
  }
}

@Injectable({ providedIn: 'root' })
export class ZenDialogService {
  readonly #appRef = inject(ApplicationRef);
  readonly #environmentInjector = inject(EnvironmentInjector);
  readonly #document = inject(DOCUMENT);
  readonly #destroyRef = inject(DestroyRef);
  readonly #activeClosers = new Set<() => void>();

  constructor() {
    this.#destroyRef.onDestroy(() => {
      this.closeAll();
    });
  }

  open<TComponent, TData = unknown, TResult = unknown>(
    component: Type<TComponent>,
    options: ZenDialogOptions<TData> = {}
  ): ZenDialogRef<TResult> {
    let resolveClosed!: (value: TResult | undefined) => void;
    const closed = new Promise<TResult | undefined>(resolve => {
      resolveClosed = resolve;
    });

    let finalized = false;
    let pendingResult: TResult | undefined;
    let hostRef: ComponentRef<ZenDialogHost> | null = null;

    const finalize = (): void => {
      if (finalized) {
        return;
      }
      finalized = true;
      this.#activeClosers.delete(closeImmediate);

      if (hostRef) {
        this.#appRef.detachView(hostRef.hostView);
        hostRef.destroy();
        hostRef = null;
      }

      resolveClosed(pendingResult);
    };

    const closeImmediate = (result?: TResult): void => {
      if (finalized) {
        return;
      }
      pendingResult = result;
      hostRef?.instance.isOpen.set(false);
      finalize();
    };

    const dialogRef = new ZenDialogRef<TResult>(closed, closeImmediate);
    const parentInjector = options.injector ?? this.#environmentInjector;
    const contentInjector = Injector.create({
      parent: parentInjector,
      providers: [
        { provide: ZEN_DIALOG_DATA, useValue: options.data },
        { provide: ZEN_DIALOG_REF, useValue: dialogRef },
      ],
    });

    hostRef = createComponent(ZenDialogHost, {
      environmentInjector: this.#environmentInjector,
      elementInjector: parentInjector,
    });

    hostRef.setInput('contentComponent', component);
    hostRef.setInput('contentInjector', contentInjector);
    hostRef.setInput('options', options);
    const closedSub = hostRef.instance.closed.subscribe(() => {
      closedSub.unsubscribe();
      finalize();
    });

    this.#appRef.attachView(hostRef.hostView);
    const nativeEl: unknown = hostRef.location.nativeElement;
    if (nativeEl instanceof Node) {
      this.#document.body.appendChild(nativeEl);
    }
    hostRef.changeDetectorRef.detectChanges();

    this.#activeClosers.add(closeImmediate);

    return dialogRef;
  }

  closeAll(): void {
    const closers = Array.from(this.#activeClosers);
    for (const close of closers) {
      close();
    }
  }
}
