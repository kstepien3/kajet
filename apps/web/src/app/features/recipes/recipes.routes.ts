import type { Routes } from '@angular/router';

const recipesRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./views/recipes-list/recipes-list'),
  },
  {
    path: ':id',
    loadComponent: () => import('./views/recipe-detail/recipe-detail'),
  },
];

export default recipesRoutes;
