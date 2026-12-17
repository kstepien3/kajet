// @ts-check
import ngZen from '@ng-zen/cli/eslint-config';
import nx from '@nx/eslint-plugin';
import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import prettierRecommended from 'eslint-plugin-prettier/recommended';
import baseConfig from '../../eslint.config.mjs';

const ZERO_ARG_PROTOTYPE_METHODS = new Set([
  'entries',
  'join',
  'keys',
  'pop',
  'reverse',
  'shift',
  'slice',
  'sort',
  'toLowerCase',
  'toString',
  'toUpperCase',
  'trim',
  'valueOf',
  'values',
]);

const noTemplateMethodCallsRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow method calls in templates outside event output bindings.',
    },
    schema: [],
    messages: {
      noTemplateMethodCall:
        'Method calls are not allowed in templates outside event bindings. Use computed signals, lookup maps, or pipes instead.',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    return {
      'Call[receiver.name!="$any"]'(node) {
        if (sourceCode.getAncestors(node).some(ancestor => ancestor.type === 'BoundEvent')) return;

        const hasArgs = Array.isArray(node.args) && node.args.length > 0;
        const isZeroArgBuiltinMethod =
          node.receiver?.type === 'PropertyRead' &&
          node.receiver.receiver?.type !== 'ImplicitReceiver' &&
          ZERO_ARG_PROTOTYPE_METHODS.has(node.receiver.name);

        if (!hasArgs && !isZeroArgBuiltinMethod) return;

        const { start, end } = node.sourceSpan;
        context.report({
          loc: {
            start: sourceCode.getLocFromIndex(start),
            end: sourceCode.getLocFromIndex(end),
          },
          messageId: 'noTemplateMethodCall',
        });
      },
    };
  },
};

const DEFAULT_MAX_COMPUTED_BODY_LINES = 15;

const noTemplateEslintDisableRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow eslint-disable comments in HTML templates.',
    },
    schema: [],
    messages: {
      noTemplateEslintDisable:
        'eslint-disable comments are not allowed in HTML templates (docs/architecture/features.md).',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;
    return {
      Program() {
        const pattern = /<!--\s*eslint-disable(?:-next-line|-line)?\b/g;
        let match;
        while ((match = pattern.exec(sourceCode.text)) !== null) {
          const start = sourceCode.getLocFromIndex(match.index);
          const end = sourceCode.getLocFromIndex(match.index + match[0].length);
          context.report({
            loc: { start, end },
            messageId: 'noTemplateEslintDisable',
          });
        }
      },
    };
  },
};

const noLongComputedRule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow computed() callbacks with long block bodies; extract the steps into private methods so the computed stays a thin orchestrator.',
    },
    schema: [{ type: 'integer', minimum: 1 }],
    messages: {
      computedTooLong:
        'computed() body is {{actualLines}} lines (max {{maxLines}}). Extract the steps into private methods and keep the computed a thin orchestrator.',
    },
  },
  create(context) {
    const maxLines = context.options[0] ?? DEFAULT_MAX_COMPUTED_BODY_LINES;
    return {
      CallExpression(node) {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'computed') return;
        const callback = node.arguments[0];
        if (!callback || callback.type !== 'ArrowFunctionExpression' || callback.body.type !== 'BlockStatement') {
          return;
        }

        const actualLines = callback.body.loc.end.line - callback.body.loc.start.line + 1;
        if (actualLines <= maxLines) return;

        context.report({ node: callback, messageId: 'computedTooLong', data: { actualLines, maxLines } });
      },
    };
  },
};

const noTranslocoLangChangesRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow `langChanges$` reads; use `TranslocoService.activeLang()` signal directly.',
    },
    schema: [],
    messages: {
      noLangChanges: 'Use `TranslocoService.activeLang()` signal directly instead of `langChanges$`.',
    },
  },
  create(context) {
    return {
      'MemberExpression[property.name="langChanges$"]'(node) {
        context.report({ node, messageId: 'noLangChanges' });
      },
    };
  },
};

const LUCIDE_RESTRICTED_IMPORT = {
  name: 'lucide-static',
  message: 'Import icons via `@ui/icon/icons` instead, so the app bundles only the vendored SVGs.',
};

const CROSS_FEATURE_BARREL_PATTERN = {
  group: ['@/features/*/*', '@/features/*/**'],
  message: 'Import cross-feature symbols from the `@/features/<feature>` barrel (docs/architecture/features.md).',
};

