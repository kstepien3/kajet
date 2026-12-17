import type { Routes } from '@angular/router';

import { RecipesPaths } from '@/features/recipes';

const cookingRoutes: Routes = [
  {
    path: ':id',
    loadComponent: () => import('./views/cooking-mode/cooking-mode'),
  },
  {
    path: '',
    redirectTo: `/${RecipesPaths.ROOT}`,
    pathMatch: 'full',
  },
];

export default cookingRoutes;
