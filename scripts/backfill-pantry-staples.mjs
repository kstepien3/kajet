/**
 * Idempotent backfill of Pantry Staples for existing recipes with `isStaple: true`
 * ingredients. Seeds each recipe owner's active Household, matching existing staples
 * by product id first, then trimmed lowercase name, and never overwriting existing rows.
 * Safe to re-run: it only inserts staples that are still missing.
 *
 * Usage: pnpm db:backfill-pantry-staples
 */
import { existsSync } from 'node:fs';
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
  console.error('DATABASE_URL is required to backfill Pantry Staples.');
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });

function stapleIngredients(ingredients) {
  if (!Array.isArray(ingredients)) return [];
  return ingredients.filter(ingredient => ingredient && ingredient.isStaple === true);
}

try {
  const recipesResult = await pool.query(
    `SELECT r.ingredients, u.active_household_id AS household_id
     FROM recipes r
     JOIN users u ON u.id = r.owner_user_id
     WHERE u.active_household_id IS NOT NULL
     ORDER BY r.created_at`
  );

  const productIds = new Set();
  const parsed = recipesResult.rows.flatMap(row =>
    stapleIngredients(row.ingredients).map(ingredient => ({ ...row, ingredient }))
  );
  for (const { ingredient } of parsed) {
    if (ingredient.productId) productIds.add(ingredient.productId);
  }

  const productNames = new Map();
  if (productIds.size > 0) {
    const productsResult = await pool.query('SELECT id, name FROM products WHERE id = ANY($1::uuid[])', [
      [...productIds],
    ]);
    for (const product of productsResult.rows) productNames.set(product.id, product.name);
  }

  const existingByHousehold = new Map();
  async function existingStaples(householdId) {
    let state = existingByHousehold.get(householdId);
    if (!state) {
      const result = await pool.query('SELECT name, product_id FROM pantry_staples WHERE household_id = $1', [
        householdId,
      ]);
      state = {
        names: new Set(result.rows.map(row => row.name.trim().toLowerCase())),
        productIds: new Set(result.rows.map(row => row.product_id).filter(Boolean)),
      };
      existingByHousehold.set(householdId, state);
    }
    return state;
  }

  let seeded = 0;
  for (const { household_id: householdId, ingredient } of parsed) {
    const resolvedName = ingredient.productId ? productNames.get(ingredient.productId) : undefined;
    const name = ingredient.customName ?? resolvedName;
    if (!name) continue;

    const existing = await existingStaples(householdId);
    if (ingredient.productId && existing.productIds.has(ingredient.productId)) continue;
    const nameKey = name.trim().toLowerCase();
    if (existing.names.has(nameKey)) continue;

    existing.names.add(nameKey);
    if (ingredient.productId) existing.productIds.add(ingredient.productId);

    await pool.query(
      `INSERT INTO pantry_staples (id, household_id, product_id, name, aisle, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())`,
      [householdId, ingredient.productId ?? null, name, ingredient.aisle ?? 'spices']
    );
    seeded += 1;
  }

  console.log(`Backfilled ${seeded} Pantry Staple row(s) from recipe isStaple ingredients.`);
} finally {
  await pool.end();
}
