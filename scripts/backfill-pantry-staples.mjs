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
    `SELECT r.owner_user_id AS owner_user_id, r.ingredients, u.active_household_id AS household_id
     FROM recipes r
     JOIN users u ON u.id = r.owner_user_id
     WHERE u.active_household_id IS NOT NULL
     ORDER BY r.created_at`
  );

  const productIds = new Set();
  const householdIds = new Set();
  const parsed = recipesResult.rows.flatMap(row => {
    const items = stapleIngredients(row.ingredients);
    if (items.length > 0) householdIds.add(row.household_id);
    return items.map(ingredient => ({
      ownerUserId: row.owner_user_id,
      householdId: row.household_id,
      ingredient,
    }));
  });
  for (const { ingredient } of parsed) {
    if (ingredient.productId) productIds.add(ingredient.productId);
  }

  const productsById = new Map();
  if (productIds.size > 0) {
    const ownerIds = [...new Set(parsed.map(entry => entry.ownerUserId))];
    const productsResult = await pool.query(
      `SELECT id, name, owner_user_id
       FROM products
       WHERE id = ANY($1::uuid[])
         AND (owner_user_id = ANY($2::uuid[]) OR owner_user_id IS NULL)`,
      [[...productIds], ownerIds]
    );
    for (const product of productsResult.rows) productsById.set(product.id, product);
  }

  const existingByHousehold = new Map();
  if (householdIds.size > 0) {
    const existingResult = await pool.query(
      'SELECT household_id, name, product_id FROM pantry_staples WHERE household_id = ANY($1::uuid[])',
      [[...householdIds]]
    );
    for (const row of existingResult.rows) {
      let state = existingByHousehold.get(row.household_id);
      if (!state) {
        state = { names: new Set(), productIds: new Set() };
        existingByHousehold.set(row.household_id, state);
      }
      state.names.add(row.name.trim().toLowerCase());
      if (row.product_id) state.productIds.add(row.product_id);
    }
  }

  const rowsToInsert = { householdIds: [], productIds: [], names: [], aisles: [] };
  for (const { ownerUserId, householdId, ingredient } of parsed) {
    const product = ingredient.productId ? productsById.get(ingredient.productId) : undefined;
    const accessibleProduct =
      product && (product.owner_user_id === null || product.owner_user_id === ownerUserId) ? product : undefined;
    const resolvedProductId = accessibleProduct ? accessibleProduct.id : null;
    const name = ingredient.customName ?? accessibleProduct?.name;
    if (!name) continue;

    let existing = existingByHousehold.get(householdId);
    if (!existing) {
      existing = { names: new Set(), productIds: new Set() };
      existingByHousehold.set(householdId, existing);
    }
    if (resolvedProductId && existing.productIds.has(resolvedProductId)) continue;
    const nameKey = name.trim().toLowerCase();
    if (existing.names.has(nameKey)) continue;

    existing.names.add(nameKey);
    if (resolvedProductId) existing.productIds.add(resolvedProductId);

    rowsToInsert.householdIds.push(householdId);
    rowsToInsert.productIds.push(resolvedProductId);
    rowsToInsert.names.push(name);
    rowsToInsert.aisles.push(ingredient.aisle ?? 'spices');
  }

  if (rowsToInsert.householdIds.length > 0) {
    await pool.query(
      `INSERT INTO pantry_staples (id, household_id, product_id, name, aisle, created_at, updated_at)
       SELECT gen_random_uuid(), household_id, product_id, name, aisle::"SupermarketAisle", NOW(), NOW()
       FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::text[]) AS t(household_id, product_id, name, aisle)`,
      [rowsToInsert.householdIds, rowsToInsert.productIds, rowsToInsert.names, rowsToInsert.aisles]
    );
  }

  console.log(`Backfilled ${rowsToInsert.householdIds.length} Pantry Staple row(s) from recipe isStaple ingredients.`);
} finally {
  await pool.end();
}
