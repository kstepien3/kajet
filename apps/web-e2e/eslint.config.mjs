import playwright from 'eslint-plugin-playwright';
import baseConfig from '../../eslint.config.mjs';

const eslintConfig = [
  playwright.configs['flat/recommended'],
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.js'],
    rules: {
      'playwright/no-wait-for-timeout': 'error',
    },
  },
  {
    // ESLint 10 resolves configs from each linted file's directory, so the
    // root config's relative `apps/*-e2e/**` patterns never match here; the
    // test relaxations live in this (basePath-relative) project config.
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
];

export default eslintConfig;
