import type { TranslocoGlobalConfig } from '@jsverse/transloco-utils';

const config: TranslocoGlobalConfig = {
  rootTranslationsPath: 'apps/web/public/i18n/',
  langs: ['en', 'pl'],
  keysManager: {
    input: ['apps/web/src/app'],
    output: 'apps/web/public/i18n',
    sort: true,
    unflat: true,
    defaultValue: '',
  },
};

export default config;
