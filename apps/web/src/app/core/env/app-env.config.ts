import { InjectionToken } from '@angular/core';
import { environment } from '@env/environment';
import { Environment } from '@env/environment.interface';

export const APP_ENV = new InjectionToken<Environment>('APP_ENV');

export const appEnvProvider = { provide: APP_ENV, useValue: environment };
