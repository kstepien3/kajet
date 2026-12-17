import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideTransloco } from '@jsverse/transloco';

import {
  defaultTranslocoConfig,
  initializeAuth,
  initializeNavigationHistory,
  initializeTheme,
  TranslocoHttpLoader,
  withCredentialsInterceptor,
} from '@/core';

import { appRoutes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZonelessChangeDetection(),
    provideBrowserGlobalErrorListeners(),
    provideRouter(appRoutes),
    provideHttpClient(withInterceptors([withCredentialsInterceptor])),
    provideTransloco({
      config: defaultTranslocoConfig,
      loader: TranslocoHttpLoader,
    }),
    provideAppInitializer(initializeAuth()),
    provideAppInitializer(initializeNavigationHistory()),
    provideAppInitializer(initializeTheme()),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
