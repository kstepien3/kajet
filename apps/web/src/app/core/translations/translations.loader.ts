import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { Translation, TranslocoLoader } from '@jsverse/transloco';
import { Observable } from 'rxjs';

import type { AppLanguage } from './translations.config';

@Service()
export class TranslocoHttpLoader implements TranslocoLoader {
  readonly #http = inject(HttpClient);

  getTranslation(lang: AppLanguage): Observable<Translation> {
    return this.#http.get<Translation>(`/i18n/${lang}.json`);
  }
}
