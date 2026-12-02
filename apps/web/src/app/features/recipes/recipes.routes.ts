import type { Routes } from '@angular/router';

import { RecipesPaths } from './recipes.paths';

export const recipesRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./recipes'),
  },
  {
    path: RecipesPaths.NEW,
    loadComponent: () => import('./recipes-new'),
  },
];
