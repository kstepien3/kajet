import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { prepareE2EDatabase, REPO_ROOT, resolveE2EDatabaseUrl } from './ensure-e2e-db.mjs';

const e2eDatabaseUrl = resolveE2EDatabaseUrl();
process.env['DATABASE_URL'] = e2eDatabaseUrl;

await prepareE2EDatabase(e2eDatabaseUrl);

const apiEntryPath = resolve(REPO_ROOT, 'dist/apps/api/main.js');
const webIndexPath = resolve(REPO_ROOT, 'dist/apps/web/browser/index.html');

if (!existsSync(apiEntryPath) || !existsSync(webIndexPath)) {
  const pnpmBin = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
  execFileSync(pnpmBin, ['exec', 'nx', 'run-many', '-t', 'build', '-p', 'web,api'], {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });
}

process.chdir(REPO_ROOT);
const require = createRequire(import.meta.url);
require(apiEntryPath);
