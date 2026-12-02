import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router, type RouterStateSnapshot, UrlTree } from '@angular/router';

import { AuthStore } from '../store/auth.store';
import { authGuard, guestGuard } from './auth.guard';

describe('authGuard and guestGuard', () => {
  function setup(options: { isAuthenticated: boolean; returnUrl?: string }) {
    const isAuthenticatedSignal = signal(options.isAuthenticated);

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: AuthStore,
          useValue: {
            isAuthenticated: isAuthenticatedSignal,
            isInitialized: signal(true),
          },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const routeSnapshot = TestBed.inject(ActivatedRoute).snapshot;
    if (options.returnUrl) {
      routeSnapshot.queryParams = { returnUrl: options.returnUrl };
    }

    const runAuthGuard = (url: string) =>
      TestBed.runInInjectionContext(() => authGuard(routeSnapshot, { url } as RouterStateSnapshot));

    const runGuestGuard = (returnUrl?: string) => {
      const snapshot = {
        ...routeSnapshot,
        queryParamMap: {
          get: (key: string) => (key === 'returnUrl' ? (returnUrl ?? null) : null),
        },
      } as unknown as ActivatedRoute['snapshot'];
      return TestBed.runInInjectionContext(() => guestGuard(snapshot, { url: '/login' } as RouterStateSnapshot));
    };

    return { router, runAuthGuard, runGuestGuard };
  }

  it('should redirect unauthenticated users to /login with returnUrl', () => {
    const { router, runAuthGuard } = setup({ isAuthenticated: false });

    const result = runAuthGuard('/recipes/new');

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Frecipes%2Fnew');
  });

  it('should allow authenticated users through authGuard', () => {
    const { runAuthGuard } = setup({ isAuthenticated: true });

    const result = runAuthGuard('/profile');

    expect(result).toBe(true);
  });

  it('should redirect authenticated users away from guest routes to safe returnUrl or /', () => {
    const { router, runGuestGuard } = setup({ isAuthenticated: true });

    const withReturn = runGuestGuard('/profile');
    expect(router.serializeUrl(withReturn as UrlTree)).toBe('/profile');

    const unsafeReturn = runGuestGuard('//evil.example');
    expect(router.serializeUrl(unsafeReturn as UrlTree)).toBe('/');
  });

  it('should allow unauthenticated users through guestGuard', () => {
    const { runGuestGuard } = setup({ isAuthenticated: false });

    expect(runGuestGuard()).toBe(true);
  });
});
