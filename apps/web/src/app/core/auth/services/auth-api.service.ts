import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import type { Observable } from 'rxjs';

import { environment } from '@env/environment';
import type { AuthSession, LoginInput, LogoutResponse, RegisterInput, UserProfile } from '@kajet/shared-contracts';

@Service()
export class AuthApiService {
  readonly #apiBase = environment.api;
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
