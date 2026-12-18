import {
  ApplicationRef,
  type ComponentRef,
  createComponent,
  DestroyRef,
  DOCUMENT,
  EnvironmentInjector,
  inject,
  InjectionToken,
  Injector,
  Service,
  type Type,
} from '@angular/core';

import type { ZenDialogOptions } from './dialog.types';
import { ZenDialogHost } from './dialog-host';

export type { ZenDialogOptions, ZenDialogSize } from './dialog.types';

export const ZEN_DIALOG_DATA = new InjectionToken<unknown>('ZEN_DIALOG_DATA');
export const ZEN_DIALOG_REF = new InjectionToken<ZenDialogRef<unknown>>('ZEN_DIALOG_REF');

export class ZenDialogRef<TResult = unknown> {
  readonly closed: Promise<TResult | undefined>;
  readonly #closeCallback: (result?: TResult) => void;

  constructor(closed: Promise<TResult | undefined>, closeCallback: (result?: TResult) => void) {
    this.closed = closed;
    this.#closeCallback = closeCallback;
  }

  close(result?: TResult): void {
    this.#closeCallback(result);
  }
}

@Service()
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
    const { closed, resolve: resolveClosed } = this.#closedPromise<TResult>();

    let finalized = false;
    let pendingResult: TResult | undefined;
    let hostRef: ComponentRef<ZenDialogHost> | null = null;

    const finalize = (): void => {
      if (finalized) return;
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
      if (finalized) return;
      pendingResult = result;
      hostRef?.instance.isOpen.set(false);
      finalize();
    };

    const dialogRef = new ZenDialogRef<TResult>(closed, closeImmediate);
    const parentInjector = options.injector ?? this.#environmentInjector;
    const contentInjector = this.#contentInjector(parentInjector, options.data, dialogRef);

    hostRef = createComponent(ZenDialogHost, {
      environmentInjector: this.#environmentInjector,
      elementInjector: parentInjector,
    });
    this.#mountHost(hostRef, component, contentInjector, options, finalize);

    this.#activeClosers.add(closeImmediate);

    return dialogRef;
  }

  closeAll(): void {
    const closers = Array.from(this.#activeClosers);
    for (const close of closers) {
      close();
    }
  }

  /** Creates the promise exposed as `ZenDialogRef.closed`, together with its resolver. */
  #closedPromise<TResult>(): {
    closed: Promise<TResult | undefined>;
    resolve: (value: TResult | undefined) => void;
  } {
    let resolve!: (value: TResult | undefined) => void;
    const closed = new Promise<TResult | undefined>(resolveCallback => {
      resolve = resolveCallback;
    });
    return { closed, resolve };
  }

  /** Child injector carrying the dialog data and ref for the content component. */
  #contentInjector<TResult>(parent: Injector, data: unknown, dialogRef: ZenDialogRef<TResult>): Injector {
    return Injector.create({
      parent,
      providers: [
        { provide: ZEN_DIALOG_DATA, useValue: data },
        { provide: ZEN_DIALOG_REF, useValue: dialogRef },
      ],
    });
  }

  /**
   * Wires the host's inputs, attaches its view to the DOM, and forwards the
   * host's own close signal to `onHostClosed`.
   */
  #mountHost<TComponent>(
    hostRef: ComponentRef<ZenDialogHost>,
    component: Type<TComponent>,
    contentInjector: Injector,
    options: ZenDialogOptions<unknown>,
    onHostClosed: () => void
  ): void {
    hostRef.setInput('contentComponent', component);
    hostRef.setInput('contentInjector', contentInjector);
    hostRef.setInput('options', options);
    const closedSub = hostRef.instance.closed.subscribe(() => {
      closedSub.unsubscribe();
      onHostClosed();
    });

    this.#appRef.attachView(hostRef.hostView);
    const nativeEl: unknown = hostRef.location.nativeElement;
    if (nativeEl instanceof Node) this.#document.body.appendChild(nativeEl);
    hostRef.changeDetectorRef.detectChanges();
  }
}
