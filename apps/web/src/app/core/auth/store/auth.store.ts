import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type {
  AppMode,
  AuthSession,
  LoginInput,
  RegisterInput,
  UpdateUserPreferencesInput,
  UserProfile,
} from '@kajet/shared-contracts';
import { tapResponse } from '@ngrx/operators';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { catchError, concatMap, map, type Observable, of, pipe, switchMap, take, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';
import { LocalStorageService } from '@/core/storage';
import { AppLanguage } from '@/core/translations';
import { AuthPaths } from '@/features/auth';

import { isSafeReturnUrl } from '../guards/auth.guard';
import { AuthApiService } from '../services/auth-api.service';
import { UsersApiService } from '../services/users-api.service';

export const LANGUAGE_STORAGE_KEY = 'kajet_language';

interface AuthState {
  isAuthenticated: boolean;
  isInitialized: boolean;
  isLoading: boolean;
  isUpdatingProfile: boolean;
  error: string | null;
  user: UserProfile | null;
}

const initialState: AuthState = {
  isAuthenticated: false,
  isInitialized: false,
  isLoading: false,
  isUpdatingProfile: false,
  error: null,
  user: null,
};

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof HttpErrorResponse) {
    const body: unknown = err.error;
    if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string' && body.message) {
      return body.message;
    }
    if (err.status === 0 || err.status === 502 || err.status === 503 || err.status === 504) {
      return 'ERRORS.SERVICE_UNAVAILABLE';
    }
  }
  return fallback;
}

export const AuthStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed(({ user }) => ({
    displayName: computed(() => user()?.displayName ?? ''),
    userEmail: computed(() => user()?.email ?? ''),
    appMode: computed<AppMode>(() => user()?.appMode ?? 'simple'),
    isMacroMode: computed(() => (user()?.appMode ?? 'simple') === 'macro'),
    activeHousehold: computed(() => user()?.activeHousehold ?? null),
    language: computed(() => user()?.language ?? AppLanguage.EN),
    unitSystem: computed(() => user()?.unitSystem ?? 'metric'),
  })),
  withMethods(
    (
      store,
      authApi = inject(AuthApiService),
      usersApi = inject(UsersApiService),
      router = inject(Router),
      transloco = inject(TranslocoService, { optional: true }),
      storage = inject(LocalStorageService)
    ) => {
      const syncLanguage = (lang: UserProfile['language']): void => {
        storage.setItem(LANGUAGE_STORAGE_KEY, lang);
        transloco?.setActiveLang(lang);
      };

      const applyAuthenticatedUser = (user: UserProfile): void => {
        patchState(store, {
          user,
          isAuthenticated: true,
          isInitialized: true,
          isLoading: false,
          error: null,
        });
        syncLanguage(user.language);
      };

      const clearSession = (): void => {
        patchState(store, {
          user: null,
          isAuthenticated: false,
          isInitialized: true,
          isLoading: false,
          isUpdatingProfile: false,
        });
      };

      const createAuthMethod = <TPayload>(
        requestFn: (payload: TPayload) => Observable<AuthSession>,
        fallbackErrorKey: string
      ): ((input: { payload: TPayload; redirectUrl?: string }) => void) =>
        rxMethod<{ payload: TPayload; redirectUrl?: string }>(
          pipe(
            tap(() => patchState(store, { isLoading: true, error: null })),
            switchMap(({ payload, redirectUrl }) =>
              requestFn(payload).pipe(
                tapResponse({
                  next: session => {
                    applyAuthenticatedUser(session.user);
                    const targetUrl = isSafeReturnUrl(redirectUrl) ? redirectUrl : '/';
                    void router.navigateByUrl(targetUrl);
                  },
                  error: err => {
                    patchState(store, {
                      isLoading: false,
                      error: extractErrorMessage(err, fallbackErrorKey),
                    });
                  },
                })
              )
            )
          )
        );

      const loginMethod = createAuthMethod<LoginInput>(
        credentials => authApi.login(credentials),
        'ERRORS.LOGIN_FAILED'
      );
      const registerMethod = createAuthMethod<RegisterInput>(
        data => authApi.register(data),
        'ERRORS.REGISTRATION_FAILED'
      );

      return {
        clearError(): void {
          patchState(store, { error: null });
        },

        clearSession,

        hydrateSession(): Observable<UserProfile | null> {
          const storedLang = storage.getItem(LANGUAGE_STORAGE_KEY);
          if (storedLang === AppLanguage.EN || storedLang === AppLanguage.PL) transloco?.setActiveLang(storedLang);

          return authApi.getMe().pipe(
            tap(user => applyAuthenticatedUser(user)),
            catchError(() => {
              clearSession();
              return of(null);
            })
          );
        },

        login(params: { credentials: LoginInput; redirectUrl?: string }): void {
          loginMethod({ payload: params.credentials, redirectUrl: params.redirectUrl });
        },

        register(params: { data: RegisterInput; redirectUrl?: string }): void {
          registerMethod({ payload: params.data, redirectUrl: params.redirectUrl });
        },

        updatePreferences: rxMethod<{
          dto: UpdateUserPreferencesInput;
          onSuccess?: (user: UserProfile) => void;
          onError?: (err: unknown) => void;
        }>(
          pipe(
            tap(() => patchState(store, { isUpdatingProfile: true, error: null })),
            concatMap(({ dto, onSuccess, onError }) =>
              usersApi.updatePreferences(dto).pipe(
                tapResponse({
                  next: updatedUser => {
                    patchState(store, { user: updatedUser, isUpdatingProfile: false });
                    syncLanguage(updatedUser.language);
                    onSuccess?.(updatedUser);
                  },
                  error: err => {
                    patchState(store, {
                      isUpdatingProfile: false,
                      error: extractErrorMessage(err, 'ERRORS.UPDATE_FAILED'),
                    });
                    onError?.(err);
                  },
                })
              )
            )
          )
        ),

        toggleAppMode(options?: { onError?: (err: unknown) => void }): void {
          const currentMode = store.appMode();
          const nextMode: AppMode = currentMode === 'macro' ? 'simple' : 'macro';
          this.updatePreferences({ dto: { appMode: nextMode }, onError: options?.onError });
        },

        logout(): void {
          authApi
            .logout()
            .pipe(
              take(1),
              map(() => true),
              catchError(() => of(false))
            )
            .subscribe();
          clearSession();
          void router.navigate(['/', AuthPaths.LOGIN]);
        },
      };
    }
  ),
  withHooks({
    onInit(store) {
      signalStoreDevtools('AuthStore', store);
    },
  })
);
