import type { Route } from '@angular/router';

import { authGuard } from '@/core/auth';
import { authRoutes } from '@/features/auth';
import { MealPlanPaths } from '@/features/meal-plan';
import { ProfilePaths } from '@/features/profile';
import { RecipesPaths } from '@/features/recipes';
import { ShoppingListPaths } from '@/features/shopping-list';

export const appRoutes: Route[] = [
  ...authRoutes,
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
        loadChildren: () => import('@/features/recipes').then(m => m.recipesRoutes),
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
