import { HttpErrorResponse, type HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '@env/environment';
import { catchError, throwError } from 'rxjs';

import { AuthStore, readDevAccessToken, RETURN_URL } from '@/core/auth';
import { AuthPaths } from '@/features/auth';

const AUTH_SESSION_BYPASS_PATHS = [
  `auth/${AuthPaths.LOGIN}`,
  `auth/${AuthPaths.REGISTER}`,
  `auth/${AuthPaths.LOGOUT}`,
  `auth/${AuthPaths.ME}`,
];

export const withCredentialsInterceptor: HttpInterceptorFn = (req, next) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);

  const isApiRequest = req.url.startsWith(environment.api);
  const devAccessToken = isApiRequest ? readDevAccessToken() : null;
  const forwardedReq = isApiRequest
    ? req.clone({
        withCredentials: true,
        ...(devAccessToken ? { setHeaders: { Authorization: `Bearer ${devAccessToken}` } } : {}),
      })
    : req;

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
