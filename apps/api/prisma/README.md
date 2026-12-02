# Prisma Schema & Database Invariants

## Pre-MVP Workflow

While the schema evolves pre-MVP, sync local PostgreSQL tables using:

```bash
pnpm db:push
```

`pnpm db:push` automatically runs `pnpm db:constraints` (`scripts/db-constraints.mjs`), which idempotently applies `apps/api/prisma/constraints.sql`:

1. `chk_recipes_imported_not_public` (`ADR-0002`): forbids `source_type = 'imported'` with `is_public = true` on `recipes`.
2. `idx_shopping_list_items_non_manual_unique` (`ADR-0004`): partial unique index on `(household_id, plan_week_start, aggregation_key) WHERE is_manual = false AND aggregation_key IS NOT NULL` on `shopping_list_items`.

## Folding into `0_init`

Before the first Docker production release, when generating the baseline `0_init` Prisma migration (`prisma migrate dev --name init --create-only`), append the contents of `apps/api/prisma/constraints.sql` to the end of the generated `0_init/migration.sql` so `prisma migrate deploy` enforces both invariants in production containers.
