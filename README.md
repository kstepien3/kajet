<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/branding/logo-dark.svg">
    <img src="docs/assets/branding/logo-light.svg" alt="Kajet" width="236">
  </picture>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/github/license/kstepien3/kajet" alt="License: AGPL-3.0-only"></a>
  <a href="https://github.com/kstepien3/kajet/releases"><img src="https://img.shields.io/github/v/release/kstepien3/kajet?sort=semver" alt="Latest release"></a>
  <a href=".github/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/kstepien3/kajet/ci.yml" alt="CI status"></a>
  <a href="https://github.com/kstepien3/kajet/discussions"><img src="https://img.shields.io/github/discussions/kstepien3/kajet" alt="GitHub Discussions"></a>
</p>

<p align="center"><strong>The calm digital kitchen notebook — open-source, self-hosted family cookbook, step-by-step cooking assistant, and weekly meal planner with optional macro tracking.</strong></p>

<p align="center"><em>Kajet</em> (Polish for the classic paper kitchen notebook)</p>

<p align="center">Available in English and Polish</p>

<p align="center">
  <a href="#why-kajet"><b>Why Kajet</b></a> ·
  <a href="#features"><b>Features</b></a> ·
  <a href="#self-hosting-with-docker"><b>Self-hosting</b></a> ·
  <a href="#roadmap"><b>Roadmap</b></a> ·
  <a href="#documentation--community"><b>Docs</b></a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/hero-dark.png">
    <img src="docs/assets/screenshots/hero-light.png" alt="Kajet on a phone: the recipe card with meal-slot badge, time, tags, needed equipment, and portion scaling" width="340">
  </picture>
</p>

## Why Kajet?

Most recipe apps are either loud diet trackers or static cookbook links. Kajet is a self-hosted kitchen notebook for real family cooking — and it stays calm by design:

- **Progressive disclosure ("The Parents Test").** `Simple Mode` (the default) hides every calorie, macro, and nutrition bar — a quiet paper notebook for the whole family. `Macro Mode` is a one-tap switch that reveals daily nutrition targets, per-meal macros, and lighter-swap suggestions. No screen ever forces diet math on a cook who did not ask for it.
- **Accessibility first.** Mobile-first PWA with large touch targets, explicit text labels next to every icon, zero swipe-only gestures, and automatic light/dark themes that follow your system preference.
- **Private by design.** Imported recipes stay strictly private to their owner and cannot be published or shared publicly.
- **Own your recipes, with no lock-in.** Your cookbook lives in your own database on your own hardware, running from a single Docker container under `AGPL-3.0-only`. You never have to worry about a service shutting down and taking years of family recipes with it, or core self-hosted features disappearing behind a paywall. A hosted Cloud edition is planned for people who prefer not to run a server, while self-hosting stays a complete, first-class home for Kajet.
- **International & metric-first.** `pl` and `en` from day one, metric units (`g`, `ml`, `kcal`) by default.

## Features

Everything below ships on `main` today.

### Thermomix-style Cooking Mode

One step per screen in a distraction-free full-screen view: ingredients scaled to the step, a screen that stays awake while you cook, parallel background timers that keep ticking in the top bar while you move between steps, and gentle step-dependency warnings that never lock you out.

<img src="docs/assets/screenshots/cooking-mode-mobile.png" alt="Cooking Mode on mobile: step 4 of 5 with a running background timer pill, step ingredients, and a large countdown" width="300">

### Weekly meal planner & Simple vs. Macro Mode

A personal ISO-week planner (Monday–Sunday) with four meal slots per day: batch-vs-plate portion steppers, compound meals with per-component grams, quick calorie entries, eating-out marks, and repeat day. One tap switches the whole app between **Simple Mode** — a calm notebook with no nutrition data anywhere — and **Macro Mode**, which adds per-meal macro pills, your daily targets, and a lighter-swap suggestion when the day runs over.

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshots/planner-simple.png" alt="Weekly meal planner in Simple Mode on a phone: day strip, meal slots, portion steppers, and a compound meal card, with no nutrition data visible" width="320"></td>
    <td width="50%"><img src="docs/assets/screenshots/planner-macro.png" alt="The same weekly planner in Macro Mode on a phone: per-meal macro pills, personal portions, and the daily macro bar with totals" width="320"></td>
  </tr>
  <tr>
    <td align="center"><b>Simple Mode</b></td>
    <td align="center"><b>Macro Mode</b></td>
  </tr>
</table>

Close-up: the daily macro bar in Macro Mode — four target bars with totals and the over-goal lighter-swap strip, docked above the meal cards.

<img src="docs/assets/screenshots/macro-footer.png" alt="Daily macro bar close-up on a phone: four target bars with totals and an over-goal warning strip above the meal cards" width="360">

### Cookbook & recipe cards

Your cookbook with live search, meal-slot filters, and tag chips; the recipe card scales portions, converts units, shows equipment icons and attribution, keeps a family note, and exports a clean PDF. Imported recipes carry a Private (Imported) badge and their source attribution on the card, and stay locked to their owner.

<img src="docs/assets/screenshots/kartka-imported.png" alt="Imported recipe card on a phone: Private (Imported) badge, source attribution, equipment icons, portion scaling, and scaled ingredients" width="320">

## Self-hosting with Docker

