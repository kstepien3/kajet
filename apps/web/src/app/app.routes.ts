import type { Route } from '@angular/router';

import { authGuard } from '@/core/auth';
import { AuthPaths } from '@/features/auth';
import { CookingPaths } from '@/features/cooking';
import { MealPlanPaths } from '@/features/meal-plan';
import { ProfilePaths } from '@/features/profile';
import { RecipesPaths } from '@/features/recipes';
import { ShoppingListPaths } from '@/features/shopping-list';

const AUTH_ROUTE_PATHS: ReadonlySet<string> = new Set([AuthPaths.LOGIN, AuthPaths.REGISTER]);

export const appRoutes: Route[] = [
  {
    path: '',
    canMatch: [(_route, segments): boolean => AUTH_ROUTE_PATHS.has(segments[0]?.path ?? '')],
    loadChildren: () => import('@/features/auth'),
  },
  {
    // Cooking Mode lives outside the app shell so sidebar/mobile nav never mount.
    path: CookingPaths.ROOT,
    canActivate: [authGuard],
    loadChildren: () => import('@/features/cooking'),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('@/layout/kajet-shell'),
    children: [
      { path: '', redirectTo: MealPlanPaths.ROOT, pathMatch: 'full' },
      {
        path: MealPlanPaths.ROOT,
        loadComponent: () => import('@/features/meal-plan'),
      },
      {
        path: RecipesPaths.ROOT,
        loadChildren: () => import('@/features/recipes'),
      },
      {
        path: ShoppingListPaths.ROOT,
        loadComponent: () => import('@/features/shopping-list'),
      },
      {
        path: ProfilePaths.ROOT,
        loadComponent: () => import('@/features/profile'),
      },
      { path: '**', redirectTo: MealPlanPaths.ROOT },
    ],
  },
];
