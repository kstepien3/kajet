import { HttpErrorResponse, type HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { AuthStore, RETURN_URL } from '@/core/auth';
import { APP_ENV } from '@/core/env/app-env.config';
import { AuthPaths } from '@/features/auth';

const AUTH_SESSION_BYPASS_PATHS = ['/auth/login', '/auth/register', '/auth/logout', '/auth/me'];

export const withCredentialsInterceptor: HttpInterceptorFn = (req, next) => {
  const apiBase = inject(APP_ENV, { optional: true })?.api ?? '/api';
  const authStore = inject(AuthStore);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(apiBase) || req.url.startsWith('/api');
  const forwardedReq = isApiRequest ? req.clone({ withCredentials: true }) : req;

  return next(forwardedReq).pipe(
    catchError((error: unknown) => {
      if (
        error instanceof HttpErrorResponse &&
        error.status === Number(HttpStatusCode.Unauthorized) &&
        isApiRequest &&
        !AUTH_SESSION_BYPASS_PATHS.some(path => req.url.includes(path))
      ) {
        authStore.clearSession();
        const currentUrl = router.url;
        const preserveReturn =
          currentUrl.startsWith('/') &&
          !currentUrl.startsWith(`/${AuthPaths.LOGIN}`) &&
          !currentUrl.startsWith(`/${AuthPaths.REGISTER}`);
        void router.navigate(
          ['/', AuthPaths.LOGIN],
          preserveReturn ? { queryParams: { [RETURN_URL]: currentUrl } } : undefined
        );
      }

      return throwError(() => error);
    })
  );
};
