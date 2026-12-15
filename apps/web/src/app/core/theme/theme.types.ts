import { marker } from '@jsverse/transloco-keys-manager/marker';

export type Theme = 'light' | 'dark' | 'system';
export type EffectiveTheme = 'light' | 'dark';

export interface ThemeOption {
  readonly value: Theme;
  readonly labelKey: string;
  readonly icon: string;
}

export interface ViewTransitionHandle {
  ready: Promise<void>;
}

export type ViewTransitionDocument = Document & {
  startViewTransition: (callback: () => void) => ViewTransitionHandle;
};

export const THEME_STORAGE_KEY = 'kajet_theme';

export const THEME_TRANSLATION_KEYS = [
  marker('THEME.TOGGLE'),
  marker('THEME.SWITCH_TO_LIGHT'),
  marker('THEME.SWITCH_TO_DARK'),
  marker('THEME.LIGHT'),
  marker('THEME.DARK'),
  marker('THEME.SYSTEM'),
];
