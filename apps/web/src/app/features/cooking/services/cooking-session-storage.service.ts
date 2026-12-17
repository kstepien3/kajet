import { inject, Service } from '@angular/core';

import { LocalStorageService } from '@/core/storage';

import { COOKING_SESSION_STORAGE_KEY, parseCookingSession, serializeCookingSession } from '../cooking-session.record';
import type { PersistedCookingSession } from '../cooking-session.types';

/**
 * Thin persistence seam for the single active cooking session record. The store writes it on
 * every meaningful mutation; Kartka z Kajetu reads it to surface the `"Resume cooking"` pill.
 * Corrupt or outdated records read back as `null` instead of throwing.
 */
@Service()
export class CookingSessionStorageService {
  readonly #storage = inject(LocalStorageService);

  read(): PersistedCookingSession | null {
    return parseCookingSession(this.#storage.getItem(COOKING_SESSION_STORAGE_KEY));
  }

  write(session: PersistedCookingSession): void {
    this.#storage.setItem(COOKING_SESSION_STORAGE_KEY, serializeCookingSession(session));
  }

  clear(): void {
    this.#storage.removeItem(COOKING_SESSION_STORAGE_KEY);
  }
}
