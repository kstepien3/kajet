import { isPlatformBrowser } from '@angular/common';
import { inject, PLATFORM_ID, Service } from '@angular/core';

@Service()
export class LocalStorageService {
  readonly #platformId = inject(PLATFORM_ID);
  readonly #memoryStorage = new Map<string, string>();
  #isAvailable: boolean | null = null;

  getItem(key: string): string | null {
    const storage = this.#getStorage();
    if (storage) {
      try {
        return storage.getItem(key);
      } catch {
        this.#isAvailable = false;
      }
    }
    return this.#memoryStorage.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    const storage = this.#getStorage();
    if (storage) {
      try {
        storage.setItem(key, value);
        this.#memoryStorage.set(key, value);
        return;
      } catch {
        this.#isAvailable = false;
      }
    }
    this.#memoryStorage.set(key, value);
  }

  removeItem(key: string): void {
    const storage = this.#getStorage();
    if (storage) {
      try {
        storage.removeItem(key);
      } catch {
        this.#isAvailable = false;
      }
    }
    this.#memoryStorage.delete(key);
  }

  hasItem(key: string): boolean {
    return this.getItem(key) !== null;
  }

  clear(): void {
    const storage = this.#getStorage();
    if (storage) {
      try {
        storage.clear();
      } catch {
        this.#isAvailable = false;
      }
    }
    this.#memoryStorage.clear();
  }

  #getStorage(): Storage | null {
    if (!isPlatformBrowser(this.#platformId) || this.#isAvailable === false) {
      return null;
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        if (this.#isAvailable === null) {
          const probe = '__kajet_probe__';
          window.localStorage.setItem(probe, probe);
          window.localStorage.removeItem(probe);
          this.#isAvailable = true;
        }
        return window.localStorage;
      }
    } catch {
      this.#isAvailable = false;
      return null;
    }
    return null;
  }
}
