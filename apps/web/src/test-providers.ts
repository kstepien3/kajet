import { EnvironmentProviders, importProvidersFrom, Provider, provideZonelessChangeDetection } from '@angular/core';
import { TranslocoTestingModule } from '@jsverse/transloco';

import { AVAILABLE_LANGUAGES, DEFAULT_LANGUAGE } from '@/core';

import en from '../public/i18n/en.json';
import pl from '../public/i18n/pl.json';

export default [
  provideZonelessChangeDetection(),
  importProvidersFrom(
    TranslocoTestingModule.forRoot({
      langs: { en, pl },
      translocoConfig: {
        availableLangs: [...AVAILABLE_LANGUAGES],
        defaultLang: DEFAULT_LANGUAGE,
        reRenderOnLangChange: true,
      },
      preloadLangs: true,
    })
  ),
] as (Provider | EnvironmentProviders)[];
