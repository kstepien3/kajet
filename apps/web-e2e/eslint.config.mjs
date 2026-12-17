import playwright from 'eslint-plugin-playwright';
import baseConfig from '../../eslint.config.mjs';

const LOCATOR_METHODS = new Set(['getByRole', 'getByLabel', 'getByPlaceholder', 'getByText', 'getByTestId', 'locator']);

const noSpecLocatorsRule = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Keep Playwright locators in Page Object Models (`*.page.ts`), not `*.spec.ts`.',
    },
    schema: [],
    messages: {
      noSpecLocator:
        'Keep Playwright locators in Page Object Models (`*.page.ts`), not `*.spec.ts` (docs/architecture/testing.md).',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (
          node.callee.type === 'MemberExpression' &&
          node.callee.property.type === 'Identifier' &&
          LOCATOR_METHODS.has(node.callee.property.name)
        ) {
          context.report({ node, messageId: 'noSpecLocator' });
        }
      },
    };
  },
};

const eslintConfig = [
  playwright.configs['flat/recommended'],
  ...baseConfig,
  {
    files: ['**/*.ts', '**/*.js'],
    // Override or add rules here
    rules: {},
  },
  {
    files: ['**/*.spec.ts'],
    plugins: {
      kajetE2e: {
        rules: {
          'no-spec-locators': noSpecLocatorsRule,
        },
      },
    },
    rules: {
      'kajetE2e/no-spec-locators': 'error',
    },
  },
];

export default eslintConfig;
