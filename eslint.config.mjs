// @ts-check
import { fileURLToPath } from 'node:url';
import eslint from '@eslint/js';
import nx from '@nx/eslint-plugin';
import { defineConfig } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import { importX } from 'eslint-plugin-import-x';
import perfectionist from 'eslint-plugin-perfectionist';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import unusedImports from 'eslint-plugin-unused-imports';
import tseslint from 'typescript-eslint';

import { kajetRulesPlugin } from './eslint-rules/index.mjs';

/*
 * ESLint resolves a file's config starting from the file's own directory, so
 * e2e files are linted through apps/web-e2e and apps/api-e2e configs whose
 * base path is that project folder. Relative ignore patterns like
 * 'apps/web-e2e/**' resolve against that folder and never match. A function
 * matcher receives the absolute file path and works regardless of base path.
 */
const isE2eTestFile = filePath => /[\\/]apps[\\/](?:web|api)-e2e[\\/]/.test(filePath);

// Anchors `perfectionist/sort-imports` tsconfig lookup at the repo root so the
// nearest per-project tsconfig.json is found regardless of the lint cwd.
const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));

export const PRODUCTION_CODE_IGNORES = [
  '**/*.spec.ts',
  '**/*.test.ts',
  '**/*.e2e-spec.ts',
  '**/test-providers.ts',
  '**/src/generated/**',
  'apps/*-e2e/**',
  isE2eTestFile,
];

export const PRODUCTION_RESTRICTED_SYNTAX = [
  {
    selector: 'TSAsExpression:not([typeAnnotation.typeName.name="const"])',
    message:
      'Type assertions using "as" are not allowed in production code. Use explicit typing, a type guard, a typed helper, or satisfies.',
  },
  {
    selector: 'TSTypeAssertion',
    message:
      'Angle-bracket type assertions are not allowed in production code. Use explicit typing, a type guard, a typed helper, or satisfies.',
  },
];

