import baseConfig, { PRODUCTION_RESTRICTED_SYNTAX } from '../../eslint.config.mjs';

const eslintConfig = [
  ...baseConfig,
  {
    files: ['**/*.json'],
    rules: {
      '@nx/dependency-checks': [
        'error',
        {
          ignoredFiles: [
            '{projectRoot}/eslint.config.{js,cjs,mjs,ts,cts,mts}',
            '{projectRoot}/vitest.config.{js,ts,mjs,mts}',
          ],
        },
      ],
    },
    languageOptions: {
      parser: await import('jsonc-eslint-parser'),
    },
  },
  {
    // basePath-relative globs: this config's base path is `libs/shared-contracts`,
    // so the root config's `libs/shared-contracts/...` pattern could never match here.
    files: ['src/lib/**/*.ts'],
    ignores: ['**/*.spec.ts', '**/url.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...PRODUCTION_RESTRICTED_SYNTAX,
        {
          selector: 'CallExpression[callee.property.name="url"]',
          message:
            "Use HttpUrlSchema or HttpUrlInputSchema from './url' instead of bare .url() so non-HTTP(S) schemes are rejected.",
        },
      ],
    },
  },
];

export default eslintConfig;
