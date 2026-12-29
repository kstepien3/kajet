import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';

import { environment } from '@env/environment';
import type { UpdateUserPreferencesInput, UserProfile } from '@kajet/shared-contracts';

@Service()
export class UsersApiService {
  readonly #apiBase = environment.api;
  readonly #http = inject(HttpClient);

  getProfile(): Observable<UserProfile> {
    return this.#http.get<UserProfile>(`${this.#apiBase}/users/me`);
  }

  updatePreferences(dto: UpdateUserPreferencesInput): Observable<UserProfile> {
    return this.#http.patch<UserProfile>(`${this.#apiBase}/users/me`, dto);
  }
}
