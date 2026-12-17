import { maxLocalTypes } from './max-local-types.mjs';
import { noTopLevelClassHelpers } from './no-top-level-class-helpers.mjs';

/**
 * The root config is spread into the per-app configs (`apps/web`, `apps/api`,
 * `apps/web-e2e`), and different config loaders may evaluate this module more
 * than once. Caching the plugin on the global symbol registry keeps it
 * reference-stable, which ESLint requires whenever one plugin object is shared
 * across config blocks.
 *
 * It is registered under the `kajetShared` namespace (see eslint.config.mjs),
 * not `kajet`: the app configs reserve `kajet` for their own app-specific
 * rules, and ESLint rejects redefining a plugin name with a different object
 * for files matched by more than one config block.
 */
const PLUGIN_KEY = Symbol.for('kajet.eslint-plugin');
const globalScope = globalThis;

if (!globalScope[PLUGIN_KEY]) {
  globalScope[PLUGIN_KEY] = {
    meta: { name: 'eslint-plugin-kajet-shared', version: '0.1.0' },
    rules: {
      'max-local-types': maxLocalTypes,
      'no-top-level-class-helpers': noTopLevelClassHelpers,
    },
  };
}

export const kajetRulesPlugin = globalScope[PLUGIN_KEY];