const CROSS_FEATURE_SPEC_BARREL_PATTERN = {
  group: ['@/features/*/*', '@/features/*/**', '!@/features/*/testing'],
  message:
    'Import cross-feature symbols from `@/features/<feature>` or `@/features/<feature>/testing` (docs/architecture/features.md).',
};

export default defineConfig([
  ...nx.configs['flat/angular'],
  ...nx.configs['flat/angular-template'],
  ...baseConfig,
  {
    files: ['**/*.ts'],
    processor: angular.processInlineTemplates,
    settings: {
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          project: ['apps/web/tsconfig.json', 'apps/web/tsconfig.app.json', 'apps/web/tsconfig.spec.json'],
        }),
      ],
    },
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      kajet: {
        rules: {
          'no-long-computed': noLongComputedRule,
          'no-transloco-lang-changes': noTranslocoLangChangesRule,
        },
      },
    },
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
      '@angular-eslint/no-empty-lifecycle-method': 'warn',
      '@angular-eslint/prefer-output-readonly': 'warn',
      '@angular-eslint/prefer-signals': 'warn',
      '@angular-eslint/prefer-standalone': 'warn',
      'kajet/no-long-computed': 'warn',
      'kajet/no-transloco-lang-changes': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [LUCIDE_RESTRICTED_IMPORT],
          patterns: [CROSS_FEATURE_BARREL_PATTERN],
        },
      ],
    },
  },
  {
    files: ['src/app/**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [LUCIDE_RESTRICTED_IMPORT],
          patterns: [CROSS_FEATURE_SPEC_BARREL_PATTERN],
        },
      ],
    },
  },
  {
    files: ['src/app/shared/ui/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [LUCIDE_RESTRICTED_IMPORT],
          patterns: [
            {
              group: ['@/core', '@/core/**', '@shared/*', '@shared/**', '@/features/*', '@/features/**'],
              message: 'Tier 1 `@ui/*` primitives must remain domain-agnostic (docs/architecture/features.md).',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/app/shared/layouts/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [LUCIDE_RESTRICTED_IMPORT],
          patterns: [
            {
              group: ['@/features/*', '@/features/**'],
              message: 'Tier 2 `shared/layouts/` must stay dumb shells without importing Tier 4 features.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: {
      '@angular-eslint/component-max-inline-declarations': [
        'error',
        {
          template: 10,
          styles: 10,
        },
      ],
    },
  },
  {
    files: ['**/*.html'],
    extends: [prettierRecommended],
    plugins: {
      kajet: {
        rules: {
          'no-template-method-calls': noTemplateMethodCallsRule,
          'no-template-eslint-disable': noTemplateEslintDisableRule,
        },
      },
    },
    rules: {
      'kajet/no-template-method-calls': 'error',
      'kajet/no-template-eslint-disable': 'error',
      '@angular-eslint/template/attributes-order': [
        'error',
        {
          alphabetical: true,
          order: [
            'STRUCTURAL_DIRECTIVE',
            'TEMPLATE_REFERENCE',
            'ATTRIBUTE_BINDING',
            'INPUT_BINDING',
            'TWO_WAY_BINDING',
            'OUTPUT_BINDING',
          ],
        },
      ],
      '@angular-eslint/template/button-has-type': ['warn', { ignoreWithDirectives: ['zen-button', 'zen-btn'] }],
      '@angular-eslint/template/cyclomatic-complexity': ['warn', { maxComplexity: 10 }],
      '@angular-eslint/template/eqeqeq': 'error',
      '@angular-eslint/template/label-has-associated-control': [
        'error',
        { controlComponents: ['zen-input', 'zen-select', 'zen-switch', 'zen-checkbox'] },
      ],
      '@angular-eslint/template/no-duplicate-attributes': 'error',
      '@angular-eslint/template/no-positive-tabindex': 'error',
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/prefer-ngsrc': 'warn',
      '@angular-eslint/template/prefer-self-closing-tags': 'warn',
      '@angular-eslint/template/use-track-by-function': 'warn',
      'prettier/prettier': [
        'error',
        {
          parser: 'angular',
          endOfLine: 'auto',
        },
      ],
    },
  },
  {
    files: ['src/app/app.routes.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/features/*', '@/features/**'],
              allowImportNamePattern: 'Paths$',
              message:
                'Lazy-load features via `loadComponent` / `loadChildren`; only `*Paths` enums may be imported statically.',
            },
          ],
        },
      ],
    },
  },
  ...ngZen,
]);
