import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { AuthPaths } from '@/features/auth/auth.paths';

import { RETURN_URL } from '../auth.constants';
import { AuthStore } from '../store/auth.store';

export function isSafeReturnUrl(url: string | null | undefined): url is string {
  if (!url || !url.startsWith('/') || url.startsWith('//')) return false;
  return !url.startsWith(`/${AuthPaths.LOGIN}`) && !url.startsWith(`/${AuthPaths.REGISTER}`);
}

export const authGuard: CanActivateFn = (_route, state) => {
  const store = inject(AuthStore);
  const router = inject(Router);

  if (!store.isAuthenticated()) {
    return router.createUrlTree(['/', AuthPaths.LOGIN], {
      queryParams: { [RETURN_URL]: state.url },
    });
  }

  return true;
};

export const guestGuard: CanActivateFn = route => {
  const store = inject(AuthStore);
  const router = inject(Router);

  if (store.isAuthenticated()) {
    const returnUrl = route.queryParamMap.get(RETURN_URL);
    if (isSafeReturnUrl(returnUrl)) return router.parseUrl(returnUrl);
    return router.parseUrl('/');
  }

  return true;
};
