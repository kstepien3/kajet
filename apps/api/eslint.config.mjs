// @ts-check
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import baseConfig from '../../eslint.config.mjs';

export default defineConfig([
  ...baseConfig,
  {
    files: ['**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.test.ts'],
    languageOptions: {
      globals: {
        ...globals.vitest,
      },
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/cloud/**/*.ts', 'src/app.module.ts', 'src/generated/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/cloud', '**/cloud/**', '../cloud', '../cloud/**', './cloud', './cloud/**'],
              message: 'Core API modules must not import Cloud SaaS modules under src/cloud/.',
            },
          ],
        },
      ],
    },
  },
]);
