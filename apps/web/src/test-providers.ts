import { EnvironmentProviders, Provider, provideZonelessChangeDetection } from '@angular/core';

export default [provideZonelessChangeDetection()] as (Provider | EnvironmentProviders)[];
