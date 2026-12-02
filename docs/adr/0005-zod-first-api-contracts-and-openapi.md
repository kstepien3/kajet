---
status: accepted
---

# 0005: Zod-First HTTP Contracts and OpenAPI via `@kajet/shared-contracts`

`apps/api` validates HTTP requests, responses, and `JSONB` payloads using **Zod v4** schemas from `@kajet/shared-contracts` (`libs/shared-contracts`) wired through `nestjs-zod` (`ZodValidationPipe`, `createZodDto`, and `cleanupOpenApiDoc` for `@nestjs/swagger`) rather than duplicating validation rules with `class-validator` DTO classes. Sharing one schema source across Angular (`apps/web`), NestJS (`apps/api`), and AI import pipelines prevents contract drift and keeps production code free of `as` type assertions.
