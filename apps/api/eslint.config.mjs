import baseConfig from '../../eslint.config.mjs';

const eslintConfig = [
  ...baseConfig,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/cloud/**/*.ts', 'src/app/app.module.ts', 'src/generated/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '**/cloud',
                '**/cloud/**',
                '../cloud',
                '../cloud/**',
                './cloud',
                './cloud/**',
              ],
              message:
                'Core API modules must not import Cloud SaaS modules under src/cloud/.',
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
