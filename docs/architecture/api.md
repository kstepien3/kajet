# Backend Architecture (`apps/api`)

## Directory Layout (`apps/api/src/`)

- `core/` (`@core/*`): Cross-cutting infrastructure — `config/` (Zod `EnvSchema`, CORS/Swagger helpers), `filters/` (`HttpExceptionFilter`), `prisma/` (`PrismaModule`, `PrismaService`, `toPrismaJson()`).
- `modules/` (`@modules/*`): Domain feature modules (`recipes/`, `households/`, `meal-plans/`, `shopping-list/`, `pantry-staples/`, `products/`, `import-jobs/`, `auth/`, `users/`).
- `cloud/`: Cloud-only SaaS modules (billing, quotas, multi-tenancy), loaded exclusively via `CloudModule.forEdition()` when `KAJET_EDITION=cloud`. Core modules and `core/` must never import `src/cloud/` (enforced by ESLint).

---

## Validation, OpenAPI & Type Safety

- **Zod-First Contracts:** Define request/response/JSONB schemas in `@kajet/shared-contracts`, wrap endpoint DTOs via `createZodDto()` from `nestjs-zod`, and enable global `ZodValidationPipe` + `ZodSerializerInterceptor` + `cleanupOpenApiDoc` for `@nestjs/swagger`.
- **OpenAPI Documentation:** Every endpoint uses `@ApiOperation({ summary, description })` and explicit `@ApiResponse` status descriptions (`200`/`201`, `400`, `401`, `404`, `409`). Swagger UI is enabled in non-production by default and controlled via `SWAGGER_ENABLED`.
- **No `as` Assertions in Production:** Avoid `as Type` in `src/`. Use Zod parsing, type guards, `satisfies`, or `toPrismaJson()` for Prisma `InputJsonValue` columns (`Recipe.ingredients`, `Recipe.steps`, `Recipe.unitConversions`, `MealPlanEntry.components`).
- **Prisma Enums:** Always import enums from `../generated/prisma/client` (never hardcode string literals for DB enums). Avoid N+1 queries by using explicit `include` / `select`.
- **Localized Engine Formatting:** Pass translated unit maps (`eatUnits`, `unitLabel`) from `recipe-pdf.i18n.ts` into `@kajet/nutrition-engine` formatters (`formatConvertedEatAmount`, `parseStepTextSegments`).
- **AI Imports:** Keep one canonical English prompt per import flow, parameterized with `target_language` and `unit_system`, validated against `@kajet/shared-contracts` Zod schemas, and paired with file-upload/screenshot fallback. Record attribution minimally (`sourceUrl`, `sourceAuthor`, `sourceAuthorUrl`) without platform categories.

---

## Runtime & Single-Container Serving

- Configure `trust proxy`, multi-origin CORS (`FRONTEND_URL`), `cookieParser()`, `enableShutdownHooks()`, HTTP request logging, and `HttpExceptionFilter` in `main.ts`.
- Production self-hosted builds serve the compiled `apps/web/browser` SPA bundle from `apps/api` via `@nestjs/serve-static` (`ServeStaticModule.forRoot`) while keeping `/api/*` routed to NestJS controllers.
