# Contributing to Kajet

Thanks for helping keep Kajet a calm, useful kitchen notebook for real families.

## Ways to contribute

- **Report bugs & rough edges** — [GitHub Issues](https://github.com/kstepien3/kajet/issues)
- **Discuss ideas & ask questions** — [GitHub Discussions](https://github.com/kstepien3/kajet/discussions)
- **Improve translations** — `pl` and `en` live in `apps/web/public/i18n/`; new languages are welcome via Transloco
- **Polish docs** — README, DEVELOPMENT, GLOSSARY, and ADRs all improve with fresh eyes
- **Send pull requests** — see the workflow below

## Getting started

Follow [`DEVELOPMENT.md`](DEVELOPMENT.md) for prerequisites, local setup, and the quality-gate commands. Before touching domain code, read [`GLOSSARY.md`](GLOSSARY.md) (canonical terms) and the relevant [ADR](docs/adr/); before user-facing UI, read the Parents Test rules in [`docs/architecture/styling.md`](docs/architecture/styling.md): `Simple Mode` must never show calories, macros, or nutrition bars.

## Workflow

- **Trunk-based development:** branch off `main` (`feat/*`, `fix/*`, `docs/*`), open a PR, squash merge.
- **Conventional Commits** in PR titles (`feat:`, `fix:`, `docs:`, …) — enforced by commitlint locally and by the "Lint PR title" CI check; `release-please` turns them into versions and the changelog automatically (see [`docs/releasing.md`](docs/releasing.md)).
- **CI must be green:** lint, stylelint, typecheck, Prettier, i18n key check, unit tests, API e2e, and Playwright web e2e all run on every PR.
- **Architecture boundaries are enforced:** Nx module tags in `eslint.config.mjs`; cloud-only code stays isolated behind the edition flag and never leaks into self-hosted behavior.
- **Tests are part of the change:** unit tests for logic, API e2e for contracts, Playwright for journeys — conventions in [`docs/architecture/testing.md`](docs/architecture/testing.md).

## Licensing & contributor rights

**Outbound** — Kajet as a whole is distributed under the **AGPL-3.0-only** license (see [`LICENSE`](LICENSE)); that license covers the project, not your contribution.

**Inbound** — you **retain copyright** to your contributions; no ownership is ever transferred. By submitting a Pull Request or patch, you grant the project maintainer a **perpetual, worldwide, non-exclusive, irrevocable license** to your **original contribution** under the **Apache License 2.0** (including its patent grant), allowing Kajet to distribute it under **AGPL-3.0-only** as well as in commercial/hosted editions (Open-Core / Cloud).

**Origin warranty (DCO-style):** by submitting, you confirm that you wrote the contribution yourself, or that you have the legal right and your employer's permission to submit it under these terms.
