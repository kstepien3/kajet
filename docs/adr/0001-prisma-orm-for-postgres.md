---
status: accepted
---

# 0001: Use Prisma ORM for PostgreSQL in `apps/api`

We chose **Prisma ORM** (over Drizzle ORM) with PostgreSQL as the persistence layer for `apps/api`. Prisma's schema-first workflow (`schema.prisma`), declarative `prisma migrate` history, and mature NestJS integration provide strong developer velocity and predictable self-hosted Docker migrations. Because Prisma represents `JSONB` columns as `JsonValue` by default, all structured `JSONB` fields (recipe micro-steps, ingredients, unit conversions) are validated at service boundaries using Zod schemas from `@kajet/shared-contracts` (`libs/shared-contracts`).
