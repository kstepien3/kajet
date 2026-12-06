import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Pool } from 'pg';

const scriptDir = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(scriptDir, '..');
const DEFAULT_BASE_DATABASE_URL = 'postgresql://kajet:kajet_dev_password@localhost:5432/kajet';
const VALID_DB_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;
const DEFAULT_E2E_DB_NAME = 'kajet_e2e';
const E2E_SETUP_LOCK_KEY = 8_743_201;

function loadRootEnvIfNeeded() {
  const envPath = resolve(REPO_ROOT, '.env');
  if (!process.env['DATABASE_URL'] && !process.env['E2E_DATABASE_URL'] && existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

export function resolveE2EDatabaseUrl() {
  loadRootEnvIfNeeded();

  const explicit = process.env['E2E_DATABASE_URL']?.trim();
  if (explicit) {
    return explicit;
  }

  const baseUrl = process.env['DATABASE_URL']?.trim() || DEFAULT_BASE_DATABASE_URL;
  const parsed = new URL(baseUrl);
  parsed.pathname = `/${DEFAULT_E2E_DB_NAME}`;
  return parsed.toString();
}

function buildMaintenanceUrl(databaseUrl) {
  const maintenanceUrl = new URL(databaseUrl);
  maintenanceUrl.pathname = '/postgres';
  return maintenanceUrl.toString();
}

export async function ensureE2EDatabase(databaseUrl = resolveE2EDatabaseUrl()) {
  const targetUrl = new URL(databaseUrl);
  const dbName = targetUrl.pathname.replace(/^\//, '');
  if (!VALID_DB_NAME_PATTERN.test(dbName)) {
    throw new Error(`Invalid E2E database name "${dbName}". Use alphanumeric characters and underscores only.`);
  }

  const pool = new Pool({ connectionString: buildMaintenanceUrl(databaseUrl) });
  try {
    const existing = await pool.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (existing.rowCount === 0) {
      try {
        await pool.query(`CREATE DATABASE "${dbName}"`);
      } catch (error) {
        if (!error || typeof error !== 'object' || !('code' in error) || error.code !== '42P04') {
          throw error;
        }
      }
    }
  } finally {
    await pool.end();
  }
}

export function syncE2ESchema(databaseUrl = resolveE2EDatabaseUrl()) {
  const env = { ...process.env, DATABASE_URL: databaseUrl };
  const prismaBin = resolve(REPO_ROOT, 'node_modules/.bin/prisma');

  execFileSync(prismaBin, ['db', 'push', '--config', 'apps/api/prisma7.config.ts'], {
    cwd: REPO_ROOT,
    env,
    stdio: 'inherit',
  });

  execFileSync(process.execPath, [resolve(REPO_ROOT, 'scripts/db-constraints.mjs')], {
    cwd: REPO_ROOT,
    env,
    stdio: 'inherit',
  });
}

export async function prepareE2EDatabase(databaseUrl = resolveE2EDatabaseUrl()) {
  const lockPool = new Pool({ connectionString: buildMaintenanceUrl(databaseUrl) });
  const client = await lockPool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [E2E_SETUP_LOCK_KEY]);
    await ensureE2EDatabase(databaseUrl);
    syncE2ESchema(databaseUrl);
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [E2E_SETUP_LOCK_KEY]);
    } finally {
      client.release();
      await lockPool.end();
    }
  }

  return databaseUrl;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await prepareE2EDatabase();
}
