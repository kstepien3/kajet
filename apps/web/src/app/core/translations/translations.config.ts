import { isDevMode } from '@angular/core';
import type { TranslocoConfig } from '@jsverse/transloco';

export const AVAILABLE_LANGUAGES = ['en', 'pl'] as const;
export type AppLanguage = (typeof AVAILABLE_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: AppLanguage = 'en';

export const defaultTranslocoConfig: Partial<TranslocoConfig> = {
  availableLangs: [...AVAILABLE_LANGUAGES],
  defaultLang: DEFAULT_LANGUAGE,
  reRenderOnLangChange: true,
  prodMode: !isDevMode(),
};
