/**
 * Pre-commit hook runner for translation key sorting.
 *
 * nano-staged passes staged file paths as positional arguments, while
 * `transloco-keys-manager extract` rejects unexpected positional args.
 */

import { spawnSync } from 'node:child_process';

const result = spawnSync('pnpm', ['transloco-keys-manager', 'extract'], {
  stdio: 'inherit',
});

process.exit(result.status ?? 0);
