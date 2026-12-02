---
status: accepted
---

# 0002: Enforce Private Imported Recipes and AGPLv3 Open-Core Module Isolation

Kajet is licensed under `AGPL-3.0-only` with an Open-Core split controlled by `KAJET_EDITION` (`self-hosted` by default, or `cloud`). Every `Recipe` is user-owned (`ownerUserId`) and tracks `sourceType` (`original` | `imported`) plus optional `sourceUrl`; schema validation, service guards, and a PostgreSQL `CHECK` constraint permanently forbid setting `isPublic = true` on `imported` recipes so they remain limited to private personal sharing. All core features run unlocked in `self-hosted` mode, while Cloud SaaS capabilities (billing, quotas, managed multi-tenancy) are isolated inside `apps/api/src/cloud/` and never imported by core NestJS modules.
