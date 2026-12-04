import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, effect, inject, Service, type Signal, signal, type WritableSignal } from '@angular/core';
import { marker } from '@jsverse/transloco-keys-manager/marker';
import { MonitorSmartphoneIcon, MoonIcon, SunIcon } from '@ui/icon/icons';

import { LocalStorageService } from '@/core/storage';

import { type EffectiveTheme, type Theme, THEME_STORAGE_KEY, type ThemeOption } from './theme.types';

export * from './theme.types';

export const LIGHT_THEME_COLOR = '#FAF8F4';
export const DARK_THEME_COLOR = '#1C1B18';

interface ViewTransitionHandle {
  ready: Promise<void>;
}

type ViewTransitionDocument = Document & {
  startViewTransition: (callback: () => void) => ViewTransitionHandle;
};

function supportsViewTransition(doc: Document): doc is ViewTransitionDocument {
  return 'startViewTransition' in doc && typeof doc.startViewTransition === 'function';
}

@Service()
export class ThemeService {
  readonly theme: WritableSignal<Theme>;
  readonly effectiveTheme: Signal<EffectiveTheme>;
  readonly themeOptions: readonly ThemeOption[] = [
    { value: 'light', labelKey: marker('THEME.LIGHT'), icon: SunIcon },
    { value: 'dark', labelKey: marker('THEME.DARK'), icon: MoonIcon },
    { value: 'system', labelKey: marker('THEME.SYSTEM'), icon: MonitorSmartphoneIcon },
  ];

  readonly #storage = inject(LocalStorageService);
  readonly #document = inject(DOCUMENT);
  readonly #destroyRef = inject(DestroyRef);
  readonly #osPrefersDark = signal<boolean>(false);

  constructor() {
    this.theme = signal<Theme>(this.#loadInitialTheme());
    this.effectiveTheme = computed<EffectiveTheme>(() => {
      const currentTheme = this.theme();
      if (currentTheme === 'system') return this.#osPrefersDark() ? 'dark' : 'light';
      return currentTheme;
    });

    this.#initSystemTheme();
    this.#initThemeEffects();
  }

  setTheme(theme: Theme): void {
    this.theme.set(theme);
  }

  toggle(): void {
    this.setTheme(this.effectiveTheme() === 'dark' ? 'light' : 'dark');
  }

  toggleWithAnimation(origin?: MouseEvent | HTMLElement | { x: number; y: number }): void {
    const next = this.effectiveTheme() === 'dark' ? 'light' : 'dark';
    this.setThemeWithAnimation(next, origin);
  }

  setThemeWithAnimation(theme: Theme, origin?: MouseEvent | HTMLElement | { x: number; y: number }): void {
    if (this.theme() === theme) return;

    const doc = this.#document;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!supportsViewTransition(doc) || prefersReducedMotion) {
      this.setTheme(theme);
      return;
    }

    const { x, y } = this.#resolveOrigin(origin);
    const windowWidth = typeof window !== 'undefined' ? window.innerWidth : 800;
    const windowHeight = typeof window !== 'undefined' ? window.innerHeight : 600;
    const endRadius = Math.hypot(Math.max(x, windowWidth - x), Math.max(y, windowHeight - y));

    const transition = doc.startViewTransition(() => {
      this.setTheme(theme);
    });

    transition.ready
      .then(() => {
        doc.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`],
          },
          {
            duration: 480,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            pseudoElement: '::view-transition-new(root)',
          }
        );
      })
      .catch(() => undefined);
  }

  #resolveOrigin(origin?: MouseEvent | HTMLElement | { x: number; y: number }): { x: number; y: number } {
    const defaultX = (typeof window !== 'undefined' ? window.innerWidth : 800) / 2;
    const defaultY = (typeof window !== 'undefined' ? window.innerHeight : 600) / 2;

    if (origin instanceof MouseEvent) return { x: origin.clientX, y: origin.clientY };
    if (origin instanceof HTMLElement) {
      const rect = origin.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
    if (origin && typeof origin.x === 'number' && typeof origin.y === 'number') return { x: origin.x, y: origin.y };
    return { x: defaultX, y: defaultY };
  }

  #initSystemTheme(): void {
    this.#osPrefersDark.set(this.#querySystemPrefersDark());
    this.#setupMediaQueryListener();
  }

  #initThemeEffects(): void {
    effect(() => {
      const effective = this.effectiveTheme();
      const current = this.theme();

      this.#applyTheme(effective);
      this.#storage.setItem(THEME_STORAGE_KEY, current);
    });
  }

  #applyTheme(effective: EffectiveTheme): void {
    const docEl = this.#document.documentElement;
    const isDark = effective === 'dark';
    docEl.setAttribute('data-theme', effective);
    docEl.style.colorScheme = effective;
    docEl.classList.toggle('dark', isDark);

    const metaThemeColor = this.#document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) metaThemeColor.setAttribute('content', isDark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR);
  }

  #loadInitialTheme(): Theme {
    const stored = this.#storage.getItem(THEME_STORAGE_KEY);
    return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system';
  }

  #querySystemPrefersDark(): boolean {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  }

  #setupMediaQueryListener(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent): void => {
      this.#osPrefersDark.set(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', listener);
      this.#destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener('change', listener);
      });
    }
  }
}