export default defineConfig([
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    ignores: [
      '**/dist',
      '**/out-tsc',
      '**/vitest.config.*.timestamp*',
      '**/.angular/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/src/generated/**',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx', '**/*.js', '**/*.jsx'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          allow: ['^.*/eslint(\\.base)?\\.config\\.[cm]?[jt]s$'],
          depConstraints: [
            {
              sourceTag: 'scope:web',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:web'],
            },
            {
              sourceTag: 'scope:api',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:api'],
            },
            {
              sourceTag: 'scope:shared',
              onlyDependOnLibsWithTags: ['scope:shared'],
            },
            {
              sourceTag: 'scope:e2e',
              onlyDependOnLibsWithTags: ['scope:shared', 'scope:web', 'scope:api'],
            },
            {
              sourceTag: 'type:domain',
              onlyDependOnLibsWithTags: ['type:domain'],
            },
            {
              sourceTag: 'type:contracts',
              onlyDependOnLibsWithTags: ['type:contracts'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommendedTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    plugins: {
      'unused-imports': unusedImports,
      unicorn,
      'import-x': importX,
      perfectionist,
    },
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['transloco.config.ts'],
        },
      },
    },
    rules: {
      // --- Unused Imports & Vars ---
      '@typescript-eslint/no-unused-vars': 'off',
      'unused-imports/no-unused-imports': 'error',
      'unused-imports/no-unused-vars': [
        'warn',
        { vars: 'all', varsIgnorePattern: '^_', args: 'after-used', argsIgnorePattern: '^_' },
      ],

      // --- Imports & Exports ---
      'import-x/no-duplicates': 'warn',
      'perfectionist/sort-imports': [
        'error',
        {
          groups: [
            ['side-effect', 'side-effect-style'],
            'builtin',
            'external',
            ['tsconfig-path', 'internal', 'subpath'],
            ['parent', 'sibling', 'index'],
            'unknown',
          ],
          tsconfig: { rootDir: REPO_ROOT },
        },
      ],
      'perfectionist/sort-named-imports': 'error',
      'perfectionist/sort-exports': 'error',
      'perfectionist/sort-named-exports': 'error',

      // --- TypeScript Best Practices ---
      '@typescript-eslint/array-type': ['warn'],
      '@typescript-eslint/consistent-indexed-object-style': 'off',
      '@typescript-eslint/consistent-type-assertions': 'warn',
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/explicit-member-accessibility': ['error', { accessibility: 'no-public' }],
      // `type: 'unsorted'` keeps the original order inside each group so field
      // initialization order (signals, `computed`, `this.*` references) is
      // never reshuffled. Groups mirror the previous `member-ordering`
      // segments; `#private` maps to the `private` modifier, and getters,
      // setters and arrow-function fields share their method rank.
      // Dependency detection stays constrained: lazy callbacks (`computed`,
      // `signal`, …) run after construction, so references inside them must
      // not reorder fields; only eager initializer references are honored.
      'perfectionist/sort-classes': [
        'error',
        {
          type: 'unsorted',
          useExperimentalDependencyDetection: false,
          ignoreCallbackDependenciesPatterns: [
            'computed',
            'linkedSignal',
            'signal',
            'effect',
            'input',
            'model',
            'viewChild',
            'viewChildren',
            'contentChild',
            'contentChildren',
            'afterNextRender',
            'afterEveryRender',
            'untracked',
            'toSignal',
            'toObservable',
            'resource',
            'httpResource',
            // `@angular/forms/signals` validators run on validation, not during
            // construction, so their callbacks hold no initialization ordering.
            'form',
            'validate',
            'hidden',
          ],
          groups: [
            'index-signature',
            'public-static-property',
            'protected-static-property',
            'private-static-property',
            'public-decorated-property',
            'protected-decorated-property',
            'private-decorated-property',
            'public-property',
            'protected-property',
            'private-property',
            'constructor',
            'public-static-method',
            'protected-static-method',
            'private-static-method',
            'public-decorated-method',
            'protected-decorated-method',
            'private-decorated-method',
            ['public-method', 'public-get-method', 'public-set-method', 'public-function-property'],
            ['protected-method', 'protected-get-method', 'protected-set-method', 'protected-function-property'],
            ['private-method', 'private-get-method', 'private-set-method', 'private-function-property'],
            'unknown',
          ],
        },
      ],
      '@typescript-eslint/naming-convention': [
        'warn',
        { selector: 'variable', format: ['camelCase', 'UPPER_CASE', 'PascalCase'] },
      ],
      '@typescript-eslint/no-empty-function': 'warn',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-inferrable-types': 'warn',
      '@typescript-eslint/no-shadow': 'warn',
      '@typescript-eslint/no-unnecessary-type-assertion': 'error',

      // --- JavaScript Best Practices ---
      eqeqeq: 'error',
      complexity: ['error', 20],
      'guard-for-in': 'error',
      'max-classes-per-file': ['error', 1],
      'max-lines': ['error', 400],
      'no-bitwise': 'error',
      'no-console': 'off',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-wrappers': 'error',
      'no-shadow': 'off',
      'no-useless-concat': 'error',
      'no-var': 'error',
      'one-var': ['error', 'never'],
      'prefer-const': 'error',

      // --- Unicorn Best Practices ---
      'unicorn/better-regex': 'error',
      'unicorn/no-empty-file': 'error',
      'unicorn/no-instanceof-array': 'error',
      'unicorn/no-invalid-remove-event-listener': 'error',
      'unicorn/no-typeof-undefined': 'error',
      'unicorn/no-unnecessary-await': 'error',
      'unicorn/no-unnecessary-polyfills': 'error',
      'unicorn/no-unreadable-iife': 'error',
      'unicorn/no-useless-promise-resolve-reject': 'error',
      'unicorn/no-useless-spread': 'error',
      'unicorn/prefer-array-find': 'error',
      'unicorn/prefer-array-flat': 'error',
      'unicorn/prefer-array-flat-map': 'error',
      'unicorn/prefer-array-some': 'error',
      'unicorn/prefer-date-now': 'error',
      'unicorn/prefer-keyboard-event-key': 'error',
      'unicorn/prefer-modern-dom-apis': 'error',
      'unicorn/prefer-modern-math-apis': 'error',
      'unicorn/prefer-native-coercion-functions': 'error',
      'unicorn/prefer-negative-index': 'error',
      'unicorn/prefer-node-protocol': 'error',
      'unicorn/prefer-prototype-methods': 'error',
      'unicorn/prefer-regexp-test': 'error',
      'unicorn/prefer-string-trim-start-end': 'error',
      'unicorn/prefer-structured-clone': 'error',
      'unicorn/throw-new-error': 'error',
    },
  },
  {
    // Selected eslint-plugin-sonarjs rules: function/constructor length, complexity
    // and code quality. The full `sonarjs.configs.recommended` preset is deliberately
    // not enabled.
    files: ['**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.test.ts', 'apps/web-e2e/**', 'apps/api-e2e/**', isE2eTestFile],
    plugins: {
      sonarjs,
    },
    rules: {
      // --- Function/constructor length and complexity ---
      'max-lines-per-function': [
        'error',
        {
          max: 45,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      'sonarjs/cognitive-complexity': ['error', 12],
      'sonarjs/no-identical-functions': 'error',
      'sonarjs/no-duplicate-string': ['warn', { threshold: 4 }],

      // --- Bug detection ---
      'sonarjs/no-all-duplicated-branches': 'error',
      'sonarjs/no-identical-conditions': 'error',
      'sonarjs/no-identical-expressions': 'error',
      'sonarjs/no-collection-size-mischeck': 'error',
      'sonarjs/no-element-overwrite': 'error',

      // --- Readability and reducing redundant logic ---
      'sonarjs/no-collapsible-if': 'error',
      'sonarjs/prefer-single-boolean-return': 'error',
      'sonarjs/no-redundant-boolean': 'error',
      'sonarjs/no-inverted-boolean-check': 'error',
      'sonarjs/no-nested-conditional': 'error',
      'sonarjs/no-redundant-jump': 'error',
      'sonarjs/no-gratuitous-expressions': 'error',
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.test.ts', isE2eTestFile],
    plugins: {
      perfectionist,
    },
    rules: {
      'perfectionist/sort-modules': [
        'error',
        {
          type: 'unsorted',
          groups: [['type', 'interface'], ['export-type', 'export-interface'], 'enum', 'function', 'class', 'unknown'],
        },
      ],
    },
  },
  {
    // Repo-wide custom rules live under the `kajetShared` namespace. The app
    // configs (`apps/web`, ...) reserve the `kajet` name for their own
    // app-specific rules; ESLint rejects redefining the same plugin name with a
    // different object for files that match more than one config block.
    files: ['**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.test.ts', '**/*.types.ts', '**/test-providers.ts'],
    plugins: { kajetShared: kajetRulesPlugin },
    rules: {
      'kajetShared/max-local-types': ['error', { max: 1 }],
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.test.ts', '**/*.e2e-spec.ts', 'apps/*-e2e/**', isE2eTestFile],
    plugins: { kajetShared: kajetRulesPlugin },
    rules: {
      'kajetShared/no-top-level-class-helpers': [
        'error',
        {
          allowInDecorators: true,
          onlyDecoratedClasses: true,
        },
      ],
    },
  },
  {
    files: ['**/src/**/*.ts'],
    ignores: PRODUCTION_CODE_IGNORES,
    rules: {
      'no-restricted-syntax': ['error', ...PRODUCTION_RESTRICTED_SYNTAX],
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.test.ts', '**/*.e2e-spec.ts', '**/*.routes.ts', '**/*.config.ts'],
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
  {
    files: ['**/*.spec.ts', '**/*.test.ts', '**/*.e2e-spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.name=/^(it|test)$/][arguments.0.type="Literal"][arguments.0.value!=/^should /]',
          message: "Test descriptions must start with 'should ' (docs/architecture/testing.md).",
        },
      ],
    },
  },
  eslintConfigPrettier,
]);
