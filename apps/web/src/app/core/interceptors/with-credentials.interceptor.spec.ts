import type { HttpHandlerFn } from '@angular/common/http';
import { HttpErrorResponse, HttpRequest, HttpResponse, HttpStatusCode } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';

import { AuthStore, DEV_ACCESS_TOKEN_STORAGE_KEY } from '@/core/auth';

import { withCredentialsInterceptor } from './with-credentials.interceptor';

describe('withCredentialsInterceptor', () => {
  afterEach(() => {
    sessionStorage.removeItem(DEV_ACCESS_TOKEN_STORAGE_KEY);
  });
  function setup() {
    const navigate = vi.fn().mockResolvedValue(true);
    const clearSession = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: Router, useValue: { navigate, url: '/profile' } },
        { provide: AuthStore, useValue: { clearSession } },
      ],
    });

    const callInterceptor = (req: HttpRequest<unknown>, next: HttpHandlerFn) => {
      let result: ReturnType<typeof withCredentialsInterceptor> | undefined;
      TestBed.runInInjectionContext(() => {
        result = withCredentialsInterceptor(req, next);
      });
      if (!result) throw new Error('Expected interceptor result');
      return result;
    };

    return { navigate, clearSession, callInterceptor };
  }

  it('should clone API requests with withCredentials: true', () => {
    const { callInterceptor } = setup();
    const req = new HttpRequest('GET', '/api/users/me');
    let forwarded: HttpRequest<unknown> | undefined;

    callInterceptor(req, incoming => {
      forwarded = incoming;
      return of(new HttpResponse({ status: HttpStatusCode.Ok }));
    }).subscribe();

    expect(forwarded?.withCredentials).toBe(true);
    expect(forwarded?.headers.has('Authorization')).toBe(false);
  });

  it('should attach Authorization Bearer header on API requests when a dev token is stored', () => {
    sessionStorage.setItem(DEV_ACCESS_TOKEN_STORAGE_KEY, 'dev-jwt-token');
    const { callInterceptor } = setup();
    const req = new HttpRequest('GET', '/api/recipes');
    let forwarded: HttpRequest<unknown> | undefined;

    callInterceptor(req, incoming => {
      forwarded = incoming;
      return of(new HttpResponse({ status: HttpStatusCode.Ok }));
    }).subscribe();

    expect(forwarded?.withCredentials).toBe(true);
    expect(forwarded?.headers.get('Authorization')).toBe('Bearer dev-jwt-token');
  });

  it('should not attach Authorization Bearer header to non-API requests', () => {
    sessionStorage.setItem(DEV_ACCESS_TOKEN_STORAGE_KEY, 'dev-jwt-token');
    const { callInterceptor } = setup();
    const req = new HttpRequest('GET', '/i18n/en.json');
    let forwarded: HttpRequest<unknown> | undefined;

    callInterceptor(req, incoming => {
      forwarded = incoming;
      return of(new HttpResponse({ status: HttpStatusCode.Ok }));
    }).subscribe();

    expect(forwarded?.withCredentials).toBe(false);
    expect(forwarded?.headers.has('Authorization')).toBe(false);
  });

  it('should clear session and navigate to /login on 401 from protected API endpoints', () => {
    const { callInterceptor, clearSession, navigate } = setup();
    const req = new HttpRequest('GET', '/api/users/me');

    callInterceptor(req, () =>
      throwError(() => new HttpErrorResponse({ status: HttpStatusCode.Unauthorized }))
    ).subscribe({ error: () => undefined });

    expect(clearSession).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/', 'login'], { queryParams: { returnUrl: '/profile' } });
  });

  it('should not clear session or redirect on 401 from /api/auth/me or /api/auth/login', () => {
    const { callInterceptor, clearSession, navigate } = setup();
    const meReq = new HttpRequest('GET', '/api/auth/me');
    const loginReq = new HttpRequest('POST', '/api/auth/login', {});

    callInterceptor(meReq, () =>
      throwError(() => new HttpErrorResponse({ status: HttpStatusCode.Unauthorized }))
    ).subscribe({ error: () => undefined });

    callInterceptor(loginReq, () =>
      throwError(() => new HttpErrorResponse({ status: HttpStatusCode.Unauthorized }))
    ).subscribe({ error: () => undefined });

    expect(clearSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });
});
