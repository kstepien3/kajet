import { type EnvironmentProviders, inject, Injectable, InjectionToken, type Provider } from '@angular/core';
import { provideTransloco, type Translation, type TranslocoLoader, type TranslocoOptions } from '@jsverse/transloco';
import { type Observable, of } from 'rxjs';

import { defaultTranslocoConfig } from './translations.config';
import { TranslocoHttpLoader } from './translations.loader';

export const translationsProvider = provideTransloco({
  config: defaultTranslocoConfig,
  loader: TranslocoHttpLoader,
});

export const TEST_TRANSLATION_OVERRIDES = new InjectionToken<Record<string, Translation>>('TEST_TRANSLATION_OVERRIDES');

@Injectable()
export class TestTranslationsLoader implements TranslocoLoader {
  readonly #overrides = inject(TEST_TRANSLATION_OVERRIDES, { optional: true });

  getTranslation(lang: string): Observable<Translation> {
    const base: Record<string, Translation> = {
      en: {
        COMMON: { CANCEL: 'Cancel', SAVE: 'Save' },
        NAV: { MAIN_NAVIGATION: 'Main navigation' },
        SITE: { NAME: 'Kajet' },
      },
      pl: {
        COMMON: { CANCEL: 'Anuluj', SAVE: 'Zapisz' },
        NAV: { MAIN_NAVIGATION: 'Główna nawigacja' },
        SITE: { NAME: 'Kajet' },
      },
    };

    const targetBase = base[lang] ?? base['en'];
    const targetOverride = this.#overrides?.[lang] ?? {};

    return of({
      ...targetBase,
      ...targetOverride,
    });
  }
}

export function provideTestTranslations(
  options?: Partial<TranslocoOptions>,
  customTranslations?: Record<string, Translation>
): (EnvironmentProviders | Provider)[] {
  const providers: (EnvironmentProviders | Provider)[] = [
    ...provideTransloco({
      config: {
        availableLangs: ['en', 'pl'],
        defaultLang: 'en',
        ...options?.config,
      },
      loader: options?.loader ?? TestTranslationsLoader,
      ...options,
    }),
  ];

  if (customTranslations) {
    providers.push({
      provide: TEST_TRANSLATION_OVERRIDES,
      useValue: customTranslations,
    });
  }

  return providers;
}
