import { isDevMode } from '@angular/core';
import type { TranslocoConfig } from '@jsverse/transloco';

export enum AppLanguage {
  EN = 'en',
  PL = 'pl',
}

export const AVAILABLE_LANGUAGES = Object.values(AppLanguage);
export const DEFAULT_LANGUAGE = AppLanguage.EN;

const LANGUAGE_VALUES: ReadonlySet<string> = new Set<string>(AVAILABLE_LANGUAGES);

export function isAppLanguage(value: string): value is AppLanguage {
  return LANGUAGE_VALUES.has(value);
}

export const defaultTranslocoConfig: Partial<TranslocoConfig> = {
  availableLangs: [...AVAILABLE_LANGUAGES],
  defaultLang: DEFAULT_LANGUAGE,
  reRenderOnLangChange: true,
  prodMode: !isDevMode(),
};
