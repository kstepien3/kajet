import { DestroyRef, inject, Injectable, signal } from '@angular/core';

export type ZenToastVariant = 'info' | 'success' | 'warning' | 'danger';

export interface ZenToastOptions {
  message: string;
  variant?: ZenToastVariant;
  durationMs?: number;
}

export interface ZenToastItem {
  id: number;
  message: string;
  variant: ZenToastVariant;
}

@Injectable({ providedIn: 'root' })
export class ZenToastService {
  readonly #items = signal<readonly ZenToastItem[]>([]);
  readonly items = this.#items.asReadonly();
  readonly #timers = new Map<number, ReturnType<typeof setTimeout>>();
  readonly #destroyRef = inject(DestroyRef);
  #nextId = 1;

  constructor() {
    this.#destroyRef.onDestroy(() => {
      for (const timer of this.#timers.values()) {
        clearTimeout(timer);
      }
      this.#timers.clear();
    });
  }

  show(options: ZenToastOptions): number {
    const id = this.#nextId++;
    const variant = options.variant ?? 'info';
    const durationMs = options.durationMs ?? 4000;

    this.#items.update(current => [...current, { id, message: options.message, variant }]);

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.#timers.set(id, timer);
    }

    return id;
  }

  success(message: string, durationMs = 4000): number {
    return this.show({ message, variant: 'success', durationMs });
  }

  error(message: string, durationMs = 5000): number {
    return this.show({ message, variant: 'danger', durationMs });
  }

  info(message: string, durationMs = 4000): number {
    return this.show({ message, variant: 'info', durationMs });
  }

  warning(message: string, durationMs = 4000): number {
    return this.show({ message, variant: 'warning', durationMs });
  }

  dismiss(id: number): void {
    const timer = this.#timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.#timers.delete(id);
    }
    this.#items.update(current => current.filter(item => item.id !== id));
  }

  clear(): void {
    for (const timer of this.#timers.values()) {
      clearTimeout(timer);
    }
    this.#timers.clear();
    this.#items.set([]);
  }
}
