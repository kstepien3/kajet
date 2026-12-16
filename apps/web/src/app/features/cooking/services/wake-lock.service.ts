import { computed, DestroyRef, DOCUMENT, inject, Service, signal } from '@angular/core';

/**
 * Keeps the kitchen screen awake via the Screen Wake Lock API: acquires a `screen` lock while
 * Cooking Mode is open, re-acquires it when the tab becomes visible again (the system drops the
 * lock whenever the document hides), and fails silently on unsupported or rejecting browsers so
 * Cooking Mode never breaks on older devices.
 */
@Service()
export class WakeLockService {
  readonly isActive = computed(() => this.#isActive());

  readonly #document = inject(DOCUMENT);
  readonly #destroyRef = inject(DestroyRef);

  readonly #isActive = signal(false);
  #sentinel: WakeLockSentinel | null = null;
  #wanted = false;
  #visibilityListenerAttached = false;

  constructor() {
    // Releasing the sentinel is the view's job (it owns the Cooking Mode lifecycle), but the
    // visibility listener must not outlive the service or stale instances keep re-acquiring.
    this.#destroyRef.onDestroy(() => this.#detachVisibilityListener());
  }

  /** Starts holding the lock; repeated calls while held are cheap no-ops. */
  async request(): Promise<void> {
    this.#wanted = true;
    this.#attachVisibilityListener();
    await this.#acquire();
  }

  /** Stops holding the lock and releases the sentinel (if any). */
  release(): void {
    this.#wanted = false;
    this.#detachVisibilityListener();
    const sentinel = this.#sentinel;
    this.#sentinel = null;
    this.#isActive.set(false);
    if (sentinel && !sentinel.released) void sentinel.release().catch(() => undefined);
  }

  #acquire = async (): Promise<void> => {
    if (!this.#wanted || this.#sentinel || !this.#isSupported()) return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      // `release()` may have landed while the request was in flight: never adopt a lock nobody
      // wants anymore, or the screen stays held with no owner left to release it.
      if (!this.#wanted) {
        void sentinel.release().catch(() => undefined);
        return;
      }
      this.#sentinel = sentinel;
      sentinel.addEventListener('release', this.#handleSentinelRelease);
      this.#isActive.set(!sentinel.released);
    } catch {
      // Battery saver, denial, or unsupported browser: Cooking Mode continues without the lock.
      this.#sentinel = null;
      this.#isActive.set(false);
    }
  };

  #handleSentinelRelease = (): void => {
    this.#sentinel = null;
    this.#isActive.set(false);
  };

  #handleVisibilityChange = (): void => {
    if (this.#wanted && this.#sentinel === null && this.#document.visibilityState === 'visible') {
      void this.#acquire();
    }
  };

  #isSupported(): boolean {
    return typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  }

  #attachVisibilityListener(): void {
    if (this.#visibilityListenerAttached) return;
    this.#document.addEventListener('visibilitychange', this.#handleVisibilityChange);
    this.#visibilityListenerAttached = true;
  }

  #detachVisibilityListener(): void {
    if (!this.#visibilityListenerAttached) return;
    this.#document.removeEventListener('visibilitychange', this.#handleVisibilityChange);
    this.#visibilityListenerAttached = false;
  }
}
