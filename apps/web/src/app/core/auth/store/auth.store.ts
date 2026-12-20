import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject, isDevMode } from '@angular/core';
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
import { type RxMethod, rxMethod } from '@ngrx/signals/rxjs-interop';
import { catchError, concatMap, map, type Observable, of, pipe, switchMap, take, tap } from 'rxjs';

import { signalStoreDevtools } from '@/core/devtools';
import { LocalStorageService } from '@/core/storage';
import { AppLanguage } from '@/core/translations';
import { AuthPaths } from '@/features/auth';

import { isSafeReturnUrl } from '../guards/auth.guard';
import { AuthApiService } from '../services/auth-api.service';
import { UsersApiService } from '../services/users-api.service';

export const LANGUAGE_STORAGE_KEY = 'kajet_language';
// Dev-only Bearer fallback for proxies/WebViews (e.g. OpenChamber iOS) that drop Set-Cookie/Cookie.
export const DEV_ACCESS_TOKEN_STORAGE_KEY = 'kajet_dev_access_token';

/** Reads the dev-only Bearer token from sessionStorage; always returns null in production. */
export function readDevAccessToken(): string | null {
  if (!isDevMode() || typeof sessionStorage === 'undefined') return null;
  try {
    return sessionStorage.getItem(DEV_ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveDevAccessToken(token: string): void {
  if (!isDevMode() || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(DEV_ACCESS_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage failures in restricted WebViews
  }
}

function clearDevAccessToken(): void {
  if (!isDevMode() || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.removeItem(DEV_ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage failures in restricted WebViews
  }
}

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

/** Persists the active language and keeps Transloco in sync with it. */
function createSyncLanguage(
  storage: LocalStorageService,
  transloco: TranslocoService | null
): (lang: UserProfile['language']) => void {
  return lang => {
    storage.setItem(LANGUAGE_STORAGE_KEY, lang);
    transloco?.setActiveLang(lang);
  };
}

/** State transitions shared by the session actions: sign-in projection and full session reset. */
function createSessionHelpers(
  patch: (partial: Partial<AuthState>) => void,
  syncLanguage: (lang: UserProfile['language']) => void
): {
  applyAuthenticatedUser: (user: UserProfile) => void;
  clearSession: () => void;
} {
  return {
    applyAuthenticatedUser: (user: UserProfile): void => {
      patch({ user, isAuthenticated: true, isInitialized: true, isLoading: false, error: null });
      syncLanguage(user.language);
    },
    clearSession: (): void => {
      clearDevAccessToken();
      patch({ user: null, isAuthenticated: false, isInitialized: true, isLoading: false, isUpdatingProfile: false });
    },
  };
}

/**
 * Shared rxMethod machinery for the credential actions: flips `isLoading`, runs the request,
 * applies the authenticated session and navigates on success, or records the extracted
 * error message (with `fallbackErrorKey`) on failure.
 */
function createAuthMethod<TPayload>(deps: {
  patch: (partial: Partial<AuthState>) => void;
  applyAuthenticatedUser: (user: UserProfile) => void;
  router: Router;
  requestFn: (payload: TPayload) => Observable<AuthSession>;
  fallbackErrorKey: string;
}): (input: { payload: TPayload; redirectUrl?: string }) => void {
  return rxMethod<{ payload: TPayload; redirectUrl?: string }>(
    pipe(
      tap(() => deps.patch({ isLoading: true, error: null })),
      switchMap(({ payload, redirectUrl }) =>
        deps.requestFn(payload).pipe(
          tapResponse({
            next: session => {
              saveDevAccessToken(session.accessToken);
              deps.applyAuthenticatedUser(session.user);
              const targetUrl = isSafeReturnUrl(redirectUrl) ? redirectUrl : '/';
              void deps.router.navigateByUrl(targetUrl);
            },
            error: err => {
              deps.patch({ isLoading: false, error: extractErrorMessage(err, deps.fallbackErrorKey) });
            },
          })
        )
      )
    )
  );
}

/** The store's `login`/`register` actions, wrapping the shared credential machinery. */
function createCredentialMethods(deps: {
  patch: (partial: Partial<AuthState>) => void;
  applyAuthenticatedUser: (user: UserProfile) => void;
  router: Router;
  authApi: AuthApiService;
}): {
  login: (params: { credentials: LoginInput; redirectUrl?: string }) => void;
  register: (params: { data: RegisterInput; redirectUrl?: string }) => void;
} {
  const loginMethod = createAuthMethod<LoginInput>({
    patch: deps.patch,
    applyAuthenticatedUser: deps.applyAuthenticatedUser,
    router: deps.router,
    requestFn: credentials => deps.authApi.login(credentials),
    fallbackErrorKey: 'ERRORS.LOGIN_FAILED',
  });
  const registerMethod = createAuthMethod<RegisterInput>({
    patch: deps.patch,
    applyAuthenticatedUser: deps.applyAuthenticatedUser,
    router: deps.router,
    requestFn: data => deps.authApi.register(data),
    fallbackErrorKey: 'ERRORS.REGISTRATION_FAILED',
  });

  return {
    login: params => loginMethod({ payload: params.credentials, redirectUrl: params.redirectUrl }),
    register: params => registerMethod({ payload: params.data, redirectUrl: params.redirectUrl }),
  };
}

/**
 * Restores the session on app start: applies the stored language when valid, fetches
 * `GET /auth/me`, and clears the session when the request fails (401 or network).
 */
function createHydrateSession(deps: {
  storage: LocalStorageService;
  transloco: TranslocoService | null;
  authApi: Pick<AuthApiService, 'getMe'>;
  applyAuthenticatedUser: (user: UserProfile) => void;
  clearSession: () => void;
}): () => Observable<UserProfile | null> {
  return () => {
    const storedLang = deps.storage.getItem(LANGUAGE_STORAGE_KEY);
    if (storedLang === AppLanguage.EN || storedLang === AppLanguage.PL) deps.transloco?.setActiveLang(storedLang);

    return deps.authApi.getMe().pipe(
      tap(user => deps.applyAuthenticatedUser(user)),
      catchError(() => {
        deps.clearSession();
        return of(null);
      })
    );
  };
}

/** The store's `updatePreferences` action: PATCHes preferences and syncs the language on success. */
function createUpdatePreferences(deps: {
  patch: (partial: Partial<AuthState>) => void;
  usersApi: UsersApiService;
  syncLanguage: (lang: UserProfile['language']) => void;
}): RxMethod<{
  dto: UpdateUserPreferencesInput;
  onSuccess?: (user: UserProfile) => void;
  onError?: (err: unknown) => void;
}> {
  return rxMethod<{
    dto: UpdateUserPreferencesInput;
    onSuccess?: (user: UserProfile) => void;
    onError?: (err: unknown) => void;
  }>(
    pipe(
      tap(() => deps.patch({ isUpdatingProfile: true, error: null })),
      concatMap(({ dto, onSuccess, onError }) =>
        deps.usersApi.updatePreferences(dto).pipe(
          tapResponse({
            next: updatedUser => {
              deps.patch({ user: updatedUser, isUpdatingProfile: false });
              deps.syncLanguage(updatedUser.language);
              onSuccess?.(updatedUser);
            },
            error: err => {
              deps.patch({ isUpdatingProfile: false, error: extractErrorMessage(err, 'ERRORS.UPDATE_FAILED') });
              onError?.(err);
            },
          })
        )
      )
    )
  );
}

/** Fires the logout request (fire-and-forget), clears the session and navigates to /login. */
function createLogout(deps: {
  authApi: Pick<AuthApiService, 'logout'>;
  router: Router;
  clearSession: () => void;
}): () => void {
  return () => {
    deps.authApi
      .logout()
      .pipe(
        take(1),
        map(() => true),
        catchError(() => of(false))
      )
      .subscribe();
    deps.clearSession();
    void deps.router.navigate(['/', AuthPaths.LOGIN]);
  };
}

/** Assembles every `withMethods` action of `AuthStore` from narrow, typed dependencies. */
function createAuthMethods(deps: {
  patch: (partial: Partial<AuthState>) => void;
  appMode: () => AppMode;
  authApi: AuthApiService;
  usersApi: UsersApiService;
  router: Router;
  transloco: TranslocoService | null;
  storage: LocalStorageService;
}): {
  clearError: () => void;
  clearSession: () => void;
  hydrateSession: () => Observable<UserProfile | null>;
  login: (params: { credentials: LoginInput; redirectUrl?: string }) => void;
  register: (params: { data: RegisterInput; redirectUrl?: string }) => void;
  updatePreferences: RxMethod<{
    dto: UpdateUserPreferencesInput;
    onSuccess?: (user: UserProfile) => void;
    onError?: (err: unknown) => void;
  }>;
  toggleAppMode: (options?: { onError?: (err: unknown) => void }) => void;
  logout: () => void;
} {
  const { patch, authApi, usersApi, router, transloco, storage, appMode } = deps;
  const syncLanguage = createSyncLanguage(storage, transloco);
  const { applyAuthenticatedUser, clearSession } = createSessionHelpers(patch, syncLanguage);
  const updatePreferences = createUpdatePreferences({ patch, usersApi, syncLanguage });
  const { login, register } = createCredentialMethods({ patch, applyAuthenticatedUser, router, authApi });

  return {
    clearError: (): void => patch({ error: null }),
    clearSession,
    hydrateSession: createHydrateSession({ storage, transloco, authApi, applyAuthenticatedUser, clearSession }),
    login,
    register,
    updatePreferences,
    toggleAppMode: (options?: { onError?: (err: unknown) => void }): void => {
      const nextMode: AppMode = appMode() === 'macro' ? 'simple' : 'macro';
      updatePreferences({ dto: { appMode: nextMode }, onError: options?.onError });
    },
    logout: createLogout({ authApi, router, clearSession }),
  };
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
    ) =>
      createAuthMethods({
        patch: (partial: Partial<AuthState>): void => patchState(store, partial),
        appMode: store.appMode,
        authApi,
        usersApi,
        router,
        transloco,
        storage,
      })
  ),
  withHooks({
    onInit(store) {
      signalStoreDevtools('AuthStore', store);
    },
  })
);
