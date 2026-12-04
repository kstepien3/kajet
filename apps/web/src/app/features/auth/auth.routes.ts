import type { Routes } from '@angular/router';

import { guestGuard } from '@/core/auth';

import { AuthPaths } from './auth.paths';

const authRoutes: Routes = [
  {
    path: AuthPaths.LOGIN,
    canActivate: [guestGuard],
    loadComponent: () => import('./views/login/login'),
  },
  {
    path: AuthPaths.REGISTER,
    canActivate: [guestGuard],
    loadComponent: () => import('./views/register/register'),
  },
];

export default authRoutes;
