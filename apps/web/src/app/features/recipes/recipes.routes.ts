import type { Routes } from '@angular/router';

const recipesRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./recipes'),
  },
];

export default recipesRoutes;
