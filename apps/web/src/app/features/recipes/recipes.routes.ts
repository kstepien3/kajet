import type { Routes } from '@angular/router';

const recipesRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./views/recipes-list/recipes-list'),
  },
  {
    path: 'new',
    loadComponent: () => import('./views/recipe-editor/recipe-editor'),
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./views/recipe-editor/recipe-editor'),
  },
  {
    path: ':id',
    loadComponent: () => import('./views/recipe-detail/recipe-detail'),
  },
];

export default recipesRoutes;
