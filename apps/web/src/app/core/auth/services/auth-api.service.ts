import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { AuthSession, LoginInput, LogoutResponse, RegisterInput, UserProfile } from '@kajet/shared-contracts';
import type { Observable } from 'rxjs';

import { APP_ENV } from '@/core/env/app-env.config';

@Service()
export class AuthApiService {
  readonly #apiBase = inject(APP_ENV, { optional: true })?.api ?? '/api';
  readonly #http = inject(HttpClient);

  register(dto: RegisterInput): Observable<AuthSession> {
    return this.#http.post<AuthSession>(`${this.#apiBase}/auth/register`, dto);
  }

  login(credentials: LoginInput): Observable<AuthSession> {
    return this.#http.post<AuthSession>(`${this.#apiBase}/auth/login`, credentials);
  }

  logout(): Observable<LogoutResponse> {
    return this.#http.post<LogoutResponse>(`${this.#apiBase}/auth/logout`, {});
  }

  getMe(): Observable<UserProfile> {
    return this.#http.get<UserProfile>(`${this.#apiBase}/auth/me`);
  }
}
