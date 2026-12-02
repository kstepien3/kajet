-- Kajet PostgreSQL integrity invariants not expressible in Prisma schema syntax.
-- Run idempotently after `pnpm db:push` via `pnpm db:constraints`.
-- Fold these statements into the `0_init` baseline migration once the MVP schema stabilizes.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_recipes_imported_not_public'
      AND conrelid = 'recipes'::regclass
  ) THEN
    ALTER TABLE recipes
      ADD CONSTRAINT chk_recipes_imported_not_public
      CHECK (NOT (source_type = 'imported' AND is_public = true));
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_shopping_list_items_non_manual_unique
  ON shopping_list_items (household_id, plan_week_start, aggregation_key)
  WHERE is_manual = false AND aggregation_key IS NOT NULL;