Kajet ships as a single container (`ghcr.io/kstepien3/kajet`) serving the API and the PWA on port `3000`, with PostgreSQL and Redis as companions.

**1. Create a `compose.yaml`:**

```yaml
services:
  kajet:
    image: ghcr.io/kstepien3/kajet:latest
    container_name: kajet
    restart: unless-stopped
    ports:
      - '${PORT:-3000}:3000'
    environment:
      KAJET_EDITION: self-hosted
      PORT: 3000
      DATABASE_URL: postgresql://${POSTGRES_USER:-kajet}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB:-kajet}
      REDIS_URL: redis://redis:6379
      JWT_SECRET_PATH: /app/storage/jwt.secret
      # Optional: set an explicit secret (min 32 chars) instead of auto-generating at JWT_SECRET_PATH
      # JWT_SECRET: ${JWT_SECRET}
      # Optional: public origin when served behind a reverse proxy (comma-separated)
      # FRONTEND_URL: https://kajet.example.com
      # SWAGGER_ENABLED: 'false'
    volumes:
      - kajet_storage:/app/storage
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy

  postgres:
    image: postgres:19-alpine
    container_name: kajet-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:-kajet}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB:-kajet}
    volumes:
      - postgres_data:/var/lib/postgresql
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB']
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    container_name: kajet-redis
    restart: unless-stopped
    volumes:
      - redis_data:/data
    healthcheck:
      test: ['CMD', 'redis-cli', 'ping']
      interval: 5s
      timeout: 5s
      retries: 5

volumes:
  kajet_storage:
  postgres_data:
  redis_data:
```

**2. Create a matching `.env`:**

```sh
POSTGRES_USER=kajet
POSTGRES_PASSWORD=change-me-to-a-strong-password
POSTGRES_DB=kajet
PORT=3000
```

**3. Start it:**

```sh
docker compose up -d          # open http://localhost:3000 and register your account
docker compose logs -f kajet # follow application logs
docker compose pull && docker compose up -d   # upgrade to the latest release
```

> [!IMPORTANT]
> **Image tags:** `:latest` is the latest stable release, `:x.y.z` / `:x.y` pin a version, and `:edge` tracks `main`.

- **JWT secret persistence:** in `self-hosted` mode, leaving `JWT_SECRET` unset auto-generates a secret at `JWT_SECRET_PATH` (`/app/storage/jwt.secret`) on first boot. Keep the `kajet_storage` volume so sessions survive container restarts.
- **Pre-MVP note:** the database schema is created by the initial `0_init` migration, which the container applies on startup (`prisma migrate deploy`, run only when `DATABASE_URL` is set). The migration is generated from the current Prisma schema before the first production Docker release.

## Roadmap

What is available today and what is planned next — see [docs/plan/roadmap.md](docs/plan/roadmap.md) for details.

- [x] Auth, personal household & The Parents Test (Simple / Macro Mode)
- [x] Cookbook & recipe cards: portion scaling, unit conversion, equipment icons, PDF export
- [x] Thermomix-style Cooking Mode: one step per screen, background timers, step dependencies, always-awake screen
- [x] Weekly meal planner: batch-vs-plate portions, compound meals, quick calorie entries, eating-out marks, repeat day
- [x] Smart suggestions: slot suggestions, whole-day suggestions, lighter swaps
- [ ] Smart Shopping List & Pantry Staples (aisle-grouped, aggregated from the week)
- [ ] Async AI Import — link / PDF / photo recipes — with BYOK keys or local Ollama
- [ ] Multi-member households & real-time shopping-list sync
- [ ] Public cookbook & cross-household content sharing
- [ ] External food catalogs (Open Food Facts, USDA) & offline PWA sync queue
- [ ] Hosted cloud edition on the same open core

## Tech stack

Angular 22 (zoneless, Signals, Signal Forms, `@ngrx/signals`, Transloco i18n, PWA) on the front; a NestJS 12 modular monolith with Prisma 7 on PostgreSQL 19 and Redis on the back; Zod v4 contracts shared between both; a shared nutrition engine; all wired in an Nx monorepo. Full architecture tables, local setup, and testing commands live in [`DEVELOPMENT.md`](DEVELOPMENT.md).

## Documentation & community

| Document                                                                                                                   | Audience                          |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| [`DEVELOPMENT.md`](DEVELOPMENT.md)                                                                                         | Contributors: setup, architecture |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)                                                                                       | Contributors: workflow & rules    |
| [`SECURITY.md`](SECURITY.md)                                                                                               | Security policy & hardening       |
| [`GLOSSARY.md`](GLOSSARY.md)                                                                                               | Canonical domain terms            |
| [`docs/adr/`](docs/adr/)                                                                                                   | Architecture Decision Records     |
| [`docs/plan/roadmap.md`](docs/plan/roadmap.md)                                                                             | Product roadmap                   |
| [`docs/releasing.md`](docs/releasing.md)                                                                                   | Release pipeline                  |
| [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md)                                                                        | AI coding-agent rules             |
| [GitHub Discussions](https://github.com/kstepien3/kajet/discussions) · [Issues](https://github.com/kstepien3/kajet/issues) | Questions & bugs                  |

Kajet is open-source core software under the **AGPL-3.0-only** license — free to self-host, fork, and modify; see [`LICENSE`](LICENSE).
