import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '..');
const envPath = resolve(repoRoot, '.env');

if (!process.env['DATABASE_URL'] && existsSync(envPath)) {
  process.loadEnvFile(envPath);
}

const databaseUrl = process.env['DATABASE_URL'];
if (!databaseUrl) {
  console.error('DATABASE_URL is required to apply PostgreSQL constraints.');
  process.exit(1);
}

const sqlPath = resolve(repoRoot, 'apps/api/prisma/constraints.sql');
const sql = readFileSync(sqlPath, 'utf8');

const pool = new Pool({ connectionString: databaseUrl });
try {
  await pool.query(sql);
  console.log('Applied PostgreSQL integrity constraints from apps/api/prisma/constraints.sql.');
} finally {
  await pool.end();
}
