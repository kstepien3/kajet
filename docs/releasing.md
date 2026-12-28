# Releasing Kajet

Kajet uses a **Trunk-Based Development** release pipeline (`main <- feat/*`) orchestrated in a single GitHub Actions workflow ([`.github/workflows/release.yml`](../.github/workflows/release.yml)). It runs exclusively with the built-in `GITHUB_TOKEN` (no external API keys or PATs).

## How a Release Happens

1. **Merge changes to `main`** via Squash Merge using [Conventional Commits](https://www.conventionalcommits.org/) in PR titles (enforced by `.commitlintrc`).
   - Pre-1.0 versioning rules (`bump-minor-pre-major: true`, `bump-patch-for-minor-pre-major: false`):
     - `fix:` / `perf:` / `revert:` → patch bump (`0.1.3` → `0.1.4`)
     - `feat:` / `feat!:` / `BREAKING CHANGE:` → minor bump (`0.1.3` → `0.2.0`); breaking changes stay below `1.0.0` while pre-1.0
     - `chore:`, `docs:`, `refactor:`, `style:`, `test:`, `build:`, `ci:` → hidden from changelog (no release bump on their own)
   - Commits without a Conventional Commit prefix (for example `Slice 4C: ...`) are ignored by `release-please`.
2. **`release-please` maintains a Release PR** against `main`. Merging more commits updates that same PR with the next version, `CHANGELOG.md`, `.release-please-manifest.json`, root `package.json`, and synced workspace package versions (`apps/api/package.json`, `libs/nutrition-engine/package.json`, `libs/shared-contracts/package.json`).
3. **Merge the Release PR** to trigger a release:
   - `release-please` creates a **Draft** GitHub Release (`"draft": true` for Immutable Releases compatibility) and outputs the tag/version metadata.
   - `ai-release-notes` and `docker-release` run in parallel:
     - `ai-release-notes` (`contents: write`, `pull-requests: read`, `copilot-requests: write`) runs GitHub Copilot CLI (`@github/copilot`, `--model auto`) authenticated with the built-in `GITHUB_TOKEN`, using commits and merged PRs since the previous published tag plus the raw changelog. It updates the draft release body in English and appends the raw changelog inside a collapsed `<details>` block. If the CLI fails or returns empty output, it logs a `::warning::` (plus a snippet of the CLI stderr for diagnosis) and keeps the raw `release-please` changelog so the release is never blocked.
     - `docker-release` (`contents: read`, `packages: write`) builds the `linux/amd64` image from `Dockerfile` and pushes it to GHCR (`ghcr.io/kstepien3/kajet`) with tags `x.y.z`, `x.y`, and `latest`.
   - `publish-release` (`contents: write`, `pull-requests: write`) runs only after both `ai-release-notes` and `docker-release` succeed, publishing the draft release via `gh release edit <tag> --draft=false`. Because draft releases do not create a Git tag yet, `release-please` can immediately open a premature Release PR in the same run; `publish-release` closes any open `autorelease: pending` PR on `release-please--branches--main*` and deletes its branch so a clean Release PR is opened on the next releasable commit.

## Per-PR AI Summary

[`.github/workflows/pr-ai-summary.yml`](../.github/workflows/pr-ai-summary.yml) posts (or, on new pushes, refreshes) a single bot comment on each non-draft pull request with a short AI-generated summary of the changes, built from the commit list and changed file paths via GitHub Copilot CLI (built-in `GITHUB_TOKEN` with `copilot-requests: write`). Release-please and Dependabot PRs, drafts, and fork PRs are skipped. Any CLI failure logs a `::warning::` with a stderr snippet and never blocks the pull request. `CHANGELOG.md` itself stays fully owned by `release-please`.

## Docker Tags

| Event                                       | Published GHCR tags      |
| ------------------------------------------- | ------------------------ |
| Release PR merged to `main`                 | `x.y.z`, `x.y`, `latest` |
| Regular push to `main` (no release created) | `edge`                   |
| Manual `workflow_dispatch` on `release.yml` | `edge`                   |

> **Note (pre-MVP):** `apps/api/prisma/migrations/` is not generated yet. Before cutting the first production release for self-hosters, generate the initial `0_init` migration because `docker-entrypoint.sh` runs `prisma migrate deploy` on container startup.

## Security & Permissions

- Top-level workflow permissions are locked to `permissions: {}`; each job declares only the minimum permissions it requires.
- External GitHub Actions are pinned to full 40-character commit SHAs with version comments (e.g. `# v4`).
- `concurrency` uses `cancel-in-progress: false` on `main` so a subsequent push cannot cancel an in-flight release.
- Dependabot updates pinned action SHAs weekly via [`.github/dependabot.yml`](../.github/dependabot.yml).

## Configuration Files

- [`.github/workflows/release.yml`](../.github/workflows/release.yml) — single workflow covering versioning, AI notes, Docker builds, and publishing
- [`.github/workflows/pr-ai-summary.yml`](../.github/workflows/pr-ai-summary.yml) — per-PR AI summary comment
- [`release-please-config.json`](../release-please-config.json) — release type, draft mode, changelog sections, and `extra-files` version syncing
- [`.release-please-manifest.json`](../.release-please-manifest.json) — current released version tracker (starts at `0.1.0`)

## GitHub Repository Settings Checklist

1. **Settings → Actions → General → Workflow permissions:** enable **Allow GitHub Actions to create and approve pull requests** (required for `release-please` to open Release PRs with `GITHUB_TOKEN`).
2. **Settings → General → Releases:** verify **Immutable releases** is enabled.
3. **Settings → General → Pull Requests:** keep **Allow squash merging** enabled.
4. **Packages → `kajet` → Package settings** (after the first push to GHCR): set visibility to **Public** (if images should be pullable without authentication) and grant `kstepien3/kajet` **Write** access under **Manage Actions access**.
5. **GitHub Copilot:** the repository owner needs an active Copilot plan. The AI workflows authenticate with the built-in `GITHUB_TOKEN` via the `copilot-requests: write` permission (no secret required); Copilot CLI usage consumes the plan's Copilot requests/credits.
