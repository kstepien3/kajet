const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');
const { join } = require('path');

const isDev = process.env.NODE_ENV === 'development';
const outDir = process.env.API_OUT_DIR || (isDev ? 'dist/apps/api-dev' : 'dist/apps/api');

module.exports = {
  output: {
    path: join(__dirname, '../../', outDir),
    clean: !isDev,
    ...(isDev && {
      devtoolModuleFilenameTemplate: '[absolute-resource-path]',
    }),
  },
  plugins: [
    new NxAppWebpackPlugin({
      target: 'node',
      compiler: 'tsc',
      main: './src/main.ts',
      tsConfig: './tsconfig.app.json',
      assets: ['./src/assets'],
      optimization: false,
      outputHashing: 'none',
      generatePackageJson: true,
      sourceMap: true,
    }),
  ],
};
