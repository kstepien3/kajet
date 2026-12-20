import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import type { UserProfile } from '@kajet/shared-contracts';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';

import { createMockUserProfile } from '@/core';

import { AuthStore, DEV_ACCESS_TOKEN_STORAGE_KEY } from './auth.store';

describe('AuthStore', () => {
  const sampleProfile = createMockUserProfile();

  afterEach(() => {
    sessionStorage.removeItem(DEV_ACCESS_TOKEN_STORAGE_KEY);
  });

  function setup() {
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });

    const store = TestBed.inject(AuthStore);
    const httpTesting = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const transloco = TestBed.inject(TranslocoService);
    const navigateByUrlSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    return { store, httpTesting, router, transloco, navigateByUrlSpy, navigateSpy };
  }

  it('should default to unauthenticated Simple Mode state', () => {
    const { store, httpTesting } = setup();

    expect(store.isAuthenticated()).toBe(false);
    expect(store.isInitialized()).toBe(false);
    expect(store.appMode()).toBe('simple');
    expect(store.isMacroMode()).toBe(false);
    expect(store.user()).toBeNull();
    httpTesting.verify();
  });

  it('should hydrate authenticated Member session from GET /api/auth/me and sync active language', async () => {
    const { store, httpTesting, transloco } = setup();
    const plProfile: UserProfile = { ...sampleProfile, language: 'pl', appMode: 'macro' };

    const hydrationPromise = firstValueFrom(store.hydrateSession());

    const req = httpTesting.expectOne('/api/auth/me');
    expect(req.request.method).toBe('GET');
    req.flush(plProfile);

    await hydrationPromise;

    expect(store.isInitialized()).toBe(true);
    expect(store.isAuthenticated()).toBe(true);
    expect(store.user()).toEqual(plProfile);
    expect(store.isMacroMode()).toBe(true);
    expect(transloco.getActiveLang()).toBe('pl');
    httpTesting.verify();
  });

  it('should mark initialized and unauthenticated when GET /api/auth/me returns 401', async () => {
    const { store, httpTesting } = setup();

    const hydrationPromise = firstValueFrom(store.hydrateSession());

    const req = httpTesting.expectOne('/api/auth/me');
    req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    await hydrationPromise;

    expect(store.isInitialized()).toBe(true);
    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    httpTesting.verify();
  });

  it('should register a new Member, set authenticated state, and navigate to home or redirectUrl', () => {
    const { store, httpTesting, navigateByUrlSpy } = setup();

    store.register({
      data: {
        email: 'tytus@kajet.local',
        password: 'Password123!',
        displayName: 'Tytus Bomba',
        language: 'en',
        unitSystem: 'metric',
      },
      redirectUrl: '/recipes',
    });

    const req = httpTesting.expectOne('/api/auth/register');
    expect(req.request.method).toBe('POST');
    req.flush({ user: sampleProfile, accessToken: 'jwt-token' });

    expect(store.isAuthenticated()).toBe(true);
    expect(store.user()).toEqual(sampleProfile);
    expect(sessionStorage.getItem(DEV_ACCESS_TOKEN_STORAGE_KEY)).toBe('jwt-token');
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/recipes');
    httpTesting.verify();
  });

  it('should sign in and expose server error message when credentials are invalid', () => {
    const { store, httpTesting, navigateByUrlSpy } = setup();

    store.login({
      credentials: { email: 'tytus@kajet.local', password: 'wrong' },
    });

    const failReq = httpTesting.expectOne('/api/auth/login');
    expect(failReq.request.method).toBe('POST');
    failReq.flush({ message: 'Invalid email or password' }, { status: 401, statusText: 'Unauthorized' });

    expect(store.isAuthenticated()).toBe(false);
    expect(store.error()).toBe('Invalid email or password');

    store.login({
      credentials: { email: 'tytus@kajet.local', password: 'Password123!' },
    });

    const okReq = httpTesting.expectOne('/api/auth/login');
    okReq.flush({ user: sampleProfile, accessToken: 'jwt-token' });

    expect(store.isAuthenticated()).toBe(true);
    expect(store.error()).toBeNull();
    expect(navigateByUrlSpy).toHaveBeenCalledWith('/');
    httpTesting.verify();
  });

  it('should map 502 Bad Gateway or network errors to ERRORS.SERVICE_UNAVAILABLE instead of raw HTTP URLs', () => {
    const { store, httpTesting } = setup();

    store.login({
      credentials: { email: 'tytus@kajet.local', password: 'Password123!' },
    });

    const req = httpTesting.expectOne('/api/auth/login');
    req.flush('Bad Gateway', { status: 502, statusText: 'Bad Gateway' });

    expect(store.isAuthenticated()).toBe(false);
    expect(store.error()).toBe('ERRORS.SERVICE_UNAVAILABLE');
    httpTesting.verify();
  });

  it('should toggle between Simple Mode and Macro Mode via PATCH /api/users/me', () => {
    const { store, httpTesting, transloco } = setup();

    const hydrationPromise = firstValueFrom(store.hydrateSession());
    httpTesting.expectOne('/api/auth/me').flush(sampleProfile);
    void hydrationPromise;

    store.toggleAppMode();

    const patchReq = httpTesting.expectOne('/api/users/me');
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({ appMode: 'macro' });
    patchReq.flush({ ...sampleProfile, appMode: 'macro' });

    expect(store.isMacroMode()).toBe(true);

    store.updatePreferences({
      dto: { language: 'pl', dailyKcalGoal: 1950 },
    });

    const prefReq = httpTesting.expectOne('/api/users/me');
    expect(prefReq.request.body).toEqual({ language: 'pl', dailyKcalGoal: 1950 });
    prefReq.flush({ ...sampleProfile, appMode: 'macro', language: 'pl', dailyKcalGoal: 1950 });

    expect(transloco.getActiveLang()).toBe('pl');
    expect(store.user()?.dailyKcalGoal).toBe(1950);
    httpTesting.verify();
  });

  it('should clear session and navigate to /login on logout', () => {
    const { store, httpTesting, navigateSpy } = setup();

    store.login({ credentials: { email: 'tytus@kajet.local', password: 'Password123!' } });
    httpTesting.expectOne('/api/auth/login').flush({ user: sampleProfile, accessToken: 'jwt-token' });

    store.logout();

    const logoutReq = httpTesting.expectOne('/api/auth/logout');
    expect(logoutReq.request.method).toBe('POST');
    logoutReq.flush({ message: 'Logged out' });

    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(sessionStorage.getItem(DEV_ACCESS_TOKEN_STORAGE_KEY)).toBeNull();
    expect(navigateSpy).toHaveBeenCalledWith(['/', 'login']);
    httpTesting.verify();
  });

  it('should fall back to / when redirectUrl is unsafe during login', () => {
    const { store, httpTesting, navigateByUrlSpy } = setup();

    store.login({
      credentials: { email: 'tytus@kajet.local', password: 'Password123!' },
      redirectUrl: '//evil.example/phish',
    });

    httpTesting.expectOne('/api/auth/login').flush({ user: sampleProfile, accessToken: 'jwt-token' });

    expect(navigateByUrlSpy).toHaveBeenCalledWith('/');
    httpTesting.verify();
  });
});
