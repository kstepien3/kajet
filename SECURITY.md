# Security Policy

## Supported versions

Kajet is pre-1.0: only the latest release line receives fixes.

| Version / tag                        | Supported          |
| ------------------------------------ | ------------------ |
| `main` (`:edge` tag)                 | ✅                 |
| Latest release (`:latest`, `:x.y.z`) | ✅                 |
| Older releases                       | ❌ — upgrade first |

## Reporting a vulnerability

**Please do not open a public issue.** Use GitHub's private vulnerability reporting:
[Report a vulnerability](https://github.com/kstepien3/kajet/security/advisories/new).

Include what you can: affected version or commit, reproduction steps (a compose file or curl sequence is ideal), and impact assessment. This is a solo-maintainer project, so response is best-effort — expect an acknowledgment within about a week and a fix or mitigation plan as soon as the issue is confirmed. Coordinated disclosure after a fix ships is appreciated.

## Hardening a self-hosted instance

- Serve Kajet behind an HTTPS reverse proxy and set `FRONTEND_URL` to the public origin(s) (comma-separated) so CORS and links stay correct.
- Set a strong `POSTGRES_PASSWORD`; never reuse the development defaults.
- Protect the `kajet_storage` volume and `JWT_SECRET_PATH` file — it holds the auto-generated session secret. Back it up if you care about surviving session loss; restrict access to it like any credential.
- Set `SWAGGER_ENABLED: 'false'` in production (Swagger is off by default in production builds unless explicitly enabled).
- Keep the image updated: `docker compose pull && docker compose up -d` picks up security fixes from the latest release.

## Security boundaries in the code

- **Private imported recipes:** `sourceType: 'imported'` recipes are blocked from public visibility in Zod contracts, in the API service layer, and by a PostgreSQL `CHECK` constraint — a bug in one layer cannot expose them.
- **Authentication:** sessions use HTTP-only cookies with JWTs; in self-hosted mode the secret is auto-generated on first boot and persisted in `kajet_storage`. `KAJET_EDITION=cloud` refuses to boot without an explicit `JWT_SECRET`.
- **Ownership isolation:** recipes, meal plans, and products are scoped to their owner/Household; cross-user access returns 403/404 by design and is covered by API e2e tests.
