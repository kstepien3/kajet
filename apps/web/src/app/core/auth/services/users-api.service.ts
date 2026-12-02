import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { UpdateUserPreferencesInput, UserProfile } from '@kajet/shared-contracts';
import type { Observable } from 'rxjs';

import { APP_ENV } from '@/core/env/app-env.config';

@Service()
export class UsersApiService {
  readonly #apiBase = inject(APP_ENV, { optional: true })?.api ?? '/api';
  readonly #http = inject(HttpClient);

  getProfile(): Observable<UserProfile> {
    return this.#http.get<UserProfile>(`${this.#apiBase}/users/me`);
  }

  updatePreferences(dto: UpdateUserPreferencesInput): Observable<UserProfile> {
    return this.#http.patch<UserProfile>(`${this.#apiBase}/users/me`, dto);
  }
}
