import { type Provider } from '@angular/core';
import type { Environment } from '@env/environment.interface';

import { APP_ENV } from '../env/app-env.config';

export function provideTestAppEnv(overrides?: Partial<Environment>): Provider {
  return {
    provide: APP_ENV,
    useValue: {
      api: '/api',
      ...overrides,
    },
  };
}
