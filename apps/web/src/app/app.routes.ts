import type { Route } from '@angular/router';

import { authGuard } from '@/core/auth';
// Paths-only deep imports: importing the feature barrels here would re-export
// their page components into the eager route graph and defeat loadComponent.
import { AuthPaths } from '@/features/auth/auth.paths';
import { CookingPaths } from '@/features/cooking/cooking.paths';
import { MealPlanPaths } from '@/features/meal-plan/meal-plan.paths';
import { ProfilePaths } from '@/features/profile/profile.paths';
import { RecipesPaths } from '@/features/recipes/recipes.paths';
import { ShoppingListPaths } from '@/features/shopping-list/shopping-list.paths';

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
